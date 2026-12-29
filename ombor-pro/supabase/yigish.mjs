// yangi-baza.sql ichiga v3.sql, onlayn.sql, v4.sql va v5-chat.sql ni joylaydi: node supabase/yigish.mjs
import fs from 'node:fs'
const d = import.meta.dirname + '/', line = '-- ############################################################\n', read = (f) => fs.readFileSync(d + f, 'utf8')
const mark = (t) => '\n' + line + t + line
const M3 = mark('-- 3-QISM: v3.sql (qarz daftari, chiqim, faoliyat tarixi, hisobot, zaxira)\n'), M4 = mark("-- 4-QISM: onlayn.sql (onlayn do'kon moduli)\n")
let y = read('yangi-baza.sql')
y = y.includes(M3) ? y.slice(0, y.indexOf(M3)) : y.slice(0, y.lastIndexOf('commit;')).trimEnd() + '\n'
const part = (f, from) => { const v = read(f); return v.slice(v.indexOf(from), v.lastIndexOf('commit;')).trimEnd() + '\n' }
fs.writeFileSync(d + 'yangi-baza.sql', y + M3 + '\n' + part('v3.sql', '-- ============ Ustun va jadvallar') + M4 + '\n' + part('onlayn.sql', "-- ============ 1. Onlayn do'kon jadvallari") + mark("-- 5-QISM: v4.sql (filiallar, ruxsatlar, o'tkazma, ogohlantirish)\n") + '\n' + part('v4.sql', '-- ============ 1. Ustun va jadvallar') + mark("-- 6-QISM: v5-chat.sql (chatda o'chirish)\n") + '\n' + part('v5-chat.sql', 'alter table public.web_messages') + '\ncommit;\n')
