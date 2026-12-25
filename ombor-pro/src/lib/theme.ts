// Ko'rinish: har bir kompyuter/telefon o'zi tanlaydi
export const THEMES = [
  { id: 'toza', name: 'Toza', desc: "Yorug', qora menyu", side: '#191C20', bg: '#F6F7FB', card: '#ffffff', acc: '#4F46E5', ink: '#111827' },
  { id: 'kok', name: 'Oq', desc: "Oq menyu, yengil", side: '#ffffff', bg: '#F6F7FB', card: '#ffffff', acc: '#4F46E5', ink: '#111827' },
  { id: 'tun', name: 'Tungi', desc: "Qorong'i, uzoq smenada ko'z charchamaydi", side: '#14161C', bg: '#101218', card: '#1A1D26', acc: '#7C74F2', ink: '#E9EDF5' },
] as const
export type ThemeId = (typeof THEMES)[number]['id']
const KEY = 'ombor-theme'
export const getTheme = (): ThemeId => (localStorage.getItem(KEY) as ThemeId) || 'toza'
export function setTheme(t: ThemeId) {
  localStorage.setItem(KEY, t)
  document.documentElement.dataset.theme = t
}
export const applyTheme = () => { document.documentElement.dataset.theme = getTheme() }
