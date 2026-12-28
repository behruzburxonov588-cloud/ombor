import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { Qr } from '../components/Qr'
import { errText } from './err'
import { shopUrl } from './shared'
import { Sheet } from './bits'
import { useStore } from './ctx'

/** Hisobni boshqa telefonda ochish: shaxsiy havola va QR. Telefon raqamining o'zi kalit emas, aks holda raqamni bilgan odam yozishmani o'qib olardi */
export function KeyOut({ onClose }: { onClose: () => void }) {
  const s = useStore(), [k, setK] = useState<string | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), url = k ? `${shopUrl(s.slug)}#hisob=${k}` : ''
  const load = async (fresh?: boolean) => { if (busy) return; setBusy(true); setErr(''); try { const x = await s.api.myKey(fresh); if (!x) throw new Error("Havola tayyor bo'lmadi. Sahifani yangilab, qayta urining"); setK(x); if (fresh) s.say('Eski havola endi ishlamaydi') } catch (e) { setErr(errText(e)) } finally { setBusy(false) } }
  useEffect(() => { void load() }, [])
  const send = async () => { try { if (navigator.share) await navigator.share({ title: `${s.store.name}: mening hisobim`, url }); else { await navigator.clipboard.writeText(url); s.say('Havola nusxalandi') } } catch (e) { if ((e as Error).name !== 'AbortError') s.say("Nusxa olib bo'lmadi", { bad: true }) } }
  return <Sheet title="Boshqa telefonda ochish" onClose={onClose} foot={<button className="btn wide" disabled={!k || busy} onClick={send}><Icon name="link" size={19} />Havolani o'zimga yuborish</button>}><div className="kalit">
    <p className="lead">Ikkinchi telefon kamerasini shu yerga tuting. Hisobingiz, buyurtmalaringiz va yozishmalaringiz o'sha yerda ham ochiladi.</p>
    <div className="kalit-q" aria-busy={!k}>{k && <Qr url={url} label="Hisobingizni ochadigan QR kod" />}</div>
    {err && <p className="err" role="alert">{err} <button type="button" onClick={() => load()}>Qayta urinish</button></p>}
    <p className="hint">Bu havola hisobingizning kaliti, uni boshqa odamga bermang. Adashib yuborgan bo'lsangiz, bekor qiling: boshqa telefonlar bir soat ichida hisobdan chiqadi.</p>
    <button type="button" className="txtb" disabled={!k || busy} onClick={() => load(true)}>Eski havolani bekor qilish</button>
  </div></Sheet>
}
