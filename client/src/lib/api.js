const API_BASE = (import.meta.env.VITE_API_URL
  || (import.meta.env.PROD ? '' : 'http://localhost:5000/api')).replace(/\/$/, '')
export const AUTH_SESSION_INVALIDATED_EVENT = 'smart-parking:session-invalidated'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request(path, options = {}) {
  if (!API_BASE) {
    throw new ApiError('VITE_API_URL must be configured for the production frontend.', 0)
  }
  const token = localStorage.getItem('smart-parking-token')
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 15000)
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    })
  } catch (error) {
    if (error.name === 'AbortError') throw new ApiError('The request timed out. Please try again.', 408)
    throw new ApiError('Unable to reach the server. Check your connection and try again.', 0)
  } finally {
    window.clearTimeout(timeout)
  }

  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem('smart-parking-token')
      if (token) window.dispatchEvent(new Event(AUTH_SESSION_INVALIDATED_EVENT))
    }
    throw new ApiError(payload.message || 'The request could not be completed.', response.status)
  }
  return payload
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (path) => request(path, { method: 'DELETE' }),
}

export const toIso = (value) => new Date(value).toISOString()

export const localDateTimeValue = (date) => {
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}
