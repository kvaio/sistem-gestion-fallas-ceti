import { useCallback, useEffect, useState } from 'react'
import { api, refresh } from './api'
import './App.css'

const roleNames = { ADMIN: 'Administrador', GERENTE: 'Gerencia', TECNICO: 'Técnico', RECEPCIONISTA: 'Recepción', CLIENTE_B2B: 'Cliente empresarial' }
const money = (value) => `${Number(value || 0).toFixed(2)} MXN`
const today = () => new Date().toISOString().slice(0, 16)

function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true)
    try { await onLogin(email, password) } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <main className="login-wrap"><form className="login-card" onSubmit={submit}>
    <div className="brand-mark">C</div><p className="eyebrow">CETI · SERVICIO TÉCNICO</p><h1>Iniciar sesión</h1>
    <p className="muted">Ingresa con la cuenta de tu organización.</p>
    <label>Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
    <label>Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
    {error && <p className="alert">{error}</p>}<button className="primary full" disabled={busy}>{busy ? 'Validando…' : 'Entrar'}</button>
  </form></main>
}

function App() {
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(true)
  const [section, setSection] = useState('dashboard')
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const admin = user?.rol === 'ADMIN'
  const manager = ['ADMIN', 'GERENTE'].includes(user?.rol)
  const b2b = user?.rol === 'CLIENTE_B2B'

  useEffect(() => { refresh().then(setUser).catch(() => setUser(null)).finally(() => setBooting(false)) }, [])
  const login = async (email, password) => { const data = await api.login(email, password); setUser(data.user) }
  const logout = async () => { try { await api.logout() } finally { setUser(null); setSection('dashboard') } }
  const flash = (message, error = false) => { setNotice(error ? '' : message); setFailure(error ? message : '') }
  if (booting) return <div className="loading">Conectando con el sistema…</div>
  if (!user) return <Login onLogin={login} />

  const navigation = [
    ['dashboard', 'Resumen', true],
    ['users', 'Usuarios', admin],
    ['convenios', b2b ? 'Mi empresa' : 'Convenios', manager || b2b],
    ['tarifas', 'Tarifas', manager || b2b],
    ['auditoria', 'Auditoría', manager],
  ].filter((item) => item[2])

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark small">C</div><div><strong>Fallas CETI</strong><small>Gestión de servicio</small></div></div>
      <span className="nav-label">ESPACIO DE TRABAJO</span><nav>{navigation.map(([key, label]) => <button key={key} className={section === key ? 'nav-item selected' : 'nav-item'} onClick={() => { setSection(key); flash('') }}><span className="nav-dot" />{label}</button>)}</nav>
      <div className="sidebar-bottom"><div className="avatar">{user.nombre?.slice(0, 1)?.toUpperCase()}</div><div className="user-meta"><strong>{user.nombre}</strong><small>{roleNames[user.rol] || user.rol}</small></div><button className="icon-button" title="Cerrar sesión" onClick={logout}>↪</button></div>
    </aside>
    <main className="main-area"><header className="topbar"><div><span className="eyebrow">SISTEMA DE GESTIÓN DE FALLAS</span><h1>{navigation.find(([key]) => key === section)?.[1] || 'Resumen'}</h1></div><div className="top-user"><span className="status-dot" />Sesión segura</div></header>
      <div className="page-content">{notice && <div className="success-banner">{notice}<button onClick={() => flash('')}>×</button></div>}{failure && <div className="alert">{failure}<button onClick={() => flash('')}>×</button></div>}
        {section === 'dashboard' && <Dashboard user={user} setSection={setSection} />}
        {section === 'users' && admin && <UsersPage flash={flash} />}
        {section === 'convenios' && manager && <ConveniosPage flash={flash} />}
        {section === 'convenios' && b2b && <B2BConvenioPage />}
        {section === 'tarifas' && <TarifasPage user={user} flash={flash} />}
        {section === 'auditoria' && manager && <AuditPage />}
      </div>
    </main>
  </div>
}

