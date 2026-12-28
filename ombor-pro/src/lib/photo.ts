// Rasmni yuklashdan oldin kichraytiradi (eng katta tomoni 800 px, JPEG 80%)
export async function shrinkPhoto(file: File, max = 800): Promise<Blob> {
  const img = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height) // shaffof PNG qora bo'lib qolmasin
  g.drawImage(img, 0, 0, c.width, c.height)
  return await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.8))
}

/** Logotip sozlama ichida kichik rasm bo'lib turadi: chek internetsiz ham to'liq chiqadi */
export async function logoData(f: File): Promise<string> {
  const b = await createImageBitmap(f), k = Math.min(1, 320 / b.width, 160 / b.height), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k))
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.85)
}
