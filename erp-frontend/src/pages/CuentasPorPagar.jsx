import { useState, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import logo from "../assets/TRANSPARENTE.png"

const API = "https://erp-proyecto-production.up.railway.app"
const vino = '#8B1E1E'

const styles = {
  page: {
    backgroundColor: '#FFFFFF',
    minHeight: '100vh',
    padding: '24px 32px',
    fontFamily: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    boxSizing: 'border-box',
    color: '#1E293B'
  },
  headerRow: {
    display: 'grid',
    gridTemplateColumns: '320px 1fr',
    gap: '28px',
    alignItems: 'center',
    marginBottom: '28px',
    width: '100%'
  },
  backTop: {
    padding: '10px 18px',
    fontSize: '13px',
    backgroundColor: '#f5f5f5',
    color: '#071849',
    border: '1px solid #ccc',
    borderRadius: '6px',
    cursor: 'pointer',
    fontWeight: '700',
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  },
  titleCenter: {
    fontSize: '34px',
    fontWeight: '900',
    color: vino,
    margin: 0,
    letterSpacing: '0.5px'
  },
  subTitle: {
    fontSize: '14px',
    fontWeight: '800',
    color: '#071849',
    margin: '0 0 16px 0',
    borderBottom: `2px solid ${vino}`,
    paddingBottom: '8px',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    backgroundColor: '#f5f5f5',
    padding: '8px 10px'
  },
  field: {
    width: '100%',
    padding: '10px 12px',
    borderRadius: '6px',
    border: '1px solid #ccc',
    marginTop: '6px',
    boxSizing: 'border-box',
    fontSize: '14px',
    outline: 'none',
    backgroundColor: '#FFFFFF',
    color: '#1E293B'
  },
  selectFiltro: {
    padding: '8px 12px',
    borderRadius: '6px',
    border: '1px solid #ccc',
    color: '#071849',
    fontWeight: '700',
    backgroundColor: '#f5f5f5',
    cursor: 'pointer',
    fontSize: '13px'
  },
  botonAccion: {
    padding: '10px 18px',
    fontSize: '14px',
    backgroundColor: vino,
    color: '#FFFFFF',
    border: `1px solid ${vino}`,
    borderRadius: '6px',
    cursor: 'pointer',
    fontWeight: '700'
  },
  botonNav: {
    backgroundColor: '#f5f5f5',
    color: '#071849',
    border: '1px solid #ccc',
    padding: '8px 14px',
    borderRadius: '6px',
    cursor: 'pointer',
    fontWeight: '700'
  },
  botonOutlined: {
    backgroundColor: '#FFFFFF',
    color: vino,
    border: `1px solid ${vino}`,
    padding: '8px 14px',
    borderRadius: '6px',
    cursor: 'pointer',
    fontWeight: '700',
    fontSize: '13px'
  },
  hamburger: {
    position: 'fixed',
    top: 24,
    right: 32,
    background: '#f5f5f5',
    border: '1px solid #ccc',
    borderRadius: '6px',
    color: '#071849',
    fontSize: '22px',
    cursor: 'pointer',
    zIndex: 1001,
    padding: '8px 12px'
  },
  menu: {
    position: 'fixed',
    top: 0,
    right: 0,
    width: 300,
    height: '100%',
    background: '#FFFFFF',
    color: '#1E293B',
    borderLeft: '1px solid #ccc',
    padding: '24px',
    zIndex: 1000,
    boxSizing: 'border-box'
  },
  menuItem: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '12px 14px',
    marginBottom: 8,
    background: '#FFFFFF',
    color: '#1E293B',
    border: '1px solid #ccc',
    borderRadius: '6px',
    fontSize: '15px',
    fontWeight: '600',
    cursor: 'pointer',
    textAlign: 'left'
  },
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(15, 23, 42, 0.45)',
    zIndex: 999
  },
  cardPanel: {
    backgroundColor: '#FFFFFF',
    borderRadius: '6px',
    padding: '20px',
    border: '1px solid #ccc',
    boxSizing: 'border-box'
  },
  modalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: '6px',
    padding: '28px',
    width: '720px',
    maxWidth: '95%',
    maxHeight: '90vh',
    overflowY: 'auto',
    border: '1px solid #ccc'
  },
  infoBox: {
    backgroundColor: '#FFF5F5',
    borderLeft: `4px solid ${vino}`,
    border: '1px solid #ccc',
    color: '#071849',
    padding: '10px 14px',
    borderRadius: '6px',
    fontSize: '13px',
    marginTop: '10px',
    lineHeight: '1.4'
  },
  badgeCirculante: {
    display: 'inline-block',
    backgroundColor: '#f5f5f5',
    color: '#071849',
    fontSize: '11px',
    fontWeight: '700',
    padding: '2px 8px',
    borderRadius: '4px',
    border: '1px solid #ccc'
  },
  badgeFijo: {
    display: 'inline-block',
    backgroundColor: '#FFF5F5',
    color: vino,
    fontSize: '11px',
    fontWeight: '700',
    padding: '2px 8px',
    borderRadius: '4px',
    border: '1px solid #ccc'
  },
  reporteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: '6px',
    padding: '20px',
    border: '1px solid #ccc',
    boxSizing: 'border-box',
    marginTop: '24px',
    width: '100%'
  },
  reporteTitle: {
    color: '#071849',
    fontSize: '18px',
    fontWeight: '800',
    margin: '0 0 12px 0',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    backgroundColor: '#f5f5f5',
    border: '1px solid #ccc',
    borderBottom: `2px solid ${vino}`,
    padding: '10px 12px'
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    border: '1px solid #ccc',
    marginTop: 10
  },
  th: {
    textAlign: 'center',
    padding: 10,
    border: '1px solid #ccc',
    background: '#f5f5f5',
    color: '#071849',
    fontWeight: '700',
    fontSize: '13px'
  },
  td: {
    textAlign: 'center',
    padding: 10,
    borderLeft: '1px solid #ccc',
    borderRight: '1px solid #ccc',
    borderTop: '1px solid #ccc',
    fontSize: '13px',
    color: '#1E293B'
  }
}

