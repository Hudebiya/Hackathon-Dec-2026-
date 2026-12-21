import axios from 'axios'

const configuredApiBase = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '')
const apiBase = configuredApiBase || 'http://localhost:3000/api'
const API_BASE = apiBase.endsWith('/api') ? apiBase : `${apiBase}/api`

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
})

api.interceptors.request.use((config) => {
  const token = window.localStorage.getItem('token') || window.sessionStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export default api
