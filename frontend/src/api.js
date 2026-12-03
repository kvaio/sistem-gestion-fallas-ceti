const API_URL = `${import.meta.env.VITE_API_URL || 'http://localhost:3001/api'}/v1`
let accessToken = null
let refreshPromise = null

function csrfToken() {
  return document.cookie.split('; ').find((part) => part.startsWith('csrfToken='))?.split('=').slice(1).join('=') || ''
}

async function request(path, { method = 'GET', body, auth = true, retry = true } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers['X-CSRF-Token'] = decodeURIComponent(csrfToken())
  const response = await fetch(`${API_URL}${path}`, { method, headers, credentials: 'include', body: body === undefined ? undefined : JSON.stringify(body) })
  if (response.status === 401 && auth && retry && path !== '/auth/login') {
    await refresh()
    return request(path, { method, body, auth, retry: false })
  }
  if (response.status === 204) return null
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const fields = payload.error?.details?.map((detail) => `${detail.field}: ${detail.message}`).join(' · ')
    throw new Error(fields ? `${payload.error?.message || 'Datos inválidos.'} ${fields}` : payload.error?.message || 'No se pudo completar la solicitud.')
  }
  if (payload.data?.accessToken) accessToken = payload.data.accessToken
  return payload.data
}

export async function refresh() {
  if (!refreshPromise) {
    refreshPromise = request('/auth/refresh', { method: 'POST', auth: false, retry: false })
      .then((data) => { accessToken = data.accessToken; return data.user })
      .finally(() => { refreshPromise = null })
  }
  return refreshPromise
}

export const api = {
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password }, auth: false, retry: false }),
  logout: async () => { try { await request('/auth/logout', { method: 'POST', auth: false, retry: false }) } finally { accessToken = null } },
  me: () => request('/auth/me'),
  listUsers: (params) => request(`/users?${new URLSearchParams(params)}`),
  createUser: (body) => request('/users', { method: 'POST', body }),
  updateUser: (id, body) => request(`/users/${id}`, { method: 'PATCH', body }),
  setUserStatus: (id, activo) => request(`/users/${id}/status`, { method: 'PATCH', body: { activo } }),
  listConvenios: (params) => request(`/convenios?${new URLSearchParams(params)}`),
  myConvenio: () => request('/convenios/me'),
  createConvenio: (body) => request('/convenios', { method: 'POST', body }),
  updateConvenio: (id, body) => request(`/convenios/${id}`, { method: 'PATCH', body }),
  setConvenioStatus: (id, activo) => request(`/convenios/${id}/status`, { method: 'PATCH', body: { activo } }),
  listTarifas: (params) => request(`/tarifas?${new URLSearchParams(params)}`),
  createTarifa: (body) => request('/tarifas', { method: 'POST', body }),
  updateTarifa: (id, body) => request(`/tarifas/${id}`, { method: 'PATCH', body }),
  setTarifaStatus: (id, activo) => request(`/tarifas/${id}/status`, { method: 'PATCH', body: { activo } }),
  listOrdenes: (params = {}) => request(`/ordenes?${new URLSearchParams(params)}`),
  createOrden: (body) => request('/ordenes', { method: 'POST', body }),
  setOrdenEstatus: (id, estatus, nota) => request(`/ordenes/${id}/estatus`, { method: 'PUT', body: { estatus, ...(nota ? { nota } : {}) } }),
  listMisEquipos: (params = {}) => request(`/b2b/mis-equipos?${new URLSearchParams(params)}`),
  listAuditoria: (params) => request(`/auditoria?${new URLSearchParams(params)}`),
}
