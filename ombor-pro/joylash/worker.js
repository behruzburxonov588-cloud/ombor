// Ikki manzil, bitta dastur: sotuvchi paneli alohida, mijozlar do'koni alohida manzilda turadi.
// Bu kod faqat sahifaning o'ziga tegadi: do'kon havolasi "Ombor Pro" emas, do'konning o'z nomi bilan ko'rinadi.
const BOT = /bot|telegram|whatsapp|facebookexternalhit|viber|skype|preview|vkshare|slack|discord/i
const NOTE = "Tovarlarni ko'ring va onlayn buyurtma bering"

/** Telegram va WhatsApp havolani ko'rsatishidan oldin do'kon nomi, matni va belgisini so'raydi */
async function store(slug, env) {
  try {
    const r = await fetch(`${env.BAZA}/rest/v1/rpc/web_open?apikey=${env.KALIT}`, { method: 'POST', body: new URLSearchParams({ p_slug: slug }), signal: AbortSignal.timeout(4000) })
    return r.ok ? (await r.json()).store ?? null : null
  } catch { return null }
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url), m = (env.ROL === 'dokon' ? /^\/(?:shop\/)?([a-z0-9-]+)/i : /^\/shop\/([a-z0-9-]+)/i).exec(u.pathname)
    const page = await env.ASSETS.fetch(new Request(u.origin + '/', { headers: req.headers }))
    if (env.ROL !== 'dokon' && !m) return page
    const s = m && BOT.test(req.headers.get('user-agent') ?? '') ? await store(m[1].toLowerCase(), env) : null
    const name = s?.name ?? "Onlayn do'kon", text = s?.about || s?.welcome || NOTE, set = (v) => ({ element(e) { e.setAttribute('content', v) } })
    const out = new HTMLRewriter()
      .on('title', { element(e) { e.setInnerContent(name) } })
      .on('meta[property="og:title"]', set(name)).on('meta[name="description"]', set(text)).on('meta[property="og:description"]', set(text))
      .on('head', { element(e) { if (/^https:/.test(s?.logo ?? '')) e.append(`<meta property="og:image" content="${s.logo.replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`)}">`, { html: true }) } })
    return out.transform(page)
  },
}
