console.log("🔥 VERSION:", "22 JUNIO");
console.log("🌐 DB:", process.env.DB_NAME);

require('dotenv').config()
const express = require('express')
const mysql = require('mysql2/promise')
const cors = require('cors')

const app = express()
app.use(cors())
app.use(express.json())

// =============================
// CONEXIÓN MYSQL
// =============================
const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
})

// ==========================================================
// 🚦 SEMÁFORO DE CRÉDITO Y HABILITACIÓN DE PEDIDOS (NUEVOS)
// ==========================================================
const CREDITO_UMBRAL_NOTAS = 3
const CREDITO_UMBRAL_BLOQUEO = 200000
const CREDITO_UMBRAL_AVISO = 80000
const CREDITO_ID_VENTA_BODEGA = 234
const CREDITO_PASSWORD_HAB = process.env.BLOQ_CLI_PASS || 'BloqCli#01_'
const CREDITO_USUARIO_HAB = process.env.BLOQ_CLI_USER || 'AdminHab!1'
const CREDITO_MSG_BLOQUEO =
  'Favor de comunicarse con el programador para habilitar la creación de pedidos de dicho cliente.'

// 1. Listado de clientes con deuda (solo pedidos entregados con folio + rezagados), folios y color
app.get('/clientes/credito-pedidos', async (req, res) => {
  try {
    const q = (req.query.q || '').trim()
    const params = []
    let filtroBusqueda = ''

    if (q) {
      const texto = `%${q}%`
      filtroBusqueda = `
        AND (
          c.nombre LIKE ?
          OR c.apellido1 LIKE ?
          OR c.apellido2 LIKE ?
          OR c.nombre_tienda LIKE ?
          OR c.apodo LIKE ?
        )
      `
      params.push(texto, texto, texto, texto, texto)
    }

    const [rows] = await db.query(`
      SELECT
        c.id_cliente,
        c.nombre,
        c.apellido1,
        c.apellido2,
        CONCAT_WS(' ', c.nombre, c.apellido1, c.apellido2) AS nombre_completo,
        COALESCE(c.nombre_tienda, 'SIN TIENDA') AS nombre_tienda,
        c.id_ruta,
        COALESCE(deuda.total_notas_pendientes, 0) AS total_notas_pendientes,
        COALESCE(deuda.saldo_pendiente_total, 0.00) AS saldo_pendiente_total,
        deuda.folios_notas,
        CASE WHEN hab.id_habilitacion IS NOT NULL THEN 1 ELSE 0 END AS habilitado_una_vez,
        hab.id_habilitacion AS id_habilitacion_activa,
        CASE
          WHEN c.id_cliente = ${CREDITO_ID_VENTA_BODEGA} THEN 'normal'
          WHEN (
            COALESCE(deuda.total_notas_pendientes, 0) >= ${CREDITO_UMBRAL_NOTAS}
            OR COALESCE(deuda.saldo_pendiente_total, 0) >= ${CREDITO_UMBRAL_BLOQUEO}
          ) AND hab.id_habilitacion IS NOT NULL THEN 'azul'
          WHEN (
            COALESCE(deuda.total_notas_pendientes, 0) >= ${CREDITO_UMBRAL_NOTAS}
            OR COALESCE(deuda.saldo_pendiente_total, 0) >= ${CREDITO_UMBRAL_BLOQUEO}
          ) THEN 'rojo'
          WHEN COALESCE(deuda.saldo_pendiente_total, 0) >= ${CREDITO_UMBRAL_AVISO} THEN 'amarillo'
          ELSE 'normal'
        END AS estado_credito
      FROM clientes c
      LEFT JOIN (
        SELECT
          notas.id_cliente,
          COUNT(DISTINCT notas.origen_folio) AS total_notas_pendientes,
          COALESCE(SUM(notas.saldo), 0.00) AS saldo_pendiente_total,
          GROUP_CONCAT(DISTINCT notas.folio_visible ORDER BY notas.origen_folio SEPARATOR ', ') AS folios_notas
        FROM (
          SELECT
            CONCAT('PED-', p.id_pedido) AS origen_folio,
            p.id_cliente,
            p.saldo,
            ent.folio_entrega AS folio_visible
          FROM pedidos p
          INNER JOIN (
            SELECT
              id_pedido,
              MIN(folio) AS folio_entrega
            FROM entregas
            WHERE estado = 'entregado'
              AND folio IS NOT NULL
              AND TRIM(folio) <> ''
            GROUP BY id_pedido
          ) AS ent ON ent.id_pedido = p.id_pedido
          WHERE p.saldo > 0
            AND p.pedido_ya_pagado = 0
            AND p.estado NOT IN ('cancelado', 'pagado')

          UNION ALL

          SELECT
            CONCAT('REZ-', pr.id_rezagado) AS origen_folio,
            pr.id_cliente,
            pr.saldo,
            pr.folio AS folio_visible
          FROM pedidos_rezagados pr
          WHERE pr.saldo > 0
            AND pr.estado <> 'pagado'
            AND pr.folio IS NOT NULL
            AND TRIM(pr.folio) <> ''
        ) AS notas
        GROUP BY notas.id_cliente
      ) AS deuda ON deuda.id_cliente = c.id_cliente
      LEFT JOIN (
        SELECT h1.id_cliente, h1.id_habilitacion
        FROM cliente_habilitacion_pedidos h1
        INNER JOIN (
          SELECT id_cliente, MAX(id_habilitacion) AS max_id
          FROM cliente_habilitacion_pedidos
          WHERE activo = 1 AND habilitado_una_vez = 1
          GROUP BY id_cliente
        ) h2 ON h1.id_habilitacion = h2.max_id
      ) AS hab ON hab.id_cliente = c.id_cliente
      WHERE c.activo = 1
      ${filtroBusqueda}
      ORDER BY c.nombre_tienda, c.nombre
    `, params)

    const data = rows.map(r => {
      const bloqueado = r.estado_credito === 'rojo'
      return {
        ...r,
        total_notas_pendientes: Number(r.total_notas_pendientes || 0),
        saldo_pendiente_total: Number(r.saldo_pendiente_total || 0),
        habilitado_una_vez: Boolean(r.habilitado_una_vez),
        puede_crear_pedido: !bloqueado,
        requiere_confirmacion_saldo: r.estado_credito === 'amarillo',
        mensaje_bloqueo: bloqueado ? CREDITO_MSG_BLOQUEO : null
      }
    })

    res.json(data)
  } catch (err) {
    console.error('❌ ERROR /clientes/credito-pedidos:', err)
    res.status(500).json({ error: err.message })
  }
})


// 2. Habilitar cliente para 1 solo pedido (requiere AdminHab!1 y BloqCli#01_)
app.post('/clientes/:id_cliente/habilitar-pedido', async (req, res) => {
  const conn = await db.getConnection()
  try {
    const { id_cliente } = req.params
    const { usuario, password, motivo } = req.body || {}

    if (!usuario || String(usuario).trim() !== CREDITO_USUARIO_HAB) {
      return res.status(401).json({ error: 'Usuario incorrecto' })
    }

    if (!password || password !== CREDITO_PASSWORD_HAB) {
      return res.status(401).json({ error: 'Contraseña incorrecta' })
    }

    await conn.beginTransaction()

    const [cli] = await conn.query(
      'SELECT id_cliente FROM clientes WHERE id_cliente = ? AND activo = 1',
      [id_cliente]
    )
    if (!cli.length) {
      await conn.rollback()
      return res.status(404).json({ error: 'Cliente no encontrado' })
    }

    await conn.query(
      `UPDATE cliente_habilitacion_pedidos
       SET activo = 0, habilitado_una_vez = 0
       WHERE id_cliente = ? AND activo = 1`,
      [id_cliente]
    )

    const [ins] = await conn.query(
      `INSERT INTO cliente_habilitacion_pedidos
        (id_cliente, habilitado_una_vez, motivo, activo)
       VALUES (?, 1, ?, 1)`,
      [id_cliente, motivo || `Habilitación manual de 1 pedido (${String(usuario).trim()})`]
    )

    await conn.commit()

    res.json({
      success: true,
      id_cliente: Number(id_cliente),
      id_habilitacion: ins.insertId,
      estado_credito: 'azul'
    })
  } catch (err) {
    await conn.rollback()
    console.error('❌ ERROR /clientes/:id_cliente/habilitar-pedido:', err)
    res.status(500).json({ error: err.message })
  } finally {
    conn.release()
  }
})


// =============================
// CLIENTES
// =============================
app.get('/clientes', async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT * FROM clientes WHERE activo = 1'
    )
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


/* =============================
   🔍 BUSCAR CLIENTE O FOLIO (INCLUYE REZAGADOS)
============================= */
app.get('/clientes/busqueda', async (req, res) => {
  try {
    const q = (req.query.q || '').trim()

    if (!q) {
      return res.json([])
    }

    const texto = `%${q}%`

    const [rows] = await db.query(`
      SELECT DISTINCT
        c.*
      FROM clientes c
      LEFT JOIN pedidos p
        ON p.id_cliente = c.id_cliente
      LEFT JOIN entregas te
        ON te.id_pedido = p.id_pedido
      LEFT JOIN pedidos_rezagados pr
        ON pr.id_cliente = c.id_cliente
      WHERE
        c.activo = 1
        AND (
          c.nombre LIKE ?
          OR c.apellido1 LIKE ?
          OR c.apellido2 LIKE ?
          OR c.nombre_tienda LIKE ?
          OR c.apodo LIKE ?
          OR te.folio LIKE ?
          OR pr.folio LIKE ?
        )
      ORDER BY
        c.nombre_tienda,
        c.nombre
    `, [
      texto,
      texto,
      texto,
      texto,
      texto,
      texto,
      texto // Séptimo parámetro para pr.folio
    ])

    res.json(rows)

  } catch (err) {
    console.error(err)
    res.status(500).json({
      error: err.message
    })
  }
})


