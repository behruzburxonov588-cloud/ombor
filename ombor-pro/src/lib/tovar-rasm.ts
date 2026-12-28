import { api } from './api'
import { shrinkPhoto } from './photo'

export { stockPhoto } from './stock-photo'

// Shtrix-kod bo'yicha aynan shu tovarning rasmi: Open Food Facts ochiq bazasi. Faqat kod yuboriladi.
// Do'konning ichki kodlari (2 bilan boshlanadi) u yerda bo'lmaydi.
export const canFind = (code: string | null | undefined): code is string => !!code && /^(?!2)\d{8,14}$/.test(code)
export async function findPhoto(shopId: string, code: string): Promise<{ url: string; name: string } | null> {
  const opt = () => ({ signal: AbortSignal.timeout(12000) })
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}?product_type=all&fields=product_name,image_front_url`, opt())
  if (r.status === 404) return null
  if (!r.ok) throw new Error('Rasm bazasi hozir javob bermayapti. Birozdan keyin urinib ko\'ring.')
  const p = ((await r.json()) as { product?: { product_name?: string; image_front_url?: string } }).product
  if (!p?.image_front_url || !p.image_front_url.startsWith('https://images.')) return null
  const img = await fetch(p.image_front_url, opt())
  if (!img.ok) return null
  const small = await shrinkPhoto(new File([await img.blob()], code + '.jpg', { type: 'image/jpeg' }), 500)
  return { url: await api.uploadPhoto(shopId, small), name: p.product_name ?? '' }
}
