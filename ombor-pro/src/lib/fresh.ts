import { useEffect, useRef } from 'react'

/** Sahifadagi ma'lumot o'zi yangilanib turadi: vaqti-vaqti bilan, sahifaga qaytilganda, savdodan keyin va internet kelganda.
 *  Odam "yangilash" tugmasini bosishi shart emas. load xatoni o'zi indamay yutishi kerak. */
export function useFresh(load: () => unknown, ms = 60000) {
  const f = useRef(load); f.current = load
  useEffect(() => {
    let last = Date.now()
    const go = () => { if (document.hidden || !navigator.onLine) return; last = Date.now(); void f.current() }
    const back = () => { if (Date.now() - last > 3000) go() }, t = window.setInterval(go, ms), EV = ['focus', 'pageshow', 'online'], NOW = ['ombor-sold', 'ombor-web-new']
    document.addEventListener('visibilitychange', back); EV.forEach((e) => window.addEventListener(e, back)); NOW.forEach((e) => window.addEventListener(e, go))
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); EV.forEach((e) => window.removeEventListener(e, back)); NOW.forEach((e) => window.removeEventListener(e, go)) }
  }, [ms])
}
