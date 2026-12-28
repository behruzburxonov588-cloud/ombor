import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Sahifa ochilishi bilan kerakli fayllar va do'kon ma'lumoti birdan so'raladi, bir-birini kutib turmaydi */
function early(): Plugin {
  let env: Record<string, string> = {}
  return {
    name: 'ombor-erta', apply: 'build',
    configResolved(c) { env = c.env as Record<string, string> },
    transformIndexHtml: { order: 'post', handler(html, { bundle }) {
      if (!bundle) return html
      const need = (entry: string) => {
        const out = new Set<string>(), go = (f: string) => { const c = bundle[f]; if (!c || c.type !== 'chunk' || out.has(f)) return; out.add(f); c.viteMetadata?.importedCss.forEach((x) => out.add(x)); c.imports.forEach(go) }
        for (const [f, c] of Object.entries(bundle)) if (c.type === 'chunk' && c.facadeModuleId?.replace(/\\/g, '/').endsWith(entry)) go(f)
        return [...out]
      }
      const font = (n: string) => Object.keys(bundle).filter((f) => f.includes(n) && f.endsWith('.woff2'))
      const shop = [...need('/src/shop/main.tsx'), ...font('onest-latin-wght-normal'), ...font('unbounded-latin-wght-normal')], own = [...need('/src/owner.tsx'), ...font('inter-latin-wght-normal')]
      if (shop.length < 3 || own.length < 3) this.error("Erta yuklanadigan fayllar ro'yxati topilmadi")
      const js = `(function(){var U=${JSON.stringify(env.VITE_SUPABASE_URL ?? '')},K=${JSON.stringify(env.VITE_SUPABASE_ANON_KEY ?? '')},S=${JSON.stringify((env.VITE_SHOP_URL ?? '').replace(/\/$/, ''))},P=${JSON.stringify((env.VITE_PANEL_URL ?? '').replace(/\/$/, ''))},L=location,D=!!S&&L.origin===S,h=document.head;`
        // Do'kon manzilida qisqa havola: /bexruz
        + `if(D&&L.pathname!=='/'&&!/^\\/shop(\\/|$)/.test(L.pathname))history.replaceState(null,'','/shop'+L.pathname+L.search+L.hash);var m=/^\\/shop\\/([a-z0-9-]+)(.*)/i.exec(L.pathname);`
        // Eski umumiy havola yangi manzilga o'tadi. Shu brauzerda savati yoki kirgan hisobi bor mijoz joyida qoladi, hech narsasi yo'qolmaydi
        + `if(S&&S!==P&&L.origin===P&&m&&m[1]!=='namuna'&&self===top){var q=false;try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k==='ombor-xaridor'||/^ombor-(savat|sevimli)-/.test(k)&&localStorage.getItem(k).length>2)q=true}}catch(e){q=true}if(!q){L.replace(S+'/'+(m[1]==='shop'?'shop/':'')+m[1]+m[2]+L.search+L.hash);return}}`
        + `(m||D?${JSON.stringify(shop)}:${JSON.stringify(own)}).forEach(function(f){var l=document.createElement('link'),e=f.split('.').pop();l.rel=e==='js'?'modulepreload':'preload';if(e==='css')l.as='style';if(e==='woff2'){l.as='font';l.type='font/woff2'}if(e!=='css')l.crossOrigin='';l.href='/'+f;h.appendChild(l)});`
        + `if(m&&U&&K&&m[1]!=='namuna'){var s=m[1].toLowerCase(),b=new URLSearchParams({p_slug:s});try{var c=JSON.parse(localStorage.getItem('ombor-nusxa-'+s));if(c&&c.ver&&c.store.state!=='off'&&Date.now()-c.at<6048e5)b.set('p_ver',c.ver)}catch(e){}`
        + `var p=fetch(U+'/rest/v1/rpc/web_open?apikey='+K,{method:'POST',body:b});p.catch(function(){});window.__erta={slug:s,p:p}}})()`
      return { html, tags: [{ tag: 'script', children: js, injectTo: 'head-prepend' as const }] }
    } },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), early()],
})
