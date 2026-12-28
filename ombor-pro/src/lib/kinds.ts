// Do'kon turiga qarab dastur o'zgaradi: kiyimda o'lcham, telefonda xotira, dorixonada muddat va h.k.

export interface SizeSet { id: string; label: string; list: string[] }
export interface Field { key: string; label: string; ph?: string; opts?: string[]; num?: boolean; suffix?: string; when?: [string, string] }
/** Maydon ko'rsatiladimi (masalan IMEI faqat b/u telefonda) */
export const fieldOn = (f: Field, attrs: Record<string, string>) => !f.when || attrs[f.when[0]] === f.when[1]
export interface Cat {
  id: string
  label: string
  variants?: boolean     // shu turkumda variant (o'lcham/xotira/hajm) so'raladimi
  unit?: string          // odatiy birlik
  example?: string       // nom uchun misol
  fields?: string[]      // qaysi qo'shimcha maydonlar (Kind.fields ichidan)
  szSet?: string         // shu turkumda odatiy o'lcham ro'yxati
}
export interface Kind {
  type: string
  variant: string        // variant nomi: O'lcham / Xotira / Hajm
  sizes: SizeSet[]       // bo'sh bo'lsa variant so'ralmaydi
  colors: boolean
  scale: boolean
  expiry: boolean        // yaroqlilik muddati
  installment: boolean   // muddatli to'lov (bo'lib to'lash)
  units: string[]
  unit: string
  example: string
  cats: Cat[]
  fields: Field[]
  pack?: boolean         // hajm yoki og'irlik idishda yozilgan: 1,5 l, 500 g. Istalgan turkumda so'rash mumkin
}

