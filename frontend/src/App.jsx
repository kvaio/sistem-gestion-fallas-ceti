import { useState, useEffect } from 'react';
import { api } from './api';

const ESTATUS_ORDENES = ['RECEPCION', 'DIAGNOSTICO', 'REPARACION', 'CONTROL_CALIDAD', 'ENTREGA'];
const ESTATUS_LABELS = {
  RECEPCION: 'Recepción',
  DIAGNOSTICO: 'Diagnóstico',
  REPARACION: 'Reparación',
  CONTROL_CALIDAD: 'Control de calidad',
  ENTREGA: 'Entrega',
};

const ESTATUS_BADGE = {
  RECEPCION: 'bg-neutral-100 text-neutral-800 border-neutral-300',
  DIAGNOSTICO: 'bg-amber-50 text-amber-900 border-amber-300',
  REPARACION: 'bg-[#7A1228]/10 text-[#7A1228] border-[#7A1228]/30',
  CONTROL_CALIDAD: 'bg-zinc-900 text-white border-zinc-700',
  ENTREGA: 'bg-emerald-50 text-emerald-900 border-emerald-300',
};

const ROLE_PRESETS = {
  admin: {
    email: 'admin@omnifix.latam',
    password: 'AdminPassword123!',
    rol: 'ADMIN',
    nombre: 'Administrador General',
  },
  tecnico: {
    email: 'tecnico@omnifix.latam',
    password: 'TecnicoPassword123!',
    rol: 'TECNICO',
    nombre: 'Carlos Mendoza (Técnico Nivel 3)',
  },
  recepcionista: {
    email: 'recepcion@omnifix.latam',
    password: 'RecepPassword123!',
    rol: 'RECEPCIONISTA',
    nombre: 'Laura Gómez (Sucursal Guadalajara)',
  },
  b2b: {
    email: 'flotas@corporativo-b2b.com',
    password: 'B2BPassword123!',
    rol: 'CLIENTE_B2B',
    nombre: 'Grupo Logístico del Bajío',
  },
};

