// yangi-baza.sql ichiga v3.sql ni joylaydi: node supabase/yigish.mjs
import fs from 'node:fs'
const d = import.meta.dirname + '/', mark = '\n-- ############################################################\n-- 3-QISM: v3.sql (qarz daftari, chiqim, faoliyat tarixi, hisobot, zaxira)\n-- ############################################################\n'
let y = fs.readFileSync(d + 'yangi-baza.sql', 'utf8')
y = y.includes(mark) ? y.slice(0, y.indexOf(mark)) : y.slice(0, y.lastIndexOf('commit;')).trimEnd() + '\n'
const v = fs.readFileSync(d + 'v3.sql', 'utf8'), body = v.slice(v.indexOf('-- ============ Ustun va jadvallar'), v.lastIndexOf('commit;'))
fs.writeFileSync(d + 'yangi-baza.sql', y + mark + '\n' + body.trimEnd() + '\n\ncommit;\n')