function Dashboard({ user, setSection }) {
  const b2b = user.rol === 'CLIENTE_B2B'
  const links = b2b ? [['convenios', 'Convenio de tu empresa', 'Consulta datos del convenio asignado.'], ['tarifas', 'Tarifas vigentes', 'Revisa las condiciones aplicables.']] : [['users', 'Usuarios', 'Administra el acceso del equipo.'], ['convenios', 'Convenios B2B', 'Gestiona empresas y condiciones comerciales.'], ['tarifas', 'Tarifas preferenciales', 'Mantén condiciones por servicio y vigencia.'], ['auditoria', 'Registro de cambios', 'Consulta actividad administrativa reciente.']]
  return <><section className="welcome"><div><p className="eyebrow">PANEL DE CONTROL</p><h2>Hola, {user.nombre.split(' ')[0]}</h2><p>Este es el espacio de gestión de tu cuenta y operaciones.</p></div><div className="welcome-icon">✦</div></section><section className="card-grid">{links.map(([key, title, body]) => <button className="feature-card" key={key} onClick={() => setSection(key)}><span className="feature-icon">{title.slice(0, 1)}</span><strong>{title}</strong><span>{body}</span><i>→</i></button>)}</section></>
}

function useList(loader) {
  const [data, setData] = useState([]); const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 0 }); const [page, setPage] = useState(1); const [q, setQ] = useState(''); const [loading, setLoading] = useState(false); const [error, setError] = useState('')
  const load = useCallback(async () => { setLoading(true); setError(''); try { const result = await loader({ page, pageSize: 20, q }); const key = Object.keys(result).find((name) => Array.isArray(result[name])); setData(result[key] || []); setPagination(result.pagination) } catch (err) { setError(err.message) } finally { setLoading(false) } }, [loader, page, q])
  useEffect(() => { const timer = window.setTimeout(() => { void load() }, 0); return () => window.clearTimeout(timer) }, [load])
  return { data, pagination, page, setPage, q, setQ, loading, error, reload: load }
}

