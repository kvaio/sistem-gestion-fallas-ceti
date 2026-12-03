import { useState, useEffect } from 'react';
import { api } from './api';

const ESTATUS_ORDENES = ['RECEPCION', 'DIAGNOSTICO', 'REPARACION', 'CONTROL_CALIDAD', 'ENTREGA'];
const ESTATUS_LABELS = { RECEPCION: 'Recepción', DIAGNOSTICO: 'Diagnóstico', REPARACION: 'Reparación', CONTROL_CALIDAD: 'Control de calidad', ENTREGA: 'Entrega' };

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
  const [ordenes, setOrdenes] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [createdFolio, setCreatedFolio] = useState(null);
  const [ordenBusy, setOrdenBusy] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [b2bEquipos, setB2bEquipos] = useState([]);
  const [b2bUpdatedAt, setB2bUpdatedAt] = useState(null);
  const [b2bLoading, setB2bLoading] = useState(false);
  const [ordenForm, setOrdenForm] = useState({ tipo: '', marca: '', modelo: '', numeroSerie: '', descripcion: '', prioridad: 'MEDIA', diagnostico: '', convenioId: '', claveServicio: '', precioListaServicio: '', refaccionesMaterialesImporte: '' });

  // Estados de Login
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [authError, setAuthError] = useState('');

  // Estados de Convenios (Pantalla 4)
  const [convenios, setConvenios] = useState([]);
  const [tarifas, setTarifas] = useState([]);
  const [convenioIdTarifa, setConvenioIdTarifa] = useState('');
  const [tarifaForm, setTarifaForm] = useState({ claveServicio: '', modalidad: 'PRECIO_FIJO', valor: '', vigenteDesde: new Date().toISOString().slice(0, 16), vigenteHasta: '' });
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [toast, setToast] = useState(null);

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
      setOrdenes(data.ordenes || []);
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
      completeLogin(data.user, data.accessToken);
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
      notify(`Bienvenido ${user.nombre}. Módulo de Convenios y Tarifas cargado.`, 'success');
    } else if (user.rol === 'CLIENTE_B2B') {
      api.myConvenio().then((data) => setConvenios([data.convenio])).catch((error) => notify(error.message, 'error'));
    } else {
      fetchOrdenes();
      notify(`Sesión iniciada como ${user.rol}`, 'success');
    }
  };

  const handleCreateOrden = async (e) => {
    e.preventDefault();
    if (Boolean(ordenForm.claveServicio.trim()) !== (ordenForm.precioListaServicio !== '')) {
      notify('Para calcular la comisión captura juntos la clave del servicio y el precio de lista.', 'error');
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
        ...(ordenForm.claveServicio.trim() && ordenForm.precioListaServicio !== '' ? {
          claveServicio: ordenForm.claveServicio.trim(),
          precioListaServicio: String(ordenForm.precioListaServicio),
          ...(ordenForm.refaccionesMaterialesImporte !== '' ? { refaccionesMaterialesImporte: String(ordenForm.refaccionesMaterialesImporte) } : {}),
        } : {}),
      });
      setCreatedFolio(data.orden.folio);
      setSelectedOrderId(data.orden.id);
      setOrdenForm({ tipo: '', marca: '', modelo: '', numeroSerie: '', descripcion: '', prioridad: 'MEDIA', diagnostico: '', convenioId: '', claveServicio: '', precioListaServicio: '', refaccionesMaterialesImporte: '' });
      await fetchOrdenes();
      notify(`Orden registrada: ${data.orden.folio}`, 'success');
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
      setOrdenes((previous) => previous.map((item) => item.id === data.orden.id ? data.orden : item));
      setStatusNote('');
      notify(`Orden ${orden.folio}: ${ESTATUS_LABELS[nextStatus]}`, 'success');
    } catch (error) {
      notify(error.message, 'error');
      await fetchOrdenes();
    } finally {
      setOrdenBusy(false);
    }
  };

  const selectPreset = (key, autoSubmit = false) => {
    const p = ROLE_PRESETS[key];
    setEmail(p.email);
    setPassword(p.password);
    setAuthError('');
    if (autoSubmit) {
      handleLoginSubmit(null, { email: p.email, password: p.password });
    } else {
      notify(`Credenciales cargadas para ${p.rol}`, 'info');
    }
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
      notify(editingId ? 'Convenio actualizado.' : 'Convenio creado.', 'success');
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const toggleStatus = async (item) => {
    const updated = { activo: !item.activo };
    try {
      await api.setConvenioStatus(item.id, updated.activo);
      await fetchConvenios();
      notify(`Estatus actualizado para ${item.nombreEmpresa}`, 'info');
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const handleCreateTarifa = async (e) => {
    e.preventDefault();
    try {
      await api.createTarifa({ convenioId: convenioIdTarifa, claveServicio: tarifaForm.claveServicio.trim(), modalidad: tarifaForm.modalidad, valor: String(tarifaForm.valor), moneda: 'MXN', vigenteDesde: new Date(tarifaForm.vigenteDesde).toISOString(), vigenteHasta: tarifaForm.vigenteHasta ? new Date(tarifaForm.vigenteHasta).toISOString() : null });
      await fetchTarifas();
      notify('Tarifa creada.', 'success');
      setTarifaForm({ ...tarifaForm, claveServicio: '', valor: '' });
    } catch (error) { notify(error.message, 'error'); }
  };

  // Filtrado de tabla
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

  return (
    <div className="min-h-screen flex flex-col bg-white text-black">
      {/* NAVBAR */}
      <header className="bg-black text-white sticky top-0 z-50 border-b border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => { api.logout().catch((error) => notify(error.message, 'error')).finally(() => setCurrentUser(null)); }}
              className="text-xl sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2"
            >
              <span>OMNIFIX</span>
              <span className="text-xs font-semibold uppercase tracking-widest bg-omniblue text-white px-2 py-0.5 rounded-full">
                LATAM
              </span>
            </button>

            {!currentUser && (
              <nav className="hidden md:flex items-center space-x-1">
                <button onClick={() => selectPreset('tecnico')} className="px-3.5 py-2 rounded-full text-sm font-medium hover:bg-neutral-800">
                  Portal Técnico
                </button>
                <button onClick={() => selectPreset('recepcionista')} className="px-3.5 py-2 rounded-full text-sm font-medium hover:bg-neutral-800">
                  Recepción
                </button>
                <button onClick={() => selectPreset('b2b')} className="px-3.5 py-2 rounded-full text-sm font-medium hover:bg-neutral-800">
                  Empresas B2B
                </button>
                <button onClick={() => selectPreset('admin')} className="px-3.5 py-2 rounded-full text-sm font-medium text-omniblue hover:bg-neutral-800">
                  Admin Convenios
                </button>
              </nav>
            )}
          </div>

          <div className="flex items-center space-x-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-neutral-900 border border-neutral-800 text-xs text-neutral-300">
              <span className={`w-2 h-2 rounded-full ${apiConnected ? 'bg-emerald-500' : 'bg-amber-400'}`}></span>
              <span>{apiConnected ? 'API: PostgreSQL Conectado' : 'API: Modo Demo / Local'}</span>
            </div>

            {currentUser && (
              <>
                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-neutral-900 border border-neutral-700 text-xs">
                  <i className="fa-solid fa-user-check text-omniblue"></i>
                  <span>{currentUser.email} ({currentUser.rol})</span>
                </div>
                <button
                  onClick={() => api.logout().catch((error) => notify(error.message, 'error')).finally(() => setCurrentUser(null))}
                  className="px-4 py-2 rounded-full text-sm font-semibold bg-red-600 text-white hover:bg-red-700 flex items-center gap-2"
                >
                  <i className="fa-solid fa-right-from-bracket"></i>
                  <span>Salir</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* PANTALLA 1: LOGIN */}
      {!currentUser && (
        <main className="flex-grow flex flex-col">
          <section className="bg-white py-10 sm:py-16 border-b border-neutral-100">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6 space-y-6">
                <div className="space-y-3">
                  <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-100 text-neutral-800 text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-omniblue animate-pulse"></span>
                    Pantalla 1 · Autenticación RBAC (Sprint 1)
                  </span>
                  <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-neutral-900 leading-tight">
                    Inicia sesión para acceder a tu cuenta
                  </h1>
                  <p className="text-base text-neutral-600">
                    Valida tu rol (Admin, Técnico, Recepcionista o Cliente B2B) para acceder a tu módulo operativo.
                  </p>
                </div>

                <div className="bg-neutral-50 border border-neutral-200 rounded-2xl p-6 shadow-sm max-w-xl">
                  {authError && (
                    <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                      <i className="fa-solid fa-circle-exclamation text-red-600"></i>
                      <span>{authError}</span>
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <label className="block text-sm font-semibold text-neutral-800 mb-1">Correo electrónico</label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="ej. admin@omnifix.latam"
                        className="w-full px-4 py-3 rounded-xl bg-white border border-neutral-300 text-sm focus:outline-none focus:ring-2 focus:ring-black"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-neutral-800 mb-1">Contraseña</label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Ingresa tu contraseña"
                          className="w-full px-4 py-3 pr-12 rounded-xl bg-white border border-neutral-300 text-sm focus:outline-none focus:ring-2 focus:ring-black"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-neutral-500 hover:text-black"
                        >
                          <i className={`fa-regular ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loadingLogin}
                      className="w-full py-3.5 px-6 rounded-xl bg-black text-white font-semibold hover:bg-neutral-800 transition flex items-center justify-center gap-2"
                    >
                      <span>{loadingLogin ? 'Autenticando...' : 'Continuar'}</span>
                      <i className="fa-solid fa-arrow-right text-sm"></i>
                    </button>
                  </form>

                  <div className="mt-5 pt-4 border-t border-neutral-200">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">
                      Cargar credenciales por rol:
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {['admin', 'tecnico', 'recepcionista', 'b2b'].map((roleKey) => (
                        <button
                          key={roleKey}
                          type="button"
                          onClick={() => selectPreset(roleKey)}
                          className="px-3 py-2 rounded-xl bg-white border border-neutral-300 hover:border-black text-xs font-semibold capitalize"
                        >
                          {roleKey}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 flex flex-col items-center">
                <img
                  src="/OMNIFIX_LATAM_logo.jpeg"
                  alt="Logo OMNIFIX LATAM"
                  className="w-full max-w-md mx-auto h-auto rounded-2xl object-contain"
                />
                <div className="mt-4 w-full max-w-md flex items-center justify-between px-4 py-3 rounded-2xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-600">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                    <span className="font-medium text-neutral-800">Base de Datos: gestion_fallas (PostgreSQL + Prisma)</span>
                  </div>
                  <span>RBAC</span>
                </div>
              </div>
            </div>
          </section>

          <section className="bg-black text-white py-12 flex-grow">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <h2 className="text-2xl font-bold mb-6">Acceso rápido por perfil</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <button
                  onClick={() => selectPreset('admin', true)}
                  className="text-left p-5 rounded-2xl border border-neutral-800 hover:border-white flex items-center justify-between"
                >
                  <div>
                    <span className="text-xl font-bold block">Administrador / Gerente</span>
                    <span className="text-xs text-neutral-400">Abre Pantalla 4: Administración de Convenios</span>
                  </div>
                  <i className="fa-solid fa-arrow-right text-omniblue"></i>
                </button>
                <button
                  onClick={() => selectPreset('tecnico', true)}
                  className="text-left p-5 rounded-2xl border border-neutral-800 hover:border-white flex items-center justify-between"
                >
                  <div>
                    <span className="text-xl font-bold block">Técnico Especialista</span>
                    <span className="text-xs text-neutral-400">Diagnóstico y seguimiento de órdenes</span>
                  </div>
                  <i className="fa-solid fa-arrow-right text-omniblue"></i>
                </button>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* PANTALLA 4: ADMINISTRACIÓN DE CONVENIOS */}
      {currentUser && (currentUser.rol === 'ADMIN' || currentUser.rol === 'GERENTE') && (
        <section className="flex-grow bg-neutral-50 py-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-omniblue/10 text-omniblue">
                  Pantalla 4 · Módulo Administrador
                </span>
                <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 mt-1">
                  Administración de Convenios y Tarifas
                </h1>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={fetchConvenios}
                  className="px-4 py-2.5 rounded-xl bg-white border border-neutral-300 hover:border-black text-sm font-semibold flex items-center gap-2"
                >
                  <i className="fa-solid fa-rotate"></i>
                  <span>Sincronizar API</span>
                </button>
                <button
                  onClick={() => openModal()}
                  className="px-5 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-semibold flex items-center gap-2"
                >
                  <i className="fa-solid fa-plus"></i>
                  <span>Nuevo Convenio</span>
                </button>
              </div>
            </div>

            {/* MÉTRICAS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-neutral-200 rounded-2xl p-5">
                <span className="text-xs font-bold uppercase text-neutral-500">Empresas Aliadas Activas</span>
                <p className="text-3xl font-bold mt-1">{activosCount}</p>
              </div>
              <div className="bg-white border border-neutral-200 rounded-2xl p-5">
                <span className="text-xs font-bold uppercase text-neutral-500">Descuento Promedio</span>
                <p className="text-3xl font-bold mt-1">{avgDiscount}%</p>
              </div>
              <div className="bg-white border border-neutral-200 rounded-2xl p-5">
                <span className="text-xs font-bold uppercase text-neutral-500">Equipos en Taller</span>
                <p className="text-3xl font-bold mt-1">42</p>
              </div>
              <div className="bg-white border border-neutral-200 rounded-2xl p-5">
                <span className="text-xs font-bold uppercase text-neutral-500">SLA Cumplimiento</span>
                <p className="text-3xl font-bold mt-1">97.4%</p>
              </div>
            </div>

            <div className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-4">
              <h2 className="text-lg font-bold">Tarifas</h2>
              <form onSubmit={handleCreateTarifa} className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
                <label className="text-xs font-semibold">Convenio
                  <select required value={convenioIdTarifa} onChange={(e) => setConvenioIdTarifa(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-neutral-300">
                    <option value="">Seleccionar empresa</option>{convenios.map((c) => <option key={c.id} value={c.id}>{c.nombreEmpresa}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold">Clave de servicio<input required maxLength="100" value={tarifaForm.claveServicio} onChange={(e) => setTarifaForm({ ...tarifaForm, claveServicio: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-neutral-300" /></label>
                <label className="text-xs font-semibold">Modalidad<select value={tarifaForm.modalidad} onChange={(e) => setTarifaForm({ ...tarifaForm, modalidad: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-neutral-300"><option value="PRECIO_FIJO">Precio fijo (MXN)</option><option value="DESCUENTO_PORCENTUAL">Descuento (%)</option></select></label>
                <label className="text-xs font-semibold">Valor<input required type="number" min="0" max={tarifaForm.modalidad === 'DESCUENTO_PORCENTUAL' ? '100' : undefined} step="0.01" value={tarifaForm.valor} onChange={(e) => setTarifaForm({ ...tarifaForm, valor: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-neutral-300" /></label>
                <label className="text-xs font-semibold">Vigente desde<input required type="datetime-local" value={tarifaForm.vigenteDesde} onChange={(e) => setTarifaForm({ ...tarifaForm, vigenteDesde: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-neutral-300" /></label>
                <button type="submit" className="px-4 py-2.5 rounded-xl bg-black text-white text-sm font-semibold">Crear tarifa</button>
              </form>
              <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="text-xs uppercase text-neutral-500"><th className="p-2">Servicio</th><th className="p-2">Convenio</th><th className="p-2">Modalidad</th><th className="p-2">Valor</th><th className="p-2">Vigencia</th></tr></thead><tbody className="divide-y">{tarifas.map((t) => <tr key={t.id}><td className="p-2">{t.claveServicio}</td><td className="p-2">{convenios.find((c) => c.id === t.convenioId)?.nombreEmpresa || t.convenioId}</td><td className="p-2">{t.modalidad}</td><td className="p-2">{t.valor} {t.moneda || 'MXN'}</td><td className="p-2">{new Date(t.vigenteDesde).toLocaleDateString()} – {t.vigenteHasta ? new Date(t.vigenteHasta).toLocaleDateString() : 'Sin vencimiento'}</td></tr>)}</tbody></table></div>
            </div>

            {/* TABLA */}
            <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="p-5 border-b border-neutral-200 flex flex-col sm:flex-row justify-between gap-4">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por empresa, RFC, correo o garantía..."
                  className="w-full max-w-md px-4 py-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm font-medium"
                >
                  <option value="TODOS">Todos</option>
                  <option value="ACTIVO">Activos</option>
                  <option value="INACTIVO">Inactivos</option>
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-neutral-50 border-b border-neutral-200 text-xs font-bold uppercase text-neutral-500">
                      <th className="py-3.5 px-5">Empresa Aliada / RFC</th>
                      <th className="py-3.5 px-4">Contacto B2B</th>
                      <th className="py-3.5 px-4">Descuento</th>
                      <th className="py-3.5 px-4">Comisión</th>
                      <th className="py-3.5 px-4">Garantía y SLA</th>
                      <th className="py-3.5 px-4">Estatus</th>
                      <th className="py-3.5 px-5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 text-sm">
                    {filteredConvenios.map((c) => (
                      <tr key={c.id} className="hover:bg-neutral-50">
                        <td className="py-4 px-5">
                          <p className="font-bold text-neutral-900">{c.nombreEmpresa}</p>
                          <p className="text-xs font-mono text-neutral-500">{c.rfc || 'Sin RFC'}</p>
                        </td>
                        <td className="py-4 px-4 text-xs">{c.email || c.contacto || '—'}</td>
                        <td className="py-4 px-4">
                          <span className="px-2.5 py-1 rounded-lg bg-omniblue/10 text-omniblue font-bold text-xs">
                            {Number(c.descuentoPorcentaje)}% Desc.
                          </span>
                        </td>
                        <td className="py-4 px-4 font-semibold">{Number(c.comisionPorcentaje)}%</td>
                        <td className="py-4 px-4 text-xs text-neutral-600 max-w-xs">{c.condicionesGarantia || '—'}</td>
                        <td className="py-4 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                              c.activo
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-neutral-100 text-neutral-600 border-neutral-200'
                            }`}
                          >
                            {c.activo ? 'ACTIVO' : 'INACTIVO'}
                          </span>
                        </td>
                        <td className="py-4 px-5 text-right whitespace-nowrap space-x-2">
                          <button
                            onClick={() => openModal(c)}
                            className="px-3 py-1.5 rounded-lg border border-neutral-300 hover:border-black text-xs font-semibold"
                          >
                            Editar
                          </button>
                          <button
                            onClick={() => toggleStatus(c)}
                            className="px-2.5 py-1.5 rounded-lg border border-neutral-300 hover:bg-neutral-100 text-xs"
                            title="Activar/Desactivar"
                          >
                            <i className="fa-solid fa-power-off"></i>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* PANTALLA 2: RECEPCIÓN */}
      {currentUser?.rol === 'RECEPCIONISTA' && (
        <section className="flex-grow bg-neutral-50 py-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-omniblue/10 text-omniblue">Pantalla 2 · Recepción</span>
              <h1 className="text-2xl sm:text-3xl font-bold mt-2">Registrar equipo y generar orden</h1>
              {createdFolio && <div className="mt-5 rounded-xl border border-emerald-300 bg-emerald-50 p-4"><p className="text-xs font-bold uppercase text-emerald-800">Orden registrada correctamente</p><p className="mt-1 text-2xl font-mono font-bold text-emerald-900">Folio: {createdFolio}</p></div>}
              <form onSubmit={handleCreateOrden} className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="text-xs font-bold">Tipo de equipo *<input required maxLength="100" value={ordenForm.tipo} onChange={(e) => setOrdenForm({ ...ordenForm, tipo: e.target.value })} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm" placeholder="Laptop, teléfono…" /></label>
                <label className="text-xs font-bold">Marca<input maxLength="100" value={ordenForm.marca} onChange={(e) => setOrdenForm({ ...ordenForm, marca: e.target.value })} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm" /></label>
                <label className="text-xs font-bold">Modelo<input maxLength="100" value={ordenForm.modelo} onChange={(e) => setOrdenForm({ ...ordenForm, modelo: e.target.value })} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm" /></label>
                <label className="text-xs font-bold">Número de serie<input maxLength="120" value={ordenForm.numeroSerie} onChange={(e) => setOrdenForm({ ...ordenForm, numeroSerie: e.target.value })} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm" /></label>
                <label className="text-xs font-bold">Convenio (UUID opcional)<input value={ordenForm.convenioId} onChange={(e) => setOrdenForm({ ...ordenForm, convenioId: e.target.value })} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm" placeholder="ID del convenio" /></label>
                <label className="text-xs font-bold">Prioridad<select value={ordenForm.prioridad} onChange={(e) => setOrdenForm({ ...ordenForm, prioridad: e.target.value })} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm"><option value="BAJA">Baja</option><option value="MEDIA">Media</option><option value="ALTA">Alta</option><option value="URGENTE">Urgente</option></select></label>
                <label className="text-xs font-bold">Clave de servicio<input maxLength="100" value={ordenForm.claveServicio} onChange={(e) => setOrdenForm({ ...ordenForm, claveServicio: e.target.value })} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm" /></label>
                <label className="text-xs font-bold">Precio de lista<input type="number" min="0" step="0.01" value={ordenForm.precioListaServicio} onChange={(e) => setOrdenForm({ ...ordenForm, precioListaServicio: e.target.value })} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm" /></label>
                <label className="text-xs font-bold">Refacciones/materiales<input type="number" min="0" step="0.01" value={ordenForm.refaccionesMaterialesImporte} onChange={(e) => setOrdenForm({ ...ordenForm, refaccionesMaterialesImporte: e.target.value })} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm" /></label>
                <label className="text-xs font-bold">Descripción del equipo<textarea maxLength="1000" rows="2" value={ordenForm.descripcion} onChange={(e) => setOrdenForm({ ...ordenForm, descripcion: e.target.value })} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm" /></label>
                <label className="text-xs font-bold md:col-span-2">Diagnóstico inicial<textarea maxLength="4000" rows="2" value={ordenForm.diagnostico} onChange={(e) => setOrdenForm({ ...ordenForm, diagnostico: e.target.value })} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm" /></label>
                <div className="flex items-end"><button disabled={ordenBusy} type="submit" className="px-5 py-2.5 rounded-xl bg-black text-white text-sm font-semibold disabled:opacity-50">{ordenBusy ? 'Registrando…' : 'Registrar y generar folio'}</button></div>
              </form>
            </div>
            <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="p-5 flex items-center justify-between"><h2 className="text-lg font-bold">Órdenes recientes</h2><button onClick={fetchOrdenes} className="px-3 py-2 rounded-lg border border-neutral-300 text-sm font-semibold">Actualizar</button></div>
              <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="bg-neutral-50 text-xs uppercase text-neutral-500"><th className="p-4">Folio</th><th className="p-4">Equipo</th><th className="p-4">Serie</th><th className="p-4">Estatus</th><th className="p-4">Recepción</th></tr></thead><tbody className="divide-y">{ordenes.map((orden) => <tr key={orden.id} className="hover:bg-neutral-50"><td className="p-4 font-mono font-bold">{orden.folio}</td><td className="p-4">{[orden.equipo?.marca, orden.equipo?.modelo, orden.equipo?.tipo].filter(Boolean).join(' ')}</td><td className="p-4">{orden.equipo?.numeroSerie || '—'}</td><td className="p-4">{ESTATUS_LABELS[orden.estatus] || orden.estatus}</td><td className="p-4">{orden.fechaRecepcion ? new Date(orden.fechaRecepcion).toLocaleString() : '—'}</td></tr>)}{ordenes.length === 0 && <tr><td colSpan="5" className="p-6 text-center text-neutral-500">No hay órdenes para mostrar.</td></tr>}</tbody></table></div>
            </div>
          </div>
        </section>
      )}

      {/* PANTALLA 3: TALLER */}
      {currentUser && ['ADMIN', 'GERENTE', 'TECNICO', 'RECEPCIONISTA'].includes(currentUser.rol) && (
        <section className="flex-grow bg-neutral-50 py-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm flex items-center justify-between gap-4"><div><span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-omniblue/10 text-omniblue">Pantalla 3 · Taller</span><h1 className="text-2xl sm:text-3xl font-bold mt-2">Órdenes de servicio</h1><p className="mt-1 text-sm text-neutral-600">{currentUser.rol === 'TECNICO' ? 'Órdenes asignadas a tu usuario.' : 'Seguimiento operativo de órdenes.'}</p></div><button onClick={fetchOrdenes} className="px-4 py-2.5 rounded-xl border border-neutral-300 text-sm font-semibold">Actualizar</button></div>
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <div className="lg:col-span-3 bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-hidden"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="bg-neutral-50 text-xs uppercase text-neutral-500"><th className="p-4">Folio</th><th className="p-4">Equipo</th><th className="p-4">Prioridad</th><th className="p-4">Estatus</th></tr></thead><tbody className="divide-y">{ordenes.map((orden) => <tr key={orden.id} onClick={() => setSelectedOrderId(orden.id)} className={`cursor-pointer hover:bg-neutral-50 ${selectedOrderId === orden.id ? 'bg-blue-50' : ''}`}><td className="p-4 font-mono font-bold">{orden.folio}</td><td className="p-4">{[orden.equipo?.marca, orden.equipo?.modelo, orden.equipo?.tipo].filter(Boolean).join(' ')}</td><td className="p-4">{orden.prioridad}</td><td className="p-4">{ESTATUS_LABELS[orden.estatus] || orden.estatus}</td></tr>)}{ordenes.length === 0 && <tr><td colSpan="4" className="p-6 text-center text-neutral-500">No hay órdenes asignadas o registradas.</td></tr>}</tbody></table></div></div>
              {(() => { const selected = ordenes.find((orden) => orden.id === selectedOrderId) || ordenes[0]; const nextIndex = selected ? ESTATUS_ORDENES.indexOf(selected.estatus) + 1 : -1; const canAdvance = ['ADMIN', 'GERENTE', 'TECNICO', 'RECEPCIONISTA'].includes(currentUser.rol) && nextIndex > 0 && nextIndex < ESTATUS_ORDENES.length; const canSeeCommission = ['ADMIN', 'GERENTE'].includes(currentUser.rol); return <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">{selected ? <><p className="text-xs font-bold uppercase text-neutral-500">Detalle de orden</p><h2 className="text-2xl font-mono font-bold mt-1">{selected.folio}</h2><p className="mt-3 font-semibold">{[selected.equipo?.marca, selected.equipo?.modelo, selected.equipo?.tipo].filter(Boolean).join(' ')}</p><p className="text-sm text-neutral-600">Serie: {selected.equipo?.numeroSerie || '—'}</p><p className="mt-2 text-sm">Prioridad: <strong>{selected.prioridad}</strong></p>{selected.diagnostico && <p className="mt-2 text-sm"><strong>Diagnóstico:</strong> {selected.diagnostico}</p>}{canSeeCommission && <p className="mt-2 text-sm"><strong>Comisión:</strong> {selected.comisionCalculada ? `$${selected.comision} MXN` : 'Pendiente de cotización'}</p>}<div className="mt-5 space-y-2">{ESTATUS_ORDENES.map((estatus, index) => <div key={estatus} className={`flex items-center gap-2 text-sm ${index <= ESTATUS_ORDENES.indexOf(selected.estatus) ? 'font-semibold text-emerald-700' : 'text-neutral-400'}`}><span>{index <= ESTATUS_ORDENES.indexOf(selected.estatus) ? '●' : '○'}</span>{ESTATUS_LABELS[estatus]}</div>)}</div>{canAdvance && <div className="mt-5 space-y-3"><label className="block text-xs font-semibold">Nota de avance (opcional)<input maxLength="1000" value={statusNote} onChange={(e) => setStatusNote(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-neutral-300 text-sm" /></label><button disabled={ordenBusy} onClick={() => advanceOrder(selected)} className="w-full px-4 py-2.5 rounded-xl bg-black text-white text-sm font-semibold disabled:opacity-50">Avanzar a {ESTATUS_LABELS[ESTATUS_ORDENES[nextIndex]]}</button></div>}{!canAdvance && <p className="mt-5 text-sm text-emerald-700 font-semibold">Orden finalizada.</p>}</> : <p className="text-sm text-neutral-500">Selecciona una orden para ver el detalle.</p>}</div>; })()}
            </div>
          </div>
        </section>
      )}

      {/* PANTALLA DE OTROS ROLES */}
      {currentUser?.rol === 'CLIENTE_B2B' && (
        <section className="flex-grow bg-neutral-50 py-10">
          <div className="max-w-4xl mx-auto px-4 bg-white border border-neutral-200 rounded-2xl p-8 shadow-sm">
            <h2 className="text-2xl font-bold">Portal de Empresa B2B</h2>
            <p className="text-sm text-neutral-600 mt-1">Sesión activa como {currentUser.nombre} ({currentUser.rol}).</p>
            {convenios[0] && <div className="mt-5 rounded-xl bg-neutral-50 p-4"><h3 className="font-semibold">Convenio de {convenios[0].nombreEmpresa}</h3><p className="text-sm mt-1">Descuento: {convenios[0].descuentoPorcentaje}%</p></div>}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-bold">Mis equipos y órdenes</h3><div className="flex items-center gap-3"><span className="text-xs text-neutral-500">{b2bUpdatedAt ? `Actualizado ${b2bUpdatedAt.toLocaleTimeString()}` : 'Sin sincronizar'}</span><button onClick={() => fetchB2bEquipos()} disabled={b2bLoading} className="px-4 py-2 rounded-xl border border-neutral-300 text-sm font-semibold disabled:opacity-50">{b2bLoading ? 'Actualizando…' : 'Actualizar'}</button></div></div>
            <p className="text-xs text-neutral-500">Consulta de solo lectura · actualización automática cada 30 segundos.</p>
            <div className="space-y-4">{b2bEquipos.map((equipo) => <article key={equipo.id} className="rounded-xl border border-neutral-200 p-4"><div className="flex flex-wrap justify-between gap-2"><div><h4 className="font-bold">{[equipo.marca, equipo.modelo, equipo.tipo].filter(Boolean).join(' ')}</h4><p className="text-sm text-neutral-600">Serie: {equipo.numeroSerie || '—'}</p>{equipo.descripcion && <p className="mt-1 text-sm text-neutral-600">{equipo.descripcion}</p>}</div><span className="text-xs text-neutral-500">Registrado {new Date(equipo.creadoEn).toLocaleDateString()}</span></div><div className="mt-3 space-y-2">{equipo.ordenes.map((orden) => <div key={orden.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-neutral-50 px-3 py-2 text-sm"><span className="font-mono font-bold">{orden.folio}</span><span>{ESTATUS_LABELS[orden.estatus] || orden.estatus}</span><span className="text-neutral-500">{new Date(orden.fechaRecepcion).toLocaleString()}</span></div>)}{equipo.ordenes.length === 0 && <p className="text-sm text-neutral-500">Sin órdenes asociadas.</p>}</div></article>)}{b2bEquipos.length === 0 && <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500">{b2bLoading ? 'Consultando equipos…' : 'No hay equipos registrados para este convenio.'}</p>}</div>
          </div>
        </section>
      )}

      {/* MODAL ALTA / EDICIÓN */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-black text-white flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {editingId ? 'Editar Convenio Empresarial' : 'Registrar Nueva Empresa Aliada'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-neutral-400 hover:text-white">
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            <form onSubmit={handleSaveConvenio} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">Empresa *</label>
                  <input
                    type="text"
                    value={formData.nombreEmpresa}
                    onChange={(e) => setFormData({ ...formData, nombreEmpresa: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">RFC</label>
                  <input
                    type="text"
                    value={formData.rfc}
                    onChange={(e) => setFormData({ ...formData, rfc: e.target.value.toUpperCase() })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">Correo B2B</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">Estatus</label>
                  <select
                    value={formData.activo ? 'true' : 'false'}
                    onChange={(e) => setFormData({ ...formData, activo: e.target.value === 'true' })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm bg-white"
                  >
                    <option value="true">Activo</option>
                    <option value="false">Inactivo</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">Descuento (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={formData.descuentoPorcentaje}
                    onChange={(e) => setFormData({ ...formData, descuentoPorcentaje: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">Comisión (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={formData.comisionPorcentaje}
                    onChange={(e) => setFormData({ ...formData, comisionPorcentaje: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-neutral-700 mb-1">Condiciones de Garantía y SLA</label>
                <textarea
                  rows="2"
                  value={formData.condicionesGarantia}
                  onChange={(e) => setFormData({ ...formData, condicionesGarantia: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm"
                />
              </div>

              <div className="pt-3 border-t border-neutral-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-neutral-300 text-sm font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-black text-white text-sm font-semibold hover:bg-neutral-800"
                >
                  Guardar Convenio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-neutral-900 text-white border border-neutral-700 shadow-lg text-xs font-medium flex items-center gap-2">
          <i className="fa-solid fa-circle-info text-omniblue"></i>
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