export default function App() {
  const [apiConnected, setApiConnected] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [showLoginView, setShowLoginView] = useState(false);

  const [ordenes, setOrdenes] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [createdFolio, setCreatedFolio] = useState(null);
  const [ordenBusy, setOrdenBusy] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [mostrarCotizacion, setMostrarCotizacion] = useState(false);

  const [b2bEquipos, setB2bEquipos] = useState([]);
  const [b2bUpdatedAt, setB2bUpdatedAt] = useState(null);
  const [b2bLoading, setB2bLoading] = useState(false);

  const [ordenForm, setOrdenForm] = useState({
    tipo: '',
    marca: '',
    modelo: '',
    numeroSerie: '',
    descripcion: '',
    prioridad: 'MEDIA',
    diagnostico: '',
    convenioId: '',
    claveServicio: '',
    precioListaServicio: '',
    refaccionesMaterialesImporte: '',
  });

  // Estados de Login
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [authError, setAuthError] = useState('');

  // Estados de Convenios y Tarifas
  const [convenios, setConvenios] = useState([]);
  const [tarifas, setTarifas] = useState([]);
  const [convenioIdTarifa, setConvenioIdTarifa] = useState('');
  const [tarifaForm, setTarifaForm] = useState({
    claveServicio: '',
    modalidad: 'PRECIO_FIJO',
    valor: '',
    vigenteDesde: new Date().toISOString().slice(0, 16),
    vigenteHasta: '',
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [toast, setToast] = useState(null);
  const [adminTab, setAdminTab] = useState('CONVENIOS');

  const [formData, setFormData] = useState({
    nombreEmpresa: '',
    rfc: '',
    email: '',
    activo: true,
    descuentoPorcentaje: 15,
    comisionPorcentaje: 5,
    condicionesGarantia: '',
  });

  const notify = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchConvenios = async () => {
    try {
      const data = await api.listConvenios({ page: 1, pageSize: 100 });
      setConvenios(data.convenios || []);
      setApiConnected(true);
    } catch (error) {
      setApiConnected(false);
      notify(error.message, 'error');
    }
  };

  const fetchTarifas = async () => {
    try {
      const data = await api.listTarifas({ page: 1, pageSize: 100 });
      setTarifas(data.tarifas || []);
      setApiConnected(true);
    } catch (error) {
      setApiConnected(false);
      notify(error.message, 'error');
    }
  };

  const fetchOrdenes = async () => {
    try {
      const data = await api.listOrdenes({ page: 1, pageSize: 100 });
      const list = data.ordenes || [];
      setOrdenes(list);
      if (list.length > 0 && !selectedOrderId) {
        setSelectedOrderId(list[0].id);
      }
      setApiConnected(true);
    } catch (error) {
      setApiConnected(false);
      notify(error.message, 'error');
    }
  };

  const fetchB2bEquipos = async (silent = false) => {
    setB2bLoading(true);
    try {
      const data = await api.listMisEquipos({ page: 1, pageSize: 100 });
      setB2bEquipos(data.equipos || []);
      setB2bUpdatedAt(new Date());
      setApiConnected(true);
    } catch (error) {
      setApiConnected(false);
      if (!silent) notify(error.message, 'error');
    } finally {
      setB2bLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser?.rol !== 'CLIENTE_B2B') return undefined;
    fetchB2bEquipos(true);
    const refreshTimer = setInterval(() => fetchB2bEquipos(true), 30000);
    return () => clearInterval(refreshTimer);
  }, [currentUser]);

  const handleLoginSubmit = async (e, overrideCreds = null) => {
    if (e) e.preventDefault();
    setAuthError('');
    const loginEmail = (overrideCreds?.email ?? email).trim();
    const loginPassword = (overrideCreds?.password ?? password).trim();

    if (!loginEmail.includes('@') || loginPassword.length < 6) {
      setAuthError('Ingresa un correo válido y una contraseña de al menos 6 caracteres.');
      return;
    }

    setLoadingLogin(true);
    try {
      const data = await api.login(loginEmail, loginPassword);
      setApiConnected(true);
      completeLogin(data.user);
    } catch (error) {
      setApiConnected(false);
      setAuthError(error.message);
      setLoadingLogin(false);
    }
  };

  const completeLogin = (user) => {
    setLoadingLogin(false);
    setCurrentUser(user);
    if (user.rol === 'ADMIN' || user.rol === 'GERENTE') {
      fetchConvenios();
      fetchTarifas();
      fetchOrdenes();
      notify(`Bienvenido, ${user.nombre}`, 'success');
    } else if (user.rol === 'CLIENTE_B2B') {
      api
        .myConvenio()
        .then((data) => setConvenios([data.convenio]))
        .catch((error) => notify(error.message, 'error'));
    } else {
      fetchOrdenes();
      fetchConvenios();
      notify(`Sesión iniciada: ${user.nombre}`, 'success');
    }
  };

  const handleCreateOrden = async (e) => {
    e.preventDefault();
    if (Boolean(ordenForm.claveServicio.trim()) !== (ordenForm.precioListaServicio !== '')) {
      notify('Para calcular la tarifa captura juntos la clave del servicio y el precio de lista.', 'error');
      return;
    }
    setOrdenBusy(true);
    setCreatedFolio(null);
    try {
      const data = await api.createOrden({
        equipo: {
          tipo: ordenForm.tipo.trim(),
          marca: ordenForm.marca.trim() || null,
          modelo: ordenForm.modelo.trim() || null,
          numeroSerie: ordenForm.numeroSerie.trim() || null,
          descripcion: ordenForm.descripcion.trim() || null,
          convenioId: ordenForm.convenioId.trim() || null,
        },
        prioridad: ordenForm.prioridad,
        diagnostico: ordenForm.diagnostico.trim() || null,
        ...(ordenForm.claveServicio.trim() && ordenForm.precioListaServicio !== ''
          ? {
              claveServicio: ordenForm.claveServicio.trim(),
              precioListaServicio: String(ordenForm.precioListaServicio),
              ...(ordenForm.refaccionesMaterialesImporte !== ''
                ? { refaccionesMaterialesImporte: String(ordenForm.refaccionesMaterialesImporte) }
                : {}),
            }
          : {}),
      });
      setCreatedFolio(data.orden.folio);
      setSelectedOrderId(data.orden.id);
      setOrdenForm({
        tipo: '',
        marca: '',
        modelo: '',
        numeroSerie: '',
        descripcion: '',
        prioridad: 'MEDIA',
        diagnostico: '',
        convenioId: '',
        claveServicio: '',
        precioListaServicio: '',
        refaccionesMaterialesImporte: '',
      });
      await fetchOrdenes();
      notify(`Folio generado: ${data.orden.folio}`, 'success');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setOrdenBusy(false);
    }
  };

  const advanceOrder = async (orden) => {
    const nextIndex = ESTATUS_ORDENES.indexOf(orden.estatus) + 1;
    const nextStatus = ESTATUS_ORDENES[nextIndex];
    if (!nextStatus) return;
    setOrdenBusy(true);
    try {
      const data = await api.setOrdenEstatus(orden.id, nextStatus, statusNote.trim());
      setOrdenes((previous) => previous.map((item) => (item.id === data.orden.id ? data.orden : item)));
      setStatusNote('');
      notify(`Orden ${orden.folio} avanzó a ${ESTATUS_LABELS[nextStatus]}`, 'success');
    } catch (error) {
      notify(error.message, 'error');
      await fetchOrdenes();
    } finally {
      setOrdenBusy(false);
    }
  };

  const selectPreset = (key) => {
    const p = ROLE_PRESETS[key];
    setEmail(p.email);
    setPassword(p.password);
    setAuthError('');
    setShowLoginView(true);
    notify(`Perfil seleccionado: ${p.nombre}`, 'info');
  };

  const openModal = (item = null) => {
    if (item) {
      setEditingId(item.id);
      setFormData({
        nombreEmpresa: item.nombreEmpresa || '',
        rfc: item.rfc || '',
        email: item.email || '',
        activo: item.activo !== false,
        descuentoPorcentaje: Number(item.descuentoPorcentaje || 0),
        comisionPorcentaje: Number(item.comisionPorcentaje || 0),
        condicionesGarantia: item.condicionesGarantia || '',
      });
    } else {
      setEditingId(null);
      setFormData({
        nombreEmpresa: '',
        rfc: '',
        email: '',
        activo: true,
        descuentoPorcentaje: 15,
        comisionPorcentaje: 5,
        condicionesGarantia: '',
      });
    }
    setModalOpen(true);
  };

  const handleSaveConvenio = async (e) => {
    e.preventDefault();
    if (!formData.nombreEmpresa.trim()) {
      notify('El nombre de la empresa es obligatorio.', 'error');
      return;
    }

    const payload = {
      ...formData,
      nombreEmpresa: formData.nombreEmpresa.trim(),
      rfc: formData.rfc.trim().toUpperCase() || null,
      email: formData.email.trim() || null,
      descuentoPorcentaje: String(formData.descuentoPorcentaje),
      comisionPorcentaje: String(formData.comisionPorcentaje),
      condicionesGarantia: formData.condicionesGarantia.trim() || null,
    };
    delete payload.activo;
    try {
      if (editingId) await api.updateConvenio(editingId, payload);
      else await api.createConvenio(payload);
      await fetchConvenios();
      setModalOpen(false);
      notify(editingId ? 'Convenio actualizado.' : 'Convenio registrado.', 'success');
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const toggleStatus = async (item) => {
    try {
      await api.setConvenioStatus(item.id, !item.activo);
      await fetchConvenios();
      notify(`Estatus actualizado: ${item.nombreEmpresa}`, 'info');
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const handleCreateTarifa = async (e) => {
    e.preventDefault();
    if (!convenioIdTarifa) {
      notify('Selecciona primero una empresa con convenio.', 'error');
      return;
    }
    try {
      await api.createTarifa({
        convenioId: convenioIdTarifa,
        claveServicio: tarifaForm.claveServicio.trim(),
        modalidad: tarifaForm.modalidad,
        valor: String(tarifaForm.valor),
        moneda: 'MXN',
        vigenteDesde: new Date(tarifaForm.vigenteDesde).toISOString(),
        vigenteHasta: tarifaForm.vigenteHasta ? new Date(tarifaForm.vigenteHasta).toISOString() : null,
      });
      await fetchTarifas();
      notify('Tarifa preferencial agregada.', 'success');
      setTarifaForm({ ...tarifaForm, claveServicio: '', valor: '' });
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const filteredConvenios = convenios.filter((c) => {
    const q = searchQuery.toLowerCase();
    const matchText =
      (c.nombreEmpresa || '').toLowerCase().includes(q) ||
      (c.rfc || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.condicionesGarantia || '').toLowerCase().includes(q);
    const matchStatus =
      statusFilter === 'TODOS' ||
      (statusFilter === 'ACTIVO' && c.activo) ||
      (statusFilter === 'INACTIVO' && !c.activo);
    return matchText && matchStatus;
  });

  const activosCount = convenios.filter((c) => c.activo).length;
  const avgDiscount = activosCount
    ? (
        convenios
          .filter((c) => c.activo)
          .reduce((acc, c) => acc + Number(c.descuentoPorcentaje || 0), 0) / activosCount
      ).toFixed(1)
    : 0;

  const selectedOrder = ordenes.find((o) => o.id === selectedOrderId) || null;

  return (
    <div className="min-h-screen flex flex-col bg-neutral-50 text-neutral-900 selection:bg-[#7A1228] selection:text-white">
      {/* ANIMACIONES PERSONALIZADAS */}
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(18px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideInRight {
          from { opacity: 0; transform: translateX(24px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .animate-fade-up {
          animation: fadeUp 0.55s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .animate-fade-up-delay-1 {
          animation: fadeUp 0.55s cubic-bezier(0.16, 1, 0.3, 1) 0.1s both;
        }
        .animate-fade-up-delay-2 {
          animation: fadeUp 0.55s cubic-bezier(0.16, 1, 0.3, 1) 0.2s both;
        }
        .animate-toast {
          animation: slideInRight 0.35s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
      `}</style>

      {/* NOTIFICACIÓN FLOTANTE (TOAST) */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-2xl border text-sm font-medium flex items-center gap-3 animate-toast ${
            toast.type === 'error'
              ? 'bg-neutral-950 text-white border-[#7A1228]'
              : toast.type === 'success'
              ? 'bg-[#7A1228] text-white border-[#991B36]'
              : 'bg-neutral-900 text-white border-neutral-700'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-white animate-ping"></span>
          <span>{toast.message}</span>
        </div>
      )}

      {/* NAVBAR */}
      <header className="bg-[#0B0B0D] text-white sticky top-0 z-40 border-b border-neutral-800/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-6">
            <button
              onClick={() => {
                if (currentUser) {
                  api.logout().catch(() => {}).finally(() => {
                    setCurrentUser(null);
                    setShowLoginView(false);
                  });
                } else {
                  setShowLoginView(false);
                }
              }}
              className="text-xl sm:text-2xl font-extrabold tracking-tight text-white flex items-center gap-2.5 group"
            >
              <span className="w-8 h-8 rounded-lg bg-[#7A1228] flex items-center justify-center text-white text-sm transition-transform duration-300 group-hover:scale-105">
                <i className="fa-solid fa-wrench"></i>
              </span>
              <span>OMNIFIX</span>
              <span className="text-[11px] font-bold uppercase tracking-widest bg-[#7A1228] text-white px-2.5 py-0.5 rounded-full">
                LATAM
              </span>
            </button>

            {!currentUser && (
              <nav className="hidden md:flex items-center space-x-2">
                <button
                  onClick={() => setShowLoginView(false)}
                  className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition ${
                    !showLoginView ? 'bg-white/10 text-white' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Inicio
                </button>
                <a
                  href="#modulos"
                  onClick={() => setShowLoginView(false)}
                  className="px-3.5 py-1.5 rounded-full text-sm font-medium text-neutral-400 hover:text-white transition"
                >
                  ¿Qué es Omnifix?
                </a>
              </nav>
            )}
          </div>

          <div className="flex items-center space-x-3">
            {!currentUser ? (
              <button
                onClick={() => setShowLoginView(!showLoginView)}
                className="px-5 py-2 rounded-full text-sm font-semibold bg-[#7A1228] text-white hover:bg-[#991B36] transition-all duration-300 shadow-lg shadow-[#7A1228]/30 hover:-translate-y-0.5"
              >
                {showLoginView ? 'Volver al inicio' : 'Iniciar sesión'}
              </button>
            ) : (
              <>
                <div className="hidden sm:flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-neutral-900 border border-neutral-800 text-xs text-neutral-200">
                  <span className="w-2 h-2 rounded-full bg-[#7A1228]"></span>
                  <span className="font-medium">{currentUser.nombre}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#7A1228]/30 text-rose-200 font-semibold text-[10px] uppercase">
                    {currentUser.rol}
                  </span>
                </div>
                <button
                  onClick={() =>
                    api
                      .logout()
                      .catch((error) => notify(error.message, 'error'))
                      .finally(() => {
                        setCurrentUser(null);
                        setShowLoginView(false);
                      })
                  }
                  className="px-4 py-2 rounded-full text-sm font-semibold bg-neutral-900 border border-neutral-700 text-white hover:bg-[#7A1228] hover:border-[#7A1228] transition-all duration-300 flex items-center gap-2"
                >
                  <i className="fa-solid fa-right-from-bracket text-xs"></i>
                  <span>Cerrar sesión</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ===================================================================== */}
      {/* 1. PANTALLA DE BIENVENIDA (LANDING) ANTES DE INICIAR SESIÓN           */}
      {/* ===================================================================== */}
      {!currentUser && !showLoginView && (
        <main className="flex-grow flex flex-col">
          {/* HERO PRINCIPAL NEGRO Y TINTO */}
          <section className="relative overflow-hidden bg-[#0B0B0D] text-white py-20 sm:py-28 border-b border-neutral-800">
            <div className="absolute -top-24 -right-24 w-96 h-96 bg-[#7A1228]/30 rounded-full blur-3xl pointer-events-none"></div>
            <div className="absolute -bottom-32 -left-24 w-96 h-96 bg-[#7A1228]/20 rounded-full blur-3xl pointer-events-none"></div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-7 space-y-7 animate-fade-up">
                <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-semibold tracking-wide text-rose-200">
                  <span className="w-2 h-2 rounded-full bg-[#7A1228] animate-pulse"></span>
                  Plataforma Integral de Soporte y Mantenimiento Técnico
                </div>

                <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.1]">
                  Control total de tus{' '}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-rose-400 to-[#b81d3e]">
                    órdenes de servicio
                  </span>{' '}
                  y garantías.
                </h1>

                <p className="text-lg text-neutral-300 max-w-2xl leading-relaxed">
                  <strong>Omnifix LATAM</strong> centraliza la recepción de equipos, el diagnóstico en taller, la trazabilidad en tiempo real y la administración de convenios empresariales en un solo lugar.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    onClick={() => setShowLoginView(true)}
                    className="px-8 py-4 rounded-2xl bg-[#7A1228] text-white font-bold text-base hover:bg-[#991B36] transition-all duration-300 shadow-xl shadow-[#7A1228]/30 hover:-translate-y-0.5 flex items-center gap-3"
                  >
                    <span>Iniciar sesión en el sistema</span>
                    <i className="fa-solid fa-arrow-right"></i>
                  </button>

                  <a
                    href="#modulos"
                    className="px-7 py-4 rounded-2xl bg-white/5 border border-white/15 text-white font-semibold text-base hover:bg-white/10 transition-all duration-300"
                  >
                    Explorar funciones
                  </a>
                </div>
              </div>

              {/* TARJETA DERECHA DE FLUJO OPERATIVO */}
              <div className="lg:col-span-5 animate-fade-up-delay-1">
                <div className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-7 shadow-2xl space-y-6">
                  <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
                    <div>
                      <p className="text-xs uppercase tracking-widest text-rose-400 font-bold">Flujo de trabajo</p>
                      <h3 className="text-lg font-bold text-white mt-0.5">Ciclo de atención en 4 pasos</h3>
                    </div>
                    <span className="w-10 h-10 rounded-2xl bg-[#7A1228]/20 border border-[#7A1228]/40 flex items-center justify-center text-rose-400">
                      <i className="fa-solid fa-layer-group"></i>
                    </span>
                  </div>

                  <div className="space-y-4">
                    {[
                      { num: '01', title: 'Recepción y Folio', desc: 'Registro rápido del equipo, número de serie y falla reportada.' },
                      { num: '02', title: 'Diagnóstico y Taller', desc: 'Asignación técnica y avance por etapas hasta control de calidad.' },
                      { num: '03', title: 'Convenios B2B', desc: 'Aplicación automática de descuentos y tarifas preferenciales.' },
                      { num: '04', title: 'Seguimiento Cliente', desc: 'Consulta transparente del estado de reparación para empresas.' },
                    ].map((step) => (
                      <div
                        key={step.num}
                        className="flex items-start gap-4 p-3.5 rounded-2xl bg-black/50 border border-neutral-800/80 hover:border-[#7A1228]/60 transition-colors"
                      >
                        <span className="text-xs font-extrabold px-2.5 py-1.5 rounded-xl bg-[#7A1228] text-white">
                          {step.num}
                        </span>
                        <div>
                          <h4 className="text-sm font-bold text-white">{step.title}</h4>
                          <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">{step.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* SECCIÓN DE MÓDULOS Y ACCESO POR ROL */}
          <section id="modulos" className="py-16 sm:py-20 bg-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
              <div className="text-center max-w-2xl mx-auto space-y-3 animate-fade-up">
                <span className="text-xs font-extrabold uppercase tracking-widest text-[#7A1228]">
                  Módulos especializados
                </span>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-neutral-950">
                  Un espacio diseñado para cada área
                </h2>
                <p className="text-sm sm:text-base text-neutral-600">
                  Conoce cómo funciona cada portal o selecciona un perfil para probar el acceso directamente.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 animate-fade-up-delay-1">
                {[
                  {
                    key: 'recepcionista',
                    icon: 'fa-clipboard-check',
                    title: 'Mostrador y Recepción',
                    desc: 'Ingreso de equipos, generación de folios de servicio y vinculación con empresas.',
                  },
                  {
                    key: 'tecnico',
                    icon: 'fa-microchip',
                    title: 'Taller Técnico',
                    desc: 'Bitácora de diagnóstico, actualización de estatus y control de calidad.',
                  },
                  {
                    key: 'b2b',
                    icon: 'fa-building',
                    title: 'Portal Empresas B2B',
                    desc: 'Monitoreo en vivo de flotillas de equipos en reparación y beneficios vigentes.',
                  },
                  {
                    key: 'admin',
                    icon: 'fa-sliders',
                    title: 'Administración',
                    desc: 'Control de convenios corporativos, descuentos, comisiones y tabulador.',
                  },
                ].map((card) => (
                  <div
                    key={card.key}
                    className="group bg-neutral-50 border border-neutral-200 rounded-3xl p-6 flex flex-col justify-between hover:bg-[#0B0B0D] hover:text-white hover:border-[#0B0B0D] transition-all duration-300 hover:-translate-y-1.5 shadow-sm hover:shadow-xl"
                  >
                    <div className="space-y-4">
                      <div className="w-12 h-12 rounded-2xl bg-[#7A1228] text-white flex items-center justify-center text-lg shadow-md">
                        <i className={`fa-solid ${card.icon}`}></i>
                      </div>
                      <h3 className="text-lg font-bold">{card.title}</h3>
                      <p className="text-sm text-neutral-600 group-hover:text-neutral-300 leading-relaxed">
                        {card.desc}
                      </p>
                    </div>

                    <button
                      onClick={() => selectPreset(card.key)}
                      className="mt-6 pt-4 border-t border-neutral-200 group-hover:border-neutral-800 w-full flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#7A1228] group-hover:text-rose-400"
                    >
                      <span>Entrar a este módulo</span>
                      <i className="fa-solid fa-arrow-right transition-transform group-hover:translate-x-1"></i>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </main>
      )}

      {/* ===================================================================== */}
      {/* 2. VISTA DE INICIO DE SESIÓN (CUANDO EL USUARIO DECIDE ENTRAR)        */}
      {/* ===================================================================== */}
      {!currentUser && showLoginView && (
        <main className="flex-grow flex items-center py-12 bg-neutral-100">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 w-full grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden shadow-2xl border border-neutral-200 bg-white animate-fade-up">
            {/* COLUMNA IZQUIERDA: FORMULARIO */}
            <div className="lg:col-span-7 p-8 sm:p-12 space-y-6">
              <div>
                <button
                  onClick={() => setShowLoginView(false)}
                  className="text-xs font-bold text-neutral-500 hover:text-[#7A1228] flex items-center gap-1.5 mb-4 transition"
                >
                  <i className="fa-solid fa-arrow-left"></i>
                  <span>Regresar a la bienvenida</span>
                </button>
                <h1 className="text-3xl font-extrabold text-neutral-950 tracking-tight">
                  Acceso al Portal
                </h1>
                <p className="text-sm text-neutral-600 mt-1">
                  Ingresa tus credenciales institucionales para continuar.
                </p>
              </div>

              {authError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-[#7A1228]/30 text-[#7A1228] text-xs font-medium flex items-center gap-2.5">
                  <i className="fa-solid fa-circle-exclamation"></i>
                  <span>{authError}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="usuario@omnifix.latam"
                    className="w-full px-4 py-3.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm text-neutral-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7A1228] transition"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                    Contraseña
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full px-4 py-3.5 pr-12 rounded-xl bg-neutral-50 border border-neutral-300 text-sm text-neutral-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7A1228] transition"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-neutral-500 hover:text-neutral-900"
                    >
                      <i className={`fa-regular ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loadingLogin}
                  className="w-full py-4 px-6 rounded-xl bg-[#7A1228] text-white font-bold text-sm hover:bg-[#991B36] transition-all duration-300 shadow-lg shadow-[#7A1228]/25 flex items-center justify-center gap-2"
                >
                  <span>{loadingLogin ? 'Verificando acceso...' : 'Iniciar sesión'}</span>
                  <i className="fa-solid fa-arrow-right"></i>
                </button>
              </form>

              <div className="pt-5 border-t border-neutral-200">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-neutral-500 mb-2.5">
                  Cuentas de demostración disponibles:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { key: 'admin', label: 'Admin' },
                    { key: 'tecnico', label: 'Técnico' },
                    { key: 'recepcionista', label: 'Recepción' },
                    { key: 'b2b', label: 'Cliente B2B' },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => selectPreset(item.key)}
                      className="py-2 px-3 rounded-xl text-xs font-semibold border border-neutral-300 bg-white text-neutral-800 hover:border-[#7A1228] hover:text-[#7A1228] transition"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* COLUMNA DERECHA: PANEL DE MARCA TINTO Y NEGRO */}
            <div className="lg:col-span-5 bg-[#0B0B0D] text-white p-8 sm:p-12 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute -bottom-16 -right-16 w-64 h-64 bg-[#7A1228]/40 rounded-full blur-2xl pointer-events-none"></div>

              <div className="space-y-6 relative z-10">
                <div className="w-14 h-14 rounded-2xl bg-[#7A1228] flex items-center justify-center text-2xl shadow-lg">
                  <i className="fa-solid fa-shield-halved"></i>
                </div>
                <h2 className="text-2xl font-extrabold leading-snug">
                  Gestión operativa con trazabilidad completa
                </h2>
                <p className="text-sm text-neutral-300 leading-relaxed">
                  Accede según tu perfil operativo para registrar equipos en mostrador, actualizar reparaciones o administrar convenios empresariales.
                </p>
              </div>

              <div className="space-y-3 pt-8 border-t border-neutral-800 relative z-10 text-xs text-neutral-400">
                <div className="flex items-center gap-2.5">
                  <i className="fa-solid fa-check text-rose-400"></i>
                  <span>Folios automáticos y seguimiento por etapa</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <i className="fa-solid fa-check text-rose-400"></i>
                  <span>Tarifas preferenciales y garantías B2B</span>
                </div>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* ===================================================================== */}
      {/* 3. VISTA DE RECEPCIÓN (MOSTRADOR LIMPIO Y ORDENADO)                   */}
      {/* ===================================================================== */}
      {currentUser && currentUser.rol === 'RECEPCIONISTA' && (
        <main className="flex-grow max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full space-y-10 animate-fade-up">
          {/* ENCABEZADO */}
          <div className="bg-[#0B0B0D] text-white rounded-3xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-xl">
            <div className="space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-widest text-rose-400">
                Módulo de Mostrador
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold">
                Recepción y Registro de Equipos
              </h1>
              <p className="text-sm text-neutral-300">
                Captura los datos del equipo recibido para generar su folio de seguimiento.
              </p>
            </div>
            <div className="flex items-center gap-4 bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5">
              <div>
                <p className="text-xs text-neutral-400">Órdenes registradas</p>
                <p className="text-2xl font-extrabold text-white">{ordenes.length}</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#7A1228] flex items-center justify-center text-white">
                <i className="fa-solid fa-laptop-medical"></i>
              </div>
            </div>
          </div>

          {createdFolio && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 flex items-center justify-between animate-fade-up">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <i className="fa-solid fa-check"></i>
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                    Orden generada correctamente
                  </p>
                  <p className="text-base font-extrabold">Folio asignado: {createdFolio}</p>
                </div>
              </div>
              <button
                onClick={() => setCreatedFolio(null)}
                className="text-xs font-bold text-emerald-800 hover:underline"
              >
                Cerrar aviso
              </button>
            </div>
          )}

          {/* FORMULARIO DE RECEPCIÓN */}
          <section className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-8 shadow-sm">
            <h2 className="text-lg font-extrabold text-neutral-950 mb-6 flex items-center gap-2.5">
              <span className="w-2.5 h-6 rounded-full bg-[#7A1228]"></span>
              <span>Datos del equipo a ingresar</span>
            </h2>

            <form onSubmit={handleCreateOrden} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                    Tipo de equipo *
                  </label>
                  <input
                    type="text"
                    value={ordenForm.tipo}
                    onChange={(e) => setOrdenForm({ ...ordenForm, tipo: e.target.value })}
                    placeholder="Ej. Laptop, Impresora, Monitor"
                    className="w-full px-4 py-3 rounded-xl bg-neutral-50 border border-neutral-300 text-sm text-neutral-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7A1228]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                    Marca
                  </label>
                  <input
                    type="text"
                    value={ordenForm.marca}
                    onChange={(e) => setOrdenForm({ ...ordenForm, marca: e.target.value })}
                    placeholder="Ej. Lenovo, HP, Dell"
                    className="w-full px-4 py-3 rounded-xl bg-neutral-50 border border-neutral-300 text-sm text-neutral-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7A1228]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                    Modelo
                  </label>
                  <input
                    type="text"
                    value={ordenForm.modelo}
                    onChange={(e) => setOrdenForm({ ...ordenForm, modelo: e.target.value })}
                    placeholder="Ej. ThinkPad T14"
                    className="w-full px-4 py-3 rounded-xl bg-neutral-50 border border-neutral-300 text-sm text-neutral-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7A1228]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                    Número de serie
                  </label>
                  <input
                    type="text"
                    value={ordenForm.numeroSerie}
                    onChange={(e) => setOrdenForm({ ...ordenForm, numeroSerie: e.target.value })}
                    placeholder="S/N del fabricante"
                    className="w-full px-4 py-3 rounded-xl bg-neutral-50 border border-neutral-300 text-sm text-neutral-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7A1228]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                    Empresa / Convenio (Opcional)
                  </label>
                  <select
                    value={ordenForm.convenioId}
                    onChange={(e) => setOrdenForm({ ...ordenForm, convenioId: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl bg-neutral-50 border border-neutral-300 text-sm text-neutral-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7A1228]"
                  >
                    <option value="">Cliente particular (Sin convenio)</option>
                    {convenios.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombreEmpresa} ({c.descuentoPorcentaje}% desc.)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                    Prioridad de atención
                  </label>
                  <select
                    value={ordenForm.prioridad}
                    onChange={(e) => setOrdenForm({ ...ordenForm, prioridad: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl bg-neutral-50 border border-neutral-300 text-sm text-neutral-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7A1228]"
                  >
                    <option value="BAJA">Baja</option>
                    <option value="MEDIA">Media (Estándar)</option>
                    <option value="ALTA">Alta</option>
                    <option value="URGENTE">Urgente</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => setMostrarCotizacion(!mostrarCotizacion)}
                    className="w-full py-3 px-4 rounded-xl border border-neutral-300 bg-neutral-50 text-xs font-bold uppercase tracking-wider text-neutral-800 hover:border-[#7A1228] hover:text-[#7A1228] transition flex items-center justify-center gap-2"
                  >
                    <i className={`fa-solid ${mostrarCotizacion ? 'fa-chevron-up' : 'fa-calculator'}`}></i>
                    <span>{mostrarCotizacion ? 'Ocultar cotización inicial' : 'Agregar cotización / servicio (Opcional)'}</span>
                  </button>
                </div>
              </div>

              {mostrarCotizacion && (
                <div className="p-5 rounded-2xl bg-neutral-50 border border-neutral-200 grid grid-cols-1 sm:grid-cols-3 gap-4 animate-fade-up">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                      Clave de servicio
                    </label>
                    <input
                      type="text"
                      value={ordenForm.claveServicio}
                      onChange={(e) => setOrdenForm({ ...ordenForm, claveServicio: e.target.value })}
                      placeholder="Ej. MANT-PREV-01"
                      className="w-full px-4 py-2.5 rounded-xl bg-white border border-neutral-300 text-sm text-neutral-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                      Precio de lista (MXN)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={ordenForm.precioListaServicio}
                      onChange={(e) => setOrdenForm({ ...ordenForm, precioListaServicio: e.target.value })}
                      placeholder="0.00"
                      className="w-full px-4 py-2.5 rounded-xl bg-white border border-neutral-300 text-sm text-neutral-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                      Refacciones / Materiales (MXN)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={ordenForm.refaccionesMaterialesImporte}
                      onChange={(e) =>
                        setOrdenForm({ ...ordenForm, refaccionesMaterialesImporte: e.target.value })
                      }
                      placeholder="0.00"
                      className="w-full px-4 py-2.5 rounded-xl bg-white border border-neutral-300 text-sm text-neutral-950"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                    Descripción física y accesorios recibidos
                  </label>
                  <textarea
                    rows="2"
                    value={ordenForm.descripcion}
                    onChange={(e) => setOrdenForm({ ...ordenForm, descripcion: e.target.value })}
                    placeholder="Ej. Incluye cargador original, detalles estéticos en tapa..."
                    className="w-full px-4 py-3 rounded-xl bg-neutral-50 border border-neutral-300 text-sm text-neutral-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7A1228]"
                  ></textarea>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                    Falla reportada por el cliente
                  </label>
                  <textarea
                    rows="2"
                    value={ordenForm.diagnostico}
                    onChange={(e) => setOrdenForm({ ...ordenForm, diagnostico: e.target.value })}
                    placeholder="Ej. No enciende o presenta sobrecalentamiento..."
                    className="w-full px-4 py-3 rounded-xl bg-neutral-50 border border-neutral-300 text-sm text-neutral-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7A1228]"
                  ></textarea>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={ordenBusy}
                  className="px-8 py-3.5 rounded-2xl bg-[#7A1228] text-white font-bold text-sm hover:bg-[#991B36] transition-all duration-300 shadow-lg shadow-[#7A1228]/25 flex items-center gap-2.5"
                >
                  <i className="fa-solid fa-file-circle-plus"></i>
                  <span>{ordenBusy ? 'Registrando...' : 'Registrar equipo y generar folio'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* TABLA DE ÓRDENES RECIBIDAS */}
          <section className="bg-white border border-neutral-200 rounded-3xl overflow-hidden shadow-sm">
            <div className="p-6 border-b border-neutral-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-neutral-950">Historial de Recepción</h2>
                <p className="text-xs text-neutral-500">Consulta el estado actual de los equipos ingresados</p>
              </div>
              <button
                onClick={fetchOrdenes}
                className="px-4 py-2 rounded-xl border border-neutral-300 text-xs font-bold hover:bg-neutral-100 transition flex items-center gap-2"
              >
                <i className="fa-solid fa-rotate"></i>
                <span>Actualizar</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-neutral-950 text-white text-xs uppercase tracking-wider">
                    <th className="py-3.5 px-5 font-bold">Folio</th>
                    <th className="py-3.5 px-5 font-bold">Equipo</th>
                    <th className="py-3.5 px-5 font-bold">Serie</th>
                    <th className="py-3.5 px-5 font-bold">Prioridad</th>
                    <th className="py-3.5 px-5 font-bold">Estatus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 text-sm">
                  {ordenes.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="py-10 text-center text-neutral-500">
                        Aún no hay equipos registrados en recepción.
                      </td>
                    </tr>
                  ) : (
                    ordenes.map((o) => (
                      <tr key={o.id} className="hover:bg-neutral-50 transition-colors">
                        <td className="py-4 px-5 font-extrabold text-[#7A1228]">{o.folio}</td>
                        <td className="py-4 px-5 font-medium text-neutral-900">
                          {o.equipo?.tipo} {o.equipo?.marca} {o.equipo?.modelo}
                        </td>
                        <td className="py-4 px-5 text-neutral-600">{o.equipo?.numeroSerie || '—'}</td>
                        <td className="py-4 px-5">
                          <span className="px-2.5 py-1 rounded-lg bg-neutral-100 text-neutral-800 text-xs font-bold">
                            {o.prioridad}
                          </span>
                        </td>
                        <td className="py-4 px-5">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-bold border ${
                              ESTATUS_BADGE[o.estatus] || 'bg-neutral-100 text-neutral-800'
                            }`}
                          >
                            {ESTATUS_LABELS[o.estatus] || o.estatus}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      )}

      {/* ===================================================================== */}
      {/* 4. VISTA DE TALLER TÉCNICO                                            */}
      {/* ===================================================================== */}
      {currentUser && currentUser.rol === 'TECNICO' && (
        <main className="flex-grow max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full space-y-8 animate-fade-up">
          <div className="bg-[#0B0B0D] text-white rounded-3xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-rose-400">
                Área Operativa
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Panel de Taller y Reparaciones</h1>
              <p className="text-sm text-neutral-300 mt-1">
                Selecciona una orden para revisar su diagnóstico y avanzar su etapa de servicio.
              </p>
            </div>
            <button
              onClick={fetchOrdenes}
              className="px-5 py-2.5 rounded-xl bg-[#7A1228] hover:bg-[#991B36] text-white text-xs font-bold uppercase tracking-wider transition self-start sm:self-auto"
            >
              Actualizar lista
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* LISTA DE ÓRDENES */}
            <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-3xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-neutral-950 text-white text-xs uppercase tracking-wider">
                      <th className="py-3.5 px-4 font-bold">Folio</th>
                      <th className="py-3.5 px-4 font-bold">Equipo</th>
                      <th className="py-3.5 px-4 font-bold">Prioridad</th>
                      <th className="py-3.5 px-4 font-bold">Estatus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 text-sm">
                    {ordenes.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="py-12 text-center text-neutral-500">
                          No hay órdenes asignadas en este momento.
                        </td>
                      </tr>
                    ) : (
                      ordenes.map((o) => (
                        <tr
                          key={o.id}
                          onClick={() => setSelectedOrderId(o.id)}
                          className={`cursor-pointer transition-colors ${
                            selectedOrderId === o.id ? 'bg-[#7A1228]/10' : 'hover:bg-neutral-50'
                          }`}
                        >
                          <td className="py-4 px-4 font-extrabold text-[#7A1228]">{o.folio}</td>
                          <td className="py-4 px-4 font-medium text-neutral-900">
                            {o.equipo?.tipo} {o.equipo?.marca}
                          </td>
                          <td className="py-4 px-4 text-xs font-bold">{o.prioridad}</td>
                          <td className="py-4 px-4">
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                                ESTATUS_BADGE[o.estatus] || 'bg-neutral-100'
                              }`}
                            >
                              {ESTATUS_LABELS[o.estatus] || o.estatus}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* DETALLE DE ORDEN SELECCIONADA */}
            <div className="lg:col-span-5 bg-white border border-neutral-200 rounded-3xl p-6 shadow-sm flex flex-col justify-between">
              {!selectedOrder ? (
                <div className="py-16 text-center text-neutral-500 text-sm">
                  Selecciona una orden de la tabla para ver su detalle técnico.
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b border-neutral-200 pb-4">
                    <div>
                      <span className="text-xs font-bold text-[#7A1228] uppercase">Orden seleccionada</span>
                      <h3 className="text-xl font-extrabold text-neutral-950">{selectedOrder.folio}</h3>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold border ${
                        ESTATUS_BADGE[selectedOrder.estatus]
                      }`}
                    >
                      {ESTATUS_LABELS[selectedOrder.estatus]}
                    </span>
                  </div>

                  <div className="space-y-2 text-sm">
                    <p>
                      <strong className="text-neutral-700">Equipo:</strong> {selectedOrder.equipo?.tipo}{' '}
                      {selectedOrder.equipo?.marca} {selectedOrder.equipo?.modelo}
                    </p>
                    <p>
                      <strong className="text-neutral-700">Serie:</strong>{' '}
                      {selectedOrder.equipo?.numeroSerie || 'No registrado'}
                    </p>
                    <p>
                      <strong className="text-neutral-700">Falla / Diagnóstico:</strong>{' '}
                      {selectedOrder.diagnostico || 'Sin notas iniciales'}
                    </p>
                  </div>

                  {selectedOrder.estatus !== 'ENTREGA' && (
                    <div className="pt-4 border-t border-neutral-200 space-y-3">
                      <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700">
                        Bitácora de avance (Opcional)
                      </label>
                      <input
                        type="text"
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        placeholder="Ej. Se reemplazó pasta térmica y se realizaron pruebas..."
                        className="w-full px-4 py-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm"
                      />
                      <button
                        onClick={() => advanceOrder(selectedOrder)}
                        disabled={ordenBusy}
                        className="w-full py-3.5 px-5 rounded-xl bg-[#7A1228] hover:bg-[#991B36] text-white font-bold text-sm transition shadow-md"
                      >
                        {ordenBusy
                          ? 'Actualizando...'
                          : `Avanzar a: ${
                              ESTATUS_LABELS[
                                ESTATUS_ORDENES[ESTATUS_ORDENES.indexOf(selectedOrder.estatus) + 1]
                              ]
                            }`}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </main>
      )}

      {/* ===================================================================== */}
      {/* 5. VISTA DE CLIENTE EMPRESARIAL B2B                                   */}
      {/* ===================================================================== */}
      {currentUser && currentUser.rol === 'CLIENTE_B2B' && (
        <main className="flex-grow max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full space-y-8 animate-fade-up">
          <div className="bg-[#0B0B0D] text-white rounded-3xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-xl">
            <div className="space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-widest text-rose-400">
                Portal Corporativo
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold">Mis Equipos y Convenio</h1>
              <p className="text-sm text-neutral-300">
                {convenios[0]
                  ? `Convenio activo: ${convenios[0].nombreEmpresa} · Descuento preferencial del ${convenios[0].descuentoPorcentaje}%`
                  : 'Consulta en tiempo real el avance de tus equipos en servicio.'}
              </p>
            </div>
            <button
              onClick={() => fetchB2bEquipos(false)}
              disabled={b2bLoading}
              className="px-5 py-3 rounded-xl bg-[#7A1228] hover:bg-[#991B36] text-white text-xs font-bold uppercase tracking-wider transition"
            >
              {b2bLoading ? 'Sincronizando...' : 'Actualizar ahora'}
            </button>
          </div>

          <div className="bg-white border border-neutral-200 rounded-3xl overflow-hidden shadow-sm">
            <div className="p-5 border-b border-neutral-200 flex items-center justify-between text-xs text-neutral-500">
              <span>Actualización automática cada 30 segundos</span>
              {b2bUpdatedAt && <span>Última consulta: {b2bUpdatedAt.toLocaleTimeString()}</span>}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-neutral-950 text-white text-xs uppercase tracking-wider">
                    <th className="py-3.5 px-5 font-bold">Folio</th>
                    <th className="py-3.5 px-5 font-bold">Equipo</th>
                    <th className="py-3.5 px-5 font-bold">Serie</th>
                    <th className="py-3.5 px-5 font-bold">Estado actual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 text-sm">
                  {b2bEquipos.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="py-12 text-center text-neutral-500">
                        No hay equipos registrados bajo este convenio actualmente.
                      </td>
                    </tr>
                  ) : (
                    b2bEquipos.map((eq, idx) => (
                      <tr key={eq.id || idx} className="hover:bg-neutral-50">
                        <td className="py-4 px-5 font-extrabold text-[#7A1228]">{eq.folio || '—'}</td>
                        <td className="py-4 px-5 font-medium">
                          {eq.tipo} {eq.marca} {eq.modelo}
                        </td>
                        <td className="py-4 px-5 text-neutral-600">{eq.numeroSerie || '—'}</td>
                        <td className="py-4 px-5">
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#7A1228]/10 text-[#7A1228]">
                            {ESTATUS_LABELS[eq.estatus] || eq.estatus || 'En proceso'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      )}

      {/* ===================================================================== */}
      {/* 6. VISTA DE ADMINISTRACIÓN / GERENCIA (CONVENIOS, TARIFAS Y ÓRDENES)  */}
      {/* ===================================================================== */}
      {currentUser && (currentUser.rol === 'ADMIN' || currentUser.rol === 'GERENTE') && (
        <main className="flex-grow max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full space-y-8 animate-fade-up">
          {/* CABECERA CON KPIS */}
          <div className="bg-[#0B0B0D] text-white rounded-3xl p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-xl">
            <div className="space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-widest text-rose-400">
                Panel Directivo
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold">
                Administración de Convenios y Operación
              </h1>
              <p className="text-sm text-neutral-300">
                Gestiona empresas afiliadas, tabuladores de tarifas y seguimiento global de órdenes.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="bg-white/5 border border-white/10 rounded-2xl px-4 py-3">
                <p className="text-[11px] text-neutral-400 uppercase">Convenios activos</p>
                <p className="text-2xl font-extrabold text-white mt-0.5">{activosCount}</p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-2xl px-4 py-3">
                <p className="text-[11px] text-neutral-400 uppercase">Desc. promedio</p>
                <p className="text-2xl font-extrabold text-rose-400 mt-0.5">{avgDiscount}%</p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-2xl px-4 py-3">
                <p className="text-[11px] text-neutral-400 uppercase">Órdenes totales</p>
                <p className="text-2xl font-extrabold text-white mt-0.5">{ordenes.length}</p>
              </div>
            </div>
          </div>

          {/* PESTAÑAS DE NAVEGACIÓN */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-4">
            <div className="flex items-center gap-2">
              {[
                { id: 'CONVENIOS', label: 'Convenios B2B' },
                { id: 'TARIFAS', label: 'Tarifas Preferenciales' },
                { id: 'ORDENES', label: 'Órdenes Activas' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setAdminTab(tab.id)}
                  className={`px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition ${
                    adminTab === tab.id
                      ? 'bg-[#7A1228] text-white shadow-md'
                      : 'bg-white border border-neutral-300 text-neutral-700 hover:border-neutral-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {adminTab === 'CONVENIOS' && (
              <button
                onClick={() => openModal()}
                className="px-5 py-2.5 rounded-xl bg-neutral-950 hover:bg-[#7A1228] text-white text-xs font-bold uppercase tracking-wider transition flex items-center gap-2"
              >
                <i className="fa-solid fa-plus"></i>
                <span>Nuevo convenio</span>
              </button>
            )}
          </div>

          {/* TAB 1: CONVENIOS */}
          {adminTab === 'CONVENIOS' && (
            <div className="space-y-4 animate-fade-up">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por empresa, RFC o correo..."
                  className="flex-grow px-4 py-3 rounded-xl bg-white border border-neutral-300 text-sm"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-4 py-3 rounded-xl bg-white border border-neutral-300 text-sm font-semibold"
                >
                  <option value="TODOS">Todos los estatus</option>
                  <option value="ACTIVO">Solo activos</option>
                  <option value="INACTIVO">Solo inactivos</option>
                </select>
              </div>

              <div className="bg-white border border-neutral-200 rounded-3xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-neutral-950 text-white text-xs uppercase tracking-wider">
                        <th className="py-3.5 px-5 font-bold">Empresa</th>
                        <th className="py-3.5 px-5 font-bold">RFC</th>
                        <th className="py-3.5 px-5 font-bold">Descuento</th>
                        <th className="py-3.5 px-5 font-bold">Comisión</th>
                        <th className="py-3.5 px-5 font-bold">Estatus</th>
                        <th className="py-3.5 px-5 font-bold text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 text-sm">
                      {filteredConvenios.map((c) => (
                        <tr key={c.id} className="hover:bg-neutral-50">
                          <td className="py-4 px-5 font-bold text-neutral-950">{c.nombreEmpresa}</td>
                          <td className="py-4 px-5 text-neutral-600">{c.rfc || '—'}</td>
                          <td className="py-4 px-5 font-bold text-[#7A1228]">{c.descuentoPorcentaje}%</td>
                          <td className="py-4 px-5 text-neutral-700">{c.comisionPorcentaje}%</td>
                          <td className="py-4 px-5">
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                                c.activo
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-neutral-100 text-neutral-600'
                              }`}
                            >
                              {c.activo ? 'Activo' : 'Inactivo'}
                            </span>
                          </td>
                          <td className="py-4 px-5 text-right space-x-2">
                            <button
                              onClick={() => openModal(c)}
                              className="px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-bold hover:border-neutral-950"
                            >
                              Editar
                            </button>
                            <button
                              onClick={() => toggleStatus(c)}
                              className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-bold hover:bg-[#7A1228]"
                            >
                              {c.activo ? 'Desactivar' : 'Activar'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: TARIFAS */}
          {adminTab === 'TARIFAS' && (
            <div className="space-y-6 animate-fade-up">
              <form
                onSubmit={handleCreateTarifa}
                className="bg-white border border-neutral-200 rounded-3xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end shadow-sm"
              >
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">Empresa</label>
                  <select
                    value={convenioIdTarifa}
                    onChange={(e) => setConvenioIdTarifa(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm"
                    required
                  >
                    <option value="">Selecciona convenio...</option>
                    {convenios.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombreEmpresa}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">
                    Clave servicio
                  </label>
                  <input
                    type="text"
                    value={tarifaForm.claveServicio}
                    onChange={(e) => setTarifaForm({ ...tarifaForm, claveServicio: e.target.value })}
                    placeholder="EJ. DIAG-01"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">Modalidad</label>
                  <select
                    value={tarifaForm.modalidad}
                    onChange={(e) => setTarifaForm({ ...tarifaForm, modalidad: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm"
                  >
                    <option value="PRECIO_FIJO">Precio fijo (MXN)</option>
                    <option value="DESCUENTO_PORCENTAJE">Descuento (%)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">Valor</label>
                  <input
                    type="number"
                    step="0.01"
                    value={tarifaForm.valor}
                    onChange={(e) => setTarifaForm({ ...tarifaForm, valor: e.target.value })}
                    placeholder="0.00"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm"
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="py-2.5 px-5 rounded-xl bg-[#7A1228] hover:bg-[#991B36] text-white text-xs font-bold uppercase tracking-wider transition"
                >
                  Guardar tarifa
                </button>
              </form>

              <div className="bg-white border border-neutral-200 rounded-3xl overflow-hidden shadow-sm">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-neutral-950 text-white text-xs uppercase tracking-wider">
                      <th className="py-3.5 px-5 font-bold">Clave</th>
                      <th className="py-3.5 px-5 font-bold">Modalidad</th>
                      <th className="py-3.5 px-5 font-bold">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 text-sm">
                    {tarifas.length === 0 ? (
                      <tr>
                        <td colSpan="3" className="py-8 text-center text-neutral-500">
                          No hay tarifas registradas todavía.
                        </td>
                      </tr>
                    ) : (
                      tarifas.map((t) => (
                        <tr key={t.id}>
                          <td className="py-3.5 px-5 font-bold text-[#7A1228]">{t.claveServicio}</td>
                          <td className="py-3.5 px-5">{t.modalidad}</td>
                          <td className="py-3.5 px-5 font-bold">{t.valor}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: ÓRDENES ACTIVAS */}
          {adminTab === 'ORDENES' && (
            <div className="bg-white border border-neutral-200 rounded-3xl overflow-hidden shadow-sm animate-fade-up">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-neutral-950 text-white text-xs uppercase tracking-wider">
                    <th className="py-3.5 px-5 font-bold">Folio</th>
                    <th className="py-3.5 px-5 font-bold">Equipo</th>
                    <th className="py-3.5 px-5 font-bold">Prioridad</th>
                    <th className="py-3.5 px-5 font-bold">Estatus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 text-sm">
                  {ordenes.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="py-8 text-center text-neutral-500">
                        Sin órdenes registradas.
                      </td>
                    </tr>
                  ) : (
                    ordenes.map((o) => (
                      <tr key={o.id}>
                        <td className="py-3.5 px-5 font-extrabold text-[#7A1228]">{o.folio}</td>
                        <td className="py-3.5 px-5">
                          {o.equipo?.tipo} {o.equipo?.marca} {o.equipo?.modelo}
                        </td>
                        <td className="py-3.5 px-5 font-bold">{o.prioridad}</td>
                        <td className="py-3.5 px-5">
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-neutral-100">
                            {ESTATUS_LABELS[o.estatus] || o.estatus}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </main>
      )}

      {/* MODAL PARA CREAR / EDITAR CONVENIO */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-7 shadow-2xl border border-neutral-200 space-y-5 animate-fade-up">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <h3 className="text-lg font-extrabold text-neutral-950">
                {editingId ? 'Editar convenio empresarial' : 'Nuevo convenio empresarial'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="text-neutral-500 hover:text-neutral-950"
              >
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            <form onSubmit={handleSaveConvenio} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">
                  Nombre de la empresa *
                </label>
                <input
                  type="text"
                  value={formData.nombreEmpresa}
                  onChange={(e) => setFormData({ ...formData, nombreEmpresa: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">RFC</label>
                  <input
                    type="text"
                    value={formData.rfc}
                    onChange={(e) => setFormData({ ...formData, rfc: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">Correo</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">
                    Descuento (%)
                  </label>
                  <input
                    type="number"
                    value={formData.descuentoPorcentaje}
                    onChange={(e) =>
                      setFormData({ ...formData, descuentoPorcentaje: Number(e.target.value) })
                    }
                    className="w-full px-4 py-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">
                    Comisión (%)
                  </label>
                  <input
                    type="number"
                    value={formData.comisionPorcentaje}
                    onChange={(e) =>
                      setFormData({ ...formData, comisionPorcentaje: Number(e.target.value) })
                    }
                    className="w-full px-4 py-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-neutral-300 text-xs font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-[#7A1228] hover:bg-[#991B36] text-white text-xs font-bold uppercase"
                >
                  Guardar cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PIE DE PÁGINA */}
      <footer className="bg-[#0B0B0D] text-neutral-400 py-6 border-t border-neutral-800 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="font-semibold text-white">OMNIFIX LATAM · Sistema de Gestión de Fallas</span>
          <span>Soporte Técnico, Taller y Convenios Corporativos</span>
        </div>
      </footer>
    </div>
  );
}