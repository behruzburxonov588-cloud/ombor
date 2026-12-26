// Tarozini kompyuterga USB / COM orqali ulash (Chrome va Edge: Web Serial).
// Ko'p tarozilar og'irlikni matn qatorlari bilan yuboradi, masalan "ST,GS,  1.250kg".
// Shu qatordagi birinchi kasr sonni olamiz. 3 marta ketma-ket bir xil bo'lsa — barqaror.
// Ulanish butun dastur uchun bitta: sahifa yoki oyna almashsa ham uzilmaydi.
import { useEffect, useSyncExternalStore } from 'react'

type SerialPortLike = {
  open(o: { baudRate: number }): Promise<void>
  close(): Promise<void>
  readable: ReadableStream<Uint8Array> | null
}
type SerialLike = { requestPort(): Promise<SerialPortLike>; getPorts(): Promise<SerialPortLike[]>; addEventListener?(t: 'connect', f: () => void): void }

export const serialSupported = () => typeof navigator !== 'undefined' && 'serial' in navigator
const serial = () => (navigator as unknown as { serial: SerialLike }).serial

export function parseWeight(line: string): number | null {
  const m = line.replace(',', '.').match(/(-?\d+\.\d+|-?\d+)\s*(kg|g)?/i)
  if (!m) return null
  let v = parseFloat(m[1])
  if (m[2]?.toLowerCase() === 'g') v = v / 1000
  return Number.isFinite(v) ? Math.max(0, v) : null
}

interface ScaleState { weight: number; stable: boolean; connected: boolean; error: string }
const OFF: ScaleState = { weight: 0, stable: false, connected: false, error: '' }
let st = OFF, busy = false, wanted = false, stop: () => void = () => {}
const subs = new Set<() => void>()
const put = (x: Partial<ScaleState>) => { st = { ...st, ...x }; subs.forEach((f) => f()) }
const baudOf = () => Number(localStorage.getItem('ombor-scale-baud') || 9600)

async function run(port: SerialPortLike) {
  if (busy) return
  busy = true
  try {
    await port.open({ baudRate: baudOf() })
    const reader = port.readable!.getReader(), dec = new TextDecoder()
    let buf = '', last: number[] = []
    stop = () => { reader.cancel().catch(() => {}) }
    put({ connected: true, error: '' })
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        buf += dec.decode(value, { stream: true })
        const parts = buf.split(/[\r\n]+/); buf = parts.pop() ?? ''
        for (const p of parts) {
          const w = parseWeight(p); if (w === null) continue
          last = [...last.slice(-2), w]
          put({ weight: w, stable: last.length === 3 && last.every((x) => Math.abs(x - w) < 0.002) })
        }
      }
    } finally { reader.releaseLock(); await port.close().catch(() => {}) }
  } finally { busy = false; stop = () => {}; put({ connected: false, weight: 0, stable: false }) }
}
const FAIL = "Taroziga ulanib bo'lmadi. Simini va tarozi yoqilganini tekshiring."

/** Oldin ruxsat berilgan tarozi bo'lsa, o'zi ulanadi */
function auto() {
  if (!wanted || busy || !serialSupported()) return
  serial().getPorts().then((ports) => { if (ports[0]) return run(ports[0]) }).catch(() => put({ error: FAIL }))
}
if (serialSupported()) serial().addEventListener?.('connect', auto)

export async function connectScale() {
  wanted = true
  let port: SerialPortLike
  try { port = await serial().requestPort() } catch { return } // ro'yxat yopildi: bu xato emas
  try { await run(port) } catch { put({ error: FAIL }) }
}
export function disconnectScale() { wanted = false; stop(); put({ error: '' }) }

/** `on`: shu do'konda tarozi yoqilganmi. O'chiq bo'lsa hech narsaga ulanmaydi */
export function useScale(on: boolean): ScaleState {
  const s = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => st)
  useEffect(() => { if (on) { wanted = true; auto() } }, [on])
  return on ? s : OFF
}
