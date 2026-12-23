import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import logo from '../assets/TRANSPARENTE.png'
import ProductosPedido from '../components/ProductosPedido'

const API = 'https://erp-proyecto-production.up.railway.app'

const QUIENES_ENTREGAN = [
  'Natanael Rivera',
  'Alejandro Fernandez',
  'Giovanni Alvarez',
  'Yahir Alvarez'
]

const CUENTAS_DESTINO = [
  { value: 'fiscal', label: 'Fiscal' },
  { value: 'yair', label: 'Yair' },
  { value: 'rosario', label: 'Rosario' },
  { value: 'giovanny', label: 'Giovanni' },
  { value: 'natanael', label: 'Natanael' }
]

const ESTILOS_SEMAFORO = {
  rojo: {
    backgroundColor: '#fde8e8',
    border: '1px solid #f5b7b1',
    badgeBg: '#c0392b',
    badgeText: 'Bloqueado'
  },
  azul: {
    backgroundColor: '#e3f2fd',
    border: '1px solid #90caf9',
    badgeBg: '#1565c0',
    badgeText: 'Habilitado (1 pedido)'
  },
  amarillo: {
    backgroundColor: '#fff9db',
    border: '1px solid #ffe066',
    badgeBg: '#b7791f',
    badgeText: 'Saldo >= $80,000'
  },
  normal: {
    backgroundColor: '#ffffff',
    border: '1px solid #e5e7eb',
    badgeBg: '#4a5568',
    badgeText: 'Normal'
  }
}

const RESPONSIVE_CSS = `
  .pedidos-page, .pedidos-page * {
    box-sizing: border-box;
  }
  .pedidos-toolbar {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 12px;
  }
  .pedidos-filtro {
    flex: 1 1 280px;
    max-width: 520px;
    padding: 10px 12px;
    font-size: 14px;
    border-radius: 6px;
    border: 1px solid #cbd5e0;
    background: #fff;
  }
  .pedidos-btn-refresh {
    padding: 10px 14px;
    border-radius: 6px;
    border: 1px solid #071849;
    background: #fff;
    color: #071849;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .pedidos-header-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.6fr) 92px 136px minmax(0, 1.4fr) 195px;
    align-items: center;
    gap: 14px;
    padding: 0 16px 8px 16px;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #64748b;
  }
  .pedidos-row {
    display: grid;
    grid-template-columns: minmax(0, 1.6fr) 92px 136px minmax(0, 1.4fr) 195px;
    align-items: center;
    gap: 14px;
    padding: 14px 16px;
    border-radius: 8px;
    margin-bottom: 8px;
    cursor: pointer;
    transition: transform 0.12s ease, box-shadow 0.12s ease;
  }
  .pedidos-row:hover {
    box-shadow: 0 2px 8px rgba(7, 24, 73, 0.08);
  }
  .pedidos-cell-label {
    display: none;
    font-size: 11px;
    color: #555;
    margin-bottom: 2px;
  }
  .pedidos-num {
    font-variant-numeric: tabular-nums;
  }
  .pedidos-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    flex-wrap: wrap;
  }
  .pedidos-modal-card {
    background: #fff;
    padding: 20px;
    border-radius: 10px;
    width: 100%;
    max-width: 520px;
    max-height: 85vh;
    overflow-y: auto;
  }
  @media (max-width: 900px) {
    .pedidos-header-grid {
      display: none;
    }
    .pedidos-row {
      grid-template-columns: 1fr 1fr;
      gap: 10px 12px;
      padding: 12px 14px;
    }
    .pedidos-cliente-col {
      grid-column: 1 / -1;
    }
    .pedidos-folios-col {
      grid-column: 1 / -1;
    }
    .pedidos-actions {
      grid-column: 1 / -1;
      justify-content: flex-start;
      padding-top: 4px;
      border-top: 1px dashed rgba(0, 0, 0, 0.12);
    }
    .pedidos-cell-label {
      display: block;
    }
  }
  @media (max-width: 600px) {
    .pedidos-page {
      padding: 14px !important;
    }
    .pedidos-field {
      width: 100% !important;
      max-width: 100% !important;
    }
    .pedidos-btn-refresh {
      width: 100%;
    }
  }
`

