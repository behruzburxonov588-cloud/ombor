// Internet bir lahza uzilganda sayt darrov xato bermasin: o'qish so'rovlari o'zi qayta urinadi.
// Yozadigan so'rovlar (savdo, to'lov, buyurtma) hech qachon o'zi takrorlanmaydi, aks holda ish ikki marta yozilishi mumkin.
const READ = /\/rest\/v1\/rpc\/((product_list|branch_list|net_board|stock_net|transfer_list|staff_list|customer_list|customer_card|customer_find|alerts|backup_list|backup_get|support_mine|admin_board|web_branches|v2_[a-z]+)|web_(open|store|catalog|quote|me|my_orders|chat|chat_new|admin|items|poll|orders_list|customers_list|chat_list|chat_open|stats|admin_list)|debt_book|debt_ledger|day_report|profit_report|product_stats|admin_codes|register_device)$/
const RPC = /\/rest\/v1\/rpc\//
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function once(input: RequestInfo | URL, init: RequestInit | undefined, ms: number) {
  if (!ms) return fetch(input, init)
  const c = new AbortController(), up = init?.signal, stop = () => c.abort(up?.reason)
  if (up?.aborted) stop(); else up?.addEventListener('abort', stop)
  const t = setTimeout(() => c.abort(new Error('timeout')), ms)
  try { return await fetch(input, { ...init, signal: c.signal }) } finally { clearTimeout(t); up?.removeEventListener('abort', stop) }
}

export const steady: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, path = url.split('?')[0], m = (init?.method ?? 'GET').toUpperCase()
  const read = m === 'GET' || m === 'HEAD' || READ.test(path)
  if (!read) return once(input, init, RPC.test(path) ? 30000 : 0)
  for (let i = 0; ; i++) {
    try { const r = await once(input, init, 15000); if (i >= 2 || ![502, 503, 504].includes(r.status)) return r } catch (e) { if (i >= 2 || init?.signal?.aborted) throw e }
    await wait(500 * (i + 1) ** 2)
  }
}

/** Sayt yangilangach, ochiq turgan oyna eski faylni topolmaydi: bir marta o'zi yangilanadi. Savat va kiritilganlar saqlanadi */
export let renewing = false
export function watchUpdate() {
  addEventListener('vite:preloadError', () => {
    const k = 'ombor-yangilandi', last = Number(sessionStorage.getItem(k) ?? 0)
    if (!navigator.onLine || Date.now() - last < 30000) return
    sessionStorage.setItem(k, String(Date.now())); renewing = true
    // Yangilanish paytida keshga noto'g'ri tushib qolgan fayl bo'lsa, qayta olinadi
    const files = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.startsWith(location.origin + '/assets/')).slice(-15)
    Promise.race([Promise.allSettled(files.map((n) => fetch(n, { cache: 'reload' }))), new Promise((ok) => setTimeout(ok, 5000))]).then(() => location.reload())
  })
}

/** Yangi versiya chiqqanini o'zi biladi va hech kimga xalaqit bermaydigan paytda almashadi:
 *  odam biror narsa yozayotgan, oyna ochiq turgan yoki chek chiqayotgan bo'lsa kutadi. */
export function watchVersion() {
  const mine = [...document.scripts].map((s) => s.src).find((s) => /\/assets\/index-[\w-]+\.js/.test(s)); if (!mine) return
  let ready = false, wrote = false, path = location.pathname, moved = Date.now(), asked = Date.now(), left = 0
  const busy = () => wrote || !!document.querySelector('.overlay, .modal-wrap, .sheet, [role="dialog"], html.chatting') || !navigator.onLine
  const swap = () => { if (ready && !busy()) location.reload() }
  const check = async () => {
    if (location.pathname !== path) { path = location.pathname; wrote = false }
    if (!ready && document.visibilityState === 'visible' && Date.now() - asked > 120000) {
      asked = Date.now()
      try { const t = await (await fetch('/', { cache: 'no-store' })).text(), m = /\/assets\/index-[\w-]+\.js/.exec(t); ready = !!m && !mine.endsWith(m[0]) } catch { /* keyingi safar */ }
    }
    // Kassa kun bo'yi ochiq turadi: savati saqlanadi, shuning uchun besh daqiqa tinch tursa almashsa bo'ladi
    if (wrote && (path === '/' || path === '/savdo') && Date.now() - moved > 300000) wrote = false
    if (Date.now() - moved > 45000) swap()
  }
  for (const e of ['input', 'change']) addEventListener(e, () => { wrote = true }, { capture: true, passive: true })
  for (const e of ['pointerdown', 'keydown', 'scroll', 'touchstart']) addEventListener(e, () => { moved = Date.now() }, { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { left = Date.now(); return } if (Date.now() - left > 180000) swap(); void check() })
  setInterval(check, 15000)
}
