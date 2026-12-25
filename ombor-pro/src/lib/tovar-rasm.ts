import { api } from './api'
import { shrinkPhoto } from './photo'

// Rasmi yo'q oddiy tovarlar uchun namunaviy rasm (public/tovar, manbasi: manbalar.html).
// Yulduzcha: so'z shunday boshlansa yetarli. Yulduzchasiz: so'z aynan shunday bo'lishi kerak.
const RULES: [string, string][] = [
  ['saryog', "saryog'* сливочн*"], ['tuxum', 'tuxum* яйц*'], ['muzqaymoq', 'muzqaymoq* морожен*'], ['sharbat', 'sharbat* сок'],
  ['iphone', 'iphone'], ['shokolad', 'shokolad* шоколад*'], ['pechenye', 'pechenye* печень*'], ['konfet', 'konfet* конфет*'],
  ['cola', 'coca* кола'], ['guruch', 'guruch* рис'], ['kartoshka', 'kartoshka* картош* картоф*'], ['pomidor', 'pomidor* помидор*'],
  ['shakar', 'shakar сахар'], ['yog', "yog' yog'i масло"], ['qatiq', 'qatiq* yogurt* йогурт*'], ['un', 'un мука'],
  ['koktea', "ko'k-choy"], ['choy', 'choy choyi чай'], ['kofe', 'kofe* qahva* кофе'], ['non', 'non хлеб'], ['sut', 'sut молоко'],
  ['piyoz', 'piyoz* лук'], ['gosht', "go'sht* mol-go'shti говядин*"], ['makaron', 'makaron* spagetti* макарон*'], ['suv', 'suv вода'],
  ['bodring', 'bodring* огур*'], ['pishloq', 'pishloq* сыр'], ['kolbasa', 'kolbasa* колбас*'], ['asal', 'asal мёд мед'], ['banan', 'banan* банан*'],
  ['uzum', 'uzum виноград*'], ['tarvuz', 'tarvuz* арбуз*'], ['quloq', 'airpods* quloqchin* наушник*'], ['zaryad', 'zaryad* зарядк* зарядн*'],
  ['kabel', 'kabel* кабел*'], ['futbolka', 'futbolka* футболк*'], ['jins', 'jins* джинс*'], ['shim', 'shim shimi брюки'], ['krossovka', 'krossovka* кроссовк*'],
  ['koylak', "ko'ylak ko'ylagi рубашк*"], ['kamar', 'kamar kamari ремень'], ['atir', 'atir* духи парфюм*'], ['sovun', 'sovun* мыло'], ['krem', 'krem kremi крем'], ['lampa', 'lampa* лампа лампочк*'],
]
const SKIP = /ayol|bolalar|детск|женск|g'ilof|чехол|himoya/ // rasmga mos kelmaydigan turlari
const cache = new Map<string, string | null>()
export function stockPhoto(name: string): string | null {
  const hit = cache.get(name)
  if (hit !== undefined) return hit
  const s = name.toLowerCase().replace(/[‘’ʻʼ`]/g, "'").replace(/ko'k choy/, "ko'k-choy")
  const words = s.split(/[^a-zа-яё0-9'-]+/).filter(Boolean)
  const r = SKIP.test(s) ? undefined : RULES.find(([, p]) => p.split(' ').some((x) => x.endsWith('*') ? words.some((w) => w.startsWith(x.slice(0, -1))) : words.includes(x)))
  const url = r ? `/tovar/${r[0]}.${r[0] === 'iphone' ? 'png' : 'jpg'}` : null
  cache.set(name, url)
  return url
}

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
