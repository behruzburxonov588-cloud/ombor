import { api } from './api'

/** Boshqa do'kon yoki filialga o'tish: savat tozalanadi va sahifa yangidan ochiladi */
export function openShop(shopId: string, to = '/savdo') {
  api.useShop(shopId)
  try { sessionStorage.removeItem('ombor-savat') } catch { /* */ }
  window.location.assign(to)
}
