import { useState, useEffect } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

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

const FALLBACK_CONVENIOS = [
  {
    id: 'demo-1',
    nombreEmpresa: 'Logística Integral Occidente S.A.',
    rfc: 'LIO190822KL4',
    email: 'ti@logisticaoccidente.mx',
    descuentoPorcentaje: 20,
    comisionPorcentaje: 5,
    condicionesGarantia: '120 días en hardware y mano de obra. Atención prioritaria SLA 12h.',
    activo: true,
  },
  {
    id: 'demo-2',
    nombreEmpresa: 'FinTech Solutions LATAM',
    rfc: 'FSL2103109P1',
    email: 'soporte.it@fintechlatam.io',
    descuentoPorcentaje: 15,
    comisionPorcentaje: 4.5,
    condicionesGarantia: '90 días de garantía total + equipo de respaldo en reparaciones > 48h.',
    activo: true,
  },
];

export default function App() {
  const [apiConnected, setApiConnected] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [authToken, setAuthToken] = useState(null);

  // Estados de Login
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [authError, setAuthError] = useState('');

  // Estados de Convenios (Pantalla 4)
  const [convenios, setConvenios] = useState(FALLBACK_CONVENIOS);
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

  // Verificar salud del backend al cargar
  useEffect(() => {
    fetch(`${API_BASE_URL}/health`)
      .then((res) => {
        if (res.ok) setApiConnected(true);
      })
      .catch(() => setApiConnected(false));
  }, []);

  const fetchConvenios = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/convenios`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const json = await res.json();
      if (res.ok && json.success && Array.isArray(json.data)) {
        setConvenios(json.data);
        setApiConnected(true);
      }
    } catch {
      setApiConnected(false);
    }
  };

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
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();

      if (!res.ok) {
        setAuthError(data.message || 'Credenciales incorrectas (401)');
        setLoadingLogin(false);
        return;
      }

      setApiConnected(true);
      completeLogin(data.user, data.token);
    } catch {
      // Fallback local si el backend está apagado
      setApiConnected(false);
      const matched = Object.values(ROLE_PRESETS).find(
        (p) => p.email.toLowerCase() === loginEmail.toLowerCase() && p.password === loginPassword
      );
      if (!matched) {
        setAuthError('Usuario o contraseña incorrectos (Modo Demo). Usa los botones rápidos.');
        setLoadingLogin(false);
        return;
      }
      completeLogin(
        { email: matched.email, rol: matched.rol, nombre: matched.nombre },
        'mock-jwt-token-2026'
      );
    }
  };

  const completeLogin = (user, token) => {
    setLoadingLogin(false);
    setCurrentUser(user);
    setAuthToken(token);
    if (user.rol === 'ADMIN' || user.rol === 'GERENTE') {
      fetchConvenios();
      notify(`Bienvenido ${user.nombre}. Módulo de Convenios cargado.`, 'success');
    } else {
      notify(`Sesión iniciada como ${user.rol}`, 'success');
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
      rfc: formData.rfc.trim().toUpperCase() || null,
      descuentoPorcentaje: Number(formData.descuentoPorcentaje),
      comisionPorcentaje: Number(formData.comisionPorcentaje),
    };

    try {
      const url = editingId ? `${API_BASE_URL}/convenios/${editingId}` : `${API_BASE_URL}/convenios`;
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        notify(json.message || 'Error al guardar en PostgreSQL', 'error');
        return;
      }

      await fetchConvenios();
      setModalOpen(false);
      notify(editingId ? 'Convenio actualizado en PostgreSQL.' : 'Convenio creado en PostgreSQL.', 'success');
    } catch {
      // Fallback en memoria si el servidor no responde
      if (editingId) {
        setConvenios((prev) => prev.map((c) => (c.id === editingId ? { ...c, ...payload } : c)));
      } else {
        setConvenios((prev) => [{ id: `local-${Date.now()}`, ...payload }, ...prev]);
      }
      setModalOpen(false);
      notify('Guardado localmente (Backend desconectado).', 'info');
    }
  };

  const toggleStatus = async (item) => {
    const updated = { activo: !item.activo };
    try {
      const res = await fetch(`${API_BASE_URL}/convenios/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
      if (res.ok) {
        await fetchConvenios();
        notify(`Estatus actualizado para ${item.nombreEmpresa}`, 'info');
        return;
      }
    } catch {
      // Fallback local
    }
    setConvenios((prev) => prev.map((c) => (c.id === item.id ? { ...c, ...updated } : c)));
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
              onClick={() => setCurrentUser(null)}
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
                  onClick={() => {
                    setCurrentUser(null);
                    setAuthToken(null);
                  }}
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

      {/* PANTALLA DE OTROS ROLES */}
      {currentUser && currentUser.rol !== 'ADMIN' && currentUser.rol !== 'GERENTE' && (
        <section className="flex-grow bg-neutral-50 py-10">
          <div className="max-w-4xl mx-auto px-4 bg-white border border-neutral-200 rounded-2xl p-8 shadow-sm">
            <h2 className="text-2xl font-bold">Panel Operativo · {currentUser.rol}</h2>
            <p className="text-sm text-neutral-600 mt-1">Sesión activa como {currentUser.nombre}.</p>
            <button
              onClick={() => selectPreset('admin', true)}
              className="mt-6 px-4 py-2.5 rounded-xl bg-black text-white text-xs font-semibold"
            >
              Cambiar a vista Admin (Pantalla 4)
            </button>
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