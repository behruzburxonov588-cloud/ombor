import { useEffect, useState } from 'react'
import { api } from './api'

// Hisobotlarda faqat tovar nomi bor: rasmini mahsulotlar ro'yxatidan topamiz
export function usePhotos(shopId: string) {
  const [m, setM] = useState<Record<string, string>>({})
  useEffect(() => { api.products(shopId).then((l) => setM(Object.fromEntries(l.filter((p) => p.photo_url).map((p) => [p.name, p.photo_url!])))).catch(() => {}) }, [shopId])
  return (name: string) => ({ name, photo_url: m[name] ?? null })
}
