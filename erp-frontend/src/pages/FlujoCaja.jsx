import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import logo from '../assets/TRANSPARENTE.png'

const API = 'https://erp-proyecto-production.up.railway.app'

const vino = '#8B1E1E'

const obtenerFechaOperativa = (m) => {
  if (!m || typeof m !== 'object') return ''
  const tipo = String(m.tipo || '').toUpperCase()
  const raw =
    tipo === 'EGRESO' || tipo === 'GASTO TEMPORAL'
      ? m.fecha_hora || m.fecha
      : tipo === 'INGRESO'
      ? m.fecha_pago || m.fecha
      : tipo.includes('PRESTAMO') || tipo.includes('PRÉSTAMO')
      ? m.fecha_prestamo || m.fecha_hora || m.fecha_pago || m.fecha
      : m.fecha_hora || m.fecha_pago || m.fecha

  if (!raw) return ''
  const str = String(raw).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10)
  const d = new Date(str)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const styles = {
  page: { padding: 20, width: '85%', margin: '0 auto', textAlign: 'left', fontFamily: 'Arial, sans-serif' },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  leftSection: { flex: '1 1 0%', display: 'flex', justifyContent: 'flex-start' },
  centerSection: { flex: '2 1 0%', textAlign: 'center' },
  rightSection: { flex: '1 1 0%', display: 'flex', justifyContent: 'flex-end' },
  mainTitle: { color: vino, fontSize: 48, fontWeight: '900', letterSpacing: 2, margin: 0 },
  subTitle: { color: vino, fontSize: 32, fontWeight: '800', letterSpacing: 1.5, margin: '30px 0 15px 0', textAlign: 'center' },
  logo: { height: 160 },
  cancel: { background: '#fff', color: vino, border: `1px solid ${vino}`, padding: '10px 18px', borderRadius: 6, cursor: 'pointer', fontWeight: 'bold' },
  kpiGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px', marginBottom: '25px' },
  kpiCard: { backgroundColor: '#ffffff', border: `2px solid ${vino}`, borderRadius: '10px', padding: '16px', textAlign: 'center', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)' },
  kpiTitle: { fontSize: '13px', fontWeight: 'bold', color: '#64748b', margin: '0 0 6px 0', textTransform: 'uppercase' },
  kpiValue: { fontSize: '22px', fontWeight: '900', color: vino, margin: 0 },
  movimientosCard: { backgroundColor: '#ffffff', border: '2px solid #cbd5e1', borderRadius: '12px', padding: '20px', marginBottom: '30px', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)' },
  table: { width: '100%', borderCollapse: 'collapse', marginTop: '15px', fontSize: '14px' },
  th: { backgroundColor: '#f1f5f9', color: '#334155', textAlign: 'left', padding: '12px', borderBottom: '2px solid #cbd5e1', fontWeight: 'bold' },
  td: { padding: '12px', borderBottom: '1px solid #e2e8f0', color: '#1e293b' },
  tf: { padding: '12px', borderTop: '2px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#1e293b', fontWeight: 'bold' },
  badgeIngreso: { backgroundColor: '#dcfce7', color: '#15803d', padding: '4px 10px', borderRadius: '12px', fontWeight: 'bold', fontSize: '12px', display: 'inline-block' },
  badgeEgreso: { backgroundColor: '#fee2e2', color: '#b91c1c', padding: '4px 10px', borderRadius: '12px', fontWeight: 'bold', fontSize: '12px', display: 'inline-block' },
  badgeTemporal: { backgroundColor: '#fef3c7', color: '#b45309', padding: '4px 10px', borderRadius: '12px', fontWeight: 'bold', fontSize: '12px', display: 'inline-block' },
  montoEgreso: { color: '#dc2626', fontWeight: 'bold' },
  actionBtn: { backgroundColor: vino, color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }
}