app.get('/clientes/:id_cliente', async (req, res) => {
  try {
    const { id_cliente } = req.params
    const [rows] = await db.query(
      'SELECT * FROM clientes WHERE id_cliente = ?',
      [id_cliente]
    )
    if (!rows.length) return res.status(404).json({ error: 'No encontrado' })
    res.json(rows[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.put('/clientes/:id_cliente', async (req, res) => {
  try {
    const { id_cliente } = req.params

    let {
      nombre,
      apellido1,
      apellido2,
      telefono,
      telefono_local,
      nombre_tienda,
      apodo,
      rfc,
      categoria,
      categoria_otro,
      calle,
      numero,
      cp,
      municipio,
      estado,
      entre_calles,
      referencia,
      email,
      id_ruta
    } = req.body

    const toUpper = (val) => val ? val.toUpperCase() : null

    // 🔠 NORMALIZAR
    nombre = toUpper(nombre)
    apellido1 = toUpper(apellido1)
    apellido2 = toUpper(apellido2)
    nombre_tienda = nombre_tienda
      ? nombre_tienda.trim().replace(/\s+/g, ' ').toUpperCase()
      : null
    apodo = toUpper(apodo)
    rfc = toUpper(rfc)
    categoria = toUpper(categoria)
    categoria_otro = toUpper(categoria_otro)
    calle = toUpper(calle)
    numero = toUpper(numero)
    cp = toUpper(cp)
    municipio = toUpper(municipio)
    estado = toUpper(estado)
    entre_calles = toUpper(entre_calles)
    referencia = toUpper(referencia)

    // 🔥 VALIDAR NOMBRE TIENDA ÚNICO (EXCLUYENDO EL MISMO CLIENTE)
    const [existe] = await db.query(`
      SELECT id_cliente 
      FROM clientes 
      WHERE TRIM(UPPER(nombre_tienda)) = ?
      AND id_cliente != ?
    `, [nombre_tienda, id_cliente])

    if (existe.length > 0) {
      return res.status(400).json({ 
        error: 'Ya existe una tienda con ese nombre' 
      })
    }

    // 💾 UPDATE COMPLETO
    await db.query(`
      UPDATE clientes SET
        nombre=?,
        apellido1=?,
        apellido2=?,
        telefono=?,
        telefono_local=?,
        nombre_tienda=?,
        apodo=?,
        rfc=?,
        categoria=?,
        categoria_otro=?,
        calle=?,
        numero=?,
        cp=?,
        municipio=?,
        estado=?,
        entre_calles=?,
        referencia=?,
        email=?,
        id_ruta=?
      WHERE id_cliente=?
    `, [
      nombre,
      apellido1,
      apellido2,
      telefono || null,
      telefono_local || null,
      nombre_tienda,
      apodo || null,
      rfc || null,
      categoria,
      categoria === 'OTROS' ? categoria_otro : null,
      calle,
      numero,
      cp,
      municipio,
      estado,
      entre_calles,
      referencia,
      email || null,
      id_ruta,
      id_cliente
    ])

    res.json({ success: true })

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.delete('/clientes/:id_cliente', async (req, res) => {
  try {
    const { id_cliente } = req.params

    await db.query(
      'UPDATE clientes SET activo = 0 WHERE id_cliente = ?',
      [id_cliente]
    )

    res.json({ success: true })

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.post('/clientes', async (req, res) => {
  try {
    let {
      nombre,
      apellido1,
      apellido2,
      telefono,
      telefono_local,
      nombre_tienda,
      apodo,
      rfc,
      categoria,
      categoria_otro,
      calle,
      numero,
      cp,
      municipio,
      estado,
      entre_calles,
      referencia,
      email,
      id_ruta
    } = req.body

    const toUpper = (val) => val ? val.toUpperCase() : null

    // =============================
    // 🔠 NORMALIZAR
    // =============================
    nombre = toUpper(nombre)
    apellido1 = toUpper(apellido1)
    apellido2 = toUpper(apellido2)

    nombre_tienda = nombre_tienda
      ? nombre_tienda.trim().replace(/\s+/g, ' ').toUpperCase()
      : null

    apodo = toUpper(apodo)
    rfc = toUpper(rfc)
    categoria = toUpper(categoria)
    categoria_otro = toUpper(categoria_otro)

    calle = toUpper(calle)
    numero = toUpper(numero)
    cp = toUpper(cp)
    municipio = toUpper(municipio)
    estado = toUpper(estado)
    entre_calles = toUpper(entre_calles)
    referencia = toUpper(referencia)

    // =============================
    // ✅ VALIDACIONES PRIMERO
    // =============================
    if (!nombre || !apellido1 || !apellido2) {
      return res.status(400).json({ error: 'Nombre completo obligatorio' })
    }

    if (!categoria) {
      return res.status(400).json({ error: 'Categoría obligatoria' })
    }

    if (categoria === 'OTROS' && !categoria_otro) {
      return res.status(400).json({ 
        error: 'Debe especificar la categoría en "otros"' 
      })
    }

    if (!nombre_tienda) {
      return res.status(400).json({ error: 'Nombre de negocio obligatorio' })
    }

    if (!calle || !numero || !cp || !municipio || !estado) {
      return res.status(400).json({ error: 'Dirección incompleta' })
    }

    if (!entre_calles) {
      return res.status(400).json({ error: 'Entre calles obligatorio' })
    }

    if (!referencia) {
      return res.status(400).json({ error: 'Referencia obligatoria' })
    }

    if (!id_ruta) {
      return res.status(400).json({ error: 'Ruta obligatoria' })
    }

    // =============================
    // 📞 TELÉFONOS
    // =============================
    if (!telefono && !telefono_local) {
      return res.status(400).json({ 
        error: 'Debe capturar al menos un teléfono' 
      })
    }

    const validarTel = (tel) => /^\d{10}$/.test(tel)

    if (telefono && !validarTel(telefono)) {
      return res.status(400).json({ 
        error: 'Teléfono dueño inválido' 
      })
    }

    if (telefono_local && !validarTel(telefono_local)) {
      return res.status(400).json({ 
        error: 'Teléfono tienda inválido' 
      })
    }

    if (rfc && (rfc.length < 12 || rfc.length > 13)) {
      return res.status(400).json({ error: 'RFC inválido' })
    }

    // =============================
    // 🔥 VALIDACIÓN NOMBRE TIENDA ÚNICO
    // =============================
    const [existe] = await db.query(`
      SELECT id_cliente 
      FROM clientes 
      WHERE TRIM(UPPER(nombre_tienda)) = ?
    `, [nombre_tienda])

    if (existe.length > 0) {
      return res.status(400).json({ 
        error: 'Ya existe una tienda con ese nombre' 
      })
    }

    // =============================
    // 💾 INSERT
    // =============================
    const [result] = await db.query(`
      INSERT INTO clientes (
        nombre,
        apellido1,
        apellido2,
        telefono,
        telefono_local,
        nombre_tienda,
        apodo,
        rfc,
        categoria,
        categoria_otro,
        calle,
        numero,
        cp,
        municipio,
        estado,
        entre_calles,
        referencia,
        email,
        id_ruta
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      nombre,
      apellido1,
      apellido2,
      telefono || null,
      telefono_local || null,
      nombre_tienda,
      apodo || null,
      rfc || null,
      categoria,
      categoria === 'OTROS' ? categoria_otro : null,
      calle,
      numero,
      cp,
      municipio,
      estado,
      entre_calles,
      referencia,
      email || null,
      id_ruta
    ])

    res.json({
      success: true,
      id_cliente: result.insertId
    })

  } catch (err) {
    console.error(err)
    res.status(500).json({ error: err.message })
  }
})


// =============================
// 💰 PRECIOS POR CLIENTE
// =============================
app.post('/clientes/:id_cliente/precios', async (req, res) => {
  const conn = await db.getConnection()
  try {
    const { id_cliente } = req.params
    const { id_producto, precio, motivo } = req.body

    if (!id_producto || !precio) {
      return res.status(400).json({ error: 'Datos incompletos' })
    }

    await conn.beginTransaction()

    // 🔎 Ver si ya existe precio
    const [existe] = await conn.query(`
      SELECT precio 
      FROM precios_cliente_producto
      WHERE id_cliente = ? AND id_producto = ? AND activo = 1
    `, [id_cliente, id_producto])

    if (existe.length > 0) {
      const precioAnterior = existe[0].precio

      // 🔥 Guardar historial SOLO si cambia
      if (Number(precioAnterior) !== Number(precio)) {
        await conn.query(`
          INSERT INTO historial_precios_cliente (
            id_cliente,
            id_producto,
            precio_anterior,
            precio_nuevo,
            motivo
          )
          VALUES (?, ?, ?, ?, ?)
        `, [
          id_cliente,
          id_producto,
          precioAnterior,
          precio,
          motivo || null
        ])
      }

      // 🔄 Update precio
      await conn.query(`
        UPDATE precios_cliente_producto
        SET precio = ?, fecha_actualizacion = NOW()
        WHERE id_cliente = ? AND id_producto = ?
      `, [precio, id_cliente, id_producto])

    } else {
      // 🆕 Insert nuevo
      await conn.query(`
        INSERT INTO precios_cliente_producto (
          id_cliente,
          id_producto,
          precio
        )
        VALUES (?, ?, ?)
      `, [id_cliente, id_producto, precio])
    }

    await conn.commit()
    res.json({ success: true })

  } catch (err) {
    await conn.rollback()
    res.status(500).json({ error: err.message })
  } finally {
    conn.release()
  }
})

app.get('/clientes/:id_cliente/precios', async (req, res) => {
  try {
    const { id_cliente } = req.params

    const [rows] = await db.query(`
      SELECT 
        p.id_producto,
        p.nombre,
        COALESCE(pc.precio, p.precio) AS precio
      FROM productos p
      LEFT JOIN precios_cliente_producto pc
        ON pc.id_producto = p.id_producto
        AND pc.id_cliente = ?
        AND pc.activo = 1
      WHERE p.activo = 1
      ORDER BY p.nombre ASC
    `, [id_cliente])

    res.json(rows)

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.get('/clientes/:id_cliente/precios/historial', async (req, res) => {
  try {
    const { id_cliente } = req.params

    const [rows] = await db.query(`
      SELECT 
        h.*,
        p.nombre AS producto
      FROM historial_precios_cliente h
      INNER JOIN productos p 
        ON p.id_producto = h.id_producto
      WHERE h.id_cliente = ?
      ORDER BY h.fecha_cambio DESC
    `, [id_cliente])

    res.json(rows)

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// =============================
// RUTAS
// =============================
app.get('/rutas', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM rutas')
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// =============================
// VENDEDORES
// =============================
app.get('/vendedores', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM vendedores')
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// =============================
// PRODUCTOS
// =============================
app.get('/productos', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT 
        id_producto,
        nombre,
        precio,
        activo
      FROM productos
      WHERE activo = 1
      ORDER BY nombre ASC
    `)
    res.json(rows)
  } catch (err) {
    console.error("ERROR PRODUCTOS:", err)
    res.status(500).json({ error: err.message })
  }
})

/* =============================
   👥 EMPLEADOS & GASTOS DE PERSONAL
============================= */

// 1. Obtener la lista de empleados activos por puesto
app.get('/empleados', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT 
        id_empleado,
        nombre,
        apellido1,
        apellido2,
        CONCAT(nombre, ' ', apellido1, IFNULL(CONCAT(' ', apellido2), '')) AS nombre_completo,
        puesto,
        estatus
      FROM empleados
      WHERE estatus = 1
      ORDER BY puesto ASC, nombre ASC
    `)
    res.json(rows)
  } catch (err) {
    console.error('Error al consultar empleados:', err)
    res.status(500).json({ error: err.message })
  }
})

// 2. Obtener el estatus de pagos de nómina en una semana/periodo específico
// Ejemplo de consulta: GET /empleados/pagos-semana?fecha_inicio=2026-08-24&fecha_fin=2026-08-30
app.get('/empleados/pagos-semana', async (req, res) => {
  try {
    const { fecha_inicio, fecha_fin } = req.query

    if (!fecha_inicio || !fecha_fin) {
      return res.status(400).json({ error: 'Debes proporcionar fecha_inicio y fecha_fin' })
    }

    const [rows] = await db.query(`
      SELECT DISTINCT 
        id_empleado
      FROM flujo_egresos
      WHERE id_empleado IS NOT NULL
        AND DATE(fecha_hora) BETWEEN ? AND ?
    `, [fecha_inicio, fecha_fin])

    // Devolvemos un array simple con los IDs de los empleados que ya tienen pago en ese periodo
    const empleadosPagados = rows.map(r => r.id_empleado)
    res.json(empleadosPagados)
  } catch (err) {
    console.error('Error al verificar pagos de nómina:', err)
    res.status(500).json({ error: err.message })
  }
})

// 3. Registrar un egreso de personal (Nómina, IMSS, ISR, Comedor, Viáticos)
app.post('/egresos/personal', async (req, res) => {
  try {
    const {
      id_categoria,
      monto,
      origen_pago,
      cuenta_bancaria,
      id_empleado,
      empleado_relacionado,
      concepto,
      num_comprobante,
      fecha_hora
    } = req.body

    // Validaciones principales
    if (!id_categoria || !monto || Number(monto) <= 0) {
      return res.status(400).json({ error: 'Categoría y un monto válido son obligatorios' })
    }

    if (!origen_pago) {
      return res.status(400).json({ error: 'El origen de pago es obligatorio' })
    }

    const fechaRegistro = fecha_hora || new Date()

    const [result] = await db.query(`
      INSERT INTO flujo_egresos (
        id_categoria,
        monto,
        origen_pago,
        cuenta_bancaria,
        id_empleado,
        empleado_relacionado,
        concepto,
        num_comprobante,
        fecha_hora
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      id_categoria,
      Number(monto),
      origen_pago,
      origen_pago === 'TRANSFERENCIA' ? (cuenta_bancaria || 'FISCAL') : null,
      id_empleado || null,
      empleado_relacionado || null,
      concepto || 'Pago de gasto de personal',
      num_comprobante || null,
      fechaRegistro
    ])

    res.json({
      success: true,
      message: 'Gasto de personal registrado correctamente',
      id_egreso: result.insertId
    })

  } catch (err) {
    console.error('Error al registrar egreso de personal:', err)
    res.status(500).json({ error: err.message })
  }
})

// =============================
// 💰 CONTROL DE GASTOS / EGRESOS
// =============================

app.get('/egresos/categorias', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT id_categoria, bloque_flujo, categoria_principal, subcategoria, 
             requiere_producto, requiere_empleado, requiere_unidad 
      FROM categorias_egresos 
      ORDER BY id_categoria ASC
    `)
    res.json(rows)
  } catch (err) {
    console.error("❌ ERROR AL OBTENER CATEGORÍAS DE EGRESOS:", err)
    res.status(500).json({ error: err.message })
  }
})


app.post('/egresos', async (req, res) => {
  try {
    const {
      id_categoria,
      monto,
      origen_pago,
      cuenta_bancaria,
      id_producto_relacionado,
      id_empleado,
      empleado_relacionado,
      unidad_relacionada,
      id_unidad_relacionada,
      id_ruta_relacionada,
      concepto,
      num_comprobante,
      fecha_pago, // Fecha reportada por el usuario desde el frontend
      tienda,     // Recibido desde el frontend (específico para Materias Primas)
      cantidad    // Recibido desde el frontend (específico para Materias Primas)
    } = req.body

    // 1. Validaciones básicas de campos obligatorios
    if (!id_categoria) {
      return res.status(400).json({ error: 'La categoría del gasto es obligatoria' })
    }
    if (!monto || Number(monto) <= 0) {
      return res.status(400).json({ error: 'El monto debe ser un número mayor a 0' })
    }
    if (!origen_pago) {
      return res.status(400).json({ error: 'El origen de pago es obligatorio' })
    }
    if (origen_pago === 'TRANSFERENCIA' && !cuenta_bancaria) {
      return res.status(400).json({ error: 'Debe especificar la cuenta bancaria de origen' })
    }

    // 2. Validación de regla de negocio según la categoría (ej. Servicios Profesionales)
    const [catRows] = await db.query(
      'SELECT requiere_empleado FROM categorias_egresos WHERE id_categoria = ?',
      [id_categoria]
    )

    if (catRows.length > 0 && catRows[0].requiere_empleado === 1) {
      if (!id_empleado && !empleado_relacionado) {
        return res.status(400).json({ 
          error: 'Esta categoría requiere seleccionar o especificar obligatoriamente un empleado' 
        })
      }
    }

    // 3. Construcción inteligente del texto para la columna `concepto` (Tipo text)
    let conceptoFinal = ''

    // Si es el apartado de Materias Primas (id_categoria === 1), armamos el formato estructurado con Tienda y Cantidad
    if (Number(id_categoria) === 1) {
      const parts = []
      if (tienda) parts.push(`[Tienda/Proveedor: ${tienda.trim()}]`)
      if (cantidad) parts.push(`[Cantidad: ${cantidad.trim()}]`)
      if (concepto && String(concepto).trim() !== '') {
        parts.push(`- ${String(concepto).trim()}`)
      }
      conceptoFinal = parts.join(' ')
    } else {
      // Para cualquier otra categoría, procesamos el concepto normal
      conceptoFinal = concepto ? String(concepto).trim() : ''
    }

    if (!conceptoFinal) {
      return res.status(400).json({ error: 'El concepto o detalle del gasto es obligatorio' })
    }

    const conceptoString = typeof conceptoFinal === 'object' ? JSON.stringify(conceptoFinal) : conceptoFinal

    // 4. Manejo de la fecha reportada por el usuario para `fecha_hora`
    const horaActual = new Date().toTimeString().split(' ')[0]
    const fechaReportada = fecha_pago 
      ? (fecha_pago.includes(':') ? fecha_pago : `${fecha_pago} ${horaActual}`)
      : new Date()

    // 5. Inserción estricta en la tabla flujo_egresos (usando únicamente columnas existentes)
    const [result] = await db.query(`
      INSERT INTO flujo_egresos (
        id_categoria, 
        monto, 
        origen_pago, 
        cuenta_bancaria, 
        id_producto_relacionado, 
        id_empleado,
        empleado_relacionado, 
        unidad_relacionada, 
        id_unidad_relacionada,
        id_ruta_relacionada,
        concepto, 
        num_comprobante,
        fecha_hora
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      id_categoria,
      monto,
      origen_pago,
      origen_pago === 'TRANSFERENCIA' ? cuenta_bancaria : null,
      id_producto_relacionado || null,
      id_empleado || null,
      empleado_relacionado || null,
      unidad_relacionada || null,
      id_unidad_relacionada || null,
      id_ruta_relacionada || null,
      conceptoString,
      num_comprobante ? num_comprobante.trim().toUpperCase() : null,
      fechaReportada
    ])

    res.json({
      success: true,
      message: 'Gastos registrados con éxito',
      id_egreso: result.insertId
    })

  } catch (err) {
    console.error("❌ ERROR AL REGISTRAR EGRESO:", err)
    res.status(500).json({ error: err.message })
  }
})


// =============================
// PEDIDO COMPLETO (PRO - BLINDADO)
// =============================
app.post('/pedidos-completo', async (req, res) => {
  const conn = await db.getConnection()
  try {
    const p = req.body
    const yaPagado = Boolean(p.ya_pagado)

    let folioLimpio = null
    let metodoLimpio = null
    let cuentaFinal = null
    let nombreUsuarioLimpio = null
    let fechaPagoLimpia = null
    let idUsuarioPago = Number(p.id_vendedor) || 0

    if (yaPagado) {
      folioLimpio = p.folio ? String(p.folio).trim() : ''
      if (!folioLimpio) {
        return res.status(400).json({ error: 'El folio/nota es obligatorio para pedidos ya pagados' })
      }

      metodoLimpio = p.pago?.metodo ? String(p.pago.metodo).toLowerCase().trim() : ''
      if (!['efectivo', 'transferencia'].includes(metodoLimpio)) {
        return res.status(400).json({ error: 'Método de pago inválido' })
      }

      const cuentasValidas = ['fiscal', 'yair', 'rosario', 'giovanny', 'natanael']
      if (metodoLimpio === 'transferencia') {
        const cuentaRaw = p.pago?.cuenta_destino ? String(p.pago.cuenta_destino).toLowerCase().trim() : ''
        if (!cuentasValidas.includes(cuentaRaw)) {
          return res.status(400).json({ error: 'Cuenta destino inválida' })
        }
        cuentaFinal = cuentaRaw
      } else {
        cuentaFinal = null
      }

      nombreUsuarioLimpio = p.pago?.nombre_usuario ? String(p.pago.nombre_usuario).trim() : ''
      if (!nombreUsuarioLimpio) {
        return res.status(400).json({ error: 'Debe seleccionar quién entrega / registra el pago' })
      }

      if (p.pago?.id_usuario) {
        idUsuarioPago = Number(p.pago.id_usuario)
      }

      fechaPagoLimpia = p.pago?.fecha_pago || new Date().toISOString().slice(0, 10)
    }

    await conn.beginTransaction()

    // 🔒 CANDADO DE CRÉDITO EN SERVIDOR (excepto Venta Bodega 234)
    const idClienteNum = Number(p.id_cliente)
    let idHabilitacionConsumir = null
    let cumpleBloqueo = false

    if (idClienteNum !== CREDITO_ID_VENTA_BODEGA) {
      const [deudaRows] = await conn.query(`
        SELECT
          COUNT(DISTINCT notas.origen_folio) AS total_notas_pendientes,
          COALESCE(SUM(notas.saldo), 0.00) AS saldo_pendiente_total
        FROM (
          SELECT
            CONCAT('PED-', ped.id_pedido) AS origen_folio,
            ped.saldo
          FROM pedidos ped
          INNER JOIN (
            SELECT DISTINCT id_pedido
            FROM entregas
            WHERE estado = 'entregado'
              AND folio IS NOT NULL
              AND TRIM(folio) <> ''
          ) AS ent ON ent.id_pedido = ped.id_pedido
          WHERE ped.id_cliente = ?
            AND ped.saldo > 0
            AND ped.pedido_ya_pagado = 0
            AND ped.estado NOT IN ('cancelado', 'pagado')

          UNION ALL

          SELECT
            CONCAT('REZ-', rez.id_rezagado) AS origen_folio,
            rez.saldo
          FROM pedidos_rezagados rez
          WHERE rez.id_cliente = ?
            AND rez.saldo > 0
            AND rez.estado <> 'pagado'
            AND rez.folio IS NOT NULL
            AND TRIM(rez.folio) <> ''
        ) AS notas
      `, [idClienteNum, idClienteNum])

      const totalNotasPend = Number(deudaRows[0]?.total_notas_pendientes || 0)
      const saldoPendTotal = Number(deudaRows[0]?.saldo_pendiente_total || 0)
      cumpleBloqueo =
        totalNotasPend >= CREDITO_UMBRAL_NOTAS ||
        saldoPendTotal >= CREDITO_UMBRAL_BLOQUEO

      const [habRows] = await conn.query(`
        SELECT id_habilitacion
        FROM cliente_habilitacion_pedidos
        WHERE id_cliente = ?
          AND activo = 1
          AND habilitado_una_vez = 1
        ORDER BY id_habilitacion DESC
        LIMIT 1
        FOR UPDATE
      `, [idClienteNum])

      idHabilitacionConsumir = habRows[0]?.id_habilitacion || null

      if (cumpleBloqueo && !idHabilitacionConsumir) {
        await conn.rollback()
        return res.status(403).json({
          code: 'CLIENTE_BLOQUEADO',
          error: CREDITO_MSG_BLOQUEO
        })
      }
    }

    if (yaPagado) {
      const [folioEntrega] = await conn.query(
        'SELECT id_entrega FROM entregas WHERE folio = ?',
        [folioLimpio]
      )
      if (folioEntrega.length > 0) {
        await conn.rollback()
        return res.status(400).json({ error: 'Ese folio ya existe en entregas' })
      }

      const [folioRezagado] = await conn.query(
        'SELECT id_rezagado FROM pedidos_rezagados WHERE folio = ?',
        [folioLimpio]
      )
      if (folioRezagado.length > 0) {
        await conn.rollback()
        return res.status(400).json({ error: 'Ese folio ya existe en pedidos rezagados' })
      }
    }

    const tipoPedidoBD = yaPagado
      ? 'contado'
      : (p.tipo_pedido === 'credito' ? 'credito' : 'contado')

    const [pedidoResult] = await conn.query(`
      INSERT INTO pedidos (
        id_cliente,
        id_vendedor,
        id_ruta,
        fecha,
        tipo_pedido,
        dias_credito,
        total,
        estado,
        pedido_ya_pagado
      )
      VALUES (?, ?, ?, NOW(), ?, ?, 0, 'pendiente', ?)
    `, [
      p.id_cliente,
      p.id_vendedor,
      p.id_ruta,
      tipoPedidoBD,
      p.dias_credito || 0,
      yaPagado ? 1 : 0
    ])

    const id_pedido = pedidoResult.insertId

    let total = 0
    for (const item of p.productos) {
      total += item.cantidad * item.precio

      await conn.query(`
        INSERT INTO pedido_detalle (
          id_pedido,
          id_producto,
          cantidad,
          precio_unitario
        )
        VALUES (?, ?, ?, ?)
      `, [
        id_pedido,
        item.id_producto,
        item.cantidad,
        item.precio
      ])
    }

    if (yaPagado) {
      await conn.query(`
        UPDATE pedidos
        SET total = ?, total_pagado = ?, estado = 'pagado', pedido_ya_pagado = 1
        WHERE id_pedido = ?
      `, [total, total, id_pedido])

      await conn.query(`
        INSERT INTO entregas (
          id_pedido,
          fecha_salida,
          folio,
          estado
        )
        VALUES (?, NULL, ?, NULL)
      `, [
        id_pedido,
        folioLimpio
      ])

      await conn.query(`
        INSERT INTO pagos (
          id_pedido,
          tipo_origen,
          fecha_pago,
          monto,
          metodo,
          cuenta_destino,
          id_usuario,
          tipo_usuario,
          nombre_usuario
        )
        VALUES (?, 'pedido', ?, ?, ?, ?, ?, 'vendedor', ?)
      `, [
        id_pedido,
        fechaPagoLimpia,
        total,
        metodoLimpio,
        cuentaFinal,
        idUsuarioPago,
        nombreUsuarioLimpio
      ])
    } else {
      await conn.query(`
        UPDATE pedidos
        SET total = ?
        WHERE id_pedido = ?
      `, [total, id_pedido])
    }

    if (p.tipo_pedido === 'credito') {
      await conn.query(`
        UPDATE pedidos
        SET fecha_vencimiento = DATE_ADD(fecha, INTERVAL ? DAY)
        WHERE id_pedido = ?
      `, [p.dias_credito || 0, id_pedido])
    }

    // 🔄 CONSUMIR PASE DE 1 PEDIDO SI APLICÓ
    if (cumpleBloqueo && idHabilitacionConsumir) {
      await conn.query(`
        UPDATE cliente_habilitacion_pedidos
        SET habilitado_una_vez = 0,
            activo = 0,
            fecha_uso = NOW(),
            id_pedido_usado = ?
        WHERE id_habilitacion = ?
      `, [id_pedido, idHabilitacionConsumir])
    }

    await conn.commit()

    const pedido_url = `${req.protocol}://${req.get('host')}/pedidos/${id_pedido}`

    res.json({
      success: true,
      id_pedido,
      total,
      pedido_url
    })
  } catch (err) {
    await conn.rollback()
    res.status(500).json({ error: err.message })
  } finally {
    conn.release()
  }
})

// =============================
// 🔥 PEDIDO MANUAL (NUEVO)
// =============================
app.post('/pedidos-rezagados', async (req, res) => {
  const conn = await db.getConnection()

  try {

    const {
      id_cliente,
      folio,
      fecha_rezagada,
      productos
    } = req.body

    if (!id_cliente) {
      return res.status(400).json({ error: 'Cliente requerido' })
    }

    if (!folio) {
      return res.status(400).json({ error: 'Folio requerido' })
    }

    if (!fecha_rezagada) {
      return res.status(400).json({ error: 'Fecha requerida' })
    }

    if (!Array.isArray(productos) || productos.length === 0) {
      return res.status(400).json({ error: 'Debe agregar al menos un producto' })
    }

    await conn.beginTransaction()

    //==========================
    // VALIDAR FOLIO REZAGADO
    //==========================

    const [folioRezagado] = await conn.query(
      `SELECT id_rezagado
       FROM pedidos_rezagados
       WHERE folio = ?`,
      [folio]
    )

    if (folioRezagado.length > 0) {
      await conn.rollback()
      return res.status(400).json({
        error: 'Ese folio ya existe en pedidos rezagados'
      })
    }

    //==========================
    // VALIDAR FOLIO ENTREGAS
    //==========================

    const [folioEntrega] = await conn.query(
      `SELECT id_entrega
       FROM entregas
       WHERE folio = ?`,
      [folio]
    )

    if (folioEntrega.length > 0) {
      await conn.rollback()
      return res.status(400).json({
        error: 'Ese folio ya existe en un pedido del sistema'
      })
    }

    //==========================
    // CALCULAR TOTAL
    //==========================

    let total = 0

    for (const item of productos) {

      const cantidad = Number(item.cantidad)
      const precio = Number(item.precio)

      total += cantidad * precio

    }

    //==========================
    // INSERTAR PEDIDO
    //==========================

    const [pedido] = await conn.query(`
      INSERT INTO pedidos_rezagados
      (
        id_cliente,
        folio,
        fecha_rezagada,
        total,
        total_pagado,
        estado
      )
      VALUES
      (?, ?, ?, ?, 0, 'pendiente')
    `, [
      id_cliente,
      folio,
      fecha_rezagada,
      total
    ])

    const id_rezagado = pedido.insertId

    //==========================
    // INSERTAR DETALLE
    //==========================

    for (const item of productos) {

      await conn.query(`
        INSERT INTO pedido_rezagado_detalle
        (
          id_rezagado,
          id_producto,
          cantidad,
          precio_unitario
        )
        VALUES
        (?, ?, ?, ?)
      `, [
        id_rezagado,
        item.id_producto,
        item.cantidad,
        item.precio
      ])

    }

    await conn.commit()

    res.json({
      success: true,
      id_rezagado,
      total
    })

  } catch (err) {

    await conn.rollback()

    console.error("❌ ERROR PEDIDO REZAGADO:", err)

    res.status(500).json({
      error: err.message
    })

  } finally {

    conn.release()

  }

})

app.get('/pedidos-rezagados/cliente/:id_cliente', async (req, res) => {
  try {

    const { id_cliente } = req.params

    const [rows] = await db.query(`
      SELECT
        id_rezagado,
        id_rezagado AS id_pedido,
        folio,
        fecha_rezagada AS fecha_entrega,
        total,
        total_pagado,
        saldo,
        estado,
        'rezagado' AS tipo
      FROM pedidos_rezagados
      WHERE id_cliente = ?
      ORDER BY fecha_rezagada DESC
    `, [id_cliente])

    res.json(rows)

  } catch (err) {

    console.error('❌ ERROR OBTENER PEDIDOS REZAGADOS:', err)

    res.status(500).json({
      error: err.message
    })

  }
})


// =============================
// DETALLE DE PEDIDO REZAGADO
// =============================
app.get('/pedidos-rezagados/:id/detalle', async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.query(`
      SELECT 
        prd.id_detalle,
        prd.id_rezagado,
        prd.id_producto,
        prd.cantidad,
        prd.precio_unitario,
        prd.subtotal,
        p.nombre AS producto,
        p.unidad_medida
      FROM pedido_rezagado_detalle prd
      INNER JOIN productos p ON p.id_producto = prd.id_producto
      WHERE prd.id_rezagado = ?
    `, [id]);

    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});




app.get('/pagos/rezagado/:id_rezagado', async (req, res) => {
  try {

    const { id_rezagado } = req.params

    const [rows] = await db.query(`
      SELECT
        id_pago,
        monto,
        metodo,
        cuenta_destino,
        nombre_usuario,
        fecha_pago,
        fecha_registro
      FROM pagos
      WHERE
        tipo_origen = 'rezagado'
        AND id_rezagado = ?
      ORDER BY fecha_pago ASC, fecha_registro ASC
    `, [id_rezagado])

    res.json(rows)

  } catch (err) {

    console.error('❌ ERROR HISTORIAL REZAGADO:', err)

    res.status(500).json({
      error: err.message
    })

  }
})
// =============================
// LISTAR PEDIDOS
app.get('/pedidos', async (req, res) => {
  try {
    const [rows] = await db.query(`
    SELECT
      p.*,
      e.fecha_salida,
      CONCAT(c.nombre,' ',c.apellido1) AS cliente,
      c.nombre_tienda,
      c.municipio, 
      r.nombre AS ruta
    FROM pedidos p
    LEFT JOIN clientes c
      ON p.id_cliente = c.id_cliente
    LEFT JOIN rutas r
      ON p.id_ruta = r.id_ruta
    LEFT JOIN (
      SELECT
        id_pedido,
        MAX(fecha_salida) AS fecha_salida
      FROM entregas
      GROUP BY id_pedido
    ) e
      ON p.id_pedido = e.id_pedido
    ORDER BY p.fecha DESC
    `)
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})
// =============================
// PEDIDOS POR CLIENTE
// =============================
app.get('/pedidos/cliente/:id_cliente', async (req, res) => {
  try {
    const { id_cliente } = req.params

    const [rows] = await db.query(`
      SELECT 
        p.*,
        e.folio,
        e.fecha_entrega
      FROM pedidos p
      INNER JOIN entregas e 
        ON p.id_pedido = e.id_pedido
      WHERE p.id_cliente = ?
      AND p.estado IN ('entregado','pagado') -- 🔥 CORRECCIÓN CLAVE
      AND e.estado = 'entregado'
      ORDER BY e.fecha_entrega DESC
    `, [id_cliente])

    res.json(rows)

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


// ==========================================
// 🔥 PROCESAR SALIDA DE ALMACÉN / EN CURSO
// ==========================================
app.post('/pedidos/:id/en-curso', async (req, res) => {
  const conn = await db.getConnection()
  try {
    const { id } = req.params
    const { 
      id_chofer, 
      id_unidad, 
      productos, 
      comentario,
      otro_chofer,
      nombre_chofer,
      apellido_paterno,
      apellido_materno
    } = req.body

    await conn.beginTransaction()

    // 1. Obtener la información actual del pedido
    const [[pedidoInfo]] = await conn.query(
      'SELECT id_cliente, total, pedido_ya_pagado FROM pedidos WHERE id_pedido = ?',
      [id]
    )

    if (!pedidoInfo) {
      throw new Error('El pedido especificado no existe')
    }

    const ID_VENTA_BODEGA = 234

    // ==========================================
    // CASO A: VENTA BODEGA (id_cliente === 234)
    // ==========================================
    if (Number(pedidoInfo.id_cliente) === ID_VENTA_BODEGA) {

      const folioVB = `VB-${id}`

      // A1. Crear entrega directa (id_chofer e id_unidad en NULL)
      const [entregaResult] = await conn.query(`
        INSERT INTO entregas (
          id_pedido,
          id_chofer,
          id_unidad,
          fecha_salida,
          comentario,
          folio,
          estado,
          fecha_entrega
        )
        VALUES (?, NULL, NULL, NOW(), ?, ?, 'entregado', NOW())
      `, [id, comentario || 'Venta directa en bodega', folioVB])

      const id_entrega = entregaResult.insertId

      // A2. Copiar detalles a entrega_detalle especificando cantidad_final
      for (const item of productos) {
        const cantEntregada = Number(item.cantidad_entregada)

        await conn.query(`
          INSERT INTO entrega_detalle (
            id_entrega,
            id_producto,
            cantidad_pedida,
            cantidad_entregada,
            cantidad_final
          )
          VALUES (?, ?, ?, ?, ?)
        `, [
          id_entrega,
          item.id_producto,
          item.cantidad_planeada || cantEntregada,
          cantEntregada,
          cantEntregada
        ])
      }

      // A3. Marcar el pedido como pagado y saldar el total
      await conn.query(`
        UPDATE pedidos
        SET 
          estado = 'pagado',
          total_pagado = total,
          fecha_entrega = CURRENT_DATE()
        WHERE id_pedido = ?
      `, [id])

      await conn.commit()

      return res.json({
        success: true,
        id_entrega,
        message: 'Venta en bodega procesada y liquidada correctamente'
      })
    }

    // ==========================================
    // CASO C: PEDIDO YA PAGADO (pedido_ya_pagado === 1)
    // ==========================================
    if (Number(pedidoInfo.pedido_ya_pagado) === 1) {
      const [programacion] = await conn.query(`
        SELECT 
          id_programacion,
          id_chofer,
          id_unidad
        FROM programaciones_pedido
        WHERE id_pedido = ?
        AND activo = 1
        LIMIT 1 
      `, [id])

      let idChoferFinal = id_chofer || null
      let idUnidadFinal = id_unidad || null

      if (programacion.length) {
        idChoferFinal = id_chofer || programacion[0].id_chofer || null
        idUnidadFinal = id_unidad || programacion[0].id_unidad || null
      }

      if (!idChoferFinal || !idUnidadFinal) {
        throw new Error('Debe seleccionar chofer y unidad')
      }

      if (otro_chofer) {
        if (!nombre_chofer || !apellido_paterno || !apellido_materno) {
          throw new Error('Datos de chofer incompletos')
        }
        const [nuevoChofer] = await conn.query(`
          INSERT INTO choferes (nombre, apellido1, apellido2, activo)
          VALUES (?, ?, ?, 1)
        `, [
          nombre_chofer,
          apellido_paterno,
          apellido_materno
        ])
        idChoferFinal = nuevoChofer.insertId
      }

      const [entregasExistentes] = await conn.query(`
        SELECT id_entrega, folio
        FROM entregas
        WHERE id_pedido = ?
        ORDER BY id_entrega DESC
        LIMIT 1
      `, [id])

      if (!entregasExistentes.length) {
        throw new Error('No se encontró el registro previo en entregas para el pedido ya pagado')
      }

      const id_entrega = entregasExistentes[0].id_entrega

      await conn.query(`
        UPDATE entregas
        SET
          id_chofer = ?,
          id_unidad = ?,
          fecha_salida = NOW(),
          comentario = ?,
          estado = 'en_ruta'
        WHERE id_entrega = ?
      `, [idChoferFinal, idUnidadFinal, comentario || null, id_entrega])

      for (const item of productos) {
        if (
          Number(item.cantidad_entregada) !== Number(item.cantidad_planeada) &&
          !comentario
        ) {
          throw new Error('Comentario obligatorio por diferencia de cantidades')
        }

        await conn.query(`
          INSERT INTO entrega_detalle (
            id_entrega,
            id_producto,
            cantidad_pedida,
            cantidad_entregada,
            cantidad_final
          )
          VALUES (?, ?, ?, ?, NULL)
        `, [
          id_entrega,
          item.id_producto,
          item.cantidad_planeada,
          item.cantidad_entregada
        ])
      }

      await conn.query(`
        UPDATE pedidos
        SET id_chofer = ?
        WHERE id_pedido = ?
      `, [idChoferFinal, id])

      await conn.commit()

      return res.json({
        success: true,
        id_entrega
      })
    }

    // ==========================================
    // CASO B: FLUJO NORMAL (Clientes Estándar)
    // ==========================================
    const [programacion] = await conn.query(`
      SELECT 
        id_programacion,
        id_chofer,
        id_unidad
      FROM programaciones_pedido
      WHERE id_pedido = ?
      AND activo = 1
      LIMIT 1 
    `, [id])
    
    let idChoferFinal = id_chofer || null
    let idUnidadFinal = id_unidad || null

    if (programacion.length) {
      idChoferFinal = id_chofer || programacion[0].id_chofer || null
      idUnidadFinal = id_unidad || programacion[0].id_unidad || null
    }

    if (!idChoferFinal || !idUnidadFinal) {
      throw new Error('Debe seleccionar chofer y unidad')
    }
    
    if (otro_chofer) {
      if (!nombre_chofer || !apellido_paterno || !apellido_materno) {
        throw new Error('Datos de chofer incompletos')
      }
      const [nuevoChofer] = await conn.query(`
        INSERT INTO choferes (nombre, apellido1, apellido2, activo)
        VALUES (?, ?, ?, 1)
      `, [
        nombre_chofer,
        apellido_paterno,
        apellido_materno
      ])
      idChoferFinal = nuevoChofer.insertId
    }

    // Crear registro de entrega en ruta
    const [entregaResult] = await conn.query(`
      INSERT INTO entregas (
        id_pedido,
        id_chofer,
        id_unidad,
        fecha_salida,
        comentario,
        estado
      )
      VALUES (?, ?, ?, NOW(), ?, 'en_ruta')
    `, [id, idChoferFinal, idUnidadFinal, comentario || null])

    const id_entrega = entregaResult.insertId

    for (const item of productos) {
      if (
        Number(item.cantidad_entregada) !== Number(item.cantidad_planeada) &&
        !comentario
      ) {
        throw new Error('Comentario obligatorio por diferencia de cantidades')
      }

      await conn.query(`
        INSERT INTO entrega_detalle (
          id_entrega,
          id_producto,
          cantidad_pedida,
          cantidad_entregada,
          cantidad_final
        )
        VALUES (?, ?, ?, ?, ?)
      `, [
        id_entrega,
        item.id_producto,
        item.cantidad_planeada,
        item.cantidad_entregada,
        item.cantidad_entregada
      ])
    }

    // Cambiar estado a 'en_ruta'
    await conn.query(`
      UPDATE pedidos
      SET 
        id_chofer = ?,
        estado = 'en_ruta'
      WHERE id_pedido = ?
    `, [idChoferFinal, id])

    await conn.commit()

    res.json({
      success: true,
      id_entrega
    })

  } catch (err) {
    await conn.rollback()
    res.status(500).json({ error: err.message })
  } finally {
    conn.release()
  }
})


// ENTREGAR PEDIDO (MEJORADO)
// =============================
app.put('/pedidos/:id/entregar', async (req, res) => {
  try {
    const { id } = req.params

    const [result] = await db.query(`
      UPDATE pedidos
      SET estado = 'entregado',
          fecha_entrega = CURRENT_DATE()
      WHERE id_pedido = ?
      AND estado IN ('pendiente','en_ruta')
    `,[id])

    if (!result.affectedRows) {
      return res.status(400).json({ error: 'Ya procesado' })
    }

    const [rows] = await db.query(
      'SELECT * FROM pedidos WHERE id_pedido = ?',
      [id]
    )

    res.json(rows[0])

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// =============================
// DETALLE DE PEDIDO
// =============================
app.get('/pedidos/:id/detalle', async (req, res) => {
  try {
    const { id } = req.params

    const [rows] = await db.query(`
SELECT
  pd.id_producto,
  p.nombre,
  pd.precio_unitario AS precio,

  pd.cantidad AS cantidad_pedida,

  COALESCE(prd.cantidad_planeada, pd.cantidad) AS cantidad_planeada,

  ed.cantidad_entregada,

  COALESCE(e.id_chofer, pp.id_chofer) AS id_chofer,
  COALESCE(e.id_unidad, pp.id_unidad) AS id_unidad,

  c.municipio,

  CONCAT(ch.nombre,' ',ch.apellido1,' ',ch.apellido2) AS chofer,

  u.nombre AS unidad

FROM pedido_detalle pd

INNER JOIN productos p
  ON p.id_producto = pd.id_producto

INNER JOIN pedidos pe
  ON pe.id_pedido = pd.id_pedido

INNER JOIN clientes c
  ON c.id_cliente = pe.id_cliente

LEFT JOIN programaciones_pedido pp
  ON pp.id_pedido = pd.id_pedido
  AND pp.activo = 1

LEFT JOIN programacion_detalle prd
  ON prd.id_programacion = pp.id_programacion
  AND prd.id_producto = pd.id_producto

LEFT JOIN entregas e
  ON e.id_pedido = pd.id_pedido
  AND e.estado IN ('en_ruta','entregado')

LEFT JOIN entrega_detalle ed
  ON ed.id_entrega = e.id_entrega
  AND ed.id_producto = pd.id_producto

LEFT JOIN choferes ch
  ON ch.id_chofer = COALESCE(e.id_chofer, pp.id_chofer)

LEFT JOIN unidades u
  ON u.id_unidad = COALESCE(e.id_unidad, pp.id_unidad)

WHERE pd.id_pedido = ?
    `, [id])

    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// =============================
// CANCELAR PEDIDO
// =============================
app.put('/pedidos/:id/cancelar', async (req, res) => {
  try {
    const { id } = req.params
    const { comentario } = req.body

    if (!comentario || !comentario.trim()) {
      return res.status(400).json({ error: 'Comentario obligatorio' })
    }

    const [result] = await db.query(`
      UPDATE pedidos
      SET 
        estado = 'cancelado',
        fecha_cancelacion = NOW(),
        observaciones_cancelacion = ?
      WHERE id_pedido = ?
      AND estado = 'pendiente'
    `, [comentario, id])

    if (!result.affectedRows) {
      return res.status(400).json({ error: 'Ya procesado' })
    }

    const [rows] = await db.query(
      'SELECT * FROM pedidos WHERE id_pedido = ?',
      [id]
    )

    res.json(rows[0])

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.post('/pedidos/modificar', async (req, res) => {
  const conn = await db.getConnection()

  try {
    const {
      id_pedido,
      password,
      motivo,
      usuario,
      productos
    } = req.body

    if (!id_pedido) {
      throw new Error('id_pedido requerido')
    }

    if (password !== 'Modific00.1') {
      throw new Error('Contraseña incorrecta')
    }

    if (!motivo || motivo.trim() === '') {
      throw new Error('Motivo obligatorio')
    }

    if (!Array.isArray(productos) || productos.length === 0) {
      throw new Error('Productos inválidos')
    }

    await conn.beginTransaction()

    // Validar pedido y estado
    const [[pedido]] = await conn.query(`
      SELECT id_pedido, estado
      FROM pedidos
      WHERE id_pedido = ?
    `, [id_pedido])

    if (!pedido) {
      throw new Error('Pedido no existe')
    }

    if (
      pedido.estado !== 'pendiente' &&
      pedido.estado !== 'programado'
    ) {
      throw new Error(
        'Solo pueden modificarse pedidos en estado pendiente o programado'
      )
    }

    for (const item of productos) {

      const [detalleActual] = await conn.query(`
        SELECT
          id_detalle,
          cantidad,
          precio_unitario
        FROM pedido_detalle
        WHERE id_pedido = ?
        AND id_producto = ?
      `, [
        id_pedido,
        item.id_producto
      ])

      // PRODUCTO NUEVO
      if (detalleActual.length === 0) {

        if (item.cantidad <= 0) {
          continue
        }

        await conn.query(`
          INSERT INTO pedido_detalle (
            id_pedido,
            id_producto,
            cantidad,
            precio_unitario
          )
          VALUES (?, ?, ?, ?)
        `, [
          id_pedido,
          item.id_producto,
          item.cantidad,
          item.precio_unitario
        ])

        await conn.query(`
          INSERT INTO pedido_modificaciones (
            id_pedido,
            id_producto,
            cantidad_anterior,
            cantidad_nueva,
            precio_anterior,
            precio_nuevo,
            accion,
            motivo,
            usuario
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          id_pedido,
          item.id_producto,
          0,
          item.cantidad,
          0,
          item.precio_unitario,
          'agregado',
          motivo,
          usuario || null
        ])

        continue
      }

      const anterior = detalleActual[0]

      let accion = null

      if (item.cantidad === 0) {
        accion = 'eliminado'
      } else if (item.cantidad > anterior.cantidad) {
        accion = 'incrementado'
      } else if (item.cantidad < anterior.cantidad) {
        accion = 'disminuido'
      }

      if (
        Number(item.precio_unitario) !==
        Number(anterior.precio_unitario)
      ) {
        accion = 'precio_modificado'
      }

      // Eliminar producto
      if (item.cantidad === 0) {

        await conn.query(`
          DELETE FROM pedido_detalle
          WHERE id_pedido = ?
          AND id_producto = ?
        `, [
          id_pedido,
          item.id_producto
        ])

      } else {

        await conn.query(`
          UPDATE pedido_detalle
          SET
            cantidad = ?,
            precio_unitario = ?
          WHERE id_pedido = ?
          AND id_producto = ?
        `, [
          item.cantidad,
          item.precio_unitario,
          id_pedido,
          item.id_producto
        ])
      }

      if (accion) {
        await conn.query(`
          INSERT INTO pedido_modificaciones (
            id_pedido,
            id_producto,
            cantidad_anterior,
            cantidad_nueva,
            precio_anterior,
            precio_nuevo,
            accion,
            motivo,
            usuario
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          id_pedido,
          item.id_producto,
          anterior.cantidad,
          item.cantidad,
          anterior.precio_unitario,
          item.precio_unitario,
          accion,
          motivo,
          usuario || null
        ])
      }
    }

    // Recalcular total
    await conn.query(`
      UPDATE pedidos p
      SET total = (
        SELECT COALESCE(
          SUM(cantidad * precio_unitario),
          0
        )
        FROM pedido_detalle pd
        WHERE pd.id_pedido = p.id_pedido
      )
      WHERE p.id_pedido = ?
    `, [id_pedido])

    await conn.commit()

    res.json({
      success: true,
      message: 'Pedido modificado correctamente'
    })

  } catch (err) {

    await conn.rollback()

    res.status(500).json({
      success: false,
      error: err.message
    })

  } finally {

    conn.release()

  }
})


// 1. OBTENER DETALLE DE LA NOTA (Incluye id_entrega e id_producto)
app.get('/pedidos/:id/detalle-nota', async (req, res) => {
  const { id } = req.params;
  try {
    const [filas] = await db.query(
      `SELECT 
          p.id_pedido,
          e.id_entrega,     
          ed.id_producto, 
          e.folio AS folio_entrega,
          c.nombre AS cliente,
          e.fecha_salida,
          e.fecha_entrega,
          pr.nombre AS producto,
          ed.cantidad_final,
          pd.precio_unitario,
          (ed.cantidad_final * pd.precio_unitario) AS subtotal_actualizado,
          SUM(ed.cantidad_final * pd.precio_unitario) OVER(PARTITION BY e.id_entrega) AS total_nota_actualizado
       FROM entregas e
       JOIN entrega_detalle ed ON e.id_entrega = ed.id_entrega
       JOIN pedidos p ON e.id_pedido = p.id_pedido
       JOIN pedido_detalle pd ON p.id_pedido = pd.id_pedido AND ed.id_producto = pd.id_producto
       JOIN productos pr ON ed.id_producto = pr.id_producto
       LEFT JOIN clientes c ON p.id_cliente = c.id_cliente
       WHERE p.id_pedido = ?`,
      [id]
    );

    res.json(filas);
  } catch (error) {
    console.error("Error al obtener detalle de nota:", error);
    res.status(500).json({ error: "Error interno del servidor al consultar la nota" });
  }
});


// 2. ACTUALIZAR CANTIDAD Y PRECIO
app.put('/cuentas-por-cobrar/actualizar-renglon', async (req, res) => {
  const { id_pedido, id_entrega, id_producto, cantidad_final, precio_unitario } = req.body;

  if (!id_entrega || !id_producto || !id_pedido) {
    return res.status(400).json({ error: "Faltan parámetros obligatorios (id_pedido, id_entrega o id_producto)." });
  }

  try {
    // Actualiza la columna 'cantidad_final' en entrega_detalle
    await db.query(
      `UPDATE entrega_detalle 
       SET cantidad_final = ? 
       WHERE id_entrega = ? AND id_producto = ?`,
      [cantidad_final, id_entrega, id_producto]
    );

    // Actualiza la columna 'precio_unitario' en pedido_detalle
    await db.query(
      `UPDATE pedido_detalle 
       SET precio_unitario = ? 
       WHERE id_pedido = ? AND id_producto = ?`,
      [precio_unitario, id_pedido, id_producto]
    );

    res.json({ message: "Renglón actualizado correctamente" });
  } catch (error) {
    console.error("Error al actualizar renglón:", error);
    res.status(500).json({ error: error.message });
  }
});


// 3. AGREGAR NUEVO PRODUCTO AL PEDIDO Y ENTREGA (Sin duplicados)
app.post('/cuentas-por-cobrar/agregar-producto', async (req, res) => {
  const { id_pedido, id_entrega, id_producto, cantidad_final, precio_unitario } = req.body;

  if (!id_pedido || !id_entrega || !id_producto || cantidad_final === undefined || precio_unitario === undefined) {
    return res.status(400).json({ error: "Faltan parámetros obligatorios." });
  }

  try {
    // 1. Validar si el producto ya existe en el pedido/entrega
    const [existente] = await db.query(
      `SELECT id_producto FROM entrega_detalle WHERE id_entrega = ? AND id_producto = ?`,
      [id_entrega, id_producto]
    );

    if (existente.length > 0) {
      return res.status(400).json({ 
        error: "El producto ya existe en esta nota. Usa la opción de modificar cantidad/precio en la tabla." 
      });
    }

    // 2. Insertar en entrega_detalle
    await db.query(
      `INSERT INTO entrega_detalle (id_entrega, id_producto, cantidad_pedida, cantidad_entregada, cantidad_final)
       VALUES (?, ?, 0, 0, ?)`,
      [id_entrega, id_producto, cantidad_final]
    );

    // 3. Insertar en pedido_detalle
    await db.query(
      `INSERT INTO pedido_detalle (id_pedido, id_producto, cantidad, precio_unitario)
       VALUES (?, ?, ?, ?)`,
      [id_pedido, id_producto, cantidad_final, precio_unitario]
    );

    res.json({ message: "Producto agregado correctamente al pedido y entrega." });
  } catch (error) {
    console.error("Error al agregar producto:", error);
    res.status(500).json({ error: error.message });
  }
});


// ==========================================================
// 1. OBTENER NOTAS CON DISCREPANCIAS (Con cotejamientos seguros)
// ==========================================================
app.get('/api/notas-discrepancias', async (req, res) => {
    try {
        const query = `
            SELECT 
                e.id_pedido,
                e.folio,
                e.fecha_salida,
                c.nombre_tienda AS tienda_cliente,
                p.nombre AS producto,
                ed.cantidad_entregada,
                ed.cantidad_final,
                (ed.cantidad_entregada - ed.cantidad_final) AS diferencia
            FROM entrega_detalle ed
            INNER JOIN entregas e ON ed.id_entrega = e.id_entrega
            INNER JOIN pedidos ped ON e.id_pedido = ped.id_pedido
            INNER JOIN productos p ON ed.id_producto = p.id_producto
            LEFT JOIN clientes c ON ped.id_cliente = c.id_cliente
            WHERE ed.cantidad_final IS NOT NULL 
              AND ed.cantidad_entregada <> ed.cantidad_final
              AND e.fecha_salida >= '2026-06-01 00:00:00'
              -- 🟢 Filtro 1: Excluir si ya está en rotos_devueltos (Con cotejamiento seguro)
              AND NOT EXISTS (
                  SELECT 1 FROM rotos_devueltos rd 
                  WHERE TRIM(rd.folio) COLLATE utf8mb4_unicode_ci = TRIM(e.folio) COLLATE utf8mb4_unicode_ci
                    AND TRIM(LOWER(rd.producto)) COLLATE utf8mb4_unicode_ci = TRIM(LOWER(p.nombre)) COLLATE utf8mb4_unicode_ci
              )
              -- 🟢 Filtro 2: Excluir si ya está en justificados_devueltos (Con cotejamiento seguro)
              AND NOT EXISTS (
                  SELECT 1 FROM justificados_devueltos jd 
                  WHERE TRIM(jd.folio) COLLATE utf8mb4_unicode_ci = TRIM(e.folio) COLLATE utf8mb4_unicode_ci
                    AND TRIM(LOWER(jd.producto)) COLLATE utf8mb4_unicode_ci = TRIM(LOWER(p.nombre)) COLLATE utf8mb4_unicode_ci
              )
            LIMIT 0, 50000;
        `;
      
        const [rows] = await db.query(query);
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error("Error al obtener notas con discrepancias:", error);
        res.status(500).json({ success: false, error: "Error interno del servidor" });
    }
});


// ==========================================================
// 2. PROCESAR RESOLUCIÓN (ROTO o JUSTIFICADO con guardado e inserción)
// ==========================================================
app.post('/api/notas-discrepancias/resolver', async (req, res) => {
    const { 
        folio, 
        tienda_cliente, 
        fecha_salida, 
        producto, 
        cantidad_entregada, 
        cantidad_final, 
        tipo_resolucion, // 'ROTO' o 'JUSTIFICADO'
        password_admin   // 'ingemt2404_' requerido obligatoriamente si hay excesos
    } = req.body;

    const diferencia = cantidad_entregada - cantidad_final;
    const esExceso = cantidad_final > cantidad_entregada;

    // REGLA DE BLOQUEO Y LLAVE MAESTRA PARA EXCESOS
    if (esExceso) {
        if (password_admin !== 'ingemt2404_') {
            return res.status(403).json({ 
                success: false, 
                error: "⚠️ Estos productos exceden la cantidad entregada. Debe corregirse desde la base de datos consulte con el programador" 
            });
        }
    }

    try {
        // 🔒 CANDADO 1: Verificar si ya existe en rotos_devueltos
        const [existenteRoto] = await db.query(
            `SELECT id FROM rotos_devueltos WHERE folio = ? AND producto = ?`, 
            [folio, producto]
        );

        // 🔒 CANDADO 2: Verificar si ya existe en justificados_devueltos
        const [existenteJustificado] = await db.query(
            `SELECT id FROM justificados_devueltos WHERE folio = ? AND producto = ?`, 
            [folio, producto]
        );

        if (existenteRoto.length > 0 || existenteJustificado.length > 0) {
            return res.status(400).json({ 
                success: false, 
                error: "⚠️ Este folio y producto ya fueron registrados y resueltos previamente." 
            });
        }

        // Limpieza de fecha para formato MySQL estricto
        const fechaLimpia = fecha_salida 
            ? new Date(fecha_salida).toISOString().slice(0, 19).replace('T', ' ') 
            : null;
        
        const cantidadAfectada = esExceso ? (cantidad_final - cantidad_entregada) : diferencia;

        if (tipo_resolucion === 'ROTO') {
            const insertQuery = `
                INSERT INTO rotos_devueltos (folio, tienda_cliente, fecha_salida, producto, cantidad_rota, motivo) 
                VALUES (?, ?, ?, ?, ?, ?)
            `;
            
            await db.query(insertQuery, [
                folio, 
                tienda_cliente || 'SIN TIENDA REGISTRADA', 
                fechaLimpia, 
                producto, 
                Math.abs(cantidadAfectada), 
                esExceso ? 'Excedente autorizado por llave maestra' : 'Bultos rotos o faltantes en ruta'
            ]);

            return res.json({ success: true, message: "Registrado en rotos/devoluciones exitosamente." });
        } 
        
        else if (tipo_resolucion === 'JUSTIFICADO') {
            const insertQuery = `
                INSERT INTO justificados_devueltos (folio, tienda_cliente, fecha_salida, producto, cantidad_rota, motivo) 
                VALUES (?, ?, ?, ?, ?, ?)
            `;
            
            await db.query(insertQuery, [
                folio, 
                tienda_cliente || 'SIN TIENDA REGISTRADA', 
                fechaLimpia, 
                producto, 
                Math.abs(cantidadAfectada), 
                esExceso ? 'Excedente justificado por administración' : 'Discrepancia justificada y archivada'
            ]);

            return res.json({ success: true, message: "Discrepancia justificada y guardada en auditoría correctamente." });
        } 
        
        else {
            return res.status(400).json({ success: false, error: "Tipo de resolución no válido." });
        }

    } catch (error) {
        console.error("Error al procesar la resolución de discrepancia:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});


// 📊 RESUMEN Y DETALLE DE ROTOS
app.get('/api/rotos-devueltos/historial', async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT 
                id, 
                folio, 
                tienda_cliente, 
                fecha_salida, 
                producto, 
                cantidad_rota, 
                motivo, 
                fecha_registro, 
                estatus,         
                fecha_confirmacion
            FROM rotos_devueltos 
            ORDER BY fecha_registro DESC
        `);
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});


app.get('/api/rotos-devueltos/resumen-producto', async (req, res) => {
    try {
        const [rows] = await db.query(`SELECT producto, SUM(cantidad_rota) AS total_acumulado, COUNT(DISTINCT folio) AS total_folios FROM rotos_devueltos GROUP BY producto ORDER BY total_acumulado DESC`);
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});


// Marcar bulto roto como confirmado con fecha y hora automática del sistema
app.put('/api/rotos-devueltos/confirmar/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const updateQuery = `
            UPDATE rotos_devueltos 
            SET estatus = 'CONFIRMADO', 
                fecha_confirmacion = NOW() 
            WHERE id = ?
        `;
        
        const [result] = await db.query(updateQuery, [id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, error: "Registro no encontrado." });
        }

        res.json({ 
            success: true, 
            message: "Incidencia confirmada correctamente.",
            fecha_confirmacion: new Date() // Devolvemos la fecha actual para reflejarla en pantalla de inmediato
        });
    } catch (error) {
        console.error("Error al confirmar el bulto roto:", error);
        res.status(500).json({ success: false, error: "Error interno del servidor" });
    }
});



// 📊 RESUMEN Y DETALLE DE JUSTIFICADOS
app.get('/api/justificados-devueltos/historial', async (req, res) => {
    try {
        const [rows] = await db.query(`SELECT id, folio, tienda_cliente, fecha_salida, producto, cantidad_rota, motivo, fecha_registro FROM justificados_devueltos ORDER BY fecha_registro DESC`);
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/justificados-devueltos/resumen-producto', async (req, res) => {
    try {
        const [rows] = await db.query(`SELECT producto, SUM(cantidad_rota) AS total_acumulado, COUNT(DISTINCT folio) AS total_folios FROM justificados_devueltos GROUP BY producto ORDER BY total_acumulado DESC`);
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});


app.get('/pedidos/folios-control', async (req, res) => {
  try {
    // 1. Obtener entregas (normales) + pedidos rezagados con folios numéricos limpios (>= 6687)
    const [registrados] = await db.query(`
      SELECT 
        CAST(e.folio AS CHAR) COLLATE utf8mb4_unicode_ci AS folio,
        CAST(REGEXP_REPLACE(e.folio, '[^0-9]', '') AS UNSIGNED) AS num_folio,
        p.id_pedido,
        NULL AS id_rezagado,
        p.total,
        e.fecha_salida,
        CAST(p.estado AS CHAR) COLLATE utf8mb4_unicode_ci AS estado,
        CAST(CONCAT(IFNULL(c.nombre, ''), ' ', IFNULL(c.apellido1, '')) AS CHAR) COLLATE utf8mb4_unicode_ci AS cliente,
        CAST(c.nombre_tienda AS CHAR) COLLATE utf8mb4_unicode_ci AS nombre_tienda,
        'normal' COLLATE utf8mb4_unicode_ci AS tipo_pedido
      FROM entregas e
      INNER JOIN pedidos p ON e.id_pedido = p.id_pedido
      LEFT JOIN clientes c ON p.id_cliente = c.id_cliente
      WHERE e.folio IS NOT NULL 
        AND e.folio != ''
        AND e.folio REGEXP '[0-9]'
        AND CAST(REGEXP_REPLACE(e.folio, '[^0-9]', '') AS UNSIGNED) >= 6687

      UNION ALL

      SELECT 
        CAST(r.folio AS CHAR) COLLATE utf8mb4_unicode_ci AS folio,
        CAST(REGEXP_REPLACE(r.folio, '[^0-9]', '') AS UNSIGNED) AS num_folio,
        NULL AS id_pedido,
        r.id_rezagado,
        r.total,
        r.fecha_rezagada AS fecha_salida,
        CAST(r.estado AS CHAR) COLLATE utf8mb4_unicode_ci AS estado,
        CAST(CONCAT(IFNULL(c.nombre, ''), ' ', IFNULL(c.apellido1, '')) AS CHAR) COLLATE utf8mb4_unicode_ci AS cliente,
        CAST(c.nombre_tienda AS CHAR) COLLATE utf8mb4_unicode_ci AS nombre_tienda,
        'rezagado' COLLATE utf8mb4_unicode_ci AS tipo_pedido
      FROM pedidos_rezagados r
      LEFT JOIN clientes c ON c.id_cliente = r.id_cliente
      WHERE r.folio IS NOT NULL 
        AND r.folio != ''
        AND r.folio REGEXP '[0-9]'
        AND CAST(REGEXP_REPLACE(r.folio, '[^0-9]', '') AS UNSIGNED) >= 6687

      ORDER BY num_folio ASC
    `);

    // 2. Extraer min y max numérico descartando ceros y forzando el inicio en 6687
    const [rangos] = await db.query(`
      SELECT 
        MIN(num_folio) AS min_folio,
        MAX(num_folio) AS max_folio
      FROM (
        SELECT CAST(REGEXP_REPLACE(folio, '[^0-9]', '') AS UNSIGNED) AS num_folio
        FROM entregas
        WHERE folio IS NOT NULL AND folio != '' AND folio REGEXP '[0-9]'
        
        UNION ALL
        
        SELECT CAST(REGEXP_REPLACE(folio, '[^0-9]', '') AS UNSIGNED) AS num_folio
        FROM pedidos_rezagados
        WHERE folio IS NOT NULL AND folio != '' AND folio REGEXP '[0-9]'
      ) AS folios_totales
      WHERE num_folio >= 6687
    `);

    res.json({
      min_folio: rangos[0]?.min_folio || 6687,
      max_folio: rangos[0]?.max_folio || 6687,
      registrados
    });
  } catch (error) {
    console.error("❌ ERROR EN /pedidos/folios-control:", error);
    res.status(500).json({ error: error.message });
  }
});


// 1. Obtener materias primas agrupadas o completas para los selectores del frontend
app.get('/api/materias-primas', async (req, res) => {
    try {
        const [rows] = await db.query(`SELECT * FROM materias_primas WHERE activo = 1 ORDER BY categoria, nombre`);
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});



app.post('/api/prestamos/proveedores', async (req, res) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        const {
            prestamista,          // Nombre del proveedor (ej. 'SAN RAFAEL', 'ADOCRETOS', etc.)
            numero_nota,
            clasificacion_pasivo, // 'CIRCULANTE' o 'FIJO'
            fecha_recepcion,      // Fecha en que entregaron la materia prima (¡Ahora sí la guardamos!)
            fecha_limite_pago,    // Fecha límite de pago
            dias_credito,
            productos             // Array con los productos seleccionados y sus cantidades
        } = req.body;

        if (!productos || productos.length === 0) {
            return res.status(400).json({ success: false, error: 'Debe agregar al menos un material a la nota.' });
        }

        // Calcular el monto total sumando los subtotales enviados desde el frontend
        let montoTotal = 0;
        productos.forEach(p => {
            montoTotal += Number(p.subtotal) || 0;
        });

        // Insertar en la tabla principal de prestamos (incluyendo fecha_recepcion)
        const insertPrestamoQuery = `
            INSERT INTO prestamos (
                prestamista, 
                tipo_deuda, 
                numero_nota, 
                fecha_recepcion,
                clasificacion_pasivo, 
                monto_original, 
                monto_total_pagar, 
                saldo_pendiente, 
                plazos_meses, 
                frecuencia, 
                monto_cuota_sugerida, 
                fecha_primer_pago, 
                color_identificador, 
                cuenta_destino, 
                estatus
            ) VALUES (?, 'PROVEEDORES', ?, ?, ?, ?, ?, ?, 1, 'MENSUAL', ?, ?, '#28a745', 'TRANSFERENCIA', 'ACTIVO')
        `;

        const [resultPrestamo] = await connection.query(insertPrestamoQuery, [
            prestamista,
            numero_nota || null,
            fecha_recepcion || null, // <--- Guardando la fecha de recepción en la BD
            clasificacion_pasivo || 'CIRCULANTE',
            montoTotal,
            montoTotal,
            montoTotal, // Saldo pendiente inicia igual al total
            montoTotal,
            fecha_limite_pago,
        ]);

        const idPrestamo = resultPrestamo.insertId;

        // Insertar cada producto en la tabla de detalle (prestamos_proveedor_detalle)
        for (const item of productos) {
            const cantidad = Number(item.cantidad) || 0;
            const precioUnitario = Number(item.precio_unitario) || 0;
            const unidadMedida = item.unidad_medida; // 'TONELADA', 'KILO', 'BULTO', 'PIEZA', '1/2 TON', etc.
            
            // Regla de conversión flexible a toneladas equivalentes
            let toneladasEquivalentes = 0;
            if (unidadMedida === 'BULTOS' || unidadMedida === 'BULTO') {
                toneladasEquivalentes = cantidad / 40;
            } else if (unidadMedida === 'TONELADAS' || unidadMedida === 'TONELADA') {
                toneladasEquivalentes = cantidad;
            } else if (unidadMedida === '1/2 TON' || unidadMedida === 'MEDIA_TONELADA') {
                toneladasEquivalentes = cantidad * 0.5;
            } else {
                toneladasEquivalentes = 0;
            }

            const subtotal = cantidad * precioUnitario;

            const insertDetalleQuery = `
                INSERT INTO prestamos_proveedor_detalle (
                    id_prestamo, 
                    nombre_material, 
                    unidad_medida, 
                    cantidad, 
                    toneladas_equivalentes, 
                    precio_unitario, 
                    subtotal
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
            `;

            await connection.query(insertDetalleQuery, [
                idPrestamo,
                item.nombre_material,
                unidadMedida,
                cantidad,
                toneladasEquivalentes,
                precioUnitario,
                subtotal
            ]);
        }

        await connection.commit();
        connection.release();

        res.json({ success: true, message: 'Préstamo de proveedor registrado correctamente.', id_prestamo: idPrestamo });

    } catch (error) {
        await connection.rollback();
        if (connection) connection.release();
        console.error('Error al registrar préstamo de proveedor:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});


app.post('/api/prestamos/diversos', async (req, res) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        const {
            prestamista,
            monto_original,
            monto_cuota_sugerida, // <-- 1. Recibir la cuota sugerida desde el frontend
            plazos_meses,
            frecuencia = 'MENSUAL',
            fecha_creacion,      
            fecha_primer_pago,
            color_identificador = '#ffc107'
        } = req.body;

        const montoOriginalNum = Number(monto_original) || 0;
        const cuotaSugeridaNum = Number(monto_cuota_sugerida) || 0; // <-- 2. Convertir a numérico
        const plazosNum = Number(plazos_meses) || 0;
        const clasificacion_pasivo = plazosNum <= 12 ? 'CIRCULANTE' : 'FIJO';

        const query = `
            INSERT INTO prestamos (
                prestamista, 
                tipo_deuda, 
                clasificacion_pasivo, 
                monto_original, 
                monto_total_pagar, 
                saldo_pendiente, 
                plazos_meses, 
                frecuencia, 
                monto_cuota_sugerida, 
                fecha_creacion,      
                fecha_primer_pago, 
                color_identificador, 
                estatus
            ) VALUES (?, 'DIVERSOS', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVO')
        `;

        const [result] = await connection.query(query, [
            prestamista.trim().toUpperCase(),
            clasificacion_pasivo,
            montoOriginalNum,
            montoOriginalNum,
            montoOriginalNum,
            plazosNum,
            frecuencia,
            cuotaSugeridaNum,       // <-- 3. Guardar el valor real en la BD
            fecha_creacion || null, 
            fecha_primer_pago,
            color_identificador
        ]);

        await connection.commit();
        connection.release();

        res.status(201).json({ success: true, id_prestamo: result.insertId });

    } catch (error) {
        await connection.rollback();
        if (connection) connection.release();
        res.status(500).json({ success: false, error: error.message });
    }
});


app.get('/cuentas-por-pagar/desglose-proveedores', async (req, res) => {
  try {
    const [rows] = await db.query(`
      WITH detalles_ordenados AS (
          SELECT
              d.id_detalle,
              d.id_prestamo,
              d.nombre_material,
              d.unidad_medida,
              d.cantidad,
              d.toneladas_equivalentes,
              d.precio_unitario,
              d.subtotal,
              ROW_NUMBER() OVER (
                  PARTITION BY d.id_prestamo
                  ORDER BY d.id_detalle ASC
              ) AS num_linea_detalle
          FROM prestamos_proveedor_detalle d
      ),
      abonos_ordenados AS (
          SELECT
              a.id_abono,
              a.id_prestamo,
              a.numero_periodo,
              a.monto_abonado,
              a.origen_pago,
              a.cuenta_bancaria_salida,
              a.responsable_pago,
              a.num_comprobante,
              a.fecha_abono,
              a.fecha_real_pago,
              ROW_NUMBER() OVER (
                  PARTITION BY a.id_prestamo
                  ORDER BY a.fecha_abono ASC, a.id_abono ASC
              ) AS num_linea_abono
          FROM prestamos_abonos a
      ),
      lineas_por_prestamo AS (
          SELECT
              COALESCE(det.id_prestamo, ab.id_prestamo) AS id_prestamo,
              COALESCE(det.num_linea_detalle, ab.num_linea_abono) AS num_linea,
              det.id_detalle,
              det.nombre_material,
              det.unidad_medida,
              det.cantidad,
              det.toneladas_equivalentes,
              det.precio_unitario,
              det.subtotal,
              ab.id_abono,
              ab.numero_periodo,
              ab.monto_abonado,
              ab.origen_pago,
              ab.cuenta_bancaria_salida,
              ab.num_comprobante,
              ab.fecha_abono
          FROM detalles_ordenados det
          LEFT JOIN abonos_ordenados ab
              ON ab.id_prestamo = det.id_prestamo
             AND ab.num_linea_abono = det.num_linea_detalle

          UNION ALL

          -- Si un préstamo tiene MÁS abonos que productos, aquí salen los abonos restantes
          -- alineados al mismo préstamo sin duplicar productos
          SELECT
              ab.id_prestamo,
              ab.num_linea_abono AS num_linea,
              NULL AS id_detalle,
              NULL AS nombre_material,
              NULL AS unidad_medida,
              NULL AS cantidad,
              NULL AS toneladas_equivalentes,
              NULL AS precio_unitario,
              NULL AS subtotal,
              ab.id_abono,
              ab.numero_periodo,
              ab.monto_abonado,
              ab.origen_pago,
              ab.cuenta_bancaria_salida,
              ab.num_comprobante,
              ab.fecha_abono
          FROM abonos_ordenados ab
          LEFT JOIN detalles_ordenados det
              ON det.id_prestamo = ab.id_prestamo
             AND det.num_linea_detalle = ab.num_linea_abono
          WHERE det.id_detalle IS NULL
      )
      SELECT
          p.id_prestamo,
          p.prestamista,
          p.numero_nota,
          p.fecha_recepcion,
          l.num_linea,
          l.cantidad,
          l.unidad_medida,
          CONCAT(
              TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM CAST(l.cantidad AS CHAR))),
              ' ',
              LOWER(l.unidad_medida)
          ) AS cantidad_con_unidad,
          l.nombre_material,
          l.precio_unitario AS costo_unitario,
          CONCAT(
              '$',
              FORMAT(l.precio_unitario, 2),
              ' / ',
              LOWER(l.unidad_medida)
          ) AS costo_por_unidad,
          l.subtotal AS subtotal_producto,
          p.monto_total_pagar AS total_prestamo,
          p.saldo_pendiente,
          p.estatus,
          l.monto_abonado,
          l.origen_pago,
          l.fecha_abono
      FROM prestamos p
      LEFT JOIN lineas_por_prestamo l
          ON l.id_prestamo = p.id_prestamo
      WHERE p.tipo_deuda = 'PROVEEDORES'
      ORDER BY
          p.fecha_recepcion DESC,
          p.id_prestamo DESC,
          l.num_linea ASC
    `)

    // Agrupación ordenada por préstamo para facilitar la renderización alineada en el frontend
    const mapaPrestamos = new Map()

    for (const row of rows) {
      if (!mapaPrestamos.has(row.id_prestamo)) {
        mapaPrestamos.set(row.id_prestamo, {
          id_prestamo: row.id_prestamo,
          prestamista: row.prestamista,
          numero_nota: row.numero_nota,
          fecha_recepcion: row.fecha_recepcion,
          total_prestamo: row.total_prestamo,
          saldo_pendiente: row.saldo_pendiente,
          estatus: row.estatus,
          lineas: []
        })
      }

      mapaPrestamos.get(row.id_prestamo).lineas.push({
        num_linea: row.num_linea,
        cantidad: row.cantidad,
        unidad_medida: row.unidad_medida,
        cantidad_con_unidad: row.cantidad_con_unidad,
        nombre_material: row.nombre_material,
        costo_unitario: row.costo_unitario,
        costo_por_unidad: row.costo_por_unidad,
        subtotal_producto: row.subtotal_producto,
        monto_abonado: row.monto_abonado,
        origen_pago: row.origen_pago,
        fecha_abono: row.fecha_abono
      })
    }

    res.json({
      total_registros: rows.length,
      prestamos: Array.from(mapaPrestamos.values()),
      filas: rows
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: err.message })
  }
})


// =============================
// CHOFERES
// =============================
app.get('/choferes', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM choferes WHERE activo = 1')
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// =============================
// UNIDADES
// =============================
app.get('/unidades', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM unidades WHERE activo = 1')
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET Montacargas activos
app.get('/montacargas', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id_montacargas, nombre FROM montacargas WHERE activo = 1');
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


app.get('/control-envios/:id_chofer', async (req, res) => {
  const conn = await db.getConnection()
  try {
    const { id_chofer } = req.params

    // 🔹 Obtener pedidos en ruta con info general (normales sin tocar + ya pagados guiados por entregas)
    const [pedidos] = await conn.query(`
      SELECT 
        p.id_pedido,
        p.tipo_pedido,
        p.dias_credito,
        p.pedido_ya_pagado,
        c.nombre AS cliente,
        c.nombre_tienda AS tienda,
        r.nombre AS ruta,
        e.fecha_salida,
        e.id_entrega,
        e.folio
      FROM pedidos p
      INNER JOIN clientes c ON p.id_cliente = c.id_cliente
      LEFT JOIN rutas r ON p.id_ruta = r.id_ruta
      INNER JOIN entregas e ON p.id_pedido = e.id_pedido
      WHERE (
        (COALESCE(p.pedido_ya_pagado, 0) <> 1 AND p.id_chofer = ? AND p.estado = 'en_ruta')
        OR
        (p.pedido_ya_pagado = 1 AND e.estado = 'en_ruta' AND (e.id_chofer = ? OR p.id_chofer = ?))
      )
    `, [id_chofer, id_chofer, id_chofer])

    // 🔹 Para cada pedido, traer productos
    for (const pedido of pedidos) {

      const [productos] = await conn.query(`
        SELECT 
        ed.id_producto,
        pr.nombre,
        ed.cantidad_pedida,
        ed.cantidad_entregada,
        ed.cantidad_final,
        ed.tipo,
        COALESCE(pd.precio_unitario, pr.precio) AS precio_unitario
        FROM entrega_detalle ed
        INNER JOIN productos pr 
          ON ed.id_producto = pr.id_producto
        INNER JOIN entregas e 
          ON ed.id_entrega = e.id_entrega
        LEFT JOIN pedido_detalle pd 
          ON pd.id_pedido = e.id_pedido 
          AND pd.id_producto = ed.id_producto
        WHERE ed.id_entrega = ?
      `, [pedido.id_entrega])

      pedido.productos = productos

      let totalPedido = 0
      let totalDescuento = 0

      for (const item of productos) {
        const precio = item.precio_unitario || 0
        const pedida = item.cantidad_pedida || 0
        const entregada = item.cantidad_entregada || 0

        // 🔹 Pedido original
        totalPedido += pedida * precio

        // 🔥 AGREGADOS SUMAN COMO VENTA EXTRA
        if (item.tipo === 'agregado') {
          totalPedido += entregada * precio
        }

        const diferencia = pedida - entregada

        // 🔥 NO descontar prestamos NI agregados
        if (
          diferencia > 0 &&
          item.tipo !== 'prestamo' &&
          item.tipo !== 'agregado'
        ) {
          totalDescuento += diferencia * precio
        }
      }

      pedido.total_pedido = totalPedido
      pedido.total_descuento = totalDescuento
      pedido.total_final = totalPedido - totalDescuento
    }

    res.json(pedidos)

  } catch (err) {
    console.error(err)
    res.status(500).json({ error: err.message })
  } finally {
    conn.release()
  }
})

app.post('/control-envios/finalizar', async (req, res) => {
  const conn = await db.getConnection()
  try {
    console.log('🚀 INICIO FINALIZAR')
    const { id_entrega, productos, folio } = req.body
    if (!id_entrega) throw new Error('id_entrega requerido')
    if (!folio) throw new Error('Folio obligatorio')
    if (!Array.isArray(productos) || productos.length === 0) {
      throw new Error('Productos inválidos')
    }
    console.log('📦 DATA:', { id_entrega, folio, productos: productos.length })
    await conn.beginTransaction()
    console.log('🟡 TX START')

    const [entregaCheck] = await conn.query(
      'SELECT estado FROM entregas WHERE id_entrega = ?',
      [id_entrega]
    )
    if (entregaCheck.length === 0) {
      throw new Error('Entrega no existe')
    }
    console.log('✅ CHECK ENTREGA')

    const [folioExiste] = await conn.query(
      'SELECT id_entrega FROM entregas WHERE folio = ? AND id_entrega != ?',
      [folio, id_entrega]
    )
    if (folioExiste.length > 0) {
      throw new Error('Folio ya existe')
    }
    console.log('✅ CHECK FOLIO')

    const [[pedidoInfo]] = await conn.query(`
      SELECT id_pedido
      FROM entregas
      WHERE id_entrega = ?
    `, [id_entrega])
    const id_pedido = pedidoInfo.id_pedido

    // 🔥 PROCESO DE PRODUCTOS
    for (const item of productos) {
      console.log('🔄 PRODUCTO', item.id_producto)
      if (item.tipo === 'agregado') {
        // 🔥 VALIDACIÓN EXTRA (no rompe nada)
        if (!item.cantidad_final || item.cantidad_final <= 0) {
          throw new Error('Cantidad inválida en producto agregado')
        }
        console.log('🆕 INSERT/UPDATE AGREGADO')
        const [existe] = await conn.query(`
          SELECT id_producto 
          FROM entrega_detalle
          WHERE id_entrega = ? 
          AND id_producto = ? 
          AND tipo = 'agregado'
        `, [id_entrega, item.id_producto])

        if (existe.length > 0) {
          // 🔁 YA EXISTE → SUMAR
          await conn.query(`
            UPDATE entrega_detalle
            SET cantidad_final = cantidad_final + ?
            WHERE id_entrega = ?
            AND id_producto = ?
            AND tipo = 'agregado'
          `, [
            item.cantidad_final || 0,
            id_entrega,
            item.id_producto
          ])
        } else {
          // 🆕 NUEVO
          await conn.query(`
            INSERT INTO entrega_detalle (
              id_entrega,
              id_producto,
              cantidad_pedida,
              cantidad_entregada,
              cantidad_final,
              tipo,
              motivo
            )
            VALUES (?, ?, 0, 0, ?, 'agregado', ?)
          `, [
            id_entrega,
            item.id_producto,
            item.cantidad_final,
            item.motivo || null
          ])
        }

        const [productoPedido] = await conn.query(`
          SELECT id_detalle
          FROM pedido_detalle
          WHERE id_pedido = ?
          AND id_producto = ?
        `, [
          id_pedido,
          item.id_producto
        ])

        if (productoPedido.length === 0) {
          await conn.query(`
            INSERT INTO pedido_detalle (
              id_pedido,
              id_producto,
              cantidad,
              precio_unitario
            )
            VALUES (?, ?, ?, ?)
          `, [
            id_pedido,
            item.id_producto,
            item.cantidad_final,
            item.precio_unitario
          ])
        } else {
          // Si ya existía el agregado, actualizar su precio si viene
          if (item.precio_unitario !== undefined && item.precio_unitario !== null) {
            await conn.query(`
              UPDATE pedido_detalle
              SET precio_unitario = ?
              WHERE id_pedido = ? AND id_producto = ?
            `, [
              item.precio_unitario,
              id_pedido,
              item.id_producto
            ])
          }
        }

      } else {
        console.log('✏️ UPDATE NORMAL')

        const cantidadFinal = Number(item.cantidad_final)

        if (
          item.cantidad_final === '' ||
          item.cantidad_final === null ||
          item.cantidad_final === undefined ||
          Number.isNaN(cantidadFinal) ||
          cantidadFinal <= 0
        ) {
          throw new Error(
            `Cantidad final inválida para el producto ${item.id_producto}`
          )
        }

        await conn.query(`
          UPDATE entrega_detalle
          SET
            cantidad_final = ?,
            tipo = ?,
            motivo = ?,
            id_cliente_destino = ?
          WHERE id_entrega = ? AND id_producto = ?
        `, [
          cantidadFinal,
          item.tipo || 'ninguno',
          (item.tipo === 'roto' || item.tipo === 'con_incremento')
            ? (item.motivo || null)
            : null,
          item.tipo === 'prestamo'
            ? (item.id_cliente_destino || null)
            : null,
          id_entrega,
          item.id_producto
        ])

        // 🟢 NUEVO: Actualizar precio unitario en el detalle del pedido si viene editado
        if (item.precio_unitario !== undefined && item.precio_unitario !== null) {
          await conn.query(`
            UPDATE pedido_detalle
            SET precio_unitario = ?
            WHERE id_pedido = ? AND id_producto = ?
          `, [
            item.precio_unitario,
            id_pedido,
            item.id_producto
          ])
        }
      }
    }

    console.log('✅ PRODUCTOS OK')
    await conn.query(`
      UPDATE entregas 
      SET estado = 'entregado', folio = ?, fecha_entrega = NOW() 
      WHERE id_entrega = ?
    `, [folio, id_entrega])
    console.log('✅ ENTREGA CERRADA')

    await conn.query(`
      UPDATE pedidos
      SET 
        estado = 'entregado',
        fecha_entrega = NOW()
      WHERE id_pedido = (
        SELECT id_pedido FROM entregas WHERE id_entrega = ?
      )
    `, [id_entrega])
    console.log('✅ PEDIDO CERRADO')

    // 🔥 Recalcula total usando los precios recién actualizados en pedido_detalle
    await conn.query(`
      UPDATE pedidos p
      SET total = (
        SELECT COALESCE(
          SUM(
            ed.cantidad_final *
            COALESCE(pd.precio_unitario, 0)
          ),
          0
        )
        FROM entrega_detalle ed
        INNER JOIN pedido_detalle pd
          ON pd.id_pedido = p.id_pedido
         AND pd.id_producto = ed.id_producto
        WHERE ed.id_entrega = ?
      )
      WHERE p.id_pedido = ?
    `, [
      id_entrega,
      id_pedido
    ])

    await conn.commit()
    console.log('🎉 COMMIT')
    res.json({ success: true })
  } catch (err) {
    console.error('❌ ERROR FINALIZAR:', err)
    await conn.rollback()
    res.status(500).json({
      error: err.message
    })
  } finally {
    conn.release()
  }
})

app.post('/control-envios/cancelar', async (req, res) => {
  const conn = await db.getConnection()
  try {
    const { id_entrega, comentario } = req.body

    if (!id_entrega) {
      return res.status(400).json({ error: 'id_entrega requerido' })
    }

    if (!comentario || !comentario.trim()) {
      return res.status(400).json({ error: 'Comentario obligatorio' })
    }

    await conn.beginTransaction()

    // 🔍 validar entrega
    const [entrega] = await conn.query(`
      SELECT id_pedido, estado FROM entregas WHERE id_entrega = ?
    `, [id_entrega])

    if (!entrega.length) {
      throw new Error('Entrega no existe')
    }

    if (entrega[0].estado === 'entregado') {
      throw new Error('No se puede cancelar, ya fue entregado')
    }

    const id_pedido = entrega[0].id_pedido

    // 🚚 cancelar entrega (PROTEGIDO)
    await conn.query(`
      UPDATE entregas
      SET estado = 'no_entregado'
      WHERE id_entrega = ?
      AND estado != 'entregado'
    `, [id_entrega])

    // 📄 cancelar pedido (PROTEGIDO)
    await conn.query(`
      UPDATE pedidos
      SET 
        estado = 'cancelado',
        fecha_cancelacion = NOW(),
        observaciones_cancelacion = ?
      WHERE id_pedido = ?
      AND estado IN ('pendiente','en_ruta')
    `, [comentario, id_pedido])

    await conn.commit()

    res.json({ success: true })

  } catch (err) {
    await conn.rollback()
    res.status(500).json({ error: err.message })
  } finally {
    conn.release()
  }
})

app.get('/control-ventas/cantidades-pendientes', async (req, res) => {
  const conn = await db.getConnection()

  try {

    const [rows] = await conn.query(`
      SELECT
        ed.id_detalle,
        ed.id_entrega,
        e.folio,
        e.fecha_entrega,

        p.id_pedido,

        c.id_cliente,
        c.nombre_tienda AS cliente,

        pr.id_producto,
        pr.nombre AS producto,

        ed.cantidad_entregada,
        ed.cantidad_final,
        ed.tipo

      FROM entrega_detalle ed

      INNER JOIN entregas e
        ON e.id_entrega = ed.id_entrega

      INNER JOIN pedidos p
        ON p.id_pedido = e.id_pedido

      INNER JOIN clientes c
        ON c.id_cliente = p.id_cliente

      INNER JOIN productos pr
        ON pr.id_producto = ed.id_producto

      WHERE
        e.estado = 'entregado'
        AND e.folio IS NOT NULL
        AND e.folio <> ''
        AND (
          ed.cantidad_final IS NULL
          OR ed.cantidad_final = 0
        )

      ORDER BY
        e.fecha_entrega DESC,
        e.id_entrega DESC,
        c.nombre,
        pr.nombre
    `)

    res.json(rows)

  } catch (err) {

    console.error(err)

    res.status(500).json({
      error: err.message
    })

  } finally {
    conn.release()
  }
})

app.put('/control-ventas/cantidad-final', async (req, res) => {

  const conn = await db.getConnection()

  try {

    const {
      id_detalle,
      cantidad_final
    } = req.body

    if (!id_detalle) {
      throw new Error('id_detalle requerido')
    }

    const cantidad = Number(cantidad_final)

    if (
      cantidad_final === '' ||
      cantidad_final === null ||
      cantidad_final === undefined ||
      Number.isNaN(cantidad) ||
      cantidad < 0
    ) {
      throw new Error('Cantidad final inválida')
    }

    const [detalle] = await conn.query(`
      SELECT
        id_detalle,
        cantidad_entregada,
        cantidad_final
      FROM entrega_detalle
      WHERE id_detalle = ?
    `,[id_detalle])

    if (detalle.length === 0) {
      throw new Error('Detalle no encontrado')
    }

    // Actualizar cantidad_final
await conn.query(`
  UPDATE entrega_detalle
  SET cantidad_final = ?
  WHERE id_detalle = ?
`, [
  cantidad,
  id_detalle
])

// Obtener el pedido y producto al que pertenece
const [[info]] = await conn.query(`
  SELECT
    e.id_pedido,
    ed.id_producto
  FROM entrega_detalle ed
  INNER JOIN entregas e
    ON e.id_entrega = ed.id_entrega
  WHERE ed.id_detalle = ?
`, [id_detalle])

if (!info) {
  throw new Error("No se encontró el pedido.")
}

// Calcular la cantidad final TOTAL entregada de ese producto
const [[cantidades]] = await conn.query(`
  SELECT
    SUM(cantidad_final) AS cantidad_final
  FROM entrega_detalle ed
  INNER JOIN entregas e
    ON e.id_entrega = ed.id_entrega
  WHERE
    e.id_pedido = ?
    AND ed.id_producto = ?
`, [
  info.id_pedido,
  info.id_producto
])

const nuevaCantidad = Number(cantidades.cantidad_final || 0)

// Actualizar pedido_detalle con la nueva cantidad
await conn.query(`
  UPDATE pedido_detalle
  SET cantidad = ?
  WHERE
    id_pedido = ?
    AND id_producto = ?
`, [
  nuevaCantidad,
  info.id_pedido,
  info.id_producto
])

// Recalcular el total del pedido
const [[total]] = await conn.query(`
  SELECT
    COALESCE(SUM(cantidad * precio_unitario),0) AS total
  FROM pedido_detalle
  WHERE id_pedido = ?
`, [
  info.id_pedido
])

await conn.query(`
  UPDATE pedidos
  SET total = ?
  WHERE id_pedido = ?
`, [
  total.total,
  info.id_pedido
])
    

    res.json({
      success: true,
      mensaje: 'Cantidad final actualizada correctamente'
    })

  } catch(err){

    console.error(err)

    res.status(500).json({
      error: err.message
    })

  } finally {

    conn.release()

  }

})


// =============================
// 💰 PAGOS (ABONOS)
// =============================
app.post('/pagos', async (req, res) => {
  const conn = await db.getConnection()

  try {
   let {
  id_pedido,
  id_rezagado,
  tipo_origen = 'pedido',
  monto,
  metodo,
  cuenta_destino,
  id_usuario,
  tipo_usuario,
  nombre_usuario,
  fecha_pago
} = req.body

    // =============================
    // 🔥 NORMALIZAR
    // =============================
    const montoNum = Number(monto)
    metodo = metodo?.toLowerCase()
    tipo_usuario = tipo_usuario?.toLowerCase()
    nombre_usuario = nombre_usuario?.trim()
    tipo_origen = tipo_origen?.toLowerCase()

    // =============================
// 🔥 VALIDAR TIPO ORIGEN
// =============================
if (!['pedido', 'rezagado'].includes(tipo_origen)) {
  return res.status(400).json({
    error: 'Tipo de origen inválido'
  })
}
    // =============================
    // 🔥 VALIDACIONES BASE
    // =============================
   if (!metodo || !id_usuario || !tipo_usuario) {
  return res.status(400).json({ error: 'Datos incompletos' })
}

if (tipo_origen === 'pedido' && !id_pedido) {
  return res.status(400).json({
    error: 'Debe indicar el pedido'
  })
}

if (tipo_origen === 'rezagado' && !id_rezagado) {
  return res.status(400).json({
    error: 'Debe indicar el pedido rezagado'
  })
}
    

    if (isNaN(montoNum) || montoNum <= 0) {
      return res.status(400).json({ error: 'Monto inválido' })
    }

    if (!['efectivo', 'transferencia'].includes(metodo)) {
      return res.status(400).json({ error: 'Método inválido' })
    }

    if (!['chofer', 'vendedor'].includes(tipo_usuario)) {
      return res.status(400).json({ error: 'Tipo usuario inválido' })
    }

    if (!fecha_pago) {
    return res.status(400).json({ error: 'Fecha de abono requerida' })
    }
    // =============================
    // 🔥 VALIDAR CUENTA
    // =============================
    if (metodo === 'transferencia') {
      const cuentasValidas = ['fiscal', 'yair', 'rosario', 'giovanny', 'natanael']

      if (!cuenta_destino || !cuentasValidas.includes(cuenta_destino)) {
        return res.status(400).json({ error: 'Cuenta destino inválida' })
      }
  }

    // =============================
    // 🔥 EFECTIVO: OBLIGAR NOMBRE
    // =============================
    if (metodo === 'efectivo') {
      if (!nombre_usuario) {
        return res.status(400).json({
          error: 'Debe especificar quién entrega el dinero'
        })
      }
    }

    const cuentaFinal = metodo === 'efectivo' ? null : cuenta_destino

    await conn.beginTransaction()

    // =============================
    // 🔎 OBTENER PEDIDO
    // =============================
    let pedido

if (tipo_origen === 'pedido') {

  const [pedidoRows] = await conn.query(`
    SELECT total, total_pagado, estado
    FROM pedidos
    WHERE id_pedido = ?
  `, [id_pedido])

  if (!pedidoRows.length) {
    await conn.rollback()
    return res.status(404).json({
      error: 'Pedido no existe'
    })
  }

  pedido = pedidoRows[0]

} else {

  const [pedidoRows] = await conn.query(`
    SELECT total, total_pagado, estado
    FROM pedidos_rezagados
    WHERE id_rezagado = ?
  `, [id_rezagado])

  if (!pedidoRows.length) {
    await conn.rollback()
    return res.status(404).json({
      error: 'Pedido rezagado no existe'
    })
  }

  pedido = pedidoRows[0]

}
    

 if (
  tipo_origen === 'pedido' &&
  pedido.estado === 'cancelado'
) {
  await conn.rollback()
  return res.status(400).json({
    error: 'No se puede pagar un pedido cancelado'
  })
}

    const total = Number(pedido.total || 0)
    const total_pagado = Number(pedido.total_pagado || 0)
    const saldoActual = total - total_pagado

if (saldoActual <= 0) {
  await conn.rollback()
  return res.status(400).json({
    error: 'Este pedido ya está liquidado'
  })
}

if (montoNum > saldoActual) {
  await conn.rollback()
  return res.status(400).json({
    error: 'El monto excede el saldo pendiente'
  })
}
    const nuevoTotalPagado = total_pagado + montoNum

    // =============================
    // 💾 INSERT
    // =============================
   await conn.query(`
INSERT INTO pagos (
  id_pedido,
  id_rezagado,
  tipo_origen,
  fecha_pago,
  monto,
  metodo,
  cuenta_destino,
  id_usuario,
  tipo_usuario,
  nombre_usuario
)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`, [
  tipo_origen === 'pedido' ? id_pedido : null,
  tipo_origen === 'rezagado' ? id_rezagado : null,
  tipo_origen,
  fecha_pago,
  montoNum,
  metodo,
  cuentaFinal,
  id_usuario,
  tipo_usuario,
  metodo === 'efectivo' ? nombre_usuario : null
])
    

    // =============================
    // 🔄 UPDATE PEDIDO (PRO)
    // =============================
   if (tipo_origen === 'pedido') {

  await conn.query(`
    UPDATE pedidos
    SET
      total_pagado = ?,
      estado = CASE
        WHEN ? >= total THEN 'pagado'
        ELSE estado
      END
    WHERE id_pedido = ?
  `, [
    nuevoTotalPagado,
    nuevoTotalPagado,
    id_pedido
  ])

} else {

  await conn.query(`
    UPDATE pedidos_rezagados
    SET
      total_pagado = ?,
      estado = CASE
        WHEN ? >= total THEN 'pagado'
        ELSE 'pendiente'
      END
    WHERE id_rezagado = ?
  `, [
    nuevoTotalPagado,
    nuevoTotalPagado,
    id_rezagado
  ])

}
    

    await conn.commit()

    res.json({
      success: true,
      total,
      total_pagado: nuevoTotalPagado,
      saldo_restante: total - nuevoTotalPagado,
      pagado: (total - nuevoTotalPagado) <= 0
    })

  } catch (err) {
    await conn.rollback()
    res.status(500).json({ error: err.message })
  } finally {
    conn.release()
  }
})

/* =============================
   🔎 OBTENER PAGOS (DETALLE)
============================= */
app.get('/pagos/:id_pedido', async (req, res) => {
  try {
    const { id_pedido } = req.params

    const [rows] = await db.query(`
      SELECT 
        id_pago,
        fecha_pago,
        fecha_registro,
        monto,
        metodo,
        cuenta_destino,
        tipo_usuario,
        nombre_usuario
      FROM pagos
      WHERE id_pedido = ?
      ORDER BY fecha_pago DESC, fecha_registro DESC
    `, [id_pedido])

    res.json(rows)

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


app.get('/api/caja/resumen', async (req, res) => {
  try {
    // A) Traer la caja abierta actual para obtener la fecha_inicio del periodo/mes
    const [cajas] = await db.query(
      `SELECT * FROM caja_apertura_cierre WHERE estatus = 'ABIERTA' ORDER BY id_caja DESC LIMIT 1`
    );

    if (!cajas.length) {
      return res.status(404).json({
        ok: false,
        error: 'No hay ninguna caja abierta actualmente'
      });
    }

    const cajaActiva = cajas[0];
    const fechaInicio = cajaActiva.fecha_inicio;

    // B) Sumar INGRESOS exactos del periodo (Pagos + Créditos Financieros + Ventas Bodega id_234)
    const [ingresos] = await db.query(
      `SELECT 
        SUM(CASE WHEN LOWER(metodo) = 'efectivo' THEN monto ELSE 0 END) AS total_ingreso_efectivo,
        SUM(CASE WHEN LOWER(metodo) = 'transferencia' THEN monto ELSE 0 END) AS total_ingreso_banco,
        SUM(monto) AS total_ingresos
       FROM (
         -- 1. Pagos generales de clientes (Usando estrictamente fecha_pago)
         SELECT 
           CAST(metodo AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS metodo, 
           monto 
         FROM pagos 
         WHERE fecha_pago >= ?
         
         UNION ALL
         
         -- 2. Créditos Financieros (Estrictamente tipo_deuda = 'FINANCIEROS')
         SELECT 
           CAST(cuenta_destino AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS metodo, 
           monto_original AS monto 
         FROM prestamos 
         WHERE tipo_deuda = 'FINANCIEROS' AND fecha_creacion >= ?

         UNION ALL

         -- 3. Ventas directas de Venta Bodega (id_cliente = 234) en efectivo
         SELECT 
           'efectivo' COLLATE utf8mb4_unicode_ci AS metodo, 
           total AS monto 
         FROM pedidos 
         WHERE id_cliente = 234 AND fecha >= ?
       ) AS ingresos_totales`,
      [fechaInicio, fechaInicio, fechaInicio]
    );

    // C) Sumar EGRESOS exactos del periodo (EXCLUYENDO id_categoria = 15 que son transferencias internas)
    const [egresos] = await db.query(
      `SELECT 
        SUM(CASE WHEN UPPER(origen_pago) = 'EFECTIVO' THEN monto ELSE 0 END) AS total_egreso_efectivo,
        SUM(CASE WHEN UPPER(origen_pago) = 'TRANSFERENCIA' THEN monto ELSE 0 END) AS total_egreso_banco,
        SUM(monto) AS total_egresos
       FROM (
         -- 1. Egresos definitivos / Gastos (Excluyendo categoría 15 de transferencias)
         SELECT 
           CAST(origen_pago AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS origen_pago, 
           monto 
         FROM flujo_egresos 
         WHERE fecha_hora >= ? AND id_categoria != 15
         
         UNION ALL
         
         -- 2. Gastos temporales pendientes de comprobar
         SELECT 
           CAST(origen_pago AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS origen_pago, 
           monto_entregado AS monto 
         FROM gastos_temporales 
         WHERE estatus = 'PENDIENTE' AND fecha_entrega >= ?
       ) AS egresos_totales`,
      [fechaInicio, fechaInicio]
    );

    // 🌟 C.1) Obtener las transferencias internas (Categoría 15) para ajustar las tarjetas de efectivo y banco
    const [transferenciasCajas] = await db.query(
      `SELECT origen_pago, cuenta_bancaria, monto 
       FROM flujo_egresos 
       WHERE fecha_hora >= ? AND id_categoria = 15`,
      [fechaInicio]
    );

    // D) Cálculo de Saldos Reales de Caja con el ajuste de transferencias internas
    const ingEfectivo = Number(ingresos[0]?.total_ingreso_efectivo || 0);
    const ingBanco = Number(ingresos[0]?.total_ingreso_banco || 0);

    const egrEfectivo = Number(egresos[0]?.total_egreso_efectivo || 0);
    const egrBanco = Number(egresos[0]?.total_egreso_banco || 0);

    let ajusteEfectivo = 0;
    let ajusteBanco = 0;

    transferenciasCajas.forEach(t => {
      const montoT = Number(t.monto || 0);
      const origenT = t.origen_pago?.toUpperCase();       // 'EFECTIVO' o 'TRANSFERENCIA'
      const destinoT = t.cuenta_bancaria?.toUpperCase(); // 'BANCO' o 'EFECTIVO'

      if (origenT === 'EFECTIVO' && destinoT === 'BANCO') {
        ajusteEfectivo -= montoT;
        ajusteBanco += montoT;
      } else if (origenT === 'TRANSFERENCIA' && destinoT === 'EFECTIVO') {
        ajusteBanco -= montoT;
        ajusteEfectivo += montoT;
      }
    });

    const saldoEfectivo = Number(cajaActiva.monto_inicial_efectivo) + ingEfectivo - egrEfectivo + ajusteEfectivo;
    const saldoBanco = Number(cajaActiva.monto_inicial_banco) + ingBanco - egrBanco + ajusteBanco;
    const saldoTotal = saldoEfectivo + saldoBanco;

    // FÓRMULA SALDO TEKC (Apertura total + Total Ingresos - Total Egresos)
    const montoInicialTotal = Number(cajaActiva.monto_inicial_efectivo) + Number(cajaActiva.monto_inicial_banco);
    const totalIngresos = Number(ingresos[0]?.total_ingresos || 0);
    const totalEgresos = Number(egresos[0]?.total_egresos || 0);
    
    const saldoTEKC = montoInicialTotal + totalIngresos - totalEgresos;


    // E) Lista de movimientos unificada para el historial
    const [movimientos] = await db.query(
      `(SELECT 
          p.id_pago AS id,
          'INGRESO' COLLATE utf8mb4_unicode_ci AS tipo,
          CAST(
            COALESCE(
              NULLIF(TRIM(c_ped.nombre_tienda), ''),
              c_ped.nombre,
              NULLIF(TRIM(c_rez.nombre_tienda), ''),
              c_rez.nombre,
              'Venta General'
            ) AS CHAR(255)
          ) COLLATE utf8mb4_unicode_ci AS tienda,
          CAST(
            CASE 
              WHEN p.tipo_origen = 'rezagado' THEN 'REZAGADO'
              ELSE 'NORMAL'
            END AS CHAR(50)
          ) COLLATE utf8mb4_unicode_ci AS tipo_pedido,
          CAST(
            CONCAT(
              'Abono ', 
              IF(p.tipo_origen = 'rezagado', '(Rezagado) - ', '- '), 
              COALESCE(
                NULLIF(TRIM(c_ped.nombre_tienda), ''), 
                c_ped.nombre, 
                NULLIF(TRIM(c_rez.nombre_tienda), ''), 
                c_rez.nombre, 
                p.nombre_usuario, 
                'Cliente'
              )
            ) AS CHAR(255)
          ) COLLATE utf8mb4_unicode_ci AS concepto,
          CAST(p.monto AS DECIMAL(10,2)) AS monto,
          CAST(p.metodo AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS forma_pago,
          p.fecha_pago AS fecha
        FROM pagos p
        LEFT JOIN pedidos ped ON p.id_pedido = ped.id_pedido
        LEFT JOIN clientes c_ped ON ped.id_cliente = c_ped.id_cliente
        LEFT JOIN pedidos_rezagados rez ON p.id_rezagado = rez.id_rezagado
        LEFT JOIN clientes c_rez ON rez.id_cliente = c_rez.id_cliente
        WHERE p.fecha_pago >= ?)

       UNION ALL

       (SELECT 
          pr.id_prestamo AS id,
          'INGRESO' COLLATE utf8mb4_unicode_ci AS tipo,
          CAST(CONCAT('Crédito Financiero - ', pr.prestamista) AS CHAR(255)) COLLATE utf8mb4_unicode_ci AS tienda,
          CAST('FINANCIERO' AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS tipo_pedido,
          CAST(CONCAT('Entrada Crédito Financiero - ', pr.prestamista) AS CHAR(255)) COLLATE utf8mb4_unicode_ci AS concepto,
          CAST(pr.monto_original AS DECIMAL(10,2)) AS monto,
          CAST(pr.cuenta_destino AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS forma_pago,
          pr.fecha_creacion AS fecha
        FROM prestamos pr
        WHERE pr.tipo_deuda = 'FINANCIEROS' AND pr.fecha_creacion >= ?)

       UNION ALL

       -- 🌟 NUEVO: Ventas de Bodega (Cliente 234) como Ingreso en Efectivo
       (SELECT 
          p.id_pedido AS id,
          'INGRESO' COLLATE utf8mb4_unicode_ci AS tipo,
          CAST('Venta Bodega' AS CHAR(255)) COLLATE utf8mb4_unicode_ci AS tienda,
          CAST('CONTADO' AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS tipo_pedido,
          CAST(CONCAT('Venta Directa Bodega - Pedido #', p.id_pedido) AS CHAR(255)) COLLATE utf8mb4_unicode_ci AS concepto,
          CAST(p.total AS DECIMAL(10,2)) AS monto,
          CAST('EFECTIVO' AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS forma_pago,
          p.fecha AS fecha
        FROM pedidos p
        WHERE p.id_cliente = 234 AND p.fecha >= ?)

       UNION ALL

       (SELECT 
          e.id_egreso AS id,
          'EGRESO' COLLATE utf8mb4_unicode_ci AS tipo,
          CAST(e.concepto AS CHAR(255)) COLLATE utf8mb4_unicode_ci AS tienda,
          CAST(NULL AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS tipo_pedido,
          CAST(CONCAT('Gasto - ', e.concepto) AS CHAR(255)) COLLATE utf8mb4_unicode_ci AS concepto,
          CAST(e.monto AS DECIMAL(10,2)) AS monto,
          CAST(e.origen_pago AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS forma_pago,
          e.fecha_hora AS fecha
        FROM flujo_egresos e
        WHERE e.fecha_hora >= ? AND e.id_categoria != 15)

       UNION ALL

       (SELECT 
          gt.id_temporal AS id,
          'GASTO TEMPORAL' COLLATE utf8mb4_unicode_ci AS tipo,
          CAST(CONCAT(gt.concepto, ' (', emp.nombre, ')') AS CHAR(255)) COLLATE utf8mb4_unicode_ci AS tienda,
          CAST(NULL AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS tipo_pedido,
          CAST(CONCAT('Pendiente (', emp.nombre, ') - ', gt.concepto) AS CHAR(255)) COLLATE utf8mb4_unicode_ci AS concepto,
          CAST(gt.monto_entregado AS DECIMAL(10,2)) AS monto,
          CAST(gt.origen_pago AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS forma_pago,
          gt.fecha_entrega AS fecha
        FROM gastos_temporales gt
        INNER JOIN empleados emp ON gt.id_empleado = emp.id_empleado
        WHERE gt.estatus = 'PENDIENTE' AND gt.fecha_entrega >= ?)

       UNION ALL

       (SELECT 
          e.id_egreso AS id,
          'TRANSFERENCIA' COLLATE utf8mb4_unicode_ci AS tipo,
          CAST(e.concepto AS CHAR(255)) COLLATE utf8mb4_unicode_ci AS tienda,
          CAST(NULL AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS tipo_pedido,
          CAST(e.concepto AS CHAR(255)) COLLATE utf8mb4_unicode_ci AS concepto,
          CAST(e.monto AS DECIMAL(10,2)) AS monto,
          CAST(CONCAT(e.origen_pago, ' ➔ ', COALESCE(e.cuenta_bancaria, 'BANCO')) AS CHAR(50)) COLLATE utf8mb4_unicode_ci AS forma_pago,
          e.fecha_hora AS fecha
        FROM flujo_egresos e
        WHERE e.fecha_hora >= ? AND e.id_categoria = 15)

       ORDER BY fecha DESC`,
      [fechaInicio, fechaInicio, fechaInicio, fechaInicio, fechaInicio, fechaInicio] 
    );

    res.json({
      ok: true,
      caja_info: {
        id_caja: cajaActiva.id_caja,
        fecha_inicio: cajaActiva.fecha_inicio,
        monto_inicial_efectivo: cajaActiva.monto_inicial_efectivo,
        monto_inicial_banco: cajaActiva.monto_inicial_banco
      },
      saldos: {
        total: saldoTotal,
        saldo_tekc: saldoTEKC,
        total_ingresos: totalIngresos,
        total_egresos: totalEgresos,
        efectivo: saldoEfectivo,
        banco: saldoBanco
      },
      movimientos
    });

  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Endpoint para Transferencia / Movimiento Interno entre Cajas
app.post('/api/caja/transferencia', async (req, res) => {
  try {
    const { monto, origen, destino, fecha_movimiento, usuario, concepto } = req.body

    if (!monto || Number(monto) <= 0) {
      return res.status(400).json({ error: 'El monto debe ser mayor a 0' })
    }
    if (!origen || !destino || origen === destino) {
      return res.status(400).json({ error: 'Selecciona un origen y destino válidos y diferentes' })
    }
    if (!fecha_movimiento) {
      return res.status(400).json({ error: 'La fecha del movimiento es obligatoria' })
    }

    // 🌟 CORRECCIÓN CLAVE: 
    // Si el dinero sale de BANCO, el origen de pago físico es TRANSFERENCIA.
    // Si el dinero sale de EFECTIVO, el origen de pago físico es EFECTIVO.
    const origenPagoReal = origen.toUpperCase() === 'BANCO' ? 'TRANSFERENCIA' : 'EFECTIVO';

    const detalleConcepto = `[TRANSFERENCIA DE CAJAS] De ${origen} a ${destino} | Responsable: ${usuario || 'Sistema'} ${concepto ? '- ' + concepto.trim() : ''}`

    const horaActual = new Date().toTimeString().split(' ')[0]
    const fechaHoraMovimiento = fecha_movimiento.includes(':') ? fecha_movimiento : `${fecha_movimiento} ${horaActual}`

    // Usamos id_categoria = 15
    const [result] = await db.query(`
      INSERT INTO flujo_egresos (
        id_categoria, 
        monto, 
        origen_pago, 
        cuenta_bancaria, 
        concepto, 
        fecha_hora
      ) VALUES (?, ?, ?, ?, ?, ?)
    `, [
      15, 
      monto,
      origenPagoReal, // 👈 Pasamos el valor limpio ('EFECTIVO' o 'TRANSFERENCIA')
      destino,        // Guardamos el destino en cuenta_bancaria para que el historial lo lea bien (ej. 'BANCO' o 'EFECTIVO')
      detalleConcepto,
      fechaHoraMovimiento
    ])

    res.json({
      success: true,
      message: 'Transferencia de cajas registrada con éxito',
      id_movimiento: result.insertId
    })

  } catch (err) {
    console.error("❌ ERROR EN TRANSFERENCIA DE CAJA:", err)
    res.status(500).json({ error: err.message })
  }
})


app.post('/egresos', async (req, res) => {
  const conn = await db.getConnection()
  try {
    const {
      id_categoria,
      monto, // Monto tradicional único (gasto normal o materia prima)
      origen_pago,
      cuenta_bancaria,
      id_producto_relacionado,
      id_empleado,
      empleado_relacionado,
      unidad_relacionada,
      id_unidad_relacionada,
      id_ruta_relacionada,
      concepto,
      num_comprobante,
      fecha_pago, // 🌟 Fecha seleccionada por el usuario (OBLIGATORIA)
      tienda,     
      cantidad,   
      gastos_varios // 🌟 Arreglo dinámico para múltiples gastos varios [{ concepto, monto }, ...]
    } = req.body

    // 1. Validaciones básicas comunes
    if (!id_categoria) {
      return res.status(400).json({ error: 'La categoría del gasto es obligatoria' })
    }
    if (!origen_pago) {
      return res.status(400).json({ error: 'El origen de pago es obligatorio' })
    }
    if (origen_pago === 'TRANSFERENCIA' && !cuenta_bancaria) {
      return res.status(400).json({ error: 'Debe especificar la cuenta bancaria de origen' })
    }

    // 🌟 2. Validación obligatoria de la fecha seleccionada por el usuario
    if (!fecha_pago || String(fecha_pago).trim() === '') {
      return res.status(400).json({ error: 'La fecha del gasto es obligatoria' })
    }

    // 3. Validación de regla de negocio según la categoría
    const [catRows] = await conn.query(
      'SELECT requiere_empleado FROM categorias_egresos WHERE id_categoria = ?',
      [id_categoria]
    )

    if (catRows.length > 0 && catRows[0].requiere_empleado === 1) {
      if (!id_empleado && !empleado_relacionado) {
        return res.status(400).json({ 
          error: 'Esta categoría requiere seleccionar o especificar obligatoriamente un empleado' 
        })
      }
    }

    // Formatear la fecha reportada por el usuario para `fecha_hora`
    const horaActual = new Date().toTimeString().split(' ')[0]
    const fechaHoraReportada = fecha_pago.includes(':') ? fecha_pago : `${fecha_pago} ${horaActual}`

    await conn.beginTransaction()

    // 🌟 4. CASO ESPECIAL: GASTOS VARIOS DINÁMICOS (Múltiples filas con botón +)
    if (Array.isArray(gastos_varios) && gastos_varios.length > 0) {
      for (const item of gastos_varios) {
        const montoItem = Number(item.monto)
        const conceptoItem = item.concepto ? String(item.concepto).trim() : ''

        // 🔥 VALIDACIÓN ESTRICTA DEL MONTO Y CONCEPTO EN CADA GASTO VARIO
        if (isNaN(montoItem) || montoItem <= 0 || !conceptoItem) {
          await conn.rollback()
          return res.status(400).json({ error: 'Cada gasto vario debe tener un concepto válido y un monto mayor a 0' })
        }

        const conceptoFinal = `[Gasto Vario] ${conceptoItem}`

        await conn.query(`
          INSERT INTO flujo_egresos (
            id_categoria, 
            monto, 
            origen_pago, 
            cuenta_bancaria, 
            id_producto_relacionado, 
            id_empleado,
            empleado_relacionado, 
            unidad_relacionada, 
            id_unidad_relacionada,
            id_ruta_relacionada,
            concepto, 
            num_comprobante,
            fecha_hora
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          id_categoria,
          montoItem, // 👈 Aquí se guarda el monto específico de este gasto vario
          origen_pago,
          origen_pago === 'TRANSFERENCIA' ? cuenta_bancaria : null,
          id_producto_relacionado || null,
          id_empleado || null,
          empleado_relacionado || null,
          unidad_relacionada || null,
          id_unidad_relacionada || null,
          id_ruta_relacionada || null,
          conceptoFinal,
          num_comprobante ? num_comprobante.trim().toUpperCase() : null,
          fechaHoraReportada
        ])
      }
    } else {
      // 🌟 5. CASO TRADICIONAL (Casetas, Gasolina, Comidas, Materias Primas o Gasto Único)
      const montoNum = Number(monto)
      if (isNaN(montoNum) || montoNum <= 0) {
        await conn.rollback()
        return res.status(400).json({ error: 'El monto debe ser un número mayor a 0' })
      }

      let conceptoFinal = ''

      if (Number(id_categoria) === 1) {
        const parts = []
        if (tienda) parts.push(`[Tienda/Proveedor: ${tienda.trim()}]`)
        if (cantidad) parts.push(`[Cantidad: ${cantidad.trim()}]`)
        if (concepto && String(concepto).trim() !== '') {
          parts.push(`- ${String(concepto).trim()}`)
        }
        conceptoFinal = parts.join(' ')
      } else {
        conceptoFinal = concepto ? String(concepto).trim() : ''
      }

      if (!conceptoFinal) {
        await conn.rollback()
        return res.status(400).json({ error: 'El concepto o detalle del gasto es obligatorio' })
      }

      await conn.query(`
        INSERT INTO flujo_egresos (
          id_categoria, 
          monto, 
          origen_pago, 
          cuenta_bancaria, 
          id_producto_relacionado, 
          id_empleado,
          empleado_relacionado, 
          unidad_relacionada, 
          id_unidad_relacionada,
          id_ruta_relacionada,
          concepto, 
          num_comprobante,
          fecha_hora
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        id_categoria,
        montoNum,
        origen_pago,
        origen_pago === 'TRANSFERENCIA' ? cuenta_bancaria : null,
        id_producto_relacionado || null,
        id_empleado || null,
        empleado_relacionado || null,
        unidad_relacionada || null,
        id_unidad_relacionada || null,
        id_ruta_relacionada || null,
        conceptoFinal,
        num_comprobante ? num_comprobante.trim().toUpperCase() : null,
        fechaHoraReportada
      ])
    }

    await conn.commit()
    conn.release()

    res.json({
      success: true,
      message: 'Gastos registrados con éxito'
    })

  } catch (err) {
    if (conn) await conn.rollback()
    if (conn) conn.release()
    console.error("❌ ERROR AL REGISTRAR EGRESO:", err)
    res.status(500).json({ error: err.message })
  }
})

app.post('/api/gastos-temporales', async (req, res) => {
  try {
    const { id_empleado, monto_entregado, origen_pago, concepto } = req.body;

    if (!id_empleado || !monto_entregado || !origen_pago || !concepto) {
      return res.status(400).json({ ok: false, error: 'Faltan campos obligatorios' });
    }

    const [result] = await db.query(
      `INSERT INTO gastos_temporales (id_empleado, monto_entregado, origen_pago, concepto)
       VALUES (?, ?, ?, ?)`,
      [id_empleado, monto_entregado, origen_pago, concepto]
    );

    res.json({
      ok: true,
      message: 'Gasto temporal registrado correctamente',
      id_temporal: result.insertId
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});


app.get('/api/gastos-temporales', async (req, res) => {
  try {
    const { estatus } = req.query; // PENDIENTE o COMPROBADO
    let sql = `
      SELECT 
        gt.*,
        CONCAT(e.nombre, ' ', e.apellido1) AS empleado_nombre,
        e.puesto
      FROM gastos_temporales gt
      INNER JOIN empleados e ON gt.id_empleado = e.id_empleado
    `;
    
    const params = [];
    if (estatus) {
      sql += ` WHERE gt.estatus = ?`;
      params.push(estatus);
    }

    sql += ` ORDER BY gt.fecha_entrega DESC`;

    const [rows] = await db.query(sql, params);
    res.json({ ok: true, gastos: rows });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});


app.post('/api/gastos-temporales/:id/comprobar', async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { id } = req.params; // id_temporal
    const { 
      id_categoria, 
      monto_comprobado, 
      num_comprobante, 
      concepto,
      cuenta_bancaria,
      id_unidad_relacionada,
      unidad_relacionada,
      id_ruta_relacionada
    } = req.body;

    await conn.beginTransaction();

    // 1. Verificar la entrega temporal
    const [temporales] = await conn.query(
      `SELECT * FROM gastos_temporales WHERE id_temporal = ? AND estatus = 'PENDIENTE'`,
      [id]
    );

    if (!temporales.length) {
      await conn.rollback();
      return res.status(404).json({ ok: false, error: 'Gasto temporal no encontrado o ya comprobado' });
    }

    const temp = temporales[0];

    // 2. Crear el registro final en flujo_egresos
    const [egresoResult] = await conn.query(
      `INSERT INTO flujo_egresos (
        id_categoria, monto, origen_pago, cuenta_bancaria, id_empleado, 
        id_unidad_relacionada, unidad_relacionada, id_ruta_relacionada, 
        concepto, num_comprobante
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id_categoria,
        monto_comprobado,
        temp.origen_pago,
        cuenta_bancaria || null,
        temp.id_empleado,
        id_unidad_relacionada || null,
        unidad_relacionada || null,
        id_ruta_relacionada || null,
        concepto || temp.concepto,
        num_comprobante || null
      ]
    );

    const id_egreso = egresoResult.insertId;

    // 3. Marcar el gasto temporal como COMPROBADO
    await conn.query(
      `UPDATE gastos_temporales 
       SET estatus = 'COMPROBADO', 
           fecha_comprobacion = NOW(), 
           id_egreso_relacionado = ?
       WHERE id_temporal = ?`,
      [id_egreso, id]
    );

    await conn.commit();
    res.json({ ok: true, message: 'Gasto comprobado y registrado en flujo_egresos con éxito', id_egreso });

  } catch (err) {
    await conn.rollback();
    res.status(500).json({ ok: false, error: err.message });
  } finally {
    conn.release();
  }
});


app.post('/api/caja/cerrar-y-abrir', async (req, res) => {
  const {
    monto_cierre_efectivo,
    monto_cierre_banco,
    observaciones,
    id_usuario,
    auditoria_saldos
  } = req.body

  const connection = await db.getConnection()

  try {
    await connection.beginTransaction()

    // 1. Obtener caja abierta actual
    const [cajas] = await connection.query(
      `SELECT * FROM caja_apertura_cierre WHERE estatus = 'ABIERTA' ORDER BY id_caja DESC LIMIT 1 FOR UPDATE`
    )

    if (!cajas.length) {
      await connection.rollback()
      connection.release()
      return res.status(404).json({ ok: false, error: 'No hay ninguna caja abierta actualmente' })
    }

    const cajaActual = cajas[0]
    const hoy = new Date().toISOString().split('T')[0]

    // 2. Extraer los 5 montos de auditoría (si vienen en auditoria_saldos, o usar fallback seguro)
    const auditoriaSaldoTekc =
      auditoria_saldos?.saldo_tekc !== undefined && auditoria_saldos?.saldo_tekc !== null
        ? Number(auditoria_saldos.saldo_tekc)
        : Number(monto_cierre_efectivo || 0) + Number(monto_cierre_banco || 0)

    const auditoriaEfectivo =
      auditoria_saldos?.efectivo !== undefined && auditoria_saldos?.efectivo !== null
        ? Number(auditoria_saldos.efectivo)
        : Number(monto_cierre_efectivo || 0)

    const auditoriaBanco =
      auditoria_saldos?.banco !== undefined && auditoria_saldos?.banco !== null
        ? Number(auditoria_saldos.banco)
        : Number(monto_cierre_banco || 0)

    const auditoriaTotalIngresos =
      auditoria_saldos?.total_ingresos !== undefined && auditoria_saldos?.total_ingresos !== null
        ? Number(auditoria_saldos.total_ingresos)
        : 0

    const auditoriaTotalEgresos =
      auditoria_saldos?.total_egresos !== undefined && auditoria_saldos?.total_egresos !== null
        ? Number(auditoria_saldos.total_egresos)
        : 0

    // 3. Cerrar caja previa guardando fecha_fin, montos de cierre y las 5 columnas de auditoría
    await connection.query(
      `UPDATE caja_apertura_cierre 
       SET fecha_fin = ?, 
           monto_cierre_efectivo = ?, 
           monto_cierre_banco = ?, 
           auditoria_saldo_tekc = ?,
           auditoria_efectivo = ?,
           auditoria_banco = ?,
           auditoria_total_ingresos = ?,
           auditoria_total_egresos = ?,
           estatus = 'CERRADA', 
           observaciones = ?, 
           id_usuario_cierre = ? 
       WHERE id_caja = ?`,
      [
        hoy,
        monto_cierre_efectivo,
        monto_cierre_banco,
        auditoriaSaldoTekc,
        auditoriaEfectivo,
        auditoriaBanco,
        auditoriaTotalIngresos,
        auditoriaTotalEgresos,
        observaciones || null,
        id_usuario || null,
        cajaActual.id_caja
      ]
    )

    // 4. Abrir nuevo período con los saldos confirmados como apertura
    const [nuevoRegistro] = await connection.query(
      `INSERT INTO caja_apertura_cierre 
       (fecha_inicio, monto_inicial_efectivo, monto_inicial_banco, estatus, id_usuario_apertura) 
       VALUES (?, ?, ?, 'ABIERTA', ?)`,
      [hoy, monto_cierre_efectivo, monto_cierre_banco, id_usuario || null]
    )

    await connection.commit()
    connection.release()

    res.json({
      success: true,
      message: 'Período cerrado y nueva caja iniciada con éxito',
      nueva_caja_id: nuevoRegistro.insertId
    })
  } catch (err) {
    await connection.rollback()
    connection.release()
    res.status(500).json({ ok: false, error: err.message })
  }
})



// =============================
// CONTROL DE VENTAS
// =============================
app.get('/control-ventas', async (req, res) => {
  try {

    // =============================
    // CONSULTA PRINCIPAL
    // =============================
    const [clientes] = await db.query(`
      SELECT
          c.id_cliente,
          c.nombre_tienda AS cliente,

          COALESCE(
              ent.ultima_entrega,
              ped.ultima_entrega,
              rez.ultima_entrega
          ) AS ultima_entrega,

          COALESCE(ped.pedidos,0) +
          COALESCE(rez.pedidos,0) AS pedidos,

          COALESCE(ped.vendido,0) +
          COALESCE(rez.vendido,0) AS vendido,

          COALESCE(ped.cobrado,0) +
          COALESCE(rez.cobrado,0) AS cobrado

      FROM clientes c

      /* =========================
         PEDIDOS NORMALES
      ========================= */
      LEFT JOIN (

          SELECT
              p.id_cliente,

              COUNT(*) AS pedidos,

              SUM(p.total) AS vendido,

              SUM(COALESCE(pg.pagado,0)) AS cobrado,

              MAX(p.fecha_entrega) AS ultima_entrega

          FROM pedidos p

          LEFT JOIN (

              SELECT
                  id_pedido,
                  SUM(monto) AS pagado
              FROM pagos
              WHERE tipo_origen='pedido'
              GROUP BY id_pedido

          ) pg
          ON pg.id_pedido=p.id_pedido

         WHERE p.estado IN ('entregado','pagado')
         
          GROUP BY p.id_cliente

      ) ped
      ON ped.id_cliente=c.id_cliente

      /* =========================
         PEDIDOS REZAGADOS
      ========================= */
      LEFT JOIN (

          SELECT
              pr.id_cliente,

              COUNT(*) AS pedidos,

              SUM(pr.total) AS vendido,

              SUM(COALESCE(pg.pagado,0)) AS cobrado,

              MAX(pr.fecha_rezagada) AS ultima_entrega

          FROM pedidos_rezagados pr

          LEFT JOIN (

              SELECT
                  id_rezagado,
                  SUM(monto) AS pagado
              FROM pagos
              WHERE tipo_origen='rezagado'
              GROUP BY id_rezagado

          ) pg
          ON pg.id_rezagado=pr.id_rezagado

          GROUP BY pr.id_cliente

      ) rez
      ON rez.id_cliente=c.id_cliente

      /* =========================
         ÚLTIMA ENTREGA REAL
      ========================= */
      LEFT JOIN (

          SELECT

              p.id_cliente,

              MAX(e.fecha_salida) AS ultima_entrega

          FROM entregas e

          INNER JOIN pedidos p
              ON p.id_pedido=e.id_pedido

          WHERE p.estado IN ('entregado','pagado')
          
          GROUP BY p.id_cliente

      ) ent
      ON ent.id_cliente=c.id_cliente

      WHERE c.activo=1
    `);

    // =============================
    // CALCULAR DEUDA, ESTATUS Y CRÉDITO
    // =============================
    for (const cliente of clientes) {

      cliente.vendido = Number(cliente.vendido || 0);
      cliente.cobrado = Number(cliente.cobrado || 0);

      cliente.deuda = cliente.vendido - cliente.cobrado;

      cliente.estatus =
        cliente.deuda > 0
          ? "pendiente"
          : "pagado";

      // =============================
      // CRÉDITO MÁS ANTIGUO PENDIENTE
      // =============================
      const [credito] = await db.query(`
        SELECT
            fecha_entrega,
            dias_credito
        FROM pedidos
        WHERE
            id_cliente = ?
            AND dias_credito > 0
            AND estado <> 'cancelado'
            AND saldo > 0
        ORDER BY fecha_entrega ASC
        LIMIT 1
      `,[cliente.id_cliente]);

      if (credito.length > 0) {

        const hoy = new Date();

        const fechaPedido = new Date(
          credito[0].fecha_entrega
        );

        const dias = Math.floor(
          (hoy - fechaPedido) /
          (1000 * 60 * 60 * 24)
        );

        cliente.credito =
          `${dias}/${credito[0].dias_credito}`;

      } else {

        cliente.credito = null;

      }

    }

    // =============================
    // ORDENAR POR MAYOR DEUDA
    // =============================
    clientes.sort((a,b)=>b.deuda-a.deuda);

    // =============================
    // RESUMEN GENERAL
    // =============================
    const resumen = {

      clientes: clientes.length,

      vendido: clientes.reduce(
        (t,c)=>t+c.vendido,
        0
      ),

      cobrado: clientes.reduce(
        (t,c)=>t+c.cobrado,
        0
      ),

      deuda: clientes.reduce(
        (t,c)=>t+c.deuda,
        0
      )

    };

    // =============================
    // RESPUESTA
    // =============================
    res.json({
      resumen,
      clientes
    });

  } catch (err) {

    console.error(err);

    res.status(500).json({
      error: err.message
    });

  }
});
// =============================
// 📊 ESTADO DE CUENTA PEDIDO
// =============================
app.get('/pedidos/:id/estado-cuenta', async (req, res) => {
  try {
    const { id } = req.params

    // 🔹 1. Pedido
    const [pedidoRows] = await db.query(`
      SELECT 
        p.id_pedido,
        p.total,
        p.total_pagado,
        p.estado,
        p.fecha,
        p.fecha_vencimiento,
        c.nombre_tienda,
        CONCAT(c.nombre,' ',c.apellido1) AS cliente
      FROM pedidos p
      LEFT JOIN clientes c ON c.id_cliente = p.id_cliente
      WHERE p.id_pedido = ?
    `, [id])

    if (!pedidoRows.length) {
      return res.status(404).json({ error: 'Pedido no existe' })
    }

    const pedido = pedidoRows[0]

    // 🔹 2. Pagos
    const [pagos] = await db.query(`
      SELECT 
        id_pago,
        fecha_pago,
        monto,
        metodo,
        cuenta_destino,
        nombre_usuario
      FROM pagos
      WHERE id_pedido = ?
      ORDER BY fecha_pago ASC
    `, [id])

    // 🔹 3. Cálculo
    let totalPagado = 0

    const pagosConSaldo = pagos.map(p => {
      totalPagado += Number(p.monto)

      return {
        ...p,
        acumulado: totalPagado,
        saldo_restante: Number(pedido.total) - totalPagado
      }
    })

    res.json({
      pedido,
      pagos: pagosConSaldo,
      resumen: {
        total: Number(pedido.total),
        total_pagado: totalPagado,
        saldo: Number(pedido.total) - totalPagado
      }
    })

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.post('/pedidos/:id/programar', async (req, res) => {
  const conn = await db.getConnection()

  try {
    const { id } = req.params
    const {
     fecha_programada,
     comentario='',
     id_chofer=null,
     id_unidad=null,
     productos=[]
     } = req.body
    
    if (!fecha_programada) {
      return res.status(400).json({ error: 'Fecha requerida' })
    }

    if (isNaN(new Date(fecha_programada).getTime())) {
      return res.status(400).json({ error: 'Fecha inválida' })
    }

    await conn.beginTransaction()

    // 1. Validar pedido
    const [pedidoRows] = await conn.query(`
      SELECT id_pedido, estado
      FROM pedidos
      WHERE id_pedido = ?
    `, [id])

    if (!pedidoRows.length) {
      await conn.rollback()
      return res.status(404).json({ error: 'Pedido no existe' })
    }

    const estadoActual = pedidoRows[0].estado

    if (['cancelado', 'entregado', 'pagado'].includes(estadoActual)) {
      await conn.rollback()
      return res.status(400).json({
        error: 'No se puede programar este pedido'
      })
    }

    // 2. Buscar última programación activa
    const [progActiva] = await conn.query(`
      SELECT id_programacion
      FROM programaciones_pedido
      WHERE id_pedido = ?
      AND activo = 1
      ORDER BY id_programacion DESC
      LIMIT 1
    `, [id])

     let productosFinal = []
    // 3. Si existe programación previa, copiar cantidades anteriores
   if (progActiva.length) {
  const idAnterior = progActiva[0].id_programacion

  await conn.query(`
    UPDATE programaciones_pedido
    SET activo = 0
    WHERE id_programacion = ?
  `, [idAnterior])
}

const [detallePedido] = await conn.query(`
  SELECT
    id_producto,
    cantidad AS cantidad_pedida
  FROM pedido_detalle
  WHERE id_pedido = ?
`, [id])

productosFinal = detallePedido.map(p => {

  const enviado = productos.find(
    x => Number(x.id_producto) === Number(p.id_producto)
  )

  return {
    id_producto: p.id_producto,
    cantidad_pedida: p.cantidad_pedida,
    cantidad_planeada: enviado
      ? Number(enviado.cantidad_planeada)
      : Number(p.cantidad_pedida)
  }
})

    if (!productosFinal.length) {
      throw new Error('No hay productos para programar')
    }

     const [insertProg] = await conn.query(`
     INSERT INTO programaciones_pedido (
     id_pedido,
     fecha_programada,
     activo,
     estado,
     comentario,
     id_chofer,
     id_unidad
     )
     VALUES (?, ?, 1, 'planeado', ?, ?, ?)
     `, [
     id,
     fecha_programada,
     comentario,
     id_chofer,
     id_unidad
    ])
    
    const id_programacion = insertProg.insertId

    // 5. Insertar detalle
   for (const p of productosFinal){
      await conn.query(`
        INSERT INTO programacion_detalle (
          id_programacion,
          id_producto,
          cantidad_pedida,
          cantidad_planeada
        )
        VALUES (?, ?, ?, ?)
      `, [
        id_programacion,
        p.id_producto,
        p.cantidad_pedida,
        p.cantidad_planeada
      ])
    }

    // 6. Cambiar estado pedido
    await conn.query(`
      UPDATE pedidos
      SET estado = 'programado'
      WHERE id_pedido = ?
    `, [id])

    await conn.commit()

    res.json({
      success: true,
      message: 'Pedido programado correctamente',
      id_programacion,
      fecha_programada
    })

  } catch (err) {
    await conn.rollback()
    res.status(500).json({
      error: err.message
    })
  } finally {
    conn.release()
  }
})

app.get('/pedidos-filtrados', async (req, res) => {
  try {
    const { fecha, tipo } = req.query

    let query = `
      SELECT 
        p.id_pedido,
        p.estado,
        p.fecha,
        CONCAT(c.nombre,' ',c.apellido1) AS cliente,
        c.nombre_tienda,
        r.nombre AS ruta,
        pp.id_programacion,
        pp.fecha_programada,
        pd.id_producto,
        pr.nombre AS producto,
        pd.cantidad_pedida,
        pd.cantidad_planeada
      FROM pedidos p
      LEFT JOIN clientes c 
        ON p.id_cliente = c.id_cliente
      LEFT JOIN rutas r
        ON p.id_ruta = r.id_ruta
      LEFT JOIN programaciones_pedido pp
        ON p.id_pedido = pp.id_pedido
        AND pp.activo = 1
      LEFT JOIN programacion_detalle pd
        ON pd.id_programacion = pp.id_programacion
      LEFT JOIN productos pr
        ON pr.id_producto = pd.id_producto
      WHERE 1=1
    `

    const params = []

    if (tipo && !['normal', 'programado', 'todos'].includes(tipo)) {
      return res.status(400).json({ error: 'Tipo inválido' })
    }

    if (tipo === 'programado') {
      query += ` AND p.estado = 'programado'`
    }

    if (tipo === 'normal') {
      query += ` AND (p.estado != 'programado' OR p.estado IS NULL)`
    }

    if (fecha) {
      if (isNaN(new Date(fecha))) {
        return res.status(400).json({ error: 'Fecha inválida' })
      }

      query += `
        AND (
          DATE(p.fecha) = ?
          OR pp.fecha_programada = ?
        )
      `
      params.push(fecha, fecha)
    }

    query += ` ORDER BY p.fecha DESC`

    const [rows] = await db.query(query, params)

    res.json(rows)

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// =============================
// 📅 SOLO PROGRAMADOS (PRO)
// =============================
app.get('/pedidos-programados', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT 
        p.*,
        CONCAT(c.nombre,' ',c.apellido1) AS cliente,
        c.nombre_tienda,
        r.nombre AS ruta,
        pp.fecha_programada
      FROM pedidos p
      INNER JOIN programaciones_pedido pp
        ON p.id_pedido = pp.id_pedido
      LEFT JOIN clientes c 
        ON p.id_cliente = c.id_cliente
      LEFT JOIN rutas r
        ON p.id_ruta = r.id_ruta
      WHERE pp.activo = 1
      AND p.estado = 'programado'
      GROUP BY p.id_pedido
      ORDER BY pp.fecha_programada ASC, p.id_pedido ASC
    `)

    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


app.get('/pedidos/salidas', async (req, res) => {
  try {
    const { fechaInicio, fechaFin } = req.query;

    if (!fechaInicio || !fechaFin) {
      return res.status(400).json({ error: 'Debes proporcionar fechaInicio y fechaFin' });
    }

    const query = `
      SELECT 
          p.id_pedido,
          p.estado AS estado_pedido,
          e.estado AS estado_entrega,
          c.nombre AS cliente,
          COALESCE(c.nombre_tienda, 'N/A') AS tienda,
          COALESCE(c.municipio, 'Sin municipio') AS municipio,
          DATE(e.fecha_salida) AS fecha_salida,
          JSON_ARRAYAGG(
              JSON_OBJECT(
                  'producto', pr.nombre,
                  'cantidad', COALESCE(ed.cantidad_entregada, 0)
              )
          ) AS productos
      FROM entregas e
      JOIN pedidos p ON e.id_pedido = p.id_pedido
      JOIN clientes c ON p.id_cliente = c.id_cliente
      JOIN entrega_detalle ed ON e.id_entrega = ed.id_entrega
      JOIN productos pr ON ed.id_producto = pr.id_producto
      WHERE (p.estado IN ('en_ruta', 'entregado', 'pagado') OR e.estado IN ('en_ruta', 'entregado', 'pagado'))
        AND DATE(e.fecha_salida) BETWEEN ? AND ?
      GROUP BY p.id_pedido, p.estado, e.estado, c.nombre, c.nombre_tienda, c.municipio, DATE(e.fecha_salida)
      ORDER BY fecha_salida DESC;
    `;

    const [rows] = await db.query(query, [fechaInicio, fechaFin]);
    res.json(rows);
  } catch (err) {
    console.error('Error en /pedidos/salidas:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/pedidos/:id', async (req, res) => {
  try {
    const { id } = req.params

    const [[pedido]] = await db.query(`
      SELECT
        p.*,
        c.nombre,
        c.apellido1,
        c.nombre_tienda
      FROM pedidos p
      JOIN clientes c
        ON p.id_cliente = c.id_cliente
      WHERE p.id_pedido = ?
    `, [id])

    if (!pedido) {
      return res.status(404).send('Pedido no encontrado')
    }

    const [detalle] = await db.query(`
      SELECT
        pd.cantidad,
        pd.precio_unitario,
        pr.nombre
      FROM pedido_detalle pd
      JOIN productos pr
        ON pd.id_producto = pr.id_producto
      WHERE pd.id_pedido = ?
    `, [id])

    const filas = detalle.map(d => `
      <tr>
        <td>${d.nombre}</td>
        <td style="text-align:center">${d.cantidad}</td>
        <td style="text-align:right">$${Number(d.precio_unitario).toFixed(2)}</td>
        <td style="text-align:right">
          $${(d.cantidad * d.precio_unitario).toFixed(2)}
        </td>
      </tr>
    `).join('')

    res.send(`
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Pedido #${pedido.id_pedido}</title>

<style>

body{
font-family:Arial;
background:#f5f5f5;
padding:40px;
}

.container{
max-width:900px;
margin:auto;
background:white;
padding:30px;
border-radius:10px;
box-shadow:0 0 10px rgba(0,0,0,.15);
}

h1{
color:#071849;
}

table{
width:100%;
border-collapse:collapse;
margin-top:20px;
}

th,td{
border:1px solid #ccc;
padding:10px;
}

th{
background:#8B1E1E;
color:white;
}

.total{
margin-top:20px;
font-size:22px;
text-align:right;
font-weight:bold;
color:#071849;
}

@media print{
button{
display:none;
}
}

</style>

</head>

<body>

<div class="container">

<h1>Pedido #${pedido.id_pedido}</h1>

<p><b>Cliente:</b> ${pedido.nombre} ${pedido.apellido1}</p>

<p><b>Tienda:</b> ${pedido.nombre_tienda}</p>

<p><b>Fecha:</b> ${new Date(pedido.fecha).toLocaleDateString('es-MX')}</p>

<p><b>Tipo:</b> ${pedido.tipo_pedido}</p>

<table>

<tr>
<th>Producto</th>
<th>Cantidad</th>
<th>Precio</th>
<th>Importe</th>
</tr>

${filas}

</table>

<div class="total">

TOTAL: $${Number(pedido.total).toFixed(2)}

</div>

<br>

<button onclick="window.print()">
🖨️ Imprimir pedido
</button>

</div>

</body>

</html>
`)
  } catch (err) {
    res.status(500).send(err.message)
  }
})


app.post('/programaciones/:id/detalle', async (req, res) => {
  const conn = await db.getConnection()
  try {
    const { id } = req.params
    const { productos } = req.body

    if (!Array.isArray(productos) || productos.length === 0) {
      return res.status(400).json({ error: 'Productos inválidos' })
    }

    await conn.beginTransaction()

    // 🔥 validar programación activa
    const [prog] = await conn.query(`
      SELECT id_programacion 
      FROM programaciones_pedido 
      WHERE id_programacion = ? AND activo = 1
    `, [id])

    if (!prog.length) {
      throw new Error('Programación no existe o inactiva')
    }

    // 🔥 validar duplicados
    const ids = productos.map(p => p.id_producto)
    const duplicados = ids.filter((id, i) => ids.indexOf(id) !== i)

    if (duplicados.length > 0) {
      throw new Error('Productos duplicados')
    }

    // 🔥 borrar anterior
    await conn.query(`
      DELETE FROM programacion_detalle
      WHERE id_programacion = ?
    `, [id])

    for (const p of productos) {

      if (!p.id_producto) {
        throw new Error('Producto inválido')
      }

      if (p.cantidad_pedida == null || p.cantidad_planeada == null) {
        throw new Error('Cantidades requeridas')
      }

      if (p.cantidad_planeada < 0 || p.cantidad_pedida < 0) {
        throw new Error('Cantidades inválidas')
      }

      if (!Number.isInteger(p.cantidad_pedida) || !Number.isInteger(p.cantidad_planeada)) {
        throw new Error('Cantidades deben ser enteros')
      }

      // 🔥 validar producto existe
      const [existe] = await conn.query(
        `SELECT id_producto FROM productos WHERE id_producto = ?`,
        [p.id_producto]
      )

      if (!existe.length) {
        throw new Error(`Producto no existe: ${p.id_producto}`)
      }

      await conn.query(`
        INSERT INTO programacion_detalle (
          id_programacion,
          id_producto,
          cantidad_pedida,
          cantidad_planeada
        )
        VALUES (?, ?, ?, ?)
      `, [
        id,
        p.id_producto,
        p.cantidad_pedida,
        p.cantidad_planeada
      ])
    }

    // 🔥 estado automático
    const parcial = productos.some(
      p => p.cantidad_planeada < p.cantidad_pedida
    )

    await conn.query(`
      UPDATE programaciones_pedido
      SET estado = ?
      WHERE id_programacion = ?
    `, [
      parcial ? 'parcial' : 'completado',
      id
    ])

    await conn.commit()

    res.json({ success: true })

  } catch (err) {
    await conn.rollback()
    res.status(500).json({ error: err.message })
  } finally {
    conn.release()
  }
})

// =============================
// 📦 OBTENER DETALLE PROGRAMACIÓN
// =============================
app.get('/programaciones/:id/detalle', async (req, res) => {
  try {
    const { id } = req.params

    const [rows] = await db.query(`
      SELECT 
        pd.id_producto,
        pr.nombre,
        pd.cantidad AS cantidad_pedida,
        COALESCE(pg.cantidad_planeada, 0) AS cantidad_planeada
      FROM pedido_detalle pd
      LEFT JOIN productos pr 
        ON pd.id_producto = pr.id_producto
      LEFT JOIN programacion_detalle pg
        ON pd.id_producto = pg.id_producto
        AND pg.id_programacion = ?
      WHERE pd.id_pedido = (
        SELECT id_pedido 
        FROM programaciones_pedido 
        WHERE id_programacion = ?
      )
    `, [id, id])

    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


// =============================
// 📅 HISTORIAL PROGRAMACIONES PEDIDO
// =============================
app.get('/pedidos/:id/programaciones', async (req, res) => {
  try {
    const { id } = req.params

    const [rows] = await db.query(`
      SELECT
        pp.id_programacion,
        pp.id_pedido,
        pp.fecha_programada,
        pp.fecha_creacion,
        pp.activo,
        pp.estado,
        pp.comentario,
        (
          SELECT COUNT(*)
          FROM programacion_detalle pd
          WHERE pd.id_programacion = pp.id_programacion
        ) AS total_productos,
        (
          SELECT COALESCE(SUM(pd.cantidad_planeada),0)
          FROM programacion_detalle pd
          WHERE pd.id_programacion = pp.id_programacion
        ) AS total_planeado
      FROM programaciones_pedido pp
      WHERE pp.id_pedido = ?
      ORDER BY pp.id_programacion DESC
    `, [id])

    res.json(rows)

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// =============================
// 📦 PRODUCTOS DE PROGRAMACIÓN
// =============================
app.get('/programaciones/:id/productos', async (req, res) => {
  try {
    const { id } = req.params

    // 🔥 validar que exista la programación
    const [prog] = await db.query(`
      SELECT id_programacion, id_pedido, activo
      FROM programaciones_pedido
      WHERE id_programacion = ?
    `, [id])

    if (!prog.length) {
      return res.status(404).json({ error: 'Programación no encontrada' })
    }

    // 🔥 traer productos reales de esa programación
    const [rows] = await db.query(`
      SELECT
        pd.id_producto,
        pr.nombre,
        pd.cantidad_pedida,
        pd.cantidad_planeada
      FROM programacion_detalle pd
      INNER JOIN productos pr
        ON pr.id_producto = pd.id_producto
      WHERE pd.id_programacion = ?
      ORDER BY pr.nombre ASC
    `, [id])

    res.json({
      id_programacion: Number(id),
      id_pedido: prog[0].id_pedido,
      activo: prog[0].activo,
      productos: rows
    })

  } catch (err) {
    console.error('ERROR /programaciones/:id/productos', err)
    res.status(500).json({ error: err.message })
  }
})

app.post('/programaciones/:id/produccion', async (req, res) => {
  const conn = await db.getConnection()

  try {
    const { id } = req.params

    await conn.beginTransaction()

    const [rows] = await conn.query(`
      SELECT pp.id_programacion, pp.id_pedido, pp.activo, p.estado
      FROM programaciones_pedido pp
      INNER JOIN pedidos p ON p.id_pedido = pp.id_pedido
      WHERE pp.id_programacion = ?
      LIMIT 1
    `, [id])

    if (!rows.length) {
      throw new Error('Programación no existe')
    }

    const prog = rows[0]

    if (prog.activo != 1) {
      throw new Error('Programación inactiva')
    }

    if (prog.estado === 'cancelado') {
      throw new Error('Pedido cancelado')
    }

    await conn.query(`
      UPDATE programaciones_pedido
      SET estado = 'produccion'
      WHERE id_programacion = ?
    `, [id])

    await conn.query(`
      UPDATE pedidos
      SET estado = 'produccion'
      WHERE id_pedido = ?
    `, [prog.id_pedido])

    await conn.commit()

    res.json({
      success: true,
      message: 'Enviado a producción'
    })

  } catch (err) {
    await conn.rollback()
    res.status(500).json({ error: err.message })
  } finally {
    conn.release()
  }
})

// =============================
// 🚚 ENVIAR PROGRAMACIÓN A RUTA (CORREGIDO)
// Solo manda a ruta lo que YA está producido
// =============================
app.post('/programaciones/:id/enviar', async (req, res) => {
  const conn = await db.getConnection()

  try {
    const { id } = req.params
    const {
      id_chofer,
      id_unidad,
      comentario = ''
    } = req.body

    if (!id_chofer) {
      return res.status(400).json({ error: 'Chofer requerido' })
    }

    if (!id_unidad) {
      return res.status(400).json({ error: 'Unidad requerida' })
    }

    await conn.beginTransaction()

    // 🔍 Buscar programación
    const [progRows] = await conn.query(`
      SELECT
        pp.id_programacion,
        pp.id_pedido,
        pp.activo,
        pp.estado,
        p.estado AS estado_pedido
      FROM programaciones_pedido pp
      INNER JOIN pedidos p
        ON p.id_pedido = pp.id_pedido
      WHERE pp.id_programacion = ?
      LIMIT 1
    `, [id])

    if (!progRows.length) {
      throw new Error('Programación no existe')
    }

    const prog = progRows[0]

    if (prog.activo != 1) {
      throw new Error('La programación está inactiva')
    }

    if (prog.estado_pedido === 'cancelado') {
      throw new Error('Pedido cancelado')
    }

    // 🔥 SOLO permitir enviar si ya fue producido
    if (!['produccion', 'completado', 'parcial'].includes(prog.estado))
    {
      throw new Error('Primero debe pasar por producción')
    }

    // 🔍 Validar que no esté ya en ruta
    const [existeEntrega] = await conn.query(`
      SELECT id_entrega
      FROM entregas
      WHERE id_pedido = ?
      AND estado = 'en_ruta'
      LIMIT 1
    `, [prog.id_pedido])

    if (existeEntrega.length) {
      throw new Error('El pedido ya está en ruta')
    }

    // 📦 Traer productos producidos
    const [productos] = await conn.query(`
      SELECT
        id_producto,
        cantidad_planeada
      FROM programacion_detalle
      WHERE id_programacion = ?
      AND cantidad_planeada > 0
    `, [id])

    if (!productos.length) {
      throw new Error('No hay producto listo para enviar')
    }

    // 🚚 Crear entrega
    const [entregaResult] = await conn.query(`
      INSERT INTO entregas (
        id_pedido,
        id_chofer,
        id_unidad,
        comentario,
        estado
      )
      VALUES (?, ?, ?, ?, 'en_ruta')
    `, [
      prog.id_pedido,
      id_chofer,
      id_unidad,
      comentario || null
    ])

    const id_entrega = entregaResult.insertId

    // 📦 Pasar productos a entrega
    for (const item of productos) {
      await conn.query(`
        INSERT INTO entrega_detalle (
          id_entrega,
          id_producto,
          cantidad_pedida,
          cantidad_entregada
        )
        VALUES (?, ?, ?, ?)
      `, [
        id_entrega,
        item.id_producto,
        item.cantidad_planeada,
        item.cantidad_planeada
      ])
    }

    // 🔄 Pedido a ruta
    await conn.query(`
      UPDATE pedidos
      SET estado = 'en_ruta',
          id_chofer = ?
      WHERE id_pedido = ?
    `, [
      id_chofer,
      prog.id_pedido
    ])

    // 🔄 Programación enviada
    await conn.query(`
      UPDATE programaciones_pedido
      SET estado = 'enviado'
      WHERE id_programacion = ?
    `, [id])

    await conn.commit()

    res.json({
      success: true,
      id_entrega,
      id_pedido: prog.id_pedido
    })

  } catch (err) {
    await conn.rollback()

    res.status(500).json({
      error: err.message
    })

  } finally {
    conn.release()
  }
})

app.post('/produccion', async (req, res) => {
  try {
    const { datos, rol, fecha } = req.body

    if (!Array.isArray(datos)) {
      return res.status(400).json({ error: 'datos inválidos' })
    }

   const fechaFinal =
   fecha ||
   new Date().toLocaleDateString('en-CA', {
   timeZone: 'America/Mexico_City'
  })

    // VALIDAR PRIMERO
    for (const item of datos) {
      if (!item.id_producto) {
        return res.status(400).json({ error: 'id_producto faltante' })
      }
      if (item.cantidad == null || isNaN(item.cantidad)) {
        return res.status(400).json({ error: 'cantidad inválida' })
      }
    }

    // INSERT MASIVO
    await Promise.all(datos.map(item => {
      return db.query(`
        INSERT INTO produccion_diaria 
        (id_producto, fecha, cantidad, capturado_por)
        VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE 
        cantidad = cantidad + VALUES(cantidad),
        capturado_por = VALUES(capturado_por)
      `, [
        item.id_producto,
        fechaFinal,
        item.cantidad,
        rol || 'supervisor'
      ])
    }))

    res.json({ ok: true })

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.get('/produccion/calendario-anual', async (req, res) => {
  try {
    // 🔥 1. Convertir y validar año
    const anio = Number(req.query.anio)

    if (!anio || isNaN(anio)) {
      return res.status(400).json({ error: 'Año inválido' })
    }

    // 🔥 2. Rango de fechas
    const inicio = `${anio}-01-01`
    const fin = `${anio}-12-31`

    // 🔥 3. Query segura (evita problemas de hora)
    const [rows] = await db.query(`
      SELECT DISTINCT DATE(fecha) as fecha
      FROM produccion_diaria
      WHERE fecha BETWEEN ? AND ?
    `, [inicio, fin])

    // 🔥 4. Set de días capturados (SIN timezone bug)
    const diasCapturados = new Set(
      rows
        .filter(r => r.fecha)
        .map(r => {
          const f = new Date(r.fecha)
          if (isNaN(f)) return null

          const year = f.getFullYear()
          const month = String(f.getMonth() + 1).padStart(2, '0')
          const day = String(f.getDate()).padStart(2, '0')

          return `${year}-${month}-${day}`
        })
        .filter(Boolean)
    )

    // 🔥 5. Construir calendario completo
    const resultado = {}

    for (let mes = 1; mes <= 12; mes++) {
      const mesStr = String(mes).padStart(2, '0')
      const totalDias = new Date(anio, mes, 0).getDate()

      resultado[mesStr] = []

      for (let d = 1; d <= totalDias; d++) {
        const dia = String(d).padStart(2, '0')
        const fecha = `${anio}-${mesStr}-${dia}`

        resultado[mesStr].push({
          dia: d,
          fecha,
          capturado: diasCapturados.has(fecha)
        })
      }
    }

    // ✅ 6. Respuesta limpia
    res.json(resultado)

  } catch (err) {
    console.error('❌ ERROR CALENDARIO:', err)
    res.status(500).json({ error: err.message })
  }
})

app.get('/produccion/validar', async (req, res) => {
  try {
    // 🔓 YA NO VALIDAMOS NADA
    // Siempre dejamos trabajar libremente

    return res.json({
      faltaAyer: false
    })

  } catch (error) {
    console.error('Error validar producción:', error)
    res.status(500).json({ error: 'Error en validación' })
  }
})

app.get('/produccion/reporte', async (req, res) => {
  try {
    const { fechaInicio, fechaFin, idProducto } = req.query

    if (!fechaInicio || !fechaFin) {
      return res.status(400).json({
        error: 'fechaInicio y fechaFin son obligatorias'
      })
    }

    let sql = `
      SELECT
        DATE_FORMAT(pd.fecha,'%Y-%m-%d') AS fecha,
        pd.id_producto,
        p.nombre,
        SUM(pd.cantidad) AS cantidad
      FROM produccion_diaria pd
      INNER JOIN productos p
        ON p.id_producto = pd.id_producto
      WHERE pd.fecha BETWEEN ? AND ?
    `

    const params = [fechaInicio, fechaFin]

   if (idProducto && idProducto !== 'todos') {

  const ids = idProducto.split(',')

  sql += `
    AND pd.id_producto IN (${ids.map(() => '?').join(',')})
  `

  params.push(...ids)
}

    sql += `
      GROUP BY pd.fecha, pd.id_producto, p.nombre
      ORDER BY p.nombre, pd.fecha
    `

    console.log('SQL:', sql)
    console.log('PARAMS:', params)
    
    const [rows] = await db.query(sql, params)

    res.json(rows)

  } catch (err) {
  console.error('ERROR REPORTE PRODUCCION:')
  console.error(err)

  res.status(500).json({
    error: err.message
  })
}
})


//OBTENER PRODUCCION DEL DIA 
app.get('/produccion/:fecha', async (req, res) => {
  try {
    const { fecha } = req.params

    const [rows] = await db.query(`
      SELECT 
        p.id_producto,
        p.nombre,
        COALESCE(pd.cantidad, 0) AS producido
      FROM productos p
      LEFT JOIN produccion_diaria pd
        ON pd.id_producto = p.id_producto
        AND pd.fecha = ?
      WHERE p.activo = 1
    `, [fecha])

    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Endpoint POST /api/prestamos
app.post('/api/prestamos', async (req, res) => {
  const {
    prestamista,
    tipo_deuda = 'FINANCIEROS',
    monto_original,          // Capital real recibido en Caja/Banco (ej. 10.00)
    monto_cuota_sugerida,    // Cuota negociada por periodo (ej. 1.30)
    plazos_meses,            // Número de pagos (ej. 10)
    frecuencia = 'MENSUAL',
    fecha_primer_pago,
    color_identificador = '#007bff',
    cuenta_destino,          // 'EFECTIVO' o 'TRANSFERENCIA'
    cuenta_bancaria_destino
  } = req.body;

  try {
    // 1. Lógica financiera: Deuda total con intereses
    const monto_total_pagar = Number(monto_cuota_sugerida) * Number(plazos_meses);
    
    // 2. El saldo pendiente arranca con el valor total a pagar
    const saldo_pendiente = monto_total_pagar;

    // 3. Clasificación automática de pasivo
    const clasificacion_pasivo = Number(plazos_meses) <= 12 ? 'CIRCULANTE' : 'FIJO';

    const query = `
      INSERT INTO prestamos (
        prestamista, 
        tipo_deuda, 
        clasificacion_pasivo, 
        monto_original, 
        monto_total_pagar,
        saldo_pendiente, 
        plazos_meses, 
        frecuencia, 
        monto_cuota_sugerida, 
        fecha_primer_pago, 
        color_identificador, 
        cuenta_destino, 
        cuenta_bancaria_destino
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    await db.query(query, [
      prestamista,
      tipo_deuda,
      clasificacion_pasivo,
      monto_original,          // $10.00 -> Para caja/bancos
      monto_total_pagar,       // $13.00 -> Deuda total contrato
      saldo_pendiente,         // $13.00 -> Saldo inicial que irá bajando
      plazos_meses,
      frecuencia,
      monto_cuota_sugerida,    // $1.30 -> Abono por período
      fecha_primer_pago,
      color_identificador,
      cuenta_destino,
      cuenta_bancaria_destino || null
    ]);

    res.status(201).json({ message: "Deuda registrada exitosamente" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al registrar la deuda" });
  }
});


app.get('/api/prestamos', async (req, res) => {
  try {
    // 1. Obtener los préstamos junto con la suma abonada y el conteo de periodos pagados
    const [prestamos] = await db.query(`
      SELECT 
        p.*,
        COALESCE(SUM(a.monto_abonado), 0) AS monto_pagado,
        COUNT(DISTINCT a.numero_periodo) AS total_abonos
      FROM prestamos p
      LEFT JOIN prestamos_abonos a ON p.id_prestamo = a.id_prestamo
      GROUP BY p.id_prestamo
      ORDER BY p.estatus ASC, p.fecha_registro DESC
    `);

    // Recalcular la clasificación de pasivo según los meses/periodos restantes
    const prestamosProcesados = prestamos.map(p => {
      const plazosTotales = Number(p.plazos_meses || 0);
      const abonosRealizados = Number(p.total_abonos || 0);
      const plazosRestantes = Math.max(0, plazosTotales - abonosRealizados);

      return {
        ...p,
        plazos_restantes: plazosRestantes,
        clasificacion_pasivo: plazosRestantes <= 12 ? 'CIRCULANTE' : 'FIJO'
      };
    });

    // 2. Obtener todos los abonos registrados por periodo para el mapa
    const [abonos] = await db.query(`SELECT id_prestamo, numero_periodo, monto_abonado FROM prestamos_abonos`);
    const abonosMap = new Set(abonos.map(a => `${a.id_prestamo}_${a.numero_periodo}`));

    const eventosCalendario = [];

    prestamosProcesados.forEach((p) => {
      const fechaBase = new Date(p.fecha_primer_pago);
      const cuotaMonto = parseFloat(p.monto_cuota_sugerida || 0);
      let bolsaAbonadaDisponible = parseFloat(p.monto_pagado || 0);
      const esPrestamoLiquidado = p.estatus === 'LIQUIDADO' || parseFloat(p.saldo_pendiente) === 0;
      const esDiversos = p.tipo_deuda === 'DIVERSOS'; // Identificador para créditos diversos (unidades)

      for (let i = 0; i < p.plazos_meses; i++) {
        const fechaEvento = new Date(fechaBase);
        const numeroPeriodo = i + 1;
        
        // Calcular fecha según frecuencia
        if (p.frecuencia === 'SEMANAL') {
          fechaEvento.setDate(fechaBase.getDate() + i * 7);
        } else if (p.frecuencia === 'QUINCENAL') {
          fechaEvento.setDate(fechaBase.getDate() + i * 15);
        } else {
          // MENSUAL por defecto
          fechaEvento.setMonth(fechaBase.getMonth() + i);
        }

        // Evaluar si esta cuota individual está saldada
        let estaAbonado = abonosMap.has(`${p.id_prestamo}_${numeroPeriodo}`);

        if (!estaAbonado) {
          if (esPrestamoLiquidado) {
            estaAbonado = true;
          } else if (!esDiversos && cuotaMonto > 0 && bolsaAbonadaDisponible >= (numeroPeriodo * cuotaMonto)) {
            // La lógica original de bolsa acumulada se mantiene intacta SOLO para Financieros / Proveedores con cuota fija > 0
            estaAbonado = true;
          }
        }

        eventosCalendario.push({
          id_prestamo: p.id_prestamo,
          prestamista: p.prestamista,
          numero_nota: p.numero_nota,
          numero_periodo: numeroPeriodo,
          monto_sugerido: p.monto_cuota_sugerida,
          fecha_programada: fechaEvento.toISOString().split('T')[0],
          color: p.color_identificador,
          estatus_prestamo: p.estatus,
          pagado: estaAbonado,
          estatus_cuota: estaAbonado ? 'ABONADO' : 'PENDIENTE'
        });
      }
    });

    res.json({ prestamos: prestamosProcesados, eventosCalendario });
  } catch (err) {
    console.error('Error al consultar préstamos:', err);
    res.status(500).json({ error: err.message });
  }
});


// 3. REGISTRAR ABONO Y VINCULAR CON FLUJO DE EGRESOS (CON GUARDRAIL DE SOBREPAGO)
app.post('/api/prestamos/abono', async (req, res) => {
  const conn = await db.getConnection();
  try {
    const {
      id_prestamo,
      numero_periodo,
      monto_abonado,
      origen_pago,
      cuenta_bancaria_salida,
      responsable_pago,
      num_comprobante,
      fecha_abono,
      id_categoria_egreso,
      permitir_sobrepago // FLAG DE SEGURIDAD (boolean: true / false)
    } = req.body;

    if (!id_prestamo || !monto_abonado || !origen_pago || !responsable_pago || !fecha_abono) {
      return res.status(400).json({ error: 'Faltan datos obligatorios para el abono' });
    }

    const abonoNum = parseFloat(monto_abonado);

    await conn.beginTransaction();

    // A) Obtener datos del préstamo actual
    const [rowsP] = await conn.query(`SELECT * FROM prestamos WHERE id_prestamo = ? FOR UPDATE`, [id_prestamo]);
    if (!rowsP.length) {
      await conn.rollback();
      return res.status(404).json({ error: 'Préstamo no encontrado' });
    }
    const prestamo = rowsP[0];

    const saldoPendienteActual = parseFloat(prestamo.saldo_pendiente);
    const cuotaSugerida = parseFloat(prestamo.monto_cuota_sugerida);

    // =========================================================================
    // GUARDRAIL / SEGURO EN BACKEND DE SOBREPAGO
    // =========================================================================
    // Detectamos si el abono supera la cuota sugerida O supera la deuda total restante
    const excedeCuota = abonoNum > cuotaSugerida;
    const excedeDeudaTotal = abonoNum > saldoPendienteActual;

    if ((excedeCuota || excedeDeudaTotal) && !permitir_sobrepago) {
      await conn.rollback();
      return res.status(400).json({
        requiere_confirmacion: true,
        code: 'EXCEEDS_EXPECTED_AMOUNT',
        monto_ingresado: abonoNum,
        cuota_esperada: cuotaSugerida,
        saldo_pendiente: saldoPendienteActual,
        error: `El abono de $${abonoNum.toFixed(2)} excede el monto esperado ($${cuotaSugerida.toFixed(2)}). Requiere confirmación explícita.`
      });
    }
    // =========================================================================

    // B) Registrar el abono en prestamos_abonos
    const [resAbono] = await conn.query(
      `INSERT INTO prestamos_abonos 
       (id_prestamo, numero_periodo, monto_abonado, origen_pago, cuenta_bancaria_salida, responsable_pago, num_comprobante, fecha_abono)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id_prestamo,
        numero_periodo || 1,
        abonoNum,
        origen_pago,
        cuenta_bancaria_salida || null,
        responsable_pago.toUpperCase(),
        num_comprobante || null,
        fecha_abono
      ]
    );

    const idAbono = resAbono.insertId;

    // C) Registrar automáticamente la salida en flujo_egresos
    const conceptoEgreso = `ABONO CUOTA #${numero_periodo || 1} - PRESTAMO ${prestamo.prestamista} (RESP: ${responsable_pago.toUpperCase()})`;
    
    const [resEgreso] = await conn.query(
      `INSERT INTO flujo_egresos 
       (id_categoria, monto, origen_pago, cuenta_bancaria, concepto, num_comprobante, id_prestamo_abono)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id_categoria_egreso || 1,
        abonoNum,
        origen_pago,
        cuenta_bancaria_salida || null,
        conceptoEgreso,
        num_comprobante || null,
        idAbono
      ]
    );

    // Actualizar referencia inversa en prestamos_abonos
    await conn.query(
      `UPDATE prestamos_abonos SET id_egreso_relacionado = ? WHERE id_abono = ?`,
      [resEgreso.insertId, idAbono]
    );

    // D) Actualizar saldo del préstamo, clasificación de pasivo y estatus a LIQUIDADO si llega a <= 0
    const nuevoSaldo = Math.max(0, saldoPendienteActual - abonoNum);
    const nuevoEstatus = nuevoSaldo === 0 ? 'LIQUIDADO' : 'ACTIVO';

    // Obtener total de abonos para actualizar clasificación en BD
    const [[{ total_abonos }]] = await conn.query(
      `SELECT COUNT(DISTINCT numero_periodo) AS total_abonos FROM prestamos_abonos WHERE id_prestamo = ?`,
      [id_prestamo]
    );

    const plazosRestantes = Math.max(0, Number(prestamo.plazos_meses) - Number(total_abonos));
    const nuevaClasificacion = plazosRestantes <= 12 ? 'CIRCULANTE' : 'FIJO';

    await conn.query(
      `UPDATE prestamos SET saldo_pendiente = ?, estatus = ?, clasificacion_pasivo = ? WHERE id_prestamo = ?`,
      [nuevoSaldo, nuevoEstatus, nuevaClasificacion, id_prestamo]
    );

    await conn.commit();
    res.json({ 
      success: true, 
      id_abono: idAbono, 
      nuevo_saldo: nuevoSaldo, 
      estatus: nuevoEstatus 
    });
  } catch (err) {
    await conn.rollback();
    console.error('Error al registrar abono:', err);
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});




// 4. HISTORIAL DE ABONOS DE UN PRÉSTAMO
app.get('/api/prestamos/:id/historial', async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.query(
      `SELECT a.*, p.prestamista 
       FROM prestamos_abonos a
       INNER JOIN prestamos p ON p.id_prestamo = a.id_prestamo
       WHERE a.id_prestamo = ?
       ORDER BY a.fecha_abono DESC, a.fecha_registro DESC`,
      [id]
    );

    res.json(rows);
  } catch (err) {
    console.error('Error al consultar historial de abonos:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/inventario-inicial', async (req, res) => {
  try {
    const { datos, periodo } = req.body

    if (!periodo) {
      return res.status(400).json({ error: 'Periodo requerido' })
    }

    if (!Array.isArray(datos)) {
      return res.status(400).json({ error: 'Datos inválidos' })
    }

    for (const item of datos) {
      if (!item.id_producto) continue

      await db.query(`
        INSERT INTO inventario_inicial (id_producto, periodo, cantidad)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE cantidad = VALUES(cantidad)
      `, [
        item.id_producto,
        periodo,
        item.cantidad || 0
      ])
    }

    res.json({ ok: true })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Error al guardar inventario' })
  }
})



app.get('/inventario-inicial/:periodo', async (req, res) => {
  try {
    const { periodo } = req.params

    const [rows] = await db.query(`
      SELECT 
        p.id_producto, 
        p.nombre, 
        IFNULL(i.cantidad, 0) as cantidad
      FROM productos p
      LEFT JOIN inventario_inicial i 
        ON p.id_producto = i.id_producto 
        AND i.periodo = ?
      WHERE p.activo = 1
      ORDER BY p.nombre
    `, [periodo])

    res.json(rows)
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Error al obtener inventario' })
  }
})

// =============================
// REGISTRAR MERMA
// =============================
app.post('/mermas', async (req, res) => {
  try {
    const { id_producto, tipo_merma, cantidad, motivo } = req.body

    // Validaciones de campos obligatorios (incluyendo motivo)
    if (!id_producto || !tipo_merma || cantidad === undefined || !motivo || !motivo.trim()) {
      return res.status(400).json({ 
        error: 'Los campos id_producto, tipo_merma, cantidad y motivo son requeridos' 
      })
    }

    // Validar que tipo_merma sea uno de los valores ENUM permitidos
    const tiposPermitidos = ['produccion', 'almacen']
    if (!tiposPermitidos.includes(tipo_merma)) {
      return res.status(400).json({ 
        error: "El campo tipo_merma debe ser 'produccion' o 'almacen'" 
      })
    }

    // Validar cantidad positiva
    const cantidadNum = Number(cantidad)
    if (isNaN(cantidadNum) || cantidadNum <= 0) {
      return res.status(400).json({ error: 'La cantidad debe ser un número mayor a 0' })
    }

    await db.query(
      `
      INSERT INTO mermas (id_producto, tipo_merma, cantidad, motivo)
      VALUES (?, ?, ?, ?)
      `,
      [id_producto, tipo_merma, cantidadNum, motivo.trim()]
    )

    res.json({ 
      success: true, 
      message: 'Merma registrada exitosamente' 
    })

  } catch (err) {
    console.error('❌ ERROR AL REGISTRAR MERMA:', err)
    res.status(500).json({ error: err.message })
  }
})

// =============================
// OBTENER HISTORIAL DE MERMAS
// =============================
app.get('/mermas', async (req, res) => {
  try {
    const [rows] = await db.query(
      `
      SELECT 
        m.id_merma,
        m.id_producto,
        p.nombre AS producto,
        m.tipo_merma,
        m.cantidad,
        m.motivo,
        m.fecha_registro
      FROM mermas m
      INNER JOIN productos p ON p.id_producto = m.id_producto
      ORDER BY m.fecha_registro DESC
      `
    )

    res.json(rows)

  } catch (err) {
    console.error('❌ ERROR AL CONSULTAR MERMAS:', err)
    res.status(500).json({ error: err.message })
  }
})

// CONSULTA DE STOCK DE PRODUCTOS
app.get('/stock', async (req, res) => {
  try {
    const hoy = new Date()
    const anio = hoy.getFullYear()
    const mes = String(hoy.getMonth() + 1).padStart(2, '0')
    const periodo = `${anio}-${mes}`

    // 1. Calcular el período del mes anterior (YYYY-MM)
    const fechaMesAnterior = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)
    const anioAnt = fechaMesAnterior.getFullYear()
    const mesAnt = String(fechaMesAnterior.getMonth() + 1).padStart(2, '0')
    const periodoAnterior = `${anioAnt}-${mesAnt}`

    const [rows] = await db.query(
      `
      SELECT
        p.id_producto,
        p.nombre,

        /* Si no hay inventario inicial registrado para este mes, usa el saldo final del mes anterior */
        COALESCE(ii.inicial, 0) AS inicial,
        COALESCE(pd.producido, 0) AS producido,
        COALESCE(ed.salidas, 0) AS salidas,
        
        COALESCE(m.merma_produccion, 0) AS merma_produccion,
        COALESCE(m.merma_almacen, 0) AS merma_almacen,
        COALESCE(m.total_mermas, 0) AS total_mermas,

        /* Stock actual = Inventario Inicial + Producido - Salidas - Merma Almacén */
        (
          COALESCE(ii.inicial, 0)
          + COALESCE(pd.producido, 0)
          - COALESCE(ed.salidas, 0)
          - COALESCE(m.merma_almacen, 0)
        ) AS stock

      FROM productos p

      /* Inventario inicial: Prioriza el del mes actual; si no existe, calcula el Stock Final del mes anterior */
      LEFT JOIN (
        SELECT 
          p_sub.id_producto,
          COALESCE(
            inv_actual.cantidad, 
            (
              COALESCE(inv_ant.cantidad, 0) 
              + COALESCE(prod_ant.total_producido, 0) 
              - COALESCE(emb_ant.total_embarcado, 0) 
              - COALESCE(mer_ant.total_mermas, 0)
            )
          ) AS inicial
        FROM productos p_sub

        /* 1. Registro manual del mes actual */
        LEFT JOIN inventario_inicial inv_actual 
          ON p_sub.id_producto = inv_actual.id_producto AND inv_actual.periodo = ?

        /* 2. Registro del mes anterior */
        LEFT JOIN inventario_inicial inv_ant 
          ON p_sub.id_producto = inv_ant.id_producto AND inv_ant.periodo = ?

        /* 3. Producción del mes anterior */
        LEFT JOIN (
          SELECT id_producto, SUM(cantidad) AS total_producido
          FROM produccion_diaria
          WHERE DATE_FORMAT(fecha, '%Y-%m') = ?
          GROUP BY id_producto
        ) prod_ant ON p_sub.id_producto = prod_ant.id_producto

        /* 4. Embarques/Salidas del mes anterior */
        LEFT JOIN (
          SELECT ed_sub.id_producto, SUM(ed_sub.cantidad_entregada) AS total_embarcado
          FROM entrega_detalle ed_sub
          INNER JOIN entregas e_sub ON e_sub.id_entrega = ed_sub.id_entrega
          WHERE DATE_FORMAT(e_sub.fecha_salida, '%Y-%m') = ?
          GROUP BY ed_sub.id_producto
        ) emb_ant ON p_sub.id_producto = emb_ant.id_producto

        /* 5. Mermas del mes anterior */
        LEFT JOIN (
          SELECT id_producto, SUM(cantidad) AS total_mermas
          FROM mermas
          WHERE DATE_FORMAT(fecha_registro, '%Y-%m') = ?
          GROUP BY id_producto
        ) mer_ant ON p_sub.id_producto = mer_ant.id_producto
      ) ii
      ON ii.id_producto = p.id_producto

      /* Producción del período actual */
      LEFT JOIN (
        SELECT
          id_producto,
          SUM(cantidad) AS producido
        FROM produccion_diaria
        WHERE DATE_FORMAT(fecha, '%Y-%m') = ?
        GROUP BY id_producto
      ) pd
      ON pd.id_producto = p.id_producto

      /* Salidas del período actual */
      LEFT JOIN (
        SELECT
          ed.id_producto,
          SUM(ed.cantidad_entregada) AS salidas
        FROM entrega_detalle ed
        INNER JOIN entregas e
          ON e.id_entrega = ed.id_entrega
        WHERE DATE_FORMAT(e.fecha_salida, '%Y-%m') = ?
        GROUP BY ed.id_producto
      ) ed
      ON ed.id_producto = p.id_producto

      /* Mermas del período actual */
      LEFT JOIN (
        SELECT
          id_producto,
          SUM(CASE WHEN tipo_merma = 'produccion' THEN cantidad ELSE 0 END) AS merma_produccion,
          SUM(CASE WHEN tipo_merma = 'almacen' THEN cantidad ELSE 0 END) AS merma_almacen,
          SUM(cantidad) AS total_mermas
        FROM mermas
        WHERE DATE_FORMAT(fecha_registro, '%Y-%m') = ?
        GROUP BY id_producto
      ) m
      ON m.id_producto = p.id_producto

      WHERE p.activo = 1
      ORDER BY p.nombre
      `,
      [
        periodo,         // inv_actual
        periodoAnterior, // inv_ant
        periodoAnterior, // prod_ant
        periodoAnterior, // emb_ant
        periodoAnterior, // mer_ant
        periodo,         // pd (actual)
        periodo,         // ed (actual)
        periodo          // m (actual)
      ]
    )

    res.json(rows)

  } catch (err) {
    console.error('❌ ERROR AL OBTENER STOCK:', err)
    res.status(500).json({ error: err.message })
  }
})

// =============================
// SERVER
// =============================
const PORT = process.env.PORT || 3000
app.listen(PORT, () => {
  console.log('ERP corriendo en puerto', PORT)
})
