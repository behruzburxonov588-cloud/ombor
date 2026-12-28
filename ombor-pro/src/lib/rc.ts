// Chek qog'oziga chiqadigan hujjatlar uchun umumiy qatorlar
export const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
export const rr = (a: string, b: string, c = '') => `<div class="r ${c}"><span>${esc(a)}</span><span>${esc(b)}</span></div>`
