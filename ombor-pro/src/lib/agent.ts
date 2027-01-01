// Kompyuterdagi "Ombor Pro Print" dasturi bilan aloqa. Dastur faqat shu kompyuterning o'zida (127.0.0.1) eshitadi.
import { useSyncExternalStore } from 'react'
import { autoSetup, type PrintMode } from './printer'

const BASE = 'http://127.0.0.1:17801'
const TOKEN = 'ombor-print-token'
export const AGENT_FILE = '/dastur/OmborProPrint.exe'
/** Saytdagi dastur versiyasi (print-agent/OmborPrint.cs bilan bir xil bo'lishi kerak, sinov.mjs tekshiradi) */
export const AGENT_VERSION = '1.2.4'
export const isWindows = /Windows/i.test(navigator.userAgent)
export const isOld = (v: string) => { const n = (x: string) => x.split('.').reduce((a, b) => a * 1000 + (Number(b) || 0), 0); return !!v && n(v) < n(AGENT_VERSION) }

export interface AgentPrinter { name: string; driver: string; port: string; virtual: boolean; isDefault: boolean; ready: boolean; state: 'ready' | 'printing' | 'offline' | 'error'; message: string; dpi: number; jobs: number
  /** USB orqali drayversiz ishlaydi; lang: printer o'zi aytgan til */
  direct?: boolean; lang?: '' | 'escpos' | 'tspl' | 'zpl' }
export interface AgentState { link: 'unknown' | 'off' | 'unpaired' | 'on'; version: string; paused: boolean; printers: AgentPrinter[]; test: boolean
  /** Brauzerning o'z ruxsati: ask: hozir so'rayapti; no: rad etilgan */
  perm: 'ok' | 'ask' | 'no' }
let state: AgentState = { link: 'unknown', version: '', paused: false, printers: [], test: false, perm: 'ok' }
const subs = new Set<() => void>()
const set = (x: Partial<AgentState>) => { const n = { ...state, ...x }; if (JSON.stringify(n) !== JSON.stringify(state)) { state = n; subs.forEach((f) => f()) } }
export const agentState = () => state
export const useAgent = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state)
export const paired = () => !!localStorage.getItem(TOKEN)

class NoAgent extends Error {}
async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, ms = 8000): Promise<T> {
  let r: Response
  try {
    r = await fetch(BASE + path, { method, cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(ms), body: body === undefined ? undefined : JSON.stringify(body),
      headers: { authorization: 'Bearer ' + (localStorage.getItem(TOKEN) ?? '') } })
  } catch { throw new NoAgent('Printer dasturi bilan aloqa yo\'q') }
  const j = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw Object.assign(new Error(j.error || 'Printer dasturi javob bermadi'), { status: r.status })
  return j
}

// Chrome kompyuter ichidagi dasturga ulanishdan oldin o'zi ruxsat so'raydi
async function browserLeave(): Promise<string> {
  for (const name of ['loopback-network', 'local-network-access']) try { return (await navigator.permissions.query({ name: name as PermissionName })).state } catch { /* bu brauzerda yo'q */ }
  return 'granted'
}
let asking: Promise<AgentState> | null = null
/** Dastur ishlayaptimi va qanday printerlar bor */
export function refreshAgent(): Promise<AgentState> { return (asking ??= look().finally(() => { asking = null })) }
async function look(): Promise<AgentState> {
  if (!isWindows) { set({ link: 'off', printers: [] }); return state } // telefonda dastur yo'q, behuda so'ramaymiz
  const leave = await browserLeave(), slow = leave === 'prompt' ? window.setTimeout(() => set({ perm: 'ask' }), 1200) : 0
  try {
    const s = await call<{ app: string; version: string; paired: boolean; paused: boolean }>('GET', '/status', undefined, leave === 'prompt' ? 60000 : 4000)
    set({ perm: 'ok' })
    if (s.app !== 'ombor-print') throw new NoAgent()
    if (!s.paired) { set({ link: 'unpaired', version: s.version, printers: [] }); return state }
    const p = await call<{ printers: AgentPrinter[]; test: boolean }>('GET', '/printers')
    autoSetup(p.printers)
    set({ link: 'on', version: s.version, paused: s.paused, printers: p.printers, test: p.test })
  } catch { set({ link: 'off', printers: [], perm: (await browserLeave()) === 'denied' ? 'no' : 'ok' }) } finally { window.clearTimeout(slow) }
  return state
}

/** Birinchi ulanish: kompyuterda "Ruxsat berasizmi?" oynasi chiqadi */
export async function pairAgent() {
  const r = await call<{ token: string }>('POST', '/pair', {}, 130000)
  localStorage.setItem(TOKEN, r.token)
  await asking // eski kalit bilan ketgan so'rov tugasin
  return refreshAgent()
}

export interface JobBody { printer: string; kind: 'chek' | 'etiketka'; mode: PrintMode; dpi: number; w: number; h: number; gap: number; dx: number; dy: number; density: number; cut: boolean; pages: { png: string; n: number }[] }
/** sent: printerga topshirildi; error: aniq chiqmadi; unknown: chiqqan-chiqmagani noma'lum */
export interface JobResult { state: 'sent' | 'error' | 'unknown'; text: string; warn?: string }
type JobView = { state: 'queued' | 'printing' | 'sent' | 'error' | 'unknown'; error: string | null; warn: string | null }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const LOST = "Printer bilan aloqa uzildi. Qog'oz chiqqan bo'lishi mumkin, avval printerni tekshiring."

export async function sendJob(id: string, job: JobBody): Promise<JobResult> {
  let j: JobView | null = null
  for (let i = 0; i < 2 && !j; i++) {
    try { j = await call<JobView>('POST', '/print', { id, ...job }, 60000) } catch (e) {
      const st = (e as { status?: number }).status
      if (st === 401) { set({ link: 'unpaired', printers: [] }); return { state: 'error', text: 'Printer dasturi bilan ulanish yangilanishi kerak' } }
      if (st) return { state: 'error', text: (e as Error).message }
      await wait(600) // raqami bir xil bo'lgani uchun qayta yuborish ikkinchi chekni chiqarmaydi
    }
  }
  if (!j) { await refreshAgent(); return { state: 'unknown', text: LOST } }
  const until = Date.now() + 10 * 60000
  let miss = 0
  while (j.state === 'queued' || j.state === 'printing') {
    if (Date.now() > until || miss > 12) return { state: 'unknown', text: LOST }
    await wait(250)
    try { j = await call<JobView>('GET', '/job?id=' + encodeURIComponent(id)); miss = 0 } catch { miss++ }
  }
  if (j.state === 'sent') return { state: 'sent', text: 'Chop etishga yuborildi', warn: j.warn ?? undefined }
  return j.state === 'error' ? { state: 'error', text: j.error || 'Chop etishda xatolik yuz berdi' } : { state: 'unknown', text: LOST }
}