function FlujoCaja() {
  const navigate = useNavigate()

  const [mesActivo, setMesActivo] = useState('2026-11')
  const [historialAbierto, setHistorialAbierto] = useState(false)
  const [saldos, setSaldos] = useState({ efectivo: 0, banco: 0, total_ingresos: 0, total_egresos: 0, saldo_tekc: 0 })
  const [movimientos, setMovimientos] = useState([])
  const [cargandoResumen, setCargandoResumen] = useState(true)
  const [cerrandoMes, setCerrandoMes] = useState(false)

  const [filtroTipo, setFiltroTipo] = useState('TODOS')
  const [filtroPedido, setFiltroPedido] = useState('TODOS')
  const [busquedaTienda, setBusquedaTienda] = useState('')
  const [filtroFormaPago, setFiltroFormaPago] = useState('TODOS')
  const [fechaDesde, setFechaDesde] = useState('')
  const [fechaHasta, setFechaHasta] = useState('')

  const [gastosTemporales, setGastosTemporales] = useState([])

  const cargarResumenCaja = async (mesConsulta = mesActivo) => {
    setCargandoResumen(true)
    try {
      const res = await fetch(`${API}/api/caja/resumen?mes=${encodeURIComponent(mesConsulta)}`)
      if (res.ok) {
        const data = await res.json()
        if (data?.saldos) {
          setSaldos({
            efectivo: data.saldos.efectivo || 0,
            banco: data.saldos.banco || 0,
            total_ingresos: data.saldos.total_ingresos || 0,
            total_egresos: data.saldos.total_egresos || 0,
            saldo_tekc: data.saldos.saldo_tekc || 0
          })
        }
        if (Array.isArray(data?.movimientos)) {
          setMovimientos(data.movimientos)
        }
      }
    } catch (err) {
      console.error('Error al obtener el resumen de caja:', err)
    } finally {
      setCargandoResumen(false)
    }
  }

  const cargarGastosTemporales = async () => {
    try {
      const res = await fetch(`${API}/api/gastos-temporales?estatus=PENDIENTE`)
      if (res.ok) {
        const data = await res.json()
        if (data.ok && Array.isArray(data.gastos)) {
          // Permanecen todos los pendientes por comprobar hasta que se comprueben
          setGastosTemporales(data.gastos)
        }
      }
    } catch (err) {
      console.error('Error al obtener gastos temporales:', err)
    }
  }

  const handleCerrarMes = async () => {
    if (cerrandoMes) return
    const efectivoActual = Number(saldos.efectivo || 0)
    const bancoActual = Number(saldos.banco || 0)

    const confirmado = window.confirm(
      `¿Seguro que estos montos de inicio de mes son correctos?\n\n` +
      `Efectivo: $${efectivoActual.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n` +
      `Banco: $${bancoActual.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n\n` +
      `Una vez confirmado, estos montos quedarán guardados como apertura de caja y no podrán modificarse sin acudir con el programador.`
    )
    if (!confirmado) return

    setCerrandoMes(true)
    try {
      const res = await fetch(`${API}/api/caja/cerrar-y-abrir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mes_cierre: mesActivo,
          monto_cierre_efectivo: efectivoActual,
          monto_cierre_banco: bancoActual,
          auditoria_saldos: saldos,
          observaciones: `Cierre de mes (${mesActivo}) confirmado desde FlujoCaja`
        })
      })
      const data = await res.json()
      if (res.ok && data.success) {
        alert('¡Cierre de mes guardado y apertura de caja registrada con éxito!')
        await cargarResumenCaja(mesActivo)
        await cargarGastosTemporales()
      } else {
        alert(`Error: ${data.error || 'No se pudo realizar el cierre de mes'}`)
      }
    } catch (err) {
      console.error('Error al cerrar mes:', err)
      alert('Error de conexión con el servidor.')
    } finally {
      setCerrandoMes(false)
    }
  }

  useEffect(() => {
    cargarResumenCaja(mesActivo)
    cargarGastosTemporales()
  }, [mesActivo])

  const movimientosFiltrados = movimientos.filter((m) => {
    const tipoUpper = m.tipo?.toUpperCase() || ''
    const esIngreso = tipoUpper === 'INGRESO'
    const esEgreso = tipoUpper === 'EGRESO'
    const esTransferencia = tipoUpper === 'TRANSFERENCIA'
    const esTemporal = tipoUpper === 'GASTO TEMPORAL'

    if (filtroTipo === 'INGRESO' && !esIngreso) return false
    if (filtroTipo === 'EGRESO' && !esEgreso) return false
    if (filtroTipo === 'TRANSFERENCIA' && !esTransferencia) return false
    if (filtroTipo === 'GASTO TEMPORAL' && !esTemporal) return false

    const fechaOp = obtenerFechaOperativa(m)
    if (!fechaOp) return false
    if (mesActivo && !fechaOp.startsWith(mesActivo)) return false
    if (fechaDesde && fechaOp < fechaDesde) return false
    if (fechaHasta && fechaOp > fechaHasta) return false

    if (busquedaTienda.trim() !== '') {
      const nombreTienda = (m.tienda || m.cliente || m.tienda_cliente || m.nombre_tienda || 'Venta General').toLowerCase()
      if (!nombreTienda.includes(busquedaTienda.trim().toLowerCase())) return false
    }

    if (filtroPedido !== 'TODOS') {
      const esRezagado =
        m.es_rezagado === true ||
        m.tipo_pedido === 'REZAGADO' ||
        m.es_pedido_rezagado ||
        (m.concepto && m.concepto.toLowerCase().includes('rezagado'))
      if (filtroPedido === 'REZAGADO' && (!esIngreso || !esRezagado)) return false
      if (filtroPedido === 'NORMAL' && (!esIngreso || esRezagado)) return false
    }

    if (filtroFormaPago !== 'TODOS') {
      const formaPagoUpper = (m.forma_pago || m.origen_pago || 'EFECTIVO').toUpperCase()
      if (filtroFormaPago === 'EFECTIVO' && !formaPagoUpper.includes('EFECTIVO')) return false
      if (filtroFormaPago === 'TRANSFERENCIA' && !formaPagoUpper.includes('TRANSFERENCIA') && !formaPagoUpper.includes('BANCO')) return false
    }

    return true
  })

  const montoTotalFiltrado = movimientosFiltrados.reduce((acc, m) => {
    const tipoUpper = m.tipo?.toUpperCase() || ''
    const val = parseFloat(m.monto || 0)
    return tipoUpper === 'INGRESO' ? acc + val : acc - val
  }, 0)

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={styles.leftSection}>
          <button style={styles.cancel} onClick={() => navigate(-1)}>Volver</button>
        </div>
        <div style={styles.centerSection}>
          <h1 style={styles.mainTitle}>SALDO TEKC</h1>
        </div>
        <div style={styles.rightSection}>
          <img src={logo} alt="Logo SCAE" style={styles.logo} />
        </div>
      </header>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '15px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <label style={{ fontWeight: 'bold', color: '#334155', fontSize: '14px' }}>Periodo de tarjetas:</label>
          <select
            value={mesActivo}
            onChange={(e) => setMesActivo(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: '6px', border: `1.5px solid ${vino}`, fontWeight: 'bold', color: vino, backgroundColor: '#fff' }}
          >
            <option value="2026-11">Noviembre 2026</option>
            <option value="2026-12">Diciembre 2026</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleCerrarMes}
          disabled={cerrandoMes}
          style={{
            backgroundColor: '#1e293b',
            color: '#fff',
            border: 'none',
            padding: '10px 18px',
            borderRadius: '8px',
            fontSize: '14px',
            fontWeight: 'bold',
            cursor: cerrandoMes ? 'not-allowed' : 'pointer'
          }}
        >
          {cerrandoMes ? '⏳ Cerrando mes...' : '🔒 Cierre de mes'}
        </button>
      </div>

      <div style={styles.kpiGrid}>
        <div style={styles.kpiCard}>
          <p style={styles.kpiTitle}>Saldo general TEKC</p>
          <p style={styles.kpiValue}>${Number(saldos.saldo_tekc || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
        </div>
        <div style={styles.kpiCard}>
          <p style={styles.kpiTitle}>Total en efectivo</p>
          <p style={styles.kpiValue}>${Number(saldos.efectivo || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
        </div>
        <div style={styles.kpiCard}>
          <p style={styles.kpiTitle}>Total en banco</p>
          <p style={styles.kpiValue}>${Number(saldos.banco || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
        </div>
        <div style={styles.kpiCard}>
          <p style={styles.kpiTitle}>Total de ingresos</p>
          <p style={styles.kpiValue}>${Number(saldos.total_ingresos || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
        </div>
        <div style={styles.kpiCard}>
          <p style={styles.kpiTitle}>Total de egresos</p>
          <p style={styles.kpiValue}>${Number(saldos.total_egresos || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
        </div>
      </div>

      {gastosTemporales.length > 0 && (
        <div style={styles.movimientosCard}>
          <h3 style={{ color: vino, marginTop: 0, marginBottom: '10px' }}>
            ⏳ Gastos Temporales Pendientes por Comprobar
          </h3>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>Empleado</th>
                <th style={styles.th}>Concepto</th>
                <th style={styles.th}>Origen Pago</th>
                <th style={styles.th}>Monto Entregado</th>
                <th style={styles.th}>Fecha Entrega</th>
                <th style={styles.th}>Acción</th>
              </tr>
            </thead>
            <tbody>
              {gastosTemporales.map((gt) => (
                <tr key={gt.id_temporal}>
                  <td style={styles.td}><strong>{gt.empleado_nombre}</strong> ({gt.puesto})</td>
                  <td style={styles.td}>{gt.concepto}</td>
                  <td style={styles.td}>{gt.origen_pago}</td>
                  <td style={{ ...styles.td, ...styles.montoEgreso }}>-${parseFloat(gt.monto_entregado).toFixed(2)}</td>
                  <td style={styles.td}>{new Date(gt.fecha_entrega).toLocaleString()}</td>
                  <td style={styles.td}>
                    <button
                      style={styles.actionBtn}
                      onClick={() => navigate('/viaticos', {
                        state: {
                          id_gasto_temporal: gt.id_temporal,
                          id_empleado: gt.id_empleado,
                          empleado_nombre: gt.empleado_nombre,
                          monto_entregado: gt.monto_entregado,
                          origen_pago: gt.origen_pago,
                          concepto: gt.concepto
                        }
                      })}
                    >
                      Comprobar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={styles.movimientosCard}>
        <div
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
          onClick={() => setHistorialAbierto(!historialAbierto)}
        >
          <h3 style={{ color: vino, margin: 0 }}>📜 Historial de movimientos de caja ({mesActivo})</h3>
          <button
            type="button"
            style={{ backgroundColor: vino, color: '#ffffff', border: 'none', padding: '6px 14px', borderRadius: '20px', fontSize: '13px', fontWeight: 'bold', cursor: 'pointer' }}
          >
            {historialAbierto ? '▲ Ocultar Detalles' : '▼ Ver Detalles'}
          </button>
        </div>

        {historialAbierto && (
          <div style={{ marginTop: '15px' }}>
            {cargandoResumen ? (
              <p style={{ color: '#64748b' }}>Cargando movimientos...</p>
            ) : (
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>
                      Tipo
                      <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)} style={{ marginTop: 4, display: 'block', padding: 4 }}>
                        <option value="TODOS">Todos</option>
                        <option value="INGRESO">INGRESO</option>
                        <option value="EGRESO">EGRESO</option>
                        <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                        <option value="GASTO TEMPORAL">GASTO TEMPORAL</option>
                      </select>
                    </th>
                    <th style={styles.th}>
                      Tienda
                      <input type="text" placeholder="Buscar..." value={busquedaTienda} onChange={(e) => setBusquedaTienda(e.target.value)} style={{ marginTop: 4, display: 'block', padding: 4 }} />
                    </th>
                    <th style={styles.th}>
                      Tipo Pedido
                      <select value={filtroPedido} onChange={(e) => setFiltroPedido(e.target.value)} style={{ marginTop: 4, display: 'block', padding: 4 }}>
                        <option value="TODOS">Todos</option>
                        <option value="NORMAL">Normal</option>
                        <option value="REZAGADO">Rezagado</option>
                      </select>
                    </th>
                    <th style={styles.th}>
                      Forma de pago
                      <select value={filtroFormaPago} onChange={(e) => setFiltroFormaPago(e.target.value)} style={{ marginTop: 4, display: 'block', padding: 4 }}>
                        <option value="TODOS">Todas</option>
                        <option value="EFECTIVO">Efectivo</option>
                        <option value="TRANSFERENCIA">Transferencia</option>
                      </select>
                    </th>
                    <th style={styles.th}>Monto</th>
                    <th style={styles.th}>
                      Fecha Operativa
                      <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                        <input type="date" value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} />
                        <input type="date" value={fechaHasta} onChange={(e) => setFechaHasta(e.target.value)} />
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {movimientosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ ...styles.td, textAlign: 'center', color: '#64748b' }}>
                        No se encontraron movimientos para los filtros seleccionados.
                      </td>
                    </tr>
                  ) : (
                    movimientosFiltrados.map((m, idx) => {
                      const tipoUpper = m.tipo?.toUpperCase() || ''
                      const esIngreso = tipoUpper === 'INGRESO'
                      const esTemporal = tipoUpper === 'GASTO TEMPORAL'
                      const fechaOp = obtenerFechaOperativa(m)
                      return (
                        <tr key={m.id_movimiento || idx}>
                          <td style={styles.td}>
                            <span style={esIngreso ? styles.badgeIngreso : esTemporal ? styles.badgeTemporal : styles.badgeEgreso}>
                              {m.tipo}
                            </span>
                          </td>
                          <td style={styles.td}><strong>{m.tienda || m.cliente || m.tienda_cliente || m.nombre_tienda || 'Venta General'}</strong></td>
                          <td style={styles.td}>{esIngreso ? 'Pedido' : 'N/A'}</td>
                          <td style={styles.td}>{m.forma_pago || m.origen_pago || 'Efectivo'}</td>
                          <td style={{ ...styles.td, color: esIngreso ? '#16a34a' : '#dc2626', fontWeight: 'bold' }}>
                            {esIngreso ? '+' : '-'}${parseFloat(m.monto || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                          </td>
                          <td style={styles.td}>{fechaOp}</td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr>
                    <td style={styles.tf} colSpan="4">TOTAL FILTRADO ({movimientosFiltrados.length} registros)</td>
                    <td style={{ ...styles.tf, color: montoTotalFiltrado >= 0 ? '#16a34a' : '#dc2626' }}>
                      {montoTotalFiltrado >= 0 ? '+' : ''}${montoTotalFiltrado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                    </td>
                    <td style={styles.tf}>-</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default FlujoCaja