function PageHeading({ title, description, action, onAction }) { return <div className="section-heading"><div><h2>{title}</h2><p>{description}</p></div>{action && <button className="primary" onClick={onAction}>＋ {action}</button>}</div> }
function SearchBar({ q, setQ, placeholder = 'Buscar…' }) { return <div className="toolbar"><div className="search-box"><span>⌕</span><input value={q} placeholder={placeholder} onChange={(e) => { setQ(e.target.value) }} /></div></div> }
function Pager({ pagination, page, setPage }) { return <div className="pager"><span>{pagination?.total || 0} registros</span><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button><span>Página {page} de {Math.max(1, pagination?.totalPages || 1)}</span><button disabled={page >= (pagination?.totalPages || 1)} onClick={() => setPage(page + 1)}>Siguiente</button></div></div> }
function Status({ active }) { return <span className={`badge ${active ? 'active' : 'inactive'}`}><i />{active ? 'Activo' : 'Inactivo'}</span> }
function Modal({ title, onClose, children }) { return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal"><header><h3>{title}</h3><button className="icon-button" onClick={onClose}>×</button></header>{children}</section></div> }
function Field({ label, name, value, onChange, type = 'text', required = false, options, step }) { const common = { name, required, onChange: onChange ? (event) => onChange(name, event.target.value) : undefined }; return <label>{label}{options ? <select {...common} defaultValue={value ?? ''}><option value="">Selecciona…</option>{options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select> : <input {...common} type={type} step={step} defaultValue={value ?? ''} />}</label> }

function UsersPage({ flash }) {
  const loader = useCallback((params) => api.listUsers(params), []); const list = useList(loader); const [editing, setEditing] = useState(null); const [saving, setSaving] = useState(false)
  async function save(event) { event.preventDefault(); setSaving(true); try { const form = new FormData(event.currentTarget); const values = Object.fromEntries(form); if (!values.convenioId) delete values.convenioId; if (values.rol !== 'CLIENTE_B2B') delete values.convenioId; if (editing.id) { if (!values.password) delete values.password; await api.updateUser(editing.id, values) } else await api.createUser(values); setEditing(null); flash('Usuario guardado correctamente.'); await list.reload() } catch (err) { flash(err.message, true) } finally { setSaving(false) } }
  async function toggle(item) { if (!confirm(`${item.activo ? '¿Desactivar' : '¿Activar'} a ${item.nombre}?`)) return; try { await api.setUserStatus(item.id, !item.activo); flash('Estado de usuario actualizado.'); await list.reload() } catch (err) { flash(err.message, true) } }
  return <><PageHeading title="Usuarios" description="Cuentas, roles y acceso al sistema." action="Nuevo usuario" onAction={() => setEditing({})} /><SearchBar {...list} setQ={(value) => { list.setQ(value); list.setPage(1) }} placeholder="Buscar por nombre o correo" />{list.error && <div className="alert">{list.error}</div>}<div className="table-wrap"><table><thead><tr><th>Usuario</th><th>Rol</th><th>Estado</th><th>Correo</th><th /></tr></thead><tbody>{list.data.map((item) => <tr key={item.id}><td><strong>{item.nombre}</strong></td><td>{roleNames[item.rol]}</td><td><Status active={item.activo} /></td><td>{item.email}</td><td className="actions"><button onClick={() => setEditing(item)}>Editar</button><button onClick={() => toggle(item)}>{item.activo ? 'Desactivar' : 'Activar'}</button></td></tr>)}{!list.loading && !list.data.length && <EmptyRow columns={5} />}</tbody></table></div><Pager {...list} />
    {editing && <Modal title={editing.id ? 'Editar usuario' : 'Nuevo usuario'} onClose={() => setEditing(null)}><form className="form-grid" onSubmit={save}><Field label="Nombre" name="nombre" value={editing.nombre} required /><Field label="Correo" name="email" value={editing.email} type="email" required /><Field label={editing.id ? 'Nueva contraseña (opcional)' : 'Contraseña'} name="password" type="password" required={!editing.id} /><Field label="Rol" name="rol" value={editing.rol} required options={Object.entries(roleNames)} /><Field label="ID convenio (requerido para CLIENTE_B2B)" name="convenioId" value={editing.convenioId} /><div className="form-actions"><button type="button" onClick={() => setEditing(null)}>Cancelar</button><button className="primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar usuario'}</button></div></form></Modal>}
  </>
}
function EmptyRow({ columns }) { return <tr><td colSpan={columns} className="empty">No hay registros para mostrar.</td></tr> }

function B2BConvenioPage() {
  const [convenio, setConvenio] = useState(null); const [error, setError] = useState('')
  useEffect(() => { api.myConvenio().then((data) => setConvenio(data.convenio)).catch((err) => setError(err.message)) }, [])
  if (error) return <div className="alert">{error}</div>
  if (!convenio) return <div className="loading">Cargando convenio…</div>
  return <section className="detail-card"><div className="detail-top"><div className="feature-icon">{convenio.nombreEmpresa.slice(0, 1)}</div><div><p className="eyebrow">CONVENIO ASIGNADO</p><h2>{convenio.nombreEmpresa}</h2><Status active={convenio.activo} /></div></div><div className="detail-grid"><div><span>Razón social</span><strong>{convenio.razonSocial || '—'}</strong></div><div><span>RFC</span><strong>{convenio.rfc || '—'}</strong></div><div><span>Contacto</span><strong>{convenio.contacto || '—'}</strong></div><div><span>Correo</span><strong>{convenio.email || '—'}</strong></div><div><span>Descuento general</span><strong>{convenio.descuentoPorcentaje}%</strong></div><div><span>Comisión</span><strong>{convenio.comisionPorcentaje}%</strong></div><div className="span-two"><span>Condiciones de garantía</span><strong>{convenio.condicionesGarantia || 'Sin condiciones adicionales'}</strong></div></div></section>
}

function ConveniosPage({ flash }) {
  const loader = useCallback((params) => api.listConvenios(params), []); const list = useList(loader); const [editing, setEditing] = useState(null); const [saving, setSaving] = useState(false)
  async function save(event) { event.preventDefault(); setSaving(true); try { const form = new FormData(event.currentTarget); const values = Object.fromEntries(form); for (const key of ['razonSocial', 'rfc', 'contacto', 'email', 'telefono', 'condicionesGarantia']) values[key] ||= null; if (editing.id) await api.updateConvenio(editing.id, values); else await api.createConvenio(values); setEditing(null); flash('Convenio guardado correctamente.'); await list.reload() } catch (err) { flash(err.message, true) } finally { setSaving(false) } }
  async function toggle(item) { if (!confirm(`${item.activo ? '¿Desactivar' : '¿Activar'} el convenio ${item.nombreEmpresa}?`)) return; try { await api.setConvenioStatus(item.id, !item.activo); flash('Estado del convenio actualizado.'); await list.reload() } catch (err) { flash(err.message, true) } }
  return <><PageHeading title="Convenios B2B" description="Empresas y condiciones administrativas del servicio." action="Nuevo convenio" onAction={() => setEditing({ descuentoPorcentaje: '0', comisionPorcentaje: '0' })} /><SearchBar {...list} setQ={(value) => { list.setQ(value); list.setPage(1) }} placeholder="Buscar empresa, razón social o RFC" />{list.error && <div className="alert">{list.error}</div>}<div className="table-wrap"><table><thead><tr><th>Empresa</th><th>RFC</th><th>Contacto</th><th>Descuento general</th><th>Comisión</th><th>Estado</th><th /></tr></thead><tbody>{list.data.map((item) => <tr key={item.id}><td><strong>{item.nombreEmpresa}</strong><small className="cell-sub">{item.razonSocial || '—'}</small></td><td>{item.rfc || '—'}</td><td>{item.contacto || item.email || '—'}</td><td>{item.descuentoPorcentaje}%</td><td>{item.comisionPorcentaje}%</td><td><Status active={item.activo} /></td><td className="actions"><button onClick={() => setEditing(item)}>Editar</button><button onClick={() => toggle(item)}>{item.activo ? 'Desactivar' : 'Activar'}</button></td></tr>)}{!list.data.length && <EmptyRow columns={7} />}</tbody></table></div><Pager {...list} />
    {editing && <Modal title={editing.id ? 'Editar convenio' : 'Nuevo convenio'} onClose={() => setEditing(null)}><form className="form-grid" onSubmit={save}><Field label="Nombre comercial" name="nombreEmpresa" value={editing.nombreEmpresa} required /><Field label="Razón social" name="razonSocial" value={editing.razonSocial} /><Field label="RFC" name="rfc" value={editing.rfc} /><Field label="Persona de contacto" name="contacto" value={editing.contacto} /><Field label="Correo" name="email" value={editing.email} type="email" /><Field label="Teléfono" name="telefono" value={editing.telefono} /><Field label="Descuento general (%)" name="descuentoPorcentaje" value={editing.descuentoPorcentaje ?? '0'} type="number" step="0.01" required /><Field label="Comisión (%)" name="comisionPorcentaje" value={editing.comisionPorcentaje ?? '0'} type="number" step="0.01" required /><label className="span-two">Condiciones de garantía<textarea name="condicionesGarantia" defaultValue={editing.condicionesGarantia || ''} rows="3" /></label><div className="form-actions"><button type="button" onClick={() => setEditing(null)}>Cancelar</button><button className="primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar convenio'}</button></div></form></Modal>}
  </>
}

function TarifasPage({ user, flash }) {
  const b2b = user.rol === 'CLIENTE_B2B'; const loader = useCallback((params) => api.listTarifas(params), []); const list = useList(loader); const [editing, setEditing] = useState(null); const [convenios, setConvenios] = useState([]); const [saving, setSaving] = useState(false)
  useEffect(() => { if (!b2b) api.listConvenios({ page: 1, pageSize: 100, q: '' }).then((r) => setConvenios(r.convenios)).catch(() => {}) }, [b2b])
  async function save(event) { event.preventDefault(); setSaving(true); try { const values = Object.fromEntries(new FormData(event.currentTarget)); values.valor = String(values.valor); values.vigenteDesde = new Date(values.vigenteDesde).toISOString(); values.vigenteHasta = values.vigenteHasta ? new Date(values.vigenteHasta).toISOString() : null; if (!editing.id) await api.createTarifa(values); else await api.updateTarifa(editing.id, { modalidad: values.modalidad, valor: values.valor, moneda: 'MXN', vigenteDesde: values.vigenteDesde, vigenteHasta: values.vigenteHasta }); setEditing(null); flash('Tarifa guardada correctamente.'); await list.reload() } catch (err) { flash(err.message, true) } finally { setSaving(false) } }
  async function toggle(item) { if (!confirm(`${item.activo ? '¿Desactivar' : '¿Activar'} esta tarifa?`)) return; try { await api.setTarifaStatus(item.id, !item.activo); flash('Estado de tarifa actualizado.'); await list.reload() } catch (err) { flash(err.message, true) } }
  return <><PageHeading title={b2b ? 'Tarifas de tu convenio' : 'Tarifas preferenciales'} description={b2b ? 'Tarifas vigentes asociadas a tu empresa.' : 'Condiciones por servicio y periodos de vigencia.'} action={!b2b ? 'Nueva tarifa' : null} onAction={() => setEditing({ modalidad: 'PRECIO_FIJO', moneda: 'MXN', vigenteDesde: today() })} />{!b2b && <SearchBar {...list} setQ={(value) => { list.setQ(value); list.setPage(1) }} placeholder="Buscar por clave de servicio" />}{list.error && <div className="alert">{list.error}</div>}<div className="table-wrap"><table><thead><tr>{!b2b && <th>Convenio</th>}<th>Servicio</th><th>Modalidad</th><th>Valor</th><th>Vigencia</th><th>Estado</th>{!b2b && <th />}</tr></thead><tbody>{list.data.map((item) => <tr key={item.id}>{!b2b && <td>{convenios.find((c) => c.id === item.convenioId)?.nombreEmpresa || item.convenioId.slice(0, 8)}</td>}<td><strong>{item.claveServicio}</strong></td><td>{item.modalidad === 'PRECIO_FIJO' ? 'Precio fijo' : 'Descuento'}</td><td>{item.modalidad === 'PRECIO_FIJO' ? money(item.valor) : `${item.valor}%`}</td><td>{new Date(item.vigenteDesde).toLocaleDateString()} — {item.vigenteHasta ? new Date(item.vigenteHasta).toLocaleDateString() : 'Sin fecha final'}</td><td><Status active={item.activo} /></td>{!b2b && <td className="actions"><button onClick={() => setEditing({ ...item, vigenteDesde: today() })}>Nueva versión</button><button onClick={() => toggle(item)}>{item.activo ? 'Desactivar' : 'Activar'}</button></td>}</tr>)}{!list.data.length && <EmptyRow columns={b2b ? 5 : 7} />}</tbody></table></div><Pager {...list} />
    {editing && !b2b && <Modal title={editing.id ? 'Nueva versión de tarifa' : 'Nueva tarifa'} onClose={() => setEditing(null)}><form className="form-grid" onSubmit={save}>{!editing.id && <Field label="Convenio" name="convenioId" required options={convenios.map((c) => [c.id, c.nombreEmpresa])} />}<Field label="Clave de servicio" name="claveServicio" value={editing.claveServicio} required /><Field label="Modalidad" name="modalidad" value={editing.modalidad} required options={ [['PRECIO_FIJO', 'Precio fijo'], ['DESCUENTO_PORCENTUAL', 'Descuento porcentual']] } /><Field label={editing.modalidad === 'PRECIO_FIJO' ? 'Precio (MXN)' : 'Descuento (%)'} name="valor" value={editing.valor} type="number" step="0.01" required /><Field label="Vigente desde" name="vigenteDesde" value={editing.vigenteDesde || today()} type="datetime-local" required /><Field label="Vigente hasta (opcional)" name="vigenteHasta" value={editing.vigenteHasta?.slice(0, 16)} type="datetime-local" /><div className="form-actions"><button type="button" onClick={() => setEditing(null)}>Cancelar</button><button className="primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar tarifa'}</button></div></form></Modal>}
  </>
}

function AuditPage() {
  const loader = useCallback(({ page, pageSize }) => api.listAuditoria({ page, pageSize }), []); const list = useList(loader)
  return <><PageHeading title="Auditoría" description="Historial de operaciones administrativas." /><div className="table-wrap"><table><thead><tr><th>Fecha</th><th>Actor</th><th>Entidad</th><th>Operación</th><th>Valores</th></tr></thead><tbody>{list.data.map((item) => <tr key={item.id}><td>{new Date(item.fecha).toLocaleString()}</td><td>{item.actor?.nombre || 'Sistema'}</td><td>{item.entidad}<small className="cell-sub">{item.entidadId}</small></td><td><span className="audit-action">{item.operacion}</span></td><td><details><summary>Ver detalle</summary><pre>{JSON.stringify({ anteriores: item.valoresAnteriores, nuevos: item.valoresNuevos }, null, 2)}</pre></details></td></tr>)}{!list.data.length && <EmptyRow columns={5} />}</tbody></table></div><Pager {...list} /></>
}

export default App