const styles = {
  page: { backgroundColor: '#ffffff', minHeight: '100vh', padding: '20px', fontFamily: 'Arial, sans-serif', overflowX: 'hidden' },
  header: { marginBottom: '20px' },
  backButton: { display: 'inline-flex', alignItems: 'center', padding: '10px 14px', fontSize: '14px', backgroundColor: '#fff', color: '#8B1E1E', border: '1px solid #8B1E1E', borderRadius: '6px', cursor: 'pointer' },
  logo: { display: 'block', width: '100px', marginTop: '10px' },
  title: { marginTop: '20px', marginBottom: '15px', color: '#071849', fontWeight: 'bold' },
  section: { marginBottom: '15px' },
  label: { fontSize: '14px', marginBottom: '4px', display: 'block' },
  field: { width: '260px', maxWidth: '100%', padding: '8px 10px', fontSize: '14px', borderRadius: '6px', border: '1px solid #8B1E1E', boxSizing: 'border-box' },
  clienteTexto: { fontSize: '14px', marginBottom: '15px' },
  total: { marginTop: '15px', color: '#071849' },
  guardar: { marginTop: '10px', padding: '10px 16px', fontSize: '14px', backgroundColor: '#8B1E1E', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' },
  listaClientesBox: { marginTop: '14px', width: '100%', maxWidth: '1180px' },
  btnHabilitar: { padding: '7px 12px', fontSize: '12px', fontWeight: 'bold', backgroundColor: '#071849', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', whiteSpace: 'nowrap' }
}

function Pedidos() {
  const [cliente, setCliente] = useState(null)
  const [tipoPedido, setTipoPedido] = useState('')
  const [diasCredito, setDiasCredito] = useState(0)
  const [total, setTotal] = useState(0)
  const [productos, setProductos] = useState([])
  const [catalogoProductos, setCatalogoProductos] = useState([])
  const [rutas, setRutas] = useState([])
  const [idRuta, setIdRuta] = useState('')
  const [vendedores, setVendedores] = useState([])
  const [idVendedor, setIdVendedor] = useState('')
  const [modalPreview, setModalPreview] = useState(false)
  const [guardandoPedido, setGuardandoPedido] = useState(false)
  const [pedidoGuardado, setPedidoGuardado] = useState(null)
  const [pedidoYaGuardado, setPedidoYaGuardado] = useState(false)
  const [pedidoUrl, setPedidoUrl] = useState('')
  const navigate = useNavigate()
  const [mensajeLento, setMensajeLento] = useState(false)

  // Estados para semáforo de crédito y habilitación
  const [clientesCredito, setClientesCredito] = useState([])
  const [filtroCliente, setFiltroCliente] = useState('')
  const [cargandoCredito, setCargandoCredito] = useState(false)
  const [habilitandoId, setHabilitandoId] = useState(null)
  const [modalHabilitarCliente, setModalHabilitarCliente] = useState(null)
  const [usuarioHabilitar, setUsuarioHabilitar] = useState('')
  const [passwordHabilitar, setPasswordHabilitar] = useState('')

  // Estados para "Pedido ya pagado"
  const [yaPagado, setYaPagado] = useState(false)
  const [folio, setFolio] = useState('')
  const [metodoPago, setMetodoPago] = useState('')
  const [cuentaDestino, setCuentaDestino] = useState('')
  const [quienEntrega, setQuienEntrega] = useState('')

  const resetEstadosYaPagado = () => {
    setYaPagado(false)
    setFolio('')
    setMetodoPago('')
    setCuentaDestino('')
    setQuienEntrega('')
  }

  // ================= CARGAR SEMÁFORO DE CRÉDITO =================
  const cargarClientesCredito = async (busqueda = '') => {
    setCargandoCredito(true)
    try {
      const url = busqueda.trim()
        ? `${API}/clientes/credito-pedidos?q=${encodeURIComponent(busqueda.trim())}`
        : `${API}/clientes/credito-pedidos`

      const res = await fetch(url)
      if (!res.ok) throw new Error('No se pudo cargar el semáforo de crédito')
      const data = await res.json()
      setClientesCredito(Array.isArray(data) ? data : [])
    } catch (error) {
      console.error(error)
      try {
        const resFallback = await fetch(`${API}/clientes`)
        const base = await resFallback.json()
        setClientesCredito(
          (Array.isArray(base) ? base : []).map(c => ({
            ...c,
            estado_credito: 'normal',
            total_notas_pendientes: 0,
            saldo_pendiente_total: 0
          }))
        )
      } catch (errFallback) {
        console.error(errFallback)
      }
    } finally {
      setCargandoCredito(false)
    }
  }

  // ================= CARGAR CATÁLOGOS =================
  useEffect(() => {
    const cargarDatos = async () => {
      try {
        const [resRutas, resVendedores] = await Promise.all([
          fetch(`${API}/rutas`),
          fetch(`${API}/vendedores`)
        ])

        const rutasData = await resRutas.json()
        const vendedoresData = await resVendedores.json()

        setRutas(rutasData)
        setVendedores(vendedoresData)
      } catch (error) {
        console.error(error)
        alert('Error cargando datos')
      }
    }

    cargarDatos()
    cargarClientesCredito()
  }, [])

  useEffect(() => {
    const cargarProductosCliente = async () => {
      if (!cliente) return

      try {
        const res = await fetch(
          `${API}/clientes/${cliente.id_cliente}/precios`
        )

        const data = await res.json()

        setCatalogoProductos(data)
        setProductos([])
        setTotal(0)
      } catch (error) {
        console.error(error)
        alert('Error cargando productos del cliente')
      }
    }

    cargarProductosCliente()
  }, [cliente])

  // ================= SELECCIÓN CON REGLAS DE CRÉDITO =================
  const seleccionarClienteConReglas = async (clienteBase) => {
    let info = clienteBase

    if (!info.estado_credito) {
      const match = clientesCredito.find(
        x => Number(x.id_cliente) === Number(clienteBase.id_cliente)
      )
      if (match) info = { ...clienteBase, ...match }
    }

    const estado = info.estado_credito || 'normal'

    if (estado === 'rojo') {
      alert(
        '⚠️ Favor de comunicarse con el programador para habilitar la creación de pedidos de dicho cliente.'
      )
      return
    }

    if (estado === 'amarillo') {
      const saldoFmt = Number(info.saldo_pendiente_total || 0).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })
      const ok = window.confirm(
        `Este cliente tiene un saldo pendiente de $${saldoFmt} ¿está seguro de que desea crear un pedido nuevo para este cliente?`
      )
      if (!ok) return
    }

    setCliente({
      ...info,
      nombre: info.nombre || info.nombre_completo || ''
    })
    setIdRuta(info.id_ruta || '')
    resetEstadosYaPagado()
  }

  // ================= HABILITAR 1 PEDIDO (MODAL PARA PASSWORD MANAGER) =================
  const handleHabilitarCliente = (e, c) => {
    e.stopPropagation()
    setUsuarioHabilitar('')
    setPasswordHabilitar('')
    setModalHabilitarCliente(c)
  }

  const confirmarHabilitacionModal = async (e) => {
    e.preventDefault()
    if (!modalHabilitarCliente) return

    const usuarioLimpio = usuarioHabilitar.trim()
    if (!usuarioLimpio) {
      alert('❌ Ingrese el usuario.')
      return
    }
    if (!passwordHabilitar) {
      alert('❌ Ingrese la contraseña.')
      return
    }

    const confirmar = window.confirm('¿Está seguro de habilitar a este cliente para 1 pedido?')
    if (!confirmar) return

    const clienteObjetivo = modalHabilitarCliente
    setHabilitandoId(clienteObjetivo.id_cliente)

    try {
      const res = await fetch(`${API}/clientes/${clienteObjetivo.id_cliente}/habilitar-pedido`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario: usuarioLimpio, password: passwordHabilitar })
      })

      const data = await res.json()
      if (!res.ok) {
        alert(`❌ ${data.error || 'No se pudo habilitar el cliente'}`)
        return
      }

      setModalHabilitarCliente(null)
      setUsuarioHabilitar('')
      setPasswordHabilitar('')
      alert('✅ Cliente habilitado para 1 solo pedido (marcado en azul).')
      await cargarClientesCredito(filtroCliente)
    } catch (err) {
      alert(`❌ ${err.message}`)
    } finally {
      setHabilitandoId(null)
    }
  }

  const validarDatosYaPagado = () => {
    if (!yaPagado) return true

    if (!folio.trim()) {
      alert('Debe ingresar el número de Folio / Nota para un pedido ya pagado')
      return false
    }

    if (!metodoPago) {
      alert('Debe seleccionar el método de pago')
      return false
    }

    if (metodoPago === 'transferencia' && !cuentaDestino) {
      alert('Debe seleccionar la cuenta destino para la transferencia')
      return false
    }

    if (!quienEntrega) {
      alert('Debe seleccionar quién entrega / registra el pago')
      return false
    }

    return true
  }

  const abrirVistaPrevia = () => {
    const productosValidos = productos.filter(
      p => Number(p.cantidad) > 0
    )

    if (
      !cliente ||
      !tipoPedido ||
      !idRuta ||
      !idVendedor ||
      productosValidos.length === 0
    ) {
      alert('Complete todos los campos obligatorios')
      return
    }

    if (!validarDatosYaPagado()) return

    setModalPreview(true)
  }

  // ================= GUARDAR PEDIDO =================
  const guardarPedido = async () => {
    if (pedidoYaGuardado) {
      alert(
        `⚠️ Este pedido ya fue guardado con el folio #${pedidoGuardado}`
      )
      return
    }
    if (guardandoPedido) return

    setGuardandoPedido(true)
    setMensajeLento(false)

    const timeout = setTimeout(() => {
      setMensajeLento(true)
    }, 15000)

    const productosValidos = productos.filter(
      p => Number(p.cantidad) > 0
    )

    if (
      !cliente ||
      !tipoPedido ||
      !idRuta ||
      !idVendedor ||
      productosValidos.length === 0
    ) {
      clearTimeout(timeout)
      setGuardandoPedido(false)
      setMensajeLento(false)
      alert('Complete todos los campos obligatorios')
      return
    }

    if (!validarDatosYaPagado()) {
      clearTimeout(timeout)
      setGuardandoPedido(false)
      setMensajeLento(false)
      return
    }

    const fechaHoy = new Date().toISOString().slice(0, 10)

    const nuevoPedido = {
      id_cliente: cliente.id_cliente,
      id_vendedor: Number(idVendedor),
      id_ruta: Number(idRuta),
      tipo_pedido: tipoPedido,
      dias_credito: tipoPedido === 'credito' ? diasCredito : 0,
      productos: productosValidos.map(p => ({
        id_producto: p.id_producto,
        cantidad: p.cantidad,
        precio: p.precio
      })),
      ya_pagado: Boolean(yaPagado),
      folio: yaPagado ? folio.trim() : null,
      pago: yaPagado
        ? {
            metodo: metodoPago,
            cuenta_destino: metodoPago === 'transferencia' ? cuentaDestino : null,
            id_usuario: Number(idVendedor),
            tipo_usuario: 'vendedor',
            nombre_usuario: quienEntrega,
            fecha_pago: fechaHoy
          }
        : null
    }

    try {
      const res = await fetch(`${API}/pedidos-completo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nuevoPedido)
      })

      const data = await res.json()

      if (!res.ok) {
        if (res.status === 403 && data.code === 'CLIENTE_BLOQUEADO') {
          throw new Error(`⚠️ ${data.error}`)
        }
        throw new Error(data.error || 'Error al guardar')
      }

      clearTimeout(timeout)

      setPedidoGuardado(data.id_pedido)
      setPedidoUrl(data.pedido_url)
      setPedidoYaGuardado(true)
      setGuardandoPedido(false)
      setMensajeLento(false)
    } catch (err) {
      clearTimeout(timeout)
      setGuardandoPedido(false)
      setMensajeLento(false)
      alert(`❌ ${err.message}`)
    }
  }

  const compartirWhatsApp = () => {
    if (!pedidoUrl) {
      alert('No existe la URL del pedido.')
      return
    }

    const mensaje = `
Hola, ¿qué tal?

Le compartimos la información de su pedido.

*Cliente:* ${cliente.nombre}

*Ver pedido:*
${pedidoUrl}

Por favor, confirme que los datos sean correctos.

Grupo Tekc agradece su preferencia.
`

    const url = `https://wa.me/?text=${encodeURIComponent(mensaje)}`
    window.location.assign(url)
  }

  const clientesFiltrados = clientesCredito.filter(c => {
    const q = filtroCliente.trim().toLowerCase()
    if (!q) return true
    return (
      String(c.nombre_completo || c.nombre || '').toLowerCase().includes(q) ||
      String(c.nombre_tienda || '').toLowerCase().includes(q) ||
      String(c.folios_notas || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="pedidos-page" style={styles.page}>
      <style>{RESPONSIVE_CSS}</style>

      <div style={styles.header}>
        <button
          style={styles.backButton}
          onClick={() => {
            if (cliente) {
              setCliente(null)
              setProductos([])
              setCatalogoProductos([])
              setTipoPedido('')
              setDiasCredito(0)
              setTotal(0)
              setIdRuta('')
              setIdVendedor('')
              resetEstadosYaPagado()
              setModalPreview(false)
              setPedidoYaGuardado(false)
              setPedidoGuardado(null)
              setPedidoUrl('')
              setGuardandoPedido(false)
              setMensajeLento(false)
              cargarClientesCredito(filtroCliente)
            } else {
              navigate('/')
            }
          }}
        >
          {cliente ? '⬅ Volver a clientes' : '⬅ Volver al menú'}
        </button>

        <img src={logo} alt="Logo" style={styles.logo} />
      </div>

      <h2 style={styles.title}>CREA UN NUEVO PEDIDO</h2>

      {!cliente ? (
        <div style={styles.listaClientesBox}>
          <div className="pedidos-toolbar">
            <input
              type="text"
              className="pedidos-filtro"
              placeholder="Buscar cliente, tienda o folio de nota..."
              value={filtroCliente}
              onChange={e => setFiltroCliente(e.target.value)}
            />
            <button
              type="button"
              className="pedidos-btn-refresh"
              onClick={() => cargarClientesCredito(filtroCliente)}
            >
              Actualizar semáforo
            </button>
          </div>

          {cargandoCredito ? (
            <p>Cargando estado de clientes...</p>
          ) : clientesFiltrados.length === 0 ? (
            <p>No se encontraron clientes con ese filtro.</p>
          ) : (
            <>
              <div className="pedidos-header-grid">
                <div>Tienda / Cliente</div>
                <div style={{ textAlign: 'center' }}>Notas pend.</div>
                <div style={{ textAlign: 'right' }}>Saldo pend.</div>
                <div>Folios</div>
                <div style={{ textAlign: 'right' }}>Estado</div>
              </div>

              {clientesFiltrados.map(c => {
                const estado = c.estado_credito || 'normal'
                const cfg = ESTILOS_SEMAFORO[estado] || ESTILOS_SEMAFORO.normal
                const saldoFmt = Number(c.saldo_pendiente_total || 0).toLocaleString('es-MX', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2
                })

                return (
                  <div
                    key={c.id_cliente}
                    className="pedidos-row"
                    onClick={() => seleccionarClienteConReglas(c)}
                    style={{
                      backgroundColor: cfg.backgroundColor,
                      border: cfg.border
                    }}
                  >
                    <div className="pedidos-cliente-col" style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 'bold', color: '#071849', fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.nombre_tienda || 'SIN TIENDA'}
                      </div>
                      <div style={{ fontSize: '12px', color: '#333', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.nombre_completo || c.nombre}
                      </div>
                    </div>

                    <div className="pedidos-num" style={{ fontSize: '13px', color: '#222', textAlign: 'center' }}>
                      <span className="pedidos-cell-label">Notas pend.</span>
                      <strong>{c.total_notas_pendientes || 0}</strong>
                    </div>

                    <div className="pedidos-num" style={{ fontSize: '13px', color: '#222', textAlign: 'right' }}>
                      <span className="pedidos-cell-label">Saldo pend.</span>
                      <strong>${saldoFmt}</strong>
                    </div>

                    <div className="pedidos-folios-col" style={{ fontSize: '12px', color: '#222', minWidth: 0, overflowWrap: 'anywhere' }}>
                      <span className="pedidos-cell-label">Folios</span>
                      <span>{c.folios_notas || '—'}</span>
                    </div>

                    <div className="pedidos-actions">
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          color: '#fff',
                          backgroundColor: cfg.badgeBg,
                          padding: '5px 10px',
                          borderRadius: '999px',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {cfg.badgeText}
                      </span>

                      {estado === 'rojo' && (
                        <button
                          type="button"
                          disabled={habilitandoId === c.id_cliente}
                          onClick={(e) => handleHabilitarCliente(e, c)}
                          style={styles.btnHabilitar}
                        >
                          {habilitandoId === c.id_cliente ? 'Habilitando...' : 'Habilitar'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </>
          )}
        </div>
      ) : (
        <>
          <div style={styles.clienteTexto}>
            <p style={{ margin: 0 }}>
              <strong>Cliente:</strong> {cliente.nombre}
            </p>

            <p style={{ margin: '4px 0 0 0' }}>
              <strong>Tienda:</strong> {cliente.nombre_tienda || cliente.tienda || ''}
            </p>

            <p style={{ margin: '4px 0 0 0' }}>
              <strong>Ruta:</strong>{' '}
              {rutas.find(r => r.id_ruta === Number(idRuta))?.nombre || ''}
            </p>
          </div>

          {/* VENDEDOR */}
          <div style={styles.section}>
            <label style={styles.label}><strong>Encargado de este pedido</strong></label>
            <select
              className="pedidos-field"
              style={styles.field}
              value={idVendedor}
              onChange={e => setIdVendedor(e.target.value)}
            >
              <option value="">Seleccione vendedor</option>
              {vendedores.map(v => (
                <option key={v.id_vendedor} value={v.id_vendedor}>
                  {v.nombre}
                </option>
              ))}
            </select>
          </div>

          <div style={styles.section}>
            <label style={styles.label}><strong>Indica el tipo de pedido</strong></label>
            <select
              className="pedidos-field"
              style={styles.field}
              value={tipoPedido}
              onChange={e => {
                const val = e.target.value
                setTipoPedido(val)
                if (val === 'credito') {
                  resetEstadosYaPagado()
                } else if (val === 'pago contra entrega') {
                  setDiasCredito(0)
                  resetEstadosYaPagado()
                } else if (val === 'ya_pagado') {
                  setDiasCredito(0)
                  setYaPagado(true)
                } else {
                  setDiasCredito(0)
                  resetEstadosYaPagado()
                }
              }}
            >
              <option value="">Seleccione</option>
              <option value="credito">PEDIDO A CREDITO</option>
              <option value="pago contra entrega">PAGO CONTRA ENTREGA</option>
              <option value="ya_pagado">PEDIDO LIQUIDADO</option>
            </select>
          </div>

          {/* CRÉDITO */}
          {tipoPedido === 'credito' && (
            <div style={styles.section}>
              <label style={styles.label}>Especifique los días de crédito otorgados.</label>
              <input
                type="number"
                className="pedidos-field"
                style={styles.field}
                value={diasCredito}
                onChange={e => setDiasCredito(Number(e.target.value))}
              />
            </div>
          )}

          {yaPagado && (
            <div
              style={{
                padding: '12px',
                border: '1px solid #8B1E1E',
                borderRadius: '8px',
                marginBottom: '15px',
                backgroundColor: '#fffafa',
                maxWidth: '520px'
              }}
            >
              <div style={styles.section}>
                <label style={styles.label}>Ingrese el número de folio</label>
                <input
                  type="text"
                  className="pedidos-field"
                  style={styles.field}
                  placeholder="Ej. 7755"
                  value={folio}
                  onChange={e => setFolio(e.target.value)}
                />
              </div>

              <div style={styles.section}>
                <label style={styles.label}>Método de pago *</label>
                <select
                  className="pedidos-field"
                  style={styles.field}
                  value={metodoPago}
                  onChange={e => {
                    const val = e.target.value
                    setMetodoPago(val)
                    if (val !== 'transferencia') {
                      setCuentaDestino('')
                    }
                  }}
                >
                  <option value="">Seleccione aqui</option>
                  <option value="efectivo">Efectivo</option>
                  <option value="transferencia">Transferencia</option>
                </select>
              </div>

              {metodoPago === 'transferencia' && (
                <div style={styles.section}>
                  <label style={styles.label}>Cuenta destino *</label>
                  <select
                    className="pedidos-field"
                    style={styles.field}
                    value={cuentaDestino}
                    onChange={e => setCuentaDestino(e.target.value)}
                  >
                    <option value="">Seleccione cuenta</option>
                    {CUENTAS_DESTINO.map(c => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div style={styles.section}>
                <label style={styles.label}>-- Selecciona quién recibio el pago -- *</label>
                <select
                  className="pedidos-field"
                  style={styles.field}
                  value={quienEntrega}
                  onChange={e => setQuienEntrega(e.target.value)}
                >
                  <option value="">-- Seleccionar aqui --</option>
                  {QUIENES_ENTREGAN.map(persona => (
                    <option key={persona} value={persona}>
                      {persona}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <ProductosPedido
            productosCatalogo={catalogoProductos}
            onTotalChange={setTotal}
            onProductosChange={setProductos}
          />

          <h3 style={styles.total}>Total: ${total}</h3>

          <button
            style={styles.guardar}
            onClick={abrirVistaPrevia}
          >
            Procesar Pedido
          </button>

          {modalPreview && (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.5)',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                padding: '12px',
                zIndex: 9999
              }}
            >
              <div className="pedidos-modal-card">
                <img
                  src={logo}
                  alt=""
                  style={{ width: 120 }}
                />

                <h3 style={{ textAlign: 'center' }}>
                  CONFIRMACIÓN DE PEDIDO
                </h3>

                <p>
                  <strong>Cliente:</strong> {cliente.nombre}
                </p>

                <p>
                  <strong>Vendedor:</strong>{' '}
                  {vendedores.find(
                    v => v.id_vendedor === Number(idVendedor)
                  )?.nombre}
                </p>

                <p>
                  <strong>Fecha:</strong>{' '}
                  {new Date().toLocaleDateString('es-MX')}
                </p>

                <p>
                  <strong>Tipo:</strong> {tipoPedido}
                </p>

                {yaPagado && (
                  <div
                    style={{
                      background: '#e6f4ea',
                      border: '1px solid #28a745',
                      color: '#155724',
                      padding: '10px',
                      borderRadius: '6px',
                      marginBottom: '10px'
                    }}
                  >
                    <strong>✅ ESTATUS: YA PAGADO</strong>
                    <p style={{ margin: '4px 0 0 0' }}>
                      <strong>Folio:</strong> {folio.trim()}
                    </p>
                    <p style={{ margin: '4px 0 0 0' }}>
                      <strong>Método de pago:</strong> {metodoPago}
                      {metodoPago === 'transferencia' && cuentaDestino ? ` (${cuentaDestino})` : ''}
                    </p>
                    <p style={{ margin: '4px 0 0 0' }}>
                      <strong>Recibio el pago:</strong> {quienEntrega}
                    </p>
                  </div>
                )}

                <p>
                  <strong>TOTAL RECIBIDO:</strong> ${total}
                </p>

                <hr />

                <div style={{ overflowX: 'auto' }}>
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      marginTop: 10
                    }}
                  >
                    <thead>
                      <tr>
                        <th style={{ border: '1px solid #ddd', padding: 8 }}>
                          Producto
                        </th>
                        <th style={{ border: '1px solid #ddd', padding: 8 }}>
                          Cantidad
                        </th>
                        <th style={{ border: '1px solid #ddd', padding: 8 }}>
                          Precio
                        </th>
                        <th style={{ border: '1px solid #ddd', padding: 8 }}>
                          Importe
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {productos
                        .filter(p => Number(p.cantidad) > 0)
                        .map(p => (
                          <tr key={p.id_producto}>
                            <td style={{ border: '1px solid #ddd', padding: 8 }}>
                              {p.nombre}
                            </td>

                            <td
                              style={{
                                border: '1px solid #ddd',
                                padding: 8,
                                textAlign: 'center'
                              }}
                            >
                              {p.cantidad}
                            </td>

                            <td
                              style={{
                                border: '1px solid #ddd',
                                padding: 8,
                                textAlign: 'right'
                              }}
                            >
                              ${Number(p.precio).toFixed(2)}
                            </td>

                            <td
                              style={{
                                border: '1px solid #ddd',
                                padding: 8,
                                textAlign: 'right'
                              }}
                            >
                              $
                              {(
                                Number(p.cantidad) *
                                Number(p.precio)
                              ).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>

                <h3
                  style={{
                    textAlign: 'right',
                    marginTop: 15,
                    color: '#071849'
                  }}
                >
                  Total: ${Number(total).toFixed(2)}
                </h3>

                {guardandoPedido && (
                  <div
                    style={{
                      marginTop: 15,
                      marginBottom: 15,
                      color: '#8B1E1E',
                      fontWeight: 'bold',
                      textAlign: 'center'
                    }}
                  >
                    ⏳ Guardando pedido...
                    <br />
                    No cierres esta ventana.
                  </div>
                )}

                {mensajeLento && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: 10,
                      background: '#FFF3CD',
                      color: '#856404',
                      borderRadius: 6
                    }}
                  >
                    ⚠️ El proceso está tardando más de lo esperado.
                    <br />
                    Verifique su conexión a Internet.
                    <br />
                    Si el problema continúa, vuelva a intentarlo en unos momentos.
                  </div>
                )}

                {pedidoYaGuardado ? (
                  <div
                    style={{
                      background: '#D4EDDA',
                      color: '#155724',
                      padding: 15,
                      borderRadius: 6,
                      marginTop: 15,
                      textAlign: 'center'
                    }}
                  >
                    <h3>✅ PEDIDO GUARDADO</h3>

                    <p>
                      Pedido #{pedidoGuardado} ha sido guardado correctamente.
                    </p>
                  </div>
                ) : (
                  <div
                    style={{
                      background: '#FFF3CD',
                      color: '#856404',
                      padding: 10,
                      borderRadius: 6,
                      marginTop: 15
                    }}
                  >
                    ⚠️ Verifique que su pedido sea correcto antes de guardarlo.
                  </div>
                )}

                <div
                  style={{
                    marginTop: 20,
                    display: 'flex',
                    justifyContent: 'flex-end',
                    flexWrap: 'wrap',
                    gap: 10
                  }}
                >
                  {pedidoYaGuardado && (
                    <button
                      onClick={compartirWhatsApp}
                      style={{
                        padding: '10px 16px',
                        background: '#25D366',
                        color: '#fff',
                        border: 'none',
                        borderRadius: 6,
                        cursor: 'pointer'
                      }}
                    >
                      📲 Compartir WhatsApp
                    </button>
                  )}

                  <button
                    disabled={guardandoPedido}
                    onClick={() => setModalPreview(false)}
                    style={{
                      padding: '10px 16px',
                      background: pedidoYaGuardado ? '#28A745' : '#6c757d',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 6,
                      cursor: 'pointer'
                    }}
                  >
                    {pedidoYaGuardado ? 'Aceptar' : 'Cerrar'}
                  </button>

                  {!pedidoYaGuardado && (
                    <button
                      disabled={guardandoPedido}
                      onClick={guardarPedido}
                      style={{
                        padding: '10px 16px',
                        background: '#8B1E1E',
                        color: '#fff',
                        border: 'none',
                        borderRadius: 6,
                        cursor: 'pointer'
                      }}
                    >
                      {guardandoPedido
                        ? 'Guardando pedido...'
                        : 'Guardar Pedido'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {modalHabilitarCliente && (
        <div
          onClick={() => !habilitandoId && setModalHabilitarCliente(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            padding: '12px',
            zIndex: 10000
          }}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={confirmarHabilitacionModal}
            autoComplete="on"
            style={{
              background: '#fff',
              padding: '20px',
              borderRadius: '10px',
              width: '100%',
              maxWidth: '400px',
              boxShadow: '0 10px 30px rgba(0,0,0,0.2)'
            }}
          >
            <h3 style={{ marginTop: 0, color: '#071849' }}>Habilitar 1 pedido</h3>
            <p style={{ fontSize: '13px', color: '#444', marginTop: 0 }}>
              <strong>{modalHabilitarCliente.nombre_tienda || 'SIN TIENDA'}</strong> —{' '}
              {modalHabilitarCliente.nombre_completo || modalHabilitarCliente.nombre}
            </p>

            <div style={styles.section}>
              <label style={styles.label}>Usuario</label>
              <input
                type="text"
                name="username"
                autoComplete="username"
                value={usuarioHabilitar}
                onChange={(e) => setUsuarioHabilitar(e.target.value)}
                placeholder="AdminHab!1"
                style={{ ...styles.field, width: '100%' }}
                required
              />
            </div>

            <div style={styles.section}>
              <label style={styles.label}>Contraseña</label>
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                value={passwordHabilitar}
                onChange={(e) => setPasswordHabilitar(e.target.value)}
                style={{ ...styles.field, width: '100%' }}
                required
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '16px' }}>
              <button
                type="button"
                disabled={habilitandoId === modalHabilitarCliente.id_cliente}
                onClick={() => setModalHabilitarCliente(null)}
                style={{
                  padding: '9px 14px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e0',
                  background: '#fff',
                  color: '#333',
                  cursor: 'pointer'
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={habilitandoId === modalHabilitarCliente.id_cliente}
                style={styles.btnHabilitar}
              >
                {habilitandoId === modalHabilitarCliente.id_cliente ? 'Habilitando...' : 'Habilitar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default Pedidos
