/** Rasmi yo'q tovar uchun chizilgan belgi: nomiga qarab idish, quti, meva yoki xalta chiqadi. Hech qaysi firmaning tovarini ko'rsatmaydi */
const KIND: [string, RegExp][] = [
  ['quti', /(^|\s)(sut|qatiq|kefir|smetana|qaymoq|yogurt|ayron|suzma)/],
  ['toza', /(^|\s)(poroshok|sovun|shampun|gel|tozala|oqart|krem|pasta)/],
  ['idish', /(^|\s)(pepsi|kola|cola|koka|coca|fanta|sprite|suv|sok|sharbat|ichimlik|limonad|choy|yog'|moy|energetik|kvas|sirka)/],
  ['non', /(^|\s)(non|lavash|bulka|pechen|tort|keks|somsa|patir|kulcha|baton)/],
  ['kiyim', /(^|\s)(ko'ylak|futbolka|shim|kurtka|kiyim|sviter|xudi|kostyum|palto)/],
  ['meva', /(^|\s)(olma|nok|anor|uzum|banan|apelsin|mandarin|limon|shaftoli|o'rik|gilos|qulupnay|qovun|tarvuz|meva|sabzi|pomidor|bodring|kartoshka|piyoz|karam|baqlajon)/],
]
const ART: Record<string, React.ReactNode> = {
  idish: <><path className="b" d="M27 9h10v8c0 5 7 7 7 15v23a5 5 0 0 1-5 5H25a5 5 0 0 1-5-5V32c0-8 7-10 7-15z" /><path className="c" d="M20 36h24v13H20z" /><rect className="d" x="25" y="4" width="14" height="7" rx="2.5" /></>,
  quti: <><path className="b" d="M17 24h30v31a5 5 0 0 1-5 5H22a5 5 0 0 1-5-5z" /><path className="c" d="M17 24l7-12h16l7 12z" /><rect className="d" x="24" y="5" width="16" height="8" rx="2" /><circle className="c" cx="32" cy="42" r="8" /></>,
  toza: <><path className="b" d="M22 24h20l5 9v22a5 5 0 0 1-5 5H22a5 5 0 0 1-5-5V33z" /><path className="c" d="M17 38h30v13H17z" /><rect className="d" x="25" y="6" width="14" height="16" rx="3" /></>,
  non: <><path className="b" d="M6 37c0-13 11-20 26-20s26 7 26 20c0 11-9 13-26 13S6 48 6 37z" /><path className="s" d="M20 26l5 9M31 24l5 9M42 26l4 8" /></>,
  kiyim: <><path className="b" d="M22 10L6 20l6 12 7-4v30h26V28l7 4 6-12-16-10c-3 6-17 6-20 0z" /><path className="s" d="M26 40h12" /></>,
  meva: <><path className="b" d="M32 21c-7-6-21-3-21 12 0 14 10 27 16 27 2 0 3-1 5-1s3 1 5 1c6 0 16-13 16-27 0-15-14-18-21-12z" /><path className="d" d="M33 16c1-7 6-11 13-11 0 7-5 11-13 11z" /><path className="s" d="M19 34c0-4 2-7 5-8" /></>,
  xalta: <><path className="b" d="M12 22h40l3 33a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5z" /><path className="o" d="M23 30v-9a9 9 0 0 1 18 0v9" /><path className="s" d="M24 44c4 5 12 5 16 0" /></>,
}
export function Shakl({ name }: { name: string }) {
  const n = name.toLowerCase().replace(/[‘’ʻʼ`]/g, "'"), k = KIND.find(([, r]) => r.test(n))?.[0] ?? 'xalta'
  return <span className="pic none shk" aria-hidden><svg viewBox="0 0 64 64">{ART[k]}</svg></span>
}