/* ---------- O'lcham va variant ro'yxatlari ---------- */
const CLOTH: SizeSet[] = [
  { id: 'kiyim', label: 'Harf', list: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL'] },
  { id: 'raqam', label: 'Raqam', list: ['40', '42', '44', '46', '48', '50', '52', '54', '56', '58', '60'] },
  { id: 'poyabzal', label: 'Oyoq kiyim', list: ['35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46'] },
  { id: 'bola', label: "Bolalar (bo'y)", list: ['80', '86', '92', '98', '104', '110', '116', '122', '128', '134', '140', '146', '152'] },
]
const MEMORY: SizeSet[] = [
  { id: 'xotira', label: 'Android (RAM/xotira)', list: ['2/32', '3/64', '4/64', '4/128', '6/128', '8/128', '8/256', '12/256', '12/512', '16/512', '16/1TB'] },
  { id: 'iphone', label: 'iPhone, planshet', list: ['64 GB', '128 GB', '256 GB', '512 GB', '1 TB'] },
]
const VOLUME: SizeSet[] = [{ id: 'hajm', label: 'Hajm', list: ['10 ml', '30 ml', '50 ml', '75 ml', '100 ml', '150 ml', '200 ml', '250 ml', '400 ml', '500 ml', '1 l'] }]
const PACK: SizeSet[] = [
  { id: 'hajm', label: 'Litr', list: ['0,25 l', '0,33 l', '0,5 l', '1 l', '1,5 l', '2 l', '2,5 l', '5 l'] },
  { id: 'vazn', label: 'Kilo', list: ['50 g', '100 g', '200 g', '400 g', '500 g', '900 g', '1 kg', '2 kg', '5 kg', '10 kg', '25 kg'] },
]
/** "1.5", "1.5л", "500ML" → "1,5 l", "500 ml". Tushunarsiz bo'lsa, yozilgani qoladi */
export function packSize(v: string, set = 'hajm'): string {
  const s = v.trim().toLowerCase().replace(/\s+/g, ' '), m = /^(\d+(?:[.,]\d+)?)\s*(ml|мл|millilitr|l|л|litr|литр|lt|kg|кг|kilo|g|г|gr|гр|gramm)?\.?$/.exec(s)
  if (!m) return v.trim().slice(0, 20)
  const n = String(Number(m[1].replace(',', '.'))), u = m[2] ?? '', x = /^(ml|мл|milli)/.test(u) ? 'ml' : /^(l|л)/.test(u) ? 'l' : /^(kg|кг|kilo)/.test(u) ? 'kg' : u ? 'g' : set === 'vazn' ? (Number(n) >= 30 ? 'g' : 'kg') : Number(n) >= 30 ? 'ml' : 'l'
  return Number(n) > 0 ? n.replace('.', ',') + ' ' + x : ''
}
/** O'lchamlar tartibi: ro'yxatdagi o'rni yoki haqiqiy kattaligi (500 ml < 1 l) */
export function sizeRank(list: string[], z: string | null): number {
  const v = (z ?? '').trim(), i = list.findIndex((x) => x.toLowerCase() === v.toLowerCase()), m = /^(\d+(?:[.,]\d+)?)\s*(ml|l|g|kg)?$/i.exec(v)
  if (m) { const n = parseFloat(m[1].replace(',', '.')), u = m[2]?.toLowerCase(); return u ? n * (u === 'l' || u === 'kg' ? 1000 : 1) : i < 0 ? 1000 + n : i }
  return i < 0 ? 5000 : i
}
const RING: SizeSet[] = [{ id: 'uzuk', label: "Uzuk o'lchami", list: ['15', '15,5', '16', '16,5', '17', '17,5', '18', '18,5', '19', '19,5', '20', '21', '22'] }]
const PIPE: SizeSet[] = [{ id: 'diam', label: 'Diametr', list: ['1/2"', '3/4"', '1"', '16 mm', '20 mm', '25 mm', '32 mm', '40 mm', '50 mm', '110 mm'] }]

/* ---------- Qo'shimcha maydonlar ---------- */
const F = {
  kafolat: { key: 'kafolat', label: 'Kafolat', ph: '12', num: true, suffix: 'oy' },
  holat: { key: 'holat', label: 'Holati', opts: ['Yangi', 'B/u'] },
  imei: { key: 'imei', label: 'IMEI', ph: '15 xonali raqam', when: ['holat', 'B/u'] as [string, string] },
  model: { key: 'model', label: 'Model', ph: 'masalan: WM-7520' },
  artikul: { key: 'artikul', label: 'Artikul / OEM', ph: 'masalan: 96440420' },
  mashina: { key: 'mashina', label: 'Qaysi mashinaga', ph: 'Cobalt, Nexia 3, Gentra' },
  seriya: { key: 'seriya', label: 'Seriya', ph: 'qutida yozilgan' },
  ishlab: { key: 'ishlab', label: 'Ishlab chiqaruvchi', ph: 'masalan: Nika Pharm' },
  doza: { key: 'doza', label: 'Dozasi', ph: '500 mg' },
  retsept: { key: 'retsept', label: 'Retsept', opts: ['Retseptsiz', 'Retsept bilan'] },
  proba: { key: 'proba', label: 'Proba', opts: ['585', '750', '875', '925', '999', '375'] },
  gramm: { key: 'gramm', label: "Og'irligi", ph: '3,46', num: true, suffix: 'gr' },
  tosh: { key: 'tosh', label: 'Toshi', ph: 'fianit, olmos…' },
  material: { key: 'material', label: 'Material', ph: "yog'och, LDSP…" },
  olcham: { key: 'olcham', label: "O'lchami", ph: '200×90 sm' },
  eni: { key: 'eni', label: 'Eni', ph: '150', num: true, suffix: 'sm' },
  tarkib: { key: 'tarkib', label: 'Tarkibi', ph: 'paxta 100%' },
  muallif: { key: 'muallif', label: 'Muallif', ph: 'kitob uchun' },
  yosh: { key: 'yosh', label: 'Yoshi', opts: ['0+', '1+', '3+', '5+', '7+', '10+', '14+'] },
  brend: { key: 'brend', label: 'Brend', ph: 'masalan: Samsung' },
  qopkg: { key: 'qopkg', label: "Qopdagi og'irlik", ph: '50', num: true, suffix: 'kg' },
  mamlakat: { key: 'mamlakat', label: 'Qayerda ishlangan', ph: "O'zbekiston, Turkiya…" },
} satisfies Record<string, Field>
type FK = keyof typeof F
const pick = (...k: FK[]) => k.map((x) => F[x])

const ALL = ['dona', 'kg', 'gramm', 'litr', 'metr', 'm2', 'm3', 'qop', 'tonna', 'rulon', 'list', 'quti', 'pachka', 'toplam', 'juft', 'flakon', 'bog']

const base = (type: string, o: Partial<Kind>): Kind => ({
  type, variant: "O'lcham", sizes: [], colors: false, scale: false, expiry: false, installment: false,
  units: ['dona', 'quti', 'toplam'], unit: 'dona', example: 'Tovar nomi', cats: [], fields: [], ...o,
})

export function kindOf(type: string): Kind {
  switch (type) {
    case 'kiyim': return base(type, {
      sizes: CLOTH, colors: true, units: ['dona', 'juft', 'toplam'], example: "Erkaklar ko'ylagi",
      fields: pick('tarkib', 'brend', 'mamlakat'),
      cats: [
        { id: 'erkak', label: 'Erkaklar', variants: true, fields: ['tarkib', 'brend'] },
        { id: 'ayol', label: 'Ayollar', variants: true, example: "Ayollar ko'ylagi", fields: ['tarkib', 'brend'] },
        { id: 'bola', label: 'Bolalar', variants: true, szSet: 'bola', example: 'Bolalar kostyumi', fields: ['tarkib', 'brend'] },
        { id: 'poyabzal', label: 'Poyabzal', variants: true, szSet: 'poyabzal', unit: 'juft', example: 'Krossovka', fields: ['brend', 'mamlakat'] },
        { id: 'aks', label: 'Aksessuar', example: 'Kamar, sumka', fields: ['brend'] },
      ],
    })
    case 'sport': return base(type, {
      sizes: CLOTH, colors: true, units: ['dona', 'juft', 'toplam', 'quti'], example: "Futbol to'pi", fields: pick('brend'),
      cats: [
        { id: 'kiyim', label: 'Sport kiyim', variants: true, example: 'Sport kostyum', fields: ['brend'] },
        { id: 'poyabzal', label: 'Poyabzal', variants: true, szSet: 'poyabzal', unit: 'juft', example: 'Butsa', fields: ['brend'] },
        { id: 'jihoz', label: 'Jihozlar', example: 'Gantel 5 kg', fields: ['brend'] },
      ],
    })
    case 'tel': return base(type, { installment: true,
      variant: 'Xotira', sizes: MEMORY, colors: true, units: ['dona', 'toplam'], example: 'Samsung Galaxy A15',
      fields: pick('kafolat', 'holat', 'imei'),
      cats: [
        { id: 'telefon', label: 'Telefonlar', variants: true, example: 'Samsung Galaxy A15', fields: ['kafolat', 'holat', 'imei'] },
        { id: 'planshet', label: 'Planshet va soat', variants: true, example: 'iPad 10', fields: ['kafolat', 'holat'] },
        { id: 'aks', label: 'Zaryadlovchi va kabel', example: 'Zaryadlovchi 25W, Type-C', fields: ['kafolat'] },
        { id: 'quloq', label: 'Quloqchin va kolonka', example: 'AirPods Pro 2', fields: ['kafolat'] },
        { id: 'chexol', label: "G'ilof va oyna", example: "iPhone 13 g'ilofi", fields: [] },
      ],
    })
    case 'maishiy': return base(type, { installment: true,
      colors: true, units: ['dona', 'toplam'], example: 'Changyutgich Artel', fields: pick('model', 'kafolat', 'brend'),
      cats: [
        { id: 'katta', label: 'Katta texnika', example: 'Muzlatkich Samsung', fields: ['model', 'kafolat'] },
        { id: 'kichik', label: 'Kichik texnika', example: 'Choynak Philips', fields: ['model', 'kafolat'] },
        { id: 'tv', label: 'Televizor va audio', example: 'Televizor 43"', fields: ['model', 'kafolat'] },
        { id: 'aks', label: 'Ehtiyot qism', example: 'Filtr', fields: ['model'] },
      ],
    })
    case 'oziq': return base(type, {
      pack: true, variant: 'Hajm', sizes: PACK, scale: true, expiry: true, units: ['dona', 'kg', 'litr', 'quti', 'pachka', 'qop'], example: 'Guruch Lazer', fields: pick('brend'),
      cats: [
        { id: 'bakaleya', label: 'Bakaleya', unit: 'kg', example: 'Guruch Lazer' },
        { id: 'sut', label: 'Sut mahsulotlari', example: 'Qatiq 1 l' },
        { id: 'gosht', label: "Go'sht va kolbasa", unit: 'kg', example: "Mol go'shti" },
        { id: 'meva', label: 'Meva-sabzavot', unit: 'kg', example: 'Pomidor' },
        { id: 'non', label: 'Non va shirinlik', example: 'Patir non' },
        { id: 'ichimlik', label: 'Ichimliklar', example: 'Coca-Cola', variants: true, szSet: 'hajm' },
        { id: 'kimyo', label: 'Maishiy kimyo', example: 'Ariel 3 kg', fields: ['brend'] },
      ],
    })
    case 'xojalik': return base(type, {
      pack: true, variant: 'Hajm', sizes: PACK, units: ['dona', 'quti', 'toplam', 'litr', 'pachka'], example: 'Idish yuvish vositasi', fields: pick('brend'),
      cats: [
        { id: 'idish', label: 'Idish-tovoq', example: 'Choynak 1 l' },
        { id: 'tozalash', label: 'Tozalash vositalari', example: 'Fairy 500 ml', fields: ['brend'] },
        { id: 'uy', label: 'Uy jihozlari', example: "Gilam yo'lak" },
        { id: 'plastik', label: 'Plastik buyumlar', example: 'Chelak 10 l' },
      ],
    })
    case 'qurilish': return base(type, {
      units: ['dona', 'qop', 'kg', 'tonna', 'm2', 'm3', 'metr', 'rulon', 'list', 'litr', 'quti'], example: 'Sement M400', fields: pick('brend', 'qopkg'),
      cats: [
        { id: 'quruq', label: 'Sement va aralashma', unit: 'qop', example: 'Sement M400, 50 kg', fields: ['qopkg', 'brend'] },
        { id: 'gisht', label: "G'isht va blok", example: 'Gazoblok 600×300×200' },
        { id: 'boyoq', label: "Bo'yoq va lak", unit: 'litr', example: "Emulsiya bo'yoq 10 l", fields: ['brend'] },
        { id: 'metall', label: 'Armatura va metall', unit: 'metr', example: 'Armatura 12 mm' },
        { id: 'pol', label: 'Pol va devor', unit: 'm2', example: 'Kafel 30×60' },
        { id: 'asbob', label: 'Asbob-uskuna', example: 'Drel Bosch', fields: ['brend'] },
        { id: 'mix', label: 'Mix va mahkamlagich', unit: 'kg', example: 'Mix 100 mm' },
      ],
    })
    case 'santexnika': return base(type, {
      variant: 'Diametr', sizes: PIPE, units: ['dona', 'metr', 'toplam', 'quti', 'rulon'], example: 'Kran 1/2"', fields: pick('brend', 'kafolat'),
      cats: [
        { id: 'quvur', label: 'Quvur va fitinglar', variants: true, unit: 'metr', example: 'PPR quvur', fields: ['brend'] },
        { id: 'kran', label: 'Kran va smesitel', example: 'Smesitel oshxona', fields: ['brend', 'kafolat'] },
        { id: 'elektr', label: 'Kabel va elektr', unit: 'metr', example: 'Kabel VVG 3×2,5', fields: ['brend'] },
        { id: 'chiroq', label: 'Chiroq va rozetka', example: 'LED lampa 12W', fields: ['brend'] },
      ],
    })
    case 'mato': return base(type, {
      colors: true, units: ['metr', 'dona', 'rulon', 'kg'], unit: 'metr', example: 'Atlas', fields: pick('eni', 'tarkib', 'mamlakat'),
      cats: [
        { id: 'milliy', label: 'Atlas va adras', example: 'Atlas', fields: ['eni', 'tarkib'] },
        { id: 'kostyum', label: 'Kostyumbop', example: 'Gabardin', fields: ['eni', 'tarkib'] },
        { id: 'parda', label: 'Pardabop', example: 'Tyul', fields: ['eni'] },
        { id: 'trikotaj', label: 'Trikotaj', example: 'Kulirka', fields: ['eni', 'tarkib'] },
      ],
    })
    case 'avto': return base(type, {
      units: ['dona', 'litr', 'juft', 'toplam', 'metr'], example: 'Moy filtri', fields: pick('artikul', 'mashina', 'brend'),
      cats: [
        { id: 'moy', label: 'Moy va suyuqlik', unit: 'litr', example: 'Moy 5W-30, 4 l', fields: ['brend', 'mashina'] },
        { id: 'filtr', label: 'Filtrlar', example: 'Havo filtri', fields: ['artikul', 'mashina', 'brend'] },
        { id: 'tormoz', label: 'Tormoz va yurish qismi', example: 'Tormoz kolodkasi', fields: ['artikul', 'mashina', 'brend'] },
        { id: 'elektr', label: 'Elektr va akkumulyator', example: 'Akkumulyator 60 Ah', fields: ['artikul', 'mashina', 'brend'] },
        { id: 'shina', label: 'Shina va disk', example: 'Shina 185/65 R15', fields: ['brend'] },
        { id: 'aks', label: 'Aksessuarlar', example: 'Gilamcha', fields: ['mashina'] },
      ],
    })
    case 'kosmetika': return base(type, {
      variant: 'Hajm', sizes: VOLUME, colors: true, expiry: true, units: ['dona', 'flakon', 'toplam'], example: 'Atir 50 ml', fields: pick('brend', 'mamlakat'),
      cats: [
        { id: 'atir', label: 'Atirlar', variants: true, example: 'Chanel №5', fields: ['brend'] },
        { id: 'teri', label: 'Teri parvarishi', variants: true, example: 'Yuz kremi', fields: ['brend'] },
        { id: 'soch', label: 'Soch uchun', variants: true, example: 'Shampun', fields: ['brend'] },
        { id: 'dekor', label: 'Pardoz', example: "Lab bo'yog'i", fields: ['brend'] },
        { id: 'gigiyena', label: 'Gigiyena', example: 'Tish pastasi', fields: ['brend'] },
      ],
    })
    case 'dorixona': return base(type, {
      expiry: true, units: ['quti', 'dona', 'flakon', 'pachka'], unit: 'quti', example: 'Paratsetamol 500 mg', fields: pick('doza', 'seriya', 'ishlab', 'retsept'),
      cats: [
        { id: 'dori', label: 'Dorilar', example: 'Paratsetamol 500 mg', fields: ['doza', 'seriya', 'ishlab', 'retsept'] },
        { id: 'vitamin', label: 'Vitaminlar', example: 'Vitamin C', fields: ['doza', 'seriya', 'ishlab'] },
        { id: 'tibbiy', label: 'Tibbiy buyumlar', unit: 'dona', example: 'Shprits 5 ml', fields: ['seriya', 'ishlab'] },
        { id: 'gigiyena', label: 'Gigiyena va bola', unit: 'dona', example: 'Taglik', fields: ['ishlab'] },
      ],
    })
    case 'zargarlik': return base(type, { installment: true,
      sizes: RING, units: ['dona', 'gramm', 'juft'], example: 'Tilla uzuk', fields: pick('proba', 'gramm', 'tosh'),
      cats: [
        { id: 'uzuk', label: 'Uzuklar', variants: true, example: 'Tilla uzuk', fields: ['proba', 'gramm', 'tosh'] },
        { id: 'sirga', label: "Sirg'alar", unit: 'juft', example: "Tilla sirg'a", fields: ['proba', 'gramm', 'tosh'] },
        { id: 'zanjir', label: 'Zanjir va kulon', example: 'Zanjir 50 sm', fields: ['proba', 'gramm'] },
        { id: 'bilak', label: 'Bilaguzuk', example: 'Bilaguzuk', fields: ['proba', 'gramm', 'tosh'] },
        { id: 'soat', label: 'Soatlar', example: "Qo'l soati", fields: [] },
      ],
    })
    case 'mebel': return base(type, { installment: true,
      colors: true, units: ['dona', 'toplam'], example: 'Yotoq 2 kishilik', fields: pick('material', 'olcham', 'mamlakat'),
      cats: [
        { id: 'yotoq', label: 'Yotoqxona', example: 'Yotoq 160×200', fields: ['material', 'olcham'] },
        { id: 'oshxona', label: 'Oshxona', example: 'Stol va 4 ta stul', fields: ['material', 'olcham'] },
        { id: 'yumshoq', label: 'Yumshoq mebel', example: 'Divan', fields: ['material', 'olcham'] },
        { id: 'ofis', label: 'Ofis', example: 'Ofis kreslosi', fields: ['material'] },
      ],
    })
    case 'kanselyariya': return base(type, {
      units: ['dona', 'pachka', 'quti', 'toplam'], example: 'Daftar 48 varaq', fields: pick('brend', 'muallif'),
      cats: [
        { id: 'kitob', label: 'Kitoblar', example: "O'tkan kunlar", fields: ['muallif'] },
        { id: 'daftar', label: "Daftar va qog'oz", example: 'Daftar 48 varaq', fields: ['brend'] },
        { id: 'ruchka', label: 'Ruchka va qalam', example: "Ruchka ko'k", fields: ['brend'] },
        { id: 'maktab', label: 'Maktab buyumlari', example: 'Ryukzak', fields: ['brend'] },
      ],
    })
    case 'oyinchoq': return base(type, {
      colors: true, units: ['dona', 'toplam', 'quti'], example: 'Konstruktor', fields: pick('yosh', 'brend', 'mamlakat'),
      cats: [
        { id: 'chaqaloq', label: 'Chaqaloqlar uchun', example: 'Shaqildoq', fields: ['yosh'] },
        { id: 'konstruktor', label: 'Konstruktor va boshqotirma', example: 'Konstruktor', fields: ['yosh', 'brend'] },
        { id: 'qogirchoq', label: "Qo'g'irchoq va mashina", example: 'Mashina pultli', fields: ['yosh'] },
        { id: 'sport', label: "Sport o'yinlar", example: 'Velosiped', fields: ['yosh'] },
      ],
    })
    case 'gul': return base(type, {
      colors: true, units: ['dona', 'bog', 'toplam'], example: 'Atirgul qizil', fields: pick('mamlakat'),
      cats: [
        { id: 'gul', label: 'Gullar', example: 'Atirgul qizil', fields: ['mamlakat'] },
        { id: 'guldasta', label: 'Guldastalar', example: 'Guldasta 25 ta', fields: [] },
        { id: 'tuvak', label: 'Tuvakdagi gullar', example: 'Orxideya', fields: [] },
        { id: 'sovga', label: "Sovg'alar", example: "Sovg'a qutisi", fields: [] },
      ],
    })
    case 'boshqa': return base(type, { pack: true, variant: 'Hajm', sizes: PACK, installment: true, colors: true, scale: true, expiry: true, units: ALL, fields: pick('brend', 'kafolat') })
    default: return base(type, {})
  }
}

/** Tanlangan turkumga qarab: variant so'raladimi, qaysi maydonlar, misol, odatiy birlik */
export function catInfo(k: Kind, catId: string | null | undefined) {
  const c = k.cats.find((x) => x.id === catId) ?? null
  const variants = k.sizes.length > 0 && (c ? !!c.variants : !k.cats.length && !k.pack)
  const fields = c ? (c.fields ? k.fields.filter((f) => c.fields!.includes(f.key)) : []) : k.fields
  return { cat: c, variants, fields, example: c?.example ?? k.example, unit: c?.unit ?? k.unit }
}
export const catLabel = (k: Kind, id: string | null | undefined) => k.cats.find((c) => c.id === id)?.label ?? null

/** Mahsulotning qisqa tavsifi: "4/128 · qora · Kafolat 12 oy" */
export function describe(k: Kind, p: { size: string | null; color: string | null; attrs?: Record<string, string> }, withSize = true) {
  const out: string[] = []
  if (withSize && p.size) out.push(p.size)
  if (p.color) out.push(p.color)
  for (const f of k.fields) {
    const v = p.attrs?.[f.key]
    if (!v) continue
    out.push(f.suffix ? `${f.label.toLowerCase()} ${v} ${f.suffix}` : f.opts ? v : `${f.label.toLowerCase()}: ${v}`)
  }
  return out.join(' · ')
}

/** Yaroqlilik muddati holati: qancha kun qoldi */
export function expiryState(d: string | null | undefined): { days: number; tone: 'bad' | 'warn' | 'ok' } | null {
  if (!d) return null
  const days = Math.ceil((new Date(d + 'T00:00:00').getTime() - new Date(new Date().toDateString()).getTime()) / 86400000)
  return { days, tone: days < 0 ? 'bad' : days <= 30 ? 'warn' : 'ok' }
}
export const expiryText = (d: string | null | undefined) => {
  const s = expiryState(d); if (!s) return ''
  if (s.days < 0) return "Muddati o'tgan"
  if (s.days === 0) return 'Bugun tugaydi'
  if (s.days <= 30) return `${s.days} kun qoldi`
  const [y, m, dd] = d!.split('-'); return `${dd}.${m}.${y} gacha`
}

type OwnCat = { id: string; name: string }
/** Do'kon o'zi qo'shgan yoki nomini o'zgartirgan kategoriyalar bilan */
export const shopCats = (b: Kind, own: OwnCat[]): Cat[] => [...b.cats.map((c) => ({ ...c, label: own.find((o) => o.id === c.id)?.name ?? c.label })), ...own.filter((o) => !b.cats.some((c) => c.id === o.id)).map((o) => ({ id: o.id, label: o.name, variants: b.sizes.length > 0 && !b.pack, fields: b.fields.map((f) => f.key) }))]

/** Nomiga qarab kategoriya: "kola" yozilsa, "Ichimliklar" o'zi tanlanadi. Faqat oziq-ovqat do'konida */
const GUESS: [string, RegExp][] = [
  ['sut', /saryog|muzqaymoq|tvorog|qaymoq|smetana|kefir|qatiq|pishloq|yogurt|^sut\b|\bsuti?$|сливочн|молоко|(^| )сыр|кефир|сметана|творог|йогурт/],
  ['gosht', /go'sht|kolbasa|sosiska|qiyma|tovuq|baliq|мясо|говядин|колбас|сосиск|куриц|рыба/],
  ['ichimlik', /kola|cola|pepsi|пепси|кола|fanta|фанта|sprite|спрайт|sharbat|(^| )сок( |$)|\bsok\b|limonad|лимонад|kompot|компот|ayron|айран|kvas|квас|energetik|adrenalin|flash|red ?bull|\bsuv\b|вода|mineral|fuse|lipton ice|mojito|мохито|dinay|bliss/],
  ['kimyo', /sovun|мыло|shampun|шампун|poroshok|порошок|ariel|persil|tide|fairy|gel\b|гель|domestos|salfetka|салфетк|pasta tish|tish pasta/],
  ['non', /\bnon\b|patir|bulochka|pechenye|печень|shokolad|шоколад|konfet|конфет|tort|торт|vafli|вафл|хлеб|kruassan/],
  ['meva', /\bolma(si)?\b|banan|uzum\b|tarvuz|qovun|pomidor|bodring|kartoshka|piyoz|sabzi|karam|limon\b|apelsin|mandarin|anor\b|nok\b|shaftoli|o'rik|gilos|qulupnay|sarimsoq|ko'kat|яблок|банан|огурц|помидор|картош|(^| )лук( |$)|морков/],
]
export function guessCat(k: Kind, name: string): string | null {
  if (k.type !== 'oziq') return null
  const s = name.toLowerCase().replace(/[‘’ʻʼ`]/g, "'"), id = GUESS.find(([, r]) => r.test(s))?.[0]
  return id && k.cats.some((c) => c.id === id) ? id : null
}
