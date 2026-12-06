// AI uchun rasm va ovoz tayyorlash (brauzerda, serverga yuborishdan oldin)

export interface Media { mime: string; data: string }

const toB64 = (buf: ArrayBuffer) => {
  let s = ''
  const b = new Uint8Array(buf)
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}

// Rasmni kichraytirish: uzun tomoni 1600px, JPEG 0.82 (yuk xati matni o'qilishi uchun yetarli)
export async function prepImage(file: File): Promise<Media & { preview: string }> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("Rasmni ochib bo'lmadi")); i.src = url })
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    const preview = c.toDataURL('image/jpeg', 0.82)
    return { mime: 'image/jpeg', data: preview.split(',')[1], preview }
  } finally { URL.revokeObjectURL(url) }
}

// Ovoz yozish: 16 kHz mono WAV (Gemini shu formatni aniq tushunadi)
export class VoiceRecorder {
  private ctx: AudioContext | null = null
  private stream: MediaStream | null = null
  private node: ScriptProcessorNode | null = null
  private chunks: Float32Array[] = []
  private rate = 48000
  started = 0
  onLevel: (v: number) => void = () => {}

  static supported() { return !!(navigator.mediaDevices && 'getUserMedia' in navigator.mediaDevices && (window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext)) }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } })
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    this.ctx = new AC()
    this.rate = this.ctx.sampleRate
    const src = this.ctx.createMediaStreamSource(this.stream)
    this.node = this.ctx.createScriptProcessor(4096, 1, 1)
    this.node.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0)
      this.chunks.push(new Float32Array(d))
      let sum = 0; for (let i = 0; i < d.length; i += 16) sum += d[i] * d[i]
      this.onLevel(Math.min(1, Math.sqrt(sum / (d.length / 16)) * 4))
    }
    src.connect(this.node); this.node.connect(this.ctx.destination)
    this.started = Date.now()
  }

  private cleanup() {
    try { this.node?.disconnect() } catch { /* */ }
    this.stream?.getTracks().forEach((t) => t.stop())
    this.ctx?.close().catch(() => {})
    this.node = null; this.stream = null; this.ctx = null
  }

  cancel() { this.cleanup(); this.chunks = [] }

  stop(): (Media & { seconds: number }) | null {
    this.cleanup()
    const len = this.chunks.reduce((a, c) => a + c.length, 0)
    if (len < this.rate * 0.6) { this.chunks = []; return null } // juda qisqa
    // 16 kHz ga tushirish
    const ratio = this.rate / 16000, out = new Int16Array(Math.floor(len / ratio))
    const all = new Float32Array(len); let o = 0; for (const c of this.chunks) { all.set(c, o); o += c.length }
    for (let i = 0; i < out.length; i++) { const v = Math.max(-1, Math.min(1, all[Math.floor(i * ratio)])); out[i] = v < 0 ? v * 0x8000 : v * 0x7fff }
    this.chunks = []
    const buf = new ArrayBuffer(44 + out.length * 2), dv = new DataView(buf)
    const w = (p: number, s: string) => { for (let i = 0; i < s.length; i++) dv.setUint8(p + i, s.charCodeAt(i)) }
    w(0, 'RIFF'); dv.setUint32(4, 36 + out.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ')
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, 16000, true)
    dv.setUint32(28, 32000, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, out.length * 2, true)
    new Int16Array(buf, 44).set(out)
    return { mime: 'audio/wav', data: toB64(buf), seconds: Math.round(out.length / 16000) }
  }
}