function CuentasPorPagar() {
  const navigate = useNavigate()
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [prestamos, setPrestamos] = useState([])
  const [eventos, setEventos] = useState([])
  const [cargando, setCargando] = useState(true)

  // Estado para el desglose detallado de proveedores
  const [desgloseProveedores, setDesgloseProveedores] = useState([])
  const [cargandoDesglose, setCargandoDesglose] = useState(false)

  // Filtro de Pasivos (TODOS, CIRCULANTES, FIJOS)
  const [filtroTipoPasivo, setFiltroTipoPasivo] = useState("TODOS")

  // Filtro exclusivo del menú lateral izquierdo (Deudas activas)
  const [filtroMenuIzquierdo, setFiltroMenuIzquierdo] = useState("TODOS")

  // Modales
  const [modalNuevo, setModalNuevo] = useState(false)
  const [modalAbono, setModalAbono] = useState(null)
  const [modalHistorial, setModalHistorial] = useState(null)
  const [historialAbonos, setHistorialAbonos] = useState([])
  const [prestamosSeleccionados, setPrestamosSeleccionados] = useState([])

  // Modal de Advertencia de Sobrepago
  const [modalSobrepago, setModalSobrepago] = useState(null)

  // Catálogo de materias primas para proveedores
  const [materiasPrimasCatalogo, setMateriasPrimasCatalogo] = useState([])

  // Lista de productos del proveedor con 1 renglón inicial
  const [productosProveedor, setProductosProveedor] = useState([
    { id_materia: "", nombre_material: "", unidad_medida: "TONELADA", cantidad: "", toneladas_equivalentes: 0, precio_unitario: "", subtotal: 0 }
  ])

  // Días de crédito para proveedores
  const [diasCredito, setDiasCredito] = useState("30")

  // Estado del mes/año seleccionado para el calendario
  const hoy = new Date()
  const [mesSeleccionado, setMesSeleccionado] = useState(hoy.getMonth())
  const [anioSeleccionado, setAnioSeleccionado] = useState(hoy.getFullYear())

  // Formularios
  const [formPrestamo, setFormPrestamo] = useState({
    prestamista: "",
    tipo_deuda: "FINANCIEROS",
    numero_nota: "",
    monto_original: "",
    monto_cuota_sugerida: "",
    plazos_meses: "6",
    frecuencia: "MENSUAL",
    fecha_creacion_credito: new Date().toISOString().split('T')[0],
    fecha_primer_pago: new Date().toISOString().split('T')[0],
    fecha_recepcion: new Date().toISOString().split('T')[0],
    color_identificador: "#8B1E1E",
    cuenta_destino: "TRANSFERENCIA",
    cuenta_bancaria_destino: "Fiscal"
  })

  // Único campo de fecha de abono ingresado por el usuario (fecha en que dio el pago)
  const [formAbono, setFormAbono] = useState({
    monto_abonado: "",
    origen_pago: "EFECTIVO",
    cuenta_bancaria_salida: "",
    responsable_pago: "",
    num_comprobante: "",
    fecha_abono: new Date().toISOString().split('T')[0]
  })

  // CÁLCULO AUTOMÁTICO DE FECHA LÍMITE DE PAGO (Proveedores)
  useEffect(() => {
    if (formPrestamo.fecha_recepcion && diasCredito !== "") {
      const fechaRec = new Date(formPrestamo.fecha_recepcion + "T00:00:00")
      fechaRec.setDate(fechaRec.getDate() + Number(diasCredito))
      const fechaCalculada = fechaRec.toISOString().split('T')[0]
      setFormPrestamo(prev => ({ ...prev, fecha_primer_pago: fechaCalculada }))
    }
  }, [formPrestamo.fecha_recepcion, diasCredito])

  const esPasivoCirculanteProveedor = Number(diasCredito || 0) <= 365

  const montoOriginalNum = Number(formPrestamo.monto_original) || 0
  const montoCuotaNum = Number(formPrestamo.monto_cuota_sugerida) || 0
  const plazosMesesNum = Number(formPrestamo.plazos_meses) || 0

  const montoTotalPagarFinanciero = montoCuotaNum * plazosMesesNum
  const interesGenerado = montoTotalPagarFinanciero - montoOriginalNum

  const totalProveedorCalculado = productosProveedor.reduce((acc, p) => acc + (Number(p.subtotal) || 0), 0)

  // Validación para habilitar guardar según el tipo de deuda
  const esValidoGuardar = formPrestamo.tipo_deuda === "PROVEEDORES"
    ? (formPrestamo.prestamista.trim() !== "" && productosProveedor.some(p => p.id_materia && Number(p.cantidad) > 0))
    : formPrestamo.tipo_deuda === "DIVERSOS"
    ? (formPrestamo.prestamista.trim() !== "" && montoOriginalNum > 0 && montoCuotaNum > 0 && plazosMesesNum > 0)
    : (montoOriginalNum > 0 && plazosMesesNum > 0 && montoCuotaNum > 0 && montoTotalPagarFinanciero >= montoOriginalNum)

  const cargarDesgloseProveedores = async () => {
    setCargandoDesglose(true)
    try {
      const res = await fetch(`${API}/cuentas-por-pagar/desglose-proveedores`)
      const data = await res.json()
      setDesgloseProveedores(data.prestamos || [])
    } catch (err) {
      console.error("Error al cargar desglose de proveedores:", err)
    } finally {
      setCargandoDesglose(false)
    }
  }

  const cargarDatos = async () => {
    setCargando(true)
    try {
      const res = await fetch(`${API}/api/prestamos`)
      const data = await res.json()
      const listP = data.prestamos || []
      setPrestamos(listP)
      setEventos(data.eventosCalendario || [])
      setPrestamosSeleccionados(listP.map(p => p.id_prestamo))

      const resMp = await fetch(`${API}/api/materias-primas`)
      const dataMp = await resMp.json()
      if (dataMp.success) {
        setMateriasPrimasCatalogo(dataMp.data || [])
      }

      await cargarDesgloseProveedores()
    } catch (err) {
      console.error("Error al cargar datos:", err)
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    cargarDatos()
  }, [])

  // Manejo dinámico de cambio de proveedor en el formulario de proveedores
  const handleCambioProveedor = (e) => {
    const proveedorSeleccionado = e.target.value
    setFormPrestamo(prev => ({ ...prev, prestamista: proveedorSeleccionado }))
    setProductosProveedor([
      { id_materia: "", nombre_material: "", unidad_medida: "TONELADA", cantidad: "", toneladas_equivalentes: 0, precio_unitario: "", subtotal: 0 }
    ])
  }

  const handleCambioItemProveedor = (index, campo, valor) => {
    const nuevos = [...productosProveedor]
    nuevos[index][campo] = valor

    if (campo === "id_materia") {
      const encontrada = materiasPrimasCatalogo.find(m => String(m.id_materia) === String(valor))
      if (encontrada) {
        nuevos[index].nombre_material = encontrada.nombre
        nuevos[index].unidad_medida = encontrada.unidad_medida_precio || encontrada.unidad_base
        nuevos[index].precio_unitario = encontrada.precio_unitario
      } else {
        nuevos[index].nombre_material = ""
        nuevos[index].precio_unitario = ""
      }
    }

    const cant = Number(nuevos[index].cantidad) || 0
    const prec = Number(nuevos[index].precio_unitario) || 0
    nuevos[index].subtotal = cant * prec

    const unidad = nuevos[index].unidad_medida
    if (unidad === "BULTOS" || unidad === "BULTO") {
      nuevos[index].toneladas_equivalentes = cant / 40
    } else if (unidad === "TONELADAS" || unidad === "TONELADA") {
      nuevos[index].toneladas_equivalentes = cant
    } else if (unidad === "1/2 TON" || unidad === "MEDIA_TONELADA") {
      nuevos[index].toneladas_equivalentes = cant * 0.5
    } else {
      nuevos[index].toneladas_equivalentes = 0
    }

    setProductosProveedor(nuevos)
  }

  const agregarRenglonProveedor = () => {
    setProductosProveedor([
      ...productosProveedor,
      { id_materia: "", nombre_material: "", unidad_medida: "TONELADA", cantidad: "", toneladas_equivalentes: 0, precio_unitario: "", subtotal: 0 }
    ])
  }

  const eliminarRenglonProveedor = (index) => {
    if (productosProveedor.length === 1) return
    const nuevos = productosProveedor.filter((_, idx) => idx !== index)
    setProductosProveedor(nuevos)
  }

  const handleCrearPrestamo = async (e) => {
    e.preventDefault()
    if (!esValidoGuardar) return

    try {
      if (formPrestamo.tipo_deuda === "PROVEEDORES") {
        const bodyData = {
          prestamista: formPrestamo.prestamista,
          numero_nota: formPrestamo.numero_nota,
          clasificacion_pasivo: esPasivoCirculanteProveedor ? "CIRCULANTE" : "FIJO",
          fecha_recepcion: formPrestamo.fecha_recepcion,
          fecha_limite_pago: formPrestamo.fecha_primer_pago,
          productos: productosProveedor.filter(p => p.id_materia && Number(p.cantidad) > 0)
        }

        const res = await fetch(`${API}/api/prestamos/proveedores`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(bodyData)
        })

        const data = await res.json()
        if (res.ok && data.success) {
          setModalNuevo(false)
          setProductosProveedor([
            { id_materia: "", nombre_material: "", unidad_medida: "TONELADA", cantidad: "", toneladas_equivalentes: 0, precio_unitario: "", subtotal: 0 }
          ])
          setFormPrestamo({
            prestamista: "",
            tipo_deuda: "FINANCIEROS",
            numero_nota: "",
            monto_original: "",
            monto_cuota_sugerida: "",
            plazos_meses: "6",
            frecuencia: "MENSUAL",
            fecha_creacion_credito: new Date().toISOString().split('T')[0],
            fecha_primer_pago: new Date().toISOString().split('T')[0],
            fecha_recepcion: new Date().toISOString().split('T')[0],
            color_identificador: "#8B1E1E",
            cuenta_destino: "TRANSFERENCIA",
            cuenta_bancaria_destino: "Fiscal"
          })
          cargarDatos()
        } else {
          alert(data.error || "Error al registrar préstamo de proveedor.")
        }
      } else if (formPrestamo.tipo_deuda === "DIVERSOS") {
        const bodyData = {
          prestamista: formPrestamo.prestamista,
          monto_original: formPrestamo.monto_original,
          monto_cuota_sugerida: formPrestamo.monto_cuota_sugerida,
          plazos_meses: formPrestamo.plazos_meses,
          frecuencia: formPrestamo.frecuencia,
          fecha_creacion: formPrestamo.fecha_creacion_credito,
          fecha_primer_pago: formPrestamo.fecha_primer_pago,
          color_identificador: formPrestamo.color_identificador
        }

        const res = await fetch(`${API}/api/prestamos/diversos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(bodyData)
        })

        const data = await res.json()
        if (res.ok && data.success) {
          setModalNuevo(false)
          setFormPrestamo({
            prestamista: "",
            tipo_deuda: "FINANCIEROS",
            numero_nota: "",
            monto_original: "",
            monto_cuota_sugerida: "",
            plazos_meses: "6",
            frecuencia: "MENSUAL",
            fecha_creacion_credito: new Date().toISOString().split('T')[0],
            fecha_primer_pago: new Date().toISOString().split('T')[0],
            fecha_recepcion: new Date().toISOString().split('T')[0],
            color_identificador: "#8B1E1E",
            cuenta_destino: "TRANSFERENCIA",
            cuenta_bancaria_destino: "Fiscal"
          })
          cargarDatos()
        } else {
          alert(data.error || "Error al registrar crédito diverso.")
        }
      } else {
        const res = await fetch(`${API}/api/prestamos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formPrestamo)
        })
        if (res.ok) {
          setModalNuevo(false)
          setFormPrestamo({
            prestamista: "",
            tipo_deuda: "FINANCIEROS",
            numero_nota: "",
            monto_original: "",
            monto_cuota_sugerida: "",
            plazos_meses: "6",
            frecuencia: "MENSUAL",
            fecha_creacion_credito: new Date().toISOString().split('T')[0],
            fecha_primer_pago: new Date().toISOString().split('T')[0],
            fecha_recepcion: new Date().toISOString().split('T')[0],
            color_identificador: "#8B1E1E",
            cuenta_destino: "TRANSFERENCIA",
            cuenta_bancaria_destino: "Fiscal"
          })
          cargarDatos()
        }
      }
    } catch (err) {
      console.error(err)
    }
  }

  const ejecutarAbono = async (permitirSobrepago = false) => {
    try {
      const res = await fetch(`${API}/api/prestamos/abono`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_prestamo: modalAbono.id_prestamo,
          numero_periodo: modalAbono.numero_periodo || 1,
          ...formAbono,
          permitir_sobrepago: permitirSobrepago
        })
      })

      const data = await res.json()

      if (!res.ok && data.requiere_confirmacion) {
        setModalSobrepago(data)
        return
      }

      if (res.ok) {
        setModalSobrepago(null)
        setModalAbono(null)
        setFormAbono({
          monto_abonado: "",
          origen_pago: "EFECTIVO",
          cuenta_bancaria_salida: "",
          responsable_pago: "",
          num_comprobante: "",
          fecha_abono: new Date().toISOString().split('T')[0]
        })
        cargarDatos()
      } else {
        alert(data.error || "Ocurrió un error al registrar el abono.")
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleRegistrarAbono = (e) => {
    e.preventDefault()
    if (!formAbono.responsable_pago.trim()) {
      alert("El responsable es obligatorio.")
      return
    }
    ejecutarAbono(false)
  }

  const handleConfirmarSobrepago = () => {
    ejecutarAbono(true)
  }

  const handleVerHistorial = async (id) => {
    try {
      const res = await fetch(`${API}/api/prestamos/${id}/historial`)
      const data = await res.json()
      setHistorialAbonos(data || [])
      setModalHistorial(id)
    } catch (err) {
      console.error(err)
    }
  }

  const toggleFiltroPrestamo = (id) => {
    if (prestamosSeleccionados.includes(id)) {
      setPrestamosSeleccionados(prestamosSeleccionados.filter(item => item !== id))
    } else {
      setPrestamosSeleccionados([...prestamosSeleccionados, id])
    }
  }

  const prestamosFiltrados = prestamos.filter((p) => {
    const clasificacion = p.clasificacion_pasivo || (Number(p.plazos_restantes ?? p.plazos_meses) <= 12 ? 'CIRCULANTE' : 'FIJO')
    if (filtroTipoPasivo === "CIRCULANTES") return clasificacion === 'CIRCULANTE'
    if (filtroTipoPasivo === "FIJOS") return clasificacion === 'FIJO'
    return true
  })

  const esPrestamoLiquidado = (p) => {
    const totalPagado = Number(p.monto_pagado || 0)
    const totalMonto = Number(p.monto_original || 1)
    const pct = Math.min(100, Math.round((totalPagado / totalMonto) * 100))
    return p.estatus === 'LIQUIDADO' || Number(p.saldo_pendiente) === 0 || pct >= 100
  }

  // Filtro exclusivo de las tarjetas en el menú lateral izquierdo
  const prestamosMenuIzquierdo = prestamosFiltrados.filter((p) => {
    if (filtroMenuIzquierdo === "LIQUIDADOS") return esPrestamoLiquidado(p)
    if (filtroMenuIzquierdo === "ADEUDADOS_PENDIENTES") return !esPrestamoLiquidado(p)
    if (filtroMenuIzquierdo === "PROVEEDORES") return p.tipo_deuda === "PROVEEDORES"
    if (filtroMenuIzquierdo === "DIVERSOS") return p.tipo_deuda === "DIVERSOS"
    if (filtroMenuIzquierdo === "FINANCIEROS") return p.tipo_deuda === "FINANCIEROS"
    return true
  })

  const idsPrestamosVisibles = prestamosFiltrados.map((p) => p.id_prestamo)

  // Excluir PROVEEDORES únicamente en el calendario
  const idsPrestamosCalendario = prestamos
    .filter((p) => p.tipo_deuda !== 'PROVEEDORES')
    .map((p) => p.id_prestamo)

  const nombresMeses = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ]

  const obtenerDiasMes = (mes, anio) => {
    const primerDia = new Date(anio, mes, 1)
    const ultimoDia = new Date(anio, mes + 1, 0)
    let diaSemanaInicio = primerDia.getDay() - 1
    if (diaSemanaInicio === -1) diaSemanaInicio = 6
    const totalDias = ultimoDia.getDate()
    const celdas = []
    for (let i = 0; i < diaSemanaInicio; i++) celdas.push(null)
    for (let d = 1; d <= totalDias; d++) celdas.push(new Date(anio, mes, d))
    return celdas
  }

  const diasCalendario = obtenerDiasMes(mesSeleccionado, anioSeleccionado)
  const hoyISO = new Date().toISOString().split('T')[0]

  const cambiarMes = (direccion) => {
    if (direccion === -1) {
      if (mesSeleccionado === 0) {
        setMesSeleccionado(11)
        setAnioSeleccionado(anioSeleccionado - 1)
      } else {
        setMesSeleccionado(mesSeleccionado - 1)
      }
    } else {
      if (mesSeleccionado === 11) {
        setMesSeleccionado(0)
        setAnioSeleccionado(anioSeleccionado + 1)
      } else {
        setMesSeleccionado(mesSeleccionado + 1)
      }
    }
  }

  const obtenerMensajeTipoDeuda = (tipo) => {
    switch (tipo) {
      case "PROVEEDORES":
        return "Haz seleccionado proveedores: Crédito directo de materia prima."
      case "FINANCIEROS":
        return "Haz seleccionado créditos financieros: Otorgados por instituciones bancarias."
      case "DIVERSOS":
        return "Haz seleccionado créditos diversos: Hace énfasis a las unidades."
      default:
        return ""
    }
  }

  const formatearMoneda = (valor) => {
    if (valor === null || valor === undefined || valor === "") return "—"
    const num = Number(valor)
    if (Number.isNaN(num)) return "—"
    return `$${num.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }

  const formatearFecha = (fechaStr) => {
    if (!fechaStr) return "—"
    const parteFecha = String(fechaStr).split('T')[0]
    const partes = parteFecha.split('-')
    if (partes.length !== 3) return fechaStr
    const fechaObj = new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2]))
    if (Number.isNaN(fechaObj.getTime())) return fechaStr
    return fechaObj.toLocaleDateString('es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })
  }

  const desgloseVisible = desgloseProveedores.filter(
    (item) => prestamosSeleccionados.includes(item.id_prestamo) && idsPrestamosVisibles.includes(item.id_prestamo)
  )

  const abrirModalAbonoProveedor = (prestamo) => {
    const saldoRestante = Number(prestamo.saldo_pendiente ?? prestamo.total_prestamo ?? 0)
    setModalAbono({
      id_prestamo: prestamo.id_prestamo,
      prestamista: prestamo.prestamista,
      numero_nota: prestamo.numero_nota,
      numero_periodo: (prestamo.lineas?.length || 0) + 1,
      monto_cuota_sugerida: saldoRestante > 0 ? saldoRestante : ""
    })
    setFormAbono({
      monto_abonado: saldoRestante > 0 ? String(saldoRestante) : "",
      origen_pago: "EFECTIVO",
      cuenta_bancaria_salida: "",
      responsable_pago: "",
      num_comprobante: "",
      fecha_abono: new Date().toISOString().split('T')[0]
    })
  }

  return (
    <div style={styles.page}>

      {!menuAbierto && (
        <button style={styles.hamburger} onClick={() => setMenuAbierto(true)}>
          ☰
        </button>
      )}

      {menuAbierto && (
        <>
          <div style={styles.overlay} onClick={() => setMenuAbierto(false)} />
          <div style={styles.menu}>
            <h3 style={{ margin: 0, paddingBottom: 14, marginBottom: 18, borderBottom: `2px solid ${vino}`, backgroundColor: '#f5f5f5', padding: '10px', fontSize: 18, color: "#071849", fontWeight: "800" }}>
              MENÚ
            </h3>
            <button style={styles.menuItem} onClick={() => { setMenuAbierto(false); navigate("/"); }}>
              <span style={{ color: vino }}>🏠</span> Inicio
            </button>
            <button style={{ ...styles.menuItem, backgroundColor: '#FFF5F5', color: '#071849', fontWeight: '700' }} onClick={() => { setMenuAbierto(false); navigate("/cuentas-por-pagar"); }}>
              <span style={{ color: vino }}>💳</span> Cuentas por pagar
            </button>
            <button style={styles.menuItem} onClick={() => { setMenuAbierto(false); navigate("/flujo-caja"); }}>
              <span style={{ color: vino }}>$</span> Flujo de caja
            </button>
            <button style={{ ...styles.menuItem, marginTop: '20px', color: '#071849', backgroundColor: '#f5f5f5' }} onClick={() => setMenuAbierto(false)}>
              <span>✖</span> Salir del menú
            </button>
          </div>
        </>
      )}

      <div style={styles.headerRow}>
        <div>
          <button style={styles.backTop} onClick={() => navigate("/")}>
            ⬅ Volver
          </button>
        </div>
        <div>
          <h1 style={styles.titleCenter}>CUENTAS POR PAGAR</h1>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: '28px', width: '100%', alignItems: 'start' }}>

        <div style={styles.cardPanel}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '20px' }}>
            <img src={logo} alt="Logo" style={{ height: 128, objectFit: "contain" }} />
          </div>

          <button style={{ ...styles.botonAccion, width: '100%', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }} onClick={() => setModalNuevo(true)}>
            ➕ Registrar Credito / Prestamo
          </button>

          <div style={{ marginBottom: '20px' }}>
            <label style={{ fontSize: '12px', fontWeight: '800', color: '#071849', display: 'block', marginBottom: '6px', textTransform: 'uppercase' }}>
              Clasificación
            </label>
            <select
              style={{ ...styles.selectFiltro, width: '100%' }}
              value={filtroTipoPasivo}
              onChange={(e) => setFiltroTipoPasivo(e.target.value)}
            >
              <option value="TODOS">TODOS (CIRCULANTES Y FIJOS)</option>
              <option value="CIRCULANTES">PASIVOS CIRCULANTES</option>
              <option value="FIJOS">PASIVOS FIJOS</option>
            </select>
          </div>

          <h3 style={styles.subTitle}>Deudas activas</h3>

          <div style={{ marginBottom: '14px' }}>
            <label style={{ fontSize: '11px', fontWeight: '800', color: '#071849', display: 'block', marginBottom: '6px', textTransform: 'uppercase' }}>
              Filtrar deudas activas
            </label>
            <select
              style={{ ...styles.selectFiltro, width: '100%' }}
              value={filtroMenuIzquierdo}
              onChange={(e) => setFiltroMenuIzquierdo(e.target.value)}
            >
              <option value="TODOS"> MOSTRAR TODOS</option>
              <option value="LIQUIDADOS">LIQUIDADOS</option>
              <option value="ADEUDADOS_PENDIENTES">PENDIENTES</option>
              <option value="PROVEEDORES">PROVEEDORES</option>
              <option value="DIVERSOS">DIVERSOS</option>
              <option value="FINANCIEROS">FINANCIEROS</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {prestamosMenuIzquierdo.length === 0 ? (
              <p style={{ fontSize: '13px', color: '#475569', margin: 0 }}>No hay deudas en esta clasificación.</p>
            ) : (
              prestamosMenuIzquierdo.map((p) => {
                const totalPagado = Number(p.monto_pagado || 0)
                const totalMonto = Number(p.monto_original || 1)
                const pct = Math.min(100, Math.round((totalPagado / totalMonto) * 100))
                const colorHex = p.color_identificador || vino
                const esCirculante = p.clasificacion_pasivo === 'CIRCULANTE' || (Number(p.plazos_restantes ?? p.plazos_meses) <= 12)
                const estaLiquidado = esPrestamoLiquidado(p)
                const fondoTarjeta = estaLiquidado ? '#ECFDF5' : '#FFFFFF'

                return (
                  <div key={p.id_prestamo} style={{ padding: '12px', border: '1px solid #ccc', borderRadius: '6px', backgroundColor: fondoTarjeta }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', color: '#1E293B', cursor: 'pointer', fontWeight: '600', flex: 1, overflow: 'hidden' }}>
                        <input
                          type="checkbox"
                          checked={prestamosSeleccionados.includes(p.id_prestamo)}
                          onChange={() => toggleFiltroPrestamo(p.id_prestamo)}
                          style={{ accentColor: vino, cursor: 'pointer' }}
                        />
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: colorHex, flexShrink: 0 }} />
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {p.prestamista} {p.numero_nota && <strong style={{ color: '#071849' }}>(Nota: {p.numero_nota})</strong>}
                        </span>
                      </label>

                      <button
                        style={{ border: '1px solid #ccc', borderRadius: '4px', background: '#f5f5f5', color: '#071849', cursor: 'pointer', fontSize: '13px', padding: '2px 6px' }}
                        onClick={(e) => { e.preventDefault(); handleVerHistorial(p.id_prestamo); }}
                        title="Ver Historial"
                      >
                        📋
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginLeft: '24px', marginBottom: '6px', flexWrap: 'wrap' }}>
                      {p.tipo_deuda && (
                        <span style={{ fontSize: '10px', fontWeight: '700', color: '#071849' }}>
                          [{p.tipo_deuda}]
                        </span>
                      )}
                      <span style={esCirculante ? styles.badgeCirculante : styles.badgeFijo}>
                        {esCirculante ? "CIRCULANTE" : "FIJO"}
                      </span>
                    </div>

                    <div style={{ width: '100%', height: '6px', backgroundColor: '#e5e7eb', border: '1px solid #ccc', borderRadius: '3px', overflow: 'hidden', marginTop: '6px' }}>
                      <div style={{ width: `${pct}%`, height: '100%', backgroundColor: colorHex }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#1E293B', marginTop: '4px', fontWeight: '600' }}>
                      <span>Pagado: ${totalPagado.toLocaleString()}</span>
                      <span>{pct}%</span>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* COLUMNA DERECHA: CALENDARIO + REPORTE DEBAJO DEL CALENDARIO */}
        <div style={{ width: '100%', minWidth: 0 }}>
          <div style={styles.cardPanel}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '16px', backgroundColor: '#f5f5f5', padding: '12px 16px', border: '1px solid #ccc', borderRadius: '6px' }}>
              <h2 style={{ margin: 0, fontSize: '20px', color: '#071849', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span>📅</span> {nombresMeses[mesSeleccionado]} {anioSeleccionado}
              </h2>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button style={styles.botonNav} onClick={() => cambiarMes(-1)}>◀</button>
                <select style={styles.selectFiltro} value={mesSeleccionado} onChange={(e) => setMesSeleccionado(parseInt(e.target.value))}>
                  {nombresMeses.map((m, idx) => (<option key={idx} value={idx}>{m}</option>))}
                </select>
                <select style={styles.selectFiltro} value={anioSeleccionado} onChange={(e) => setAnioSeleccionado(parseInt(e.target.value))}>
                  {[2025, 2026, 2027, 2028].map((a) => (<option key={a} value={a}>{a}</option>))}
                </select>
                <button style={styles.botonNav} onClick={() => cambiarMes(1)}>▶</button>
                <button style={{ ...styles.botonOutlined, marginLeft: '8px' }} onClick={() => { setMesSeleccionado(hoy.getMonth()); setAnioSeleccionado(hoy.getFullYear()) }}>
                  Mes Actual
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', backgroundColor: '#f5f5f5', color: '#071849', border: '1px solid #ccc', borderBottom: `2px solid ${vino}`, fontWeight: '700', fontSize: '13px', textAlign: 'center', padding: '10px 0' }}>
              <span>LUN</span><span>MAR</span><span>MIÉ</span><span>JUE</span><span>VIE</span><span>SÁB</span><span>DOM</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', borderLeft: '1px solid #ccc', borderBottom: '1px solid #ccc' }}>
              {diasCalendario.map((fechaObj, idx) => {
                if (!fechaObj) return <div key={idx} style={{ minHeight: '120px', backgroundColor: '#f5f5f5', borderRight: '1px solid #ccc', borderTop: '1px solid #ccc' }} />

                const y = fechaObj.getFullYear()
                const m = String(fechaObj.getMonth() + 1).padStart(2, '0')
                const d = String(fechaObj.getDate()).padStart(2, '0')
                const isoFecha = `${y}-${m}-${d}`
                const esHoy = isoFecha === hoyISO
                const eventosDelDia = eventos.filter(
                  ev =>
                    ev.fecha_programada === isoFecha &&
                    idsPrestamosCalendario.includes(ev.id_prestamo) &&
                    prestamosSeleccionados.includes(ev.id_prestamo) &&
                    idsPrestamosVisibles.includes(ev.id_prestamo)
                )

                return (
                  <div key={idx} style={{ minHeight: '120px', padding: '8px', borderRight: '1px solid #ccc', borderTop: '1px solid #ccc', backgroundColor: esHoy ? '#FFF5F5' : '#FFFFFF', boxSizing: 'border-box' }}>
                    <div style={{ textAlign: 'right', marginBottom: '6px' }}>
                      <span style={{ fontSize: '12px', fontWeight: '700', padding: '3px 7px', borderRadius: '4px', backgroundColor: esHoy ? vino : '#f5f5f5', color: esHoy ? '#FFFFFF' : '#071849', border: '1px solid #ccc' }}>
                        {fechaObj.getDate()}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {eventosDelDia.map((ev, evIdx) => {
                        const esVencido = ev.fecha_programada < hoyISO && ev.estatus_prestamo !== 'LIQUIDADO' && !ev.pagado
                        const colorHex = ev.color || vino

                        return (
                          <div key={evIdx} style={{ backgroundColor: ev.pagado ? '#ECFDF5' : '#FFFFFF', borderLeft: `4px solid ${ev.pagado ? '#15803D' : colorHex}`, border: '1px solid #ccc', borderRadius: '4px', padding: '6px 8px', cursor: 'pointer' }}
                            onClick={() => {
                              if (ev.pagado && !window.confirm(`El pago de la cuota #${ev.numero_periodo} ya fue realizado.\n\n¿Desea registrar un nuevo abono?`)) return
                              setModalAbono({ id_prestamo: ev.id_prestamo, prestamista: ev.prestamista, numero_periodo: ev.numero_periodo, monto_cuota_sugerida: ev.monto_sugerido })
                              setFormAbono((prev) => ({ ...prev, monto_abonado: ev.monto_sugerido }))
                            }}>
                            <div style={{ fontWeight: '700', color: '#1E293B', fontSize: '12px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {ev.prestamista} {ev.numero_nota && <strong style={{ color: '#071849' }}>(Nota: {ev.numero_nota})</strong>}
                            </div>
                            <div style={{ color: '#1E293B', fontSize: '11px', marginTop: '2px' }}>Cuota #{ev.numero_periodo}: <strong style={{ color: '#071849' }}>${Number(ev.monto_sugerido).toLocaleString()}</strong></div>
                            {ev.pagado ? <div style={{ color: '#15803D', fontWeight: '700', fontSize: '10px', marginTop: '3px' }}>✓ Abonado</div> : esVencido ? <div style={{ color: vino, fontWeight: '700', fontSize: '10px', marginTop: '3px' }}>⚠️ Vencido</div> : <div style={{ color: '#1E293B', fontWeight: '700', fontSize: '10px', marginTop: '3px' }}>• Pendiente</div>}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* TABLA DESGLOSE DETALLADO DE PROVEEDORES DEBAJO DEL CALENDARIO */}
          <div style={styles.reporteCard}>
            <h2 style={styles.reporteTitle}>DESGLOSE DETALLADO DE PROVEEDORES</h2>

            {cargandoDesglose ? (
              <p style={{ fontSize: '13px', color: '#475569', margin: '12px 0' }}>Cargando desglose de proveedores...</p>
            ) : desgloseVisible.length === 0 ? (
              <p style={{ fontSize: '13px', color: '#475569', margin: '12px 0' }}>No hay préstamos de proveedores para mostrar.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Proveedor</th>
                      <th style={styles.th}>Fecha de recepción</th>
                      <th style={styles.th}>Cantidad</th>
                      <th style={styles.th}>No. Nota</th>
                      <th style={styles.th}>Producto</th>
                      <th style={styles.th}>Costo de unidad</th>
                      <th style={styles.th}>Costo por unidad</th>
                      <th style={styles.th}>Subtotal</th>
                      <th style={styles.th}>Total préstamo</th>
                      <th style={styles.th}>Abonos</th>
                      <th style={styles.th}>Origen pago</th>
                      <th style={styles.th}>Fecha abono</th>
                    </tr>
                  </thead>
                  <tbody>
                    {desgloseVisible.map((prestamo, pIdx) => {
                      const lineas = prestamo.lineas && prestamo.lineas.length > 0 ? prestamo.lineas : [{}]
                      const esUltimaNota = pIdx === desgloseVisible.length - 1
                      const estaLiquidado =
                        prestamo.estatus === 'LIQUIDADO' ||
                        Number(prestamo.saldo_pendiente) <= 0
                      const fondoNota = estaLiquidado
                        ? '#ECFDF5'
                        : (pIdx % 2 === 0 ? '#E2E8F0' : '#FFFFFF')
                      const indiceUltimoAbono = lineas.reduce((lastIdx, l, idx) => (
                        l.monto_abonado !== null && l.monto_abonado !== undefined && l.monto_abonado !== ""
                          ? idx
                          : lastIdx
                      ), -1)
                      const filaParaBotonAbono = indiceUltimoAbono >= 0 ? indiceUltimoAbono : lineas.length - 1

                      return lineas.map((linea, lIdx) => {
                        const esPrimeraLinea = lIdx === 0
                        const esUltimaLineaDeNota = lIdx === lineas.length - 1

                        return (
                          <tr
                            key={`${prestamo.id_prestamo}-${lIdx}`}
                            style={{
                              backgroundColor: fondoNota,
                              borderBottom: esUltimaLineaDeNota
                                ? (esUltimaNota ? '1px solid #ccc' : '3px solid #1E293B')
                                : '1px solid #ccc'
                            }}
                          >
                            <td style={{ ...styles.td, fontWeight: '700', color: '#071849' }}>{prestamo.prestamista || "—"}</td>
                            <td style={styles.td}>{formatearFecha(prestamo.fecha_recepcion)}</td>
                            <td style={styles.td}>{linea.cantidad_con_unidad || "—"}</td>
                            <td style={{ ...styles.td, fontWeight: '700' }}>{prestamo.numero_nota || "—"}</td>
                            <td style={styles.td}>{linea.nombre_material || "—"}</td>
                            <td style={styles.td}>{formatearMoneda(linea.costo_unitario)}</td>
                            <td style={styles.td}>{linea.costo_por_unidad || "—"}</td>
                            <td style={styles.td}>{formatearMoneda(linea.subtotal_producto)}</td>
                            <td style={{ ...styles.td, fontWeight: '700', color: vino }}>
                              {esPrimeraLinea ? formatearMoneda(prestamo.total_prestamo) : ""}
                            </td>
                            <td style={{ ...styles.td, fontWeight: linea.monto_abonado ? '700' : '400' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span>{formatearMoneda(linea.monto_abonado)}</span>
                                {lIdx === filaParaBotonAbono && !estaLiquidado && (
                                  <button
                                    type="button"
                                    onClick={() => abrirModalAbonoProveedor(prestamo)}
                                    style={{
                                      padding: '3px 8px',
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      backgroundColor: vino,
                                      color: '#FFFFFF',
                                      border: `1px solid ${vino}`,
                                      borderRadius: '4px',
                                      cursor: 'pointer',
                                      whiteSpace: 'nowrap'
                                    }}
                                  >
                                    + Agregar abono
                                  </button>
                                )}
                                {lIdx === filaParaBotonAbono && estaLiquidado && (
                                  <span style={{ fontSize: '11px', fontWeight: '700', color: '#15803D' }}>
                                    ✓ Liquidado
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={styles.td}>{linea.origen_pago || "—"}</td>
                            <td style={styles.td}>{formatearFecha(linea.fecha_abono)}</td>
                          </tr>
                        )
                      })
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

      </div>

      {modalNuevo && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={styles.modalBox}>
            <h3 style={{ margin: '0 0 20px 0', color: '#071849', backgroundColor: '#f5f5f5', border: '1px solid #ccc', borderBottom: `2px solid ${vino}`, padding: '10px 12px', fontSize: '18px', fontWeight: '800' }}>➕ Registrar credito/prestamo</h3>
            <form onSubmit={handleCrearPrestamo}>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Tipo de deuda *</label>
                <select style={styles.field} required value={formPrestamo.tipo_deuda} onChange={(e) => setFormPrestamo({ ...formPrestamo, tipo_deuda: e.target.value })}>
                  <option value="FINANCIEROS">FINANCIEROS</option>
                  <option value="PROVEEDORES">PROVEEDORES</option>
                  <option value="DIVERSOS">DIVERSOS</option>
                </select>
                <div style={styles.infoBox}>ℹ {obtenerMensajeTipoDeuda(formPrestamo.tipo_deuda)}</div>
              </div>

              {formPrestamo.tipo_deuda === "PROVEEDORES" ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Selecciona Proveedor *</label>
                      <select style={styles.field} required value={formPrestamo.prestamista} onChange={handleCambioProveedor}>
                        <option value="">-- Selecciona proveedor --</option>
                        <option value="LIMON">LIMON</option>
                        <option value="YADESA">YADESA</option>
                        <option value="ADOCRETOS">ADOCRETOS</option>
                        <option value="SAPSA">SAPSA</option>
                        <option value="HOLCIM PEROTE">HOLCIM PEROTE</option>
                        <option value="ANDRADE">ANDRADE</option>
                        <option value="SAN RAFAEL">SAN RAFAEL</option>
                        <option value="LSG">LSG</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Número de Nota / Folio</label>
                      <input style={styles.field} placeholder="Ej. A-1049 o 10000003665" value={formPrestamo.numero_nota} onChange={(e) => setFormPrestamo({ ...formPrestamo, numero_nota: e.target.value })} />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '16px' }}>
                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Fecha recepción *</label>
                      <input type="date" style={styles.field} required value={formPrestamo.fecha_recepcion} onChange={(e) => setFormPrestamo({ ...formPrestamo, fecha_recepcion: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Días de crédito *</label>
                      <input type="number" style={styles.field} required placeholder="Ej. 30" value={diasCredito} onChange={(e) => setDiasCredito(e.target.value)} />
                    </div>
                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Fecha límite (calculada)</label>
                      <input type="date" style={{ ...styles.field, backgroundColor: '#f5f5f5', fontWeight: 'bold', color: vino }} readOnly value={formPrestamo.fecha_primer_pago} />
                    </div>
                  </div>

                  <div style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Clasificación detectada:</span>
                    {esPasivoCirculanteProveedor ? (
                      <span style={styles.badgeCirculante}>🟢 PASIVO CIRCULANTE (≤ 365 días)</span>
                    ) : (
                      <span style={styles.badgeFijo}>🔵 PASIVO FIJO (&gt; 365 días)</span>
                    )}
                  </div>

                  <div style={{ border: '1px solid #ccc', padding: '16px', borderRadius: '6px', marginBottom: '16px', backgroundColor: '#f5f5f5' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <h4 style={{ margin: 0, color: '#071849', fontSize: '15px', fontWeight: '800' }}>📦 Materias primas de la nota</h4>
                      <button type="button" onClick={agregarRenglonProveedor} style={{ ...styles.botonAccion, padding: '6px 12px', fontSize: '12px' }}>
                        ➕ Agregar otro material
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {productosProveedor.map((prod, pIdx) => {
                        const materialesFiltrados = materiasPrimasCatalogo.filter(m => m.proveedor === formPrestamo.prestamista)

                        return (
                          <div key={pIdx} style={{ backgroundColor: '#FFFFFF', padding: '12px', borderRadius: '6px', border: '1px solid #ccc' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr auto', gap: '8px', alignItems: 'center' }}>
                              <div>
                                <label style={{ fontSize: '11px', fontWeight: '700', color: '#071849', display: 'block' }}>Material *</label>
                                <select style={styles.field} value={prod.id_materia} onChange={(e) => handleCambioItemProveedor(pIdx, "id_materia", e.target.value)}>
                                  <option value="">-- Selecciona material --</option>
                                  {materialesFiltrados.map((m) => (
                                    <option key={m.id_materia} value={m.id_materia}>{m.nombre} ({m.unidad_medida_precio || m.unidad_base})</option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label style={{ fontSize: '11px', fontWeight: '700', color: '#071849', display: 'block' }}>Cantidad *</label>
                                <input type="number" step="0.01" style={styles.field} placeholder="Cantidad" value={prod.cantidad} onChange={(e) => handleCambioItemProveedor(pIdx, "cantidad", e.target.value)} />
                              </div>

                              <div>
                                <label style={{ fontSize: '11px', fontWeight: '700', color: '#071849', display: 'block' }}>Unidad *</label>
                                <input type="text" style={{ ...styles.field, backgroundColor: '#f5f5f5', fontWeight: 'bold' }} readOnly value={prod.unidad_medida} placeholder="Unidad" />
                              </div>

                              <div>
                                <label style={{ fontSize: '11px', fontWeight: '700', color: '#071849', display: 'block' }}>Precio Unit. *</label>
                                <input type="number" step="0.0001" style={{ ...styles.field, backgroundColor: '#FFF1F2', fontWeight: 'bold', borderColor: vino }} placeholder="Precio Unit." value={prod.precio_unitario} onChange={(e) => handleCambioItemProveedor(pIdx, "precio_unitario", e.target.value)} />
                              </div>

                              <div style={{ textAlign: 'center', paddingTop: '16px' }}>
                                {productosProveedor.length > 1 && (
                                  <button type="button" onClick={() => eliminarRenglonProveedor(pIdx)} style={{ border: '1px solid #ccc', borderRadius: '4px', background: '#f5f5f5', color: vino, cursor: 'pointer', fontWeight: 'bold', fontSize: '14px', padding: '4px 8px' }}>
                                    ❌
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <div style={{ marginTop: '14px', textAlign: 'right', fontSize: '15px', fontWeight: '800', color: '#071849' }}>
                      Deuda total nota: <span style={{ color: vino }}>${totalProveedorCalculado.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </>
              ) : formPrestamo.tipo_deuda === "DIVERSOS" ? (
                <>
                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Nombre del préstamo / Concepto de unidad *</label>
                    <input style={styles.field} required placeholder="Ej. PAGO DE LA ISUZU" value={formPrestamo.prestamista} onChange={(e) => setFormPrestamo({ ...formPrestamo, prestamista: e.target.value })} />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Monto del crédito inicial ($) *</label>
                      <input type="number" step="0.01" style={styles.field} required placeholder="Ej. 30000" value={formPrestamo.monto_original} onChange={(e) => setFormPrestamo({ ...formPrestamo, monto_original: e.target.value })} />
                    </div>

                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Monto de cuota / pago sugerido ($) *</label>
                      <input type="number" step="0.01" style={styles.field} required placeholder="Ej. 5000" value={formPrestamo.monto_cuota_sugerida} onChange={(e) => setFormPrestamo({ ...formPrestamo, monto_cuota_sugerida: e.target.value })} />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>N° de mensualidades / Plazos *</label>
                      <input type="number" style={styles.field} required placeholder="Ej. 12" value={formPrestamo.plazos_meses} onChange={(e) => setFormPrestamo({ ...formPrestamo, plazos_meses: e.target.value })} />
                      {formPrestamo.plazos_meses !== "" && (
                        <div style={{ marginTop: '6px' }}>
                          {Number(formPrestamo.plazos_meses) <= 12 ? (
                            <span style={styles.badgeCirculante}>🟢 Pasivo circulante</span>
                          ) : (
                            <span style={styles.badgeFijo}>🔵 Pasivo fijo</span>
                          )}
                        </div>
                      )}
                    </div>

                    <div>
                      {/* Espacio reservado para alineación */}
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Fecha en que se creó el crédito *</label>
                      <input type="date" style={styles.field} required value={formPrestamo.fecha_creacion_credito} onChange={(e) => setFormPrestamo({ ...formPrestamo, fecha_creacion_credito: e.target.value })} />
                    </div>

                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Fecha del primer pago *</label>
                      <input type="date" style={styles.field} required value={formPrestamo.fecha_primer_pago} onChange={(e) => setFormPrestamo({ ...formPrestamo, fecha_primer_pago: e.target.value })} />
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#f5f5f5', border: '1px solid #ccc', padding: '12px', borderRadius: '6px', fontSize: '13px', color: '#071849', marginBottom: '16px', lineHeight: '1.4' }}>
                    ℹ️ <strong>Crédito Diverso (Unidades):</strong> Hace énfasis a las unidades.
                  </div>
                </>
              ) : (
                <>
                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Acreedor / Prestamista / Banco *</label>
                    <input style={styles.field} required placeholder="Ej. BANAMEX, BBVA, BANORTE" value={formPrestamo.prestamista} onChange={(e) => setFormPrestamo({ ...formPrestamo, prestamista: e.target.value })} />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>¿Cómo ingresó el dinero? *</label>
                      <select style={styles.field} required value={formPrestamo.cuenta_destino} onChange={(e) => setFormPrestamo({ ...formPrestamo, cuenta_destino: e.target.value })}>
                        <option value="TRANSFERENCIA">Transferencia</option>
                        <option value="EFECTIVO">Efectivo</option>
                      </select>
                    </div>

                    {formPrestamo.cuenta_destino === "TRANSFERENCIA" && (
                      <div>
                        <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>¿A qué cuenta bancaria ingresó?</label>
                        <input style={styles.field} placeholder="Ej. Fiscal" value={formPrestamo.cuenta_bancaria_destino} onChange={(e) => setFormPrestamo({ ...formPrestamo, cuenta_bancaria_destino: e.target.value })} />
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '16px' }}>
                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Monto recibido ($) *</label>
                      <input type="number" step="0.01" style={styles.field} required placeholder="Ej. 40,000" value={formPrestamo.monto_original} onChange={(e) => setFormPrestamo({ ...formPrestamo, monto_original: e.target.value })} />
                    </div>

                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Cuota fija / abono ($) *</label>
                      <input type="number" step="0.01" style={styles.field} required placeholder="Ej. 1,000" value={formPrestamo.monto_cuota_sugerida} onChange={(e) => setFormPrestamo({ ...formPrestamo, monto_cuota_sugerida: e.target.value })} />
                    </div>

                    <div>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>N° de mensualidades *</label>
                      <input type="number" style={styles.field} required placeholder="Ej. 12" value={formPrestamo.plazos_meses} onChange={(e) => setFormPrestamo({ ...formPrestamo, plazos_meses: e.target.value })} />
                      {formPrestamo.plazos_meses !== "" && (
                        <div style={{ marginTop: '6px' }}>
                          {Number(formPrestamo.plazos_meses) <= 12 ? (
                            <span style={styles.badgeCirculante}>🟢 Pasivo circulante</span>
                          ) : (
                            <span style={styles.badgeFijo}>🔵 Pasivo fijo</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {montoOriginalNum > 0 && montoCuotaNum > 0 && plazosMesesNum > 0 && (
                    <div style={{ backgroundColor: montoTotalPagarFinanciero >= montoOriginalNum ? '#f5f5f5' : '#FFF1F2', borderLeft: `4px solid ${montoTotalPagarFinanciero >= montoOriginalNum ? '#071849' : vino}`, border: '1px solid #ccc', color: '#071849', padding: '12px', borderRadius: '6px', fontSize: '13px', marginBottom: '16px', lineHeight: '1.5' }}>
                      <div>El monto que te prestaron es de <strong>${montoOriginalNum.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong>.</div>
                      <div>El monto total a pagar es de <strong>${montoTotalPagarFinanciero.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</strong> ({plazosMesesNum} pagos de ${montoCuotaNum.toLocaleString('es-MX', { minimumFractionDigits: 2 })}).</div>
                    </div>
                  )}
                </>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
                <div>
                  <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Selecciona un color</label>
                  <input type="color" style={{ width: '100%', height: '42px', padding: '4px', border: '1px solid #ccc', borderRadius: '6px', marginTop: '6px', cursor: 'pointer', backgroundColor: '#FFFFFF' }} value={formPrestamo.color_identificador} onChange={(e) => setFormPrestamo({ ...formPrestamo, color_identificador: e.target.value })} />
                </div>
                {formPrestamo.tipo_deuda !== "PROVEEDORES" && formPrestamo.tipo_deuda !== "DIVERSOS" && (
                  <div>
                    <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Fecha del primer pago</label>
                    <input type="date" style={styles.field} value={formPrestamo.fecha_primer_pago} onChange={(e) => setFormPrestamo({ ...formPrestamo, fecha_primer_pago: e.target.value })} />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '12px' }}>
                <button type="submit" disabled={!esValidoGuardar} style={{ ...styles.botonAccion, flex: 1, opacity: esValidoGuardar ? 1 : 0.5, cursor: esValidoGuardar ? 'pointer' : 'not-allowed' }}>
                  Guardar
                </button>
                <button type="button" style={{ ...styles.botonOutlined, backgroundColor: '#f5f5f5', borderColor: '#ccc', color: '#071849' }} onClick={() => setModalNuevo(false)}>
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ABONO */}
      {modalAbono && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={styles.modalBox}>
            <h3 style={{ margin: '0 0 8px 0', color: '#071849', backgroundColor: '#f5f5f5', border: '1px solid #ccc', borderBottom: `2px solid ${vino}`, padding: '10px 12px', fontSize: '18px', fontWeight: '800' }}>💲 Registrar Abono</h3>
            <p style={{ fontSize: '14px', color: '#1E293B', margin: '12px 0' }}>Acreedor: <strong style={{ color: '#071849' }}>{modalAbono.prestamista}</strong></p>

            <form onSubmit={handleRegistrarAbono}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Monto del abono *</label>
                <input type="number" step="0.01" style={styles.field} required value={formAbono.monto_abonado} onChange={(e) => setFormAbono({ ...formAbono, monto_abonado: e.target.value })} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: formAbono.origen_pago === 'TRANSFERENCIA' ? '1fr 1fr' : '1fr', gap: '16px', marginBottom: '16px' }}>
                <div>
                  <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Método de pago *</label>
                  <select style={styles.field} required value={formAbono.origen_pago} onChange={(e) => setFormAbono({ ...formAbono, origen_pago: e.target.value })}>
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="TRANSFERENCIA">Transferencia</option>
                  </select>
                </div>

                {formAbono.origen_pago === "TRANSFERENCIA" && (
                  <div>
                    <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>¿Desde qué cuenta? *</label>
                    <input style={styles.field} required placeholder="Ej. Fiscal" value={formAbono.cuenta_bancaria_salida} onChange={(e) => setFormAbono({ ...formAbono, cuenta_bancaria_salida: e.target.value })} />
                  </div>
                )}
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Persona que realizó el pago *</label>
                <input style={styles.field} required placeholder="Nombre completo" value={formAbono.responsable_pago} onChange={(e) => setFormAbono({ ...formAbono, responsable_pago: e.target.value })} />
              </div>

              <div style={{ marginBottom: '24px' }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: '#071849' }}>Fecha en que se realizó el respectivo pago *</label>
                <input type="date" style={styles.field} required value={formAbono.fecha_abono} onChange={(e) => setFormAbono({ ...formAbono, fecha_abono: e.target.value })} />
                <span style={{ fontSize: '11px', color: '#475569', display: 'block', marginTop: '4px' }}>Día en que realmente se efectuó el pago (se guarda en fecha_abono).</span>
              </div>

              <div style={{ display: 'flex', gap: '12px' }}>
                <button type="submit" style={{ ...styles.botonAccion, flex: 1 }}>Confirmar pago</button>
                <button type="button" style={{ ...styles.botonOutlined, backgroundColor: '#f5f5f5', borderColor: '#ccc', color: '#071849' }} onClick={() => setModalAbono(null)}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalSobrepago && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100 }}>
          <div style={{ ...styles.modalBox, borderLeft: `6px solid ${vino}` }}>
            <h3 style={{ margin: '0 0 12px 0', color: vino, fontSize: '18px', fontWeight: '800' }}>⚠️ Confirmación de sobrepago</h3>
            <p style={{ fontSize: '14px', color: '#1E293B', lineHeight: '1.5', marginBottom: '16px' }}>El monto ingresado excede la cuota esperada o el saldo restante.</p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button type="button" style={{ ...styles.botonAccion, flex: 1 }} onClick={handleConfirmarSobrepago}>Sí, confirmar sobrepago</button>
              <button type="button" style={{ ...styles.botonOutlined, backgroundColor: '#f5f5f5', borderColor: '#ccc', color: '#071849' }} onClick={() => setModalSobrepago(null)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {modalHistorial && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={styles.modalBox}>
            <h3 style={{ margin: '0 0 20px 0', color: '#071849', backgroundColor: '#f5f5f5', border: '1px solid #ccc', borderBottom: `2px solid ${vino}`, padding: '10px 12px', fontSize: '18px', fontWeight: '800' }}>📋 Historial de Abonos</h3>
            {historialAbonos.length === 0 ? (
              <p style={{ fontSize: '14px', color: '#475569', margin: '20px 0' }}>Sin pagos registrados.</p>
            ) : (
              <div style={{ maxHeight: '280px', overflowY: 'auto', border: '1px solid #ccc', marginBottom: '20px' }}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Fecha Pago</th>
                      <th style={styles.th}>Monto</th>
                      <th style={styles.th}>Responsable</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historialAbonos.map((h, hIdx) => (
                      <tr key={h.id_abono} style={{ backgroundColor: hIdx % 2 === 0 ? '#FFF1F2' : '#FFFFFF' }}>
                        <td style={styles.td}>{h.fecha_abono}</td>
                        <td style={{ ...styles.td, fontWeight: '700', color: vino }}>${Number(h.monto_abonado).toLocaleString()}</td>
                        <td style={styles.td}>{h.responsable_pago}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <button style={{ ...styles.botonAccion, width: '100%' }} onClick={() => setModalHistorial(null)}>Cerrar</button>
          </div>
        </div>
      )}

    </div>
  )
}

export default CuentasPorPagar
