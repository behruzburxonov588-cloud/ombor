// Rasmi yo'q oddiy tovarlar uchun namunaviy rasm (public/tovar, manbasi: manbalar.html).
// Yulduzcha: so'z shunday boshlansa yetarli. Yulduzchasiz: so'z aynan shunday bo'lishi kerak.
const RULES: [string, string][] = [
  ['saryog', "saryog'* сливочн*"], ['tuxum', 'tuxum* яйц*'], ['muzqaymoq', 'muzqaymoq* морожен*'], ['sharbat', 'sharbat* сок'],
  ['iphone', 'iphone'], ['shokolad', 'shokolad* шоколад*'], ['pechenye', 'pechenye* печень*'], ['konfet', 'konfet* конфет*'],
  ['cola', 'coca* kola кола'], ['guruch', 'guruch* рис'], ['kartoshka', 'kartoshka* картош* картоф*'], ['pomidor', 'pomidor* помидор*'],
  ['shakar', 'shakar сахар'], ['yog', "yog' yog'i масло"], ['qatiq', 'qatiq* yogurt* йогурт*'], ['un', 'un мука'],
  ['koktea', "ko'k-choy"], ['choy', 'choy choyi чай'], ['kofe', 'kofe* qahva* кофе'], ['non', 'non хлеб'], ['sut', 'sut молоко'],
  ['piyoz', 'piyoz* лук'], ['gosht', "go'sht* mol-go'shti говядин*"], ['makaron', 'makaron* spagetti* макарон*'], ['suv', 'suv вода'],
  ['bodring', 'bodring* огур*'], ['pishloq', 'pishloq* сыр'], ['kolbasa', 'kolbasa* колбас*'], ['asal', 'asal мёд мед'], ['banan', 'banan* банан*'],
  ['uzum', 'uzum виноград*'], ['tarvuz', 'tarvuz* арбуз*'], ['quloq', 'airpods* quloqchin* наушник*'], ['zaryad', 'zaryad* зарядк* зарядн*'],
  ['kabel', 'kabel* кабел*'], ['futbolka', 'futbolka* футболк*'], ['jins', 'jins* джинс*'], ['shim', 'shim shimi брюки'], ['krossovka', 'krossovka* кроссовк*'],
  ['koylak', "ko'ylak ko'ylagi рубашк*"], ['kamar', 'kamar kamari ремень'], ['atir', 'atir* духи парфюм*'], ['sovun', 'sovun* мыло'], ['krem', 'krem kremi крем'], ['lampa', 'lampa* лампа лампочк*'],
  ['olma', 'olma olmasi olmalar олма яблоко яблоки'], // oxirida turadi: "olma sharbati" sharbat rasmini olsin
]
const SKIP = /ayol|bolalar|детск|женск|g'ilof|чехол|himoya|sirka|murabbo|уксус|варенье|yer olma/ // rasmga mos kelmaydigan turlari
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
