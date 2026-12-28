import { useState } from 'react'

// Bo'limdan chiqib qaytilganda qidiruv, filtr va sahifa o'z joyida turadi (sayt yopilguncha)
const box = new Map<string, unknown>()
export function useKept<T>(key: string, init: T | (() => T)) {
  const [v, set] = useState<T>(() => (box.has(key) ? box.get(key) as T : typeof init === 'function' ? (init as () => T)() : init))
  return [v, (x: T) => { box.set(key, x); set(x) }] as const
}
