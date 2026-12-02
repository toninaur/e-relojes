// Igual que extract.mjs, pero para los catálogos en PowerPoint (una
// diapositiva = un producto). Deja el mismo catalog.json + img/, así que
// upload.mjs e import-catalog.ts sirven sin cambios.
//
//   node extract-pptx.mjs "<carpeta con los .pptx descomprimidos>" "<copia de pos.db>" "<carpeta de salida>"
//
// Cada .pptx va descomprimido en su propia carpeta (con el nombre del archivo,
// sin ".pptx"), al menos ppt/slides y ppt/media:
//   unzip "Damas.pptx" 'ppt/slides/*' 'ppt/media/*' -d "<carpeta>/Damas"
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const [, , srcDir, dbPath, outDir] = process.argv
fs.mkdirSync(path.join(outDir, 'img'), { recursive: true })
const norm = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '')
const unxml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

const db = new DatabaseSync(dbPath, { readOnly: true })
const byNorm = new Map()
for (const r of db.prepare("SELECT Id, Code FROM Product WHERE IsService = 0 AND Code <> ''").all()) byNorm.set(norm(r.Code), r.Code)
const byBarcode = new Map()
for (const r of db.prepare("SELECT b.Value, p.Code FROM Barcode b JOIN Product p ON p.Id = b.ProductId WHERE p.Code <> ''").all()) byBarcode.set(norm(r.Value), r.Code)

const out = []
for (const deck of fs.readdirSync(srcDir)) {
  const slidesDir = path.join(srcDir, deck, 'ppt', 'slides')
  if (!fs.existsSync(slidesDir)) continue
  const file = `${deck}.pptx`
  const slides = fs.readdirSync(slidesDir).filter((f) => /^slide\d+\.xml$/.test(f)).sort((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5)))
  const relsOf = (s) => {
    const p = path.join(slidesDir, '_rels', `${s}.rels`)
    return new Map(fs.existsSync(p) ? [...fs.readFileSync(p, 'utf8').matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)].map((m) => [m[1], m[2]]) : [])
  }
  // En cuántas diapositivas aparece cada imagen: las muy repetidas son restos
  // de la plantilla (la misma remera de muestra en todas), no el producto.
  const uses = new Map()
  for (const s of slides) for (const t of new Set(relsOf(s).values())) uses.set(t, (uses.get(t) ?? 0) + 1)

  for (const s of slides) {
    const n = parseInt(s.slice(5))
    const xml = fs.readFileSync(path.join(slidesDir, s), 'utf8')
    // Renglones: los párrafos y los saltos de línea (<a:br>) cortan renglón;
    // las "corridas" de un mismo renglón se juntan.
    const lines = xml.split(/<\/a:p>|<a:br\b/).map((p) => unxml([...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join('')).replace(/\s+/g, ' ').replace(/\s+:/g, ':').trim()).filter(Boolean)
    // Precio y monto a veces en renglones distintos ("Precio:" / "1.150.000 Gs").
    // No se exige la palabra "Precio": hay diapositivas que solo dicen
    // "79.000 Gs", y otras solo con foto. Lo que no tenga código de Aronium
    // queda en catalog.json sin unir y la importación lo ignora.
    const joined = lines.join(' ')
    if (!lines.length && !/r:embed=/.test(xml)) continue

    let code = null, codeLine = -1, matchedBy = null
    lines.forEach((l, i) => {
      if (code) return
      for (const cand of [l, ...l.split(/\s+/)]) {
        const c = norm(cand)
        if (c.length < 4) continue
        if (byNorm.has(c)) { code = byNorm.get(c); codeLine = i; matchedBy = 'code'; return }
        if (byBarcode.has(c)) { code = byBarcode.get(c); codeLine = i; matchedBy = 'barcode'; return }
      }
    })
    // El código de barras manda cuando es de una variante del mismo código
    // ("31TL22X060" en la página, código de barras de "31TL22X060 black").
    // Si apunta a otro modelo no: suele ser un código de barras copiado.
    if (matchedBy === 'code') {
      for (const w of lines.flatMap((l) => l.split(/\s+/))) {
        const other = byBarcode.get(norm(w))
        if (other && other !== code && norm(other).startsWith(norm(code))) { code = other; matchedBy = 'barcode'; break }
      }
    }
    const found = lines.findIndex((l) => /precio|oferta|\d[\d.]*\s*gs\b/i.test(l))
    const priceLine = found >= 0 ? found : lines.length
    const num = (re) => { const m = joined.match(re); return m ? Number(m[1].replace(/\./g, '')) : null }
    const price = num(/Precio(?: de lista)?\s*:?\s*([\d.]+)/i)
    const offer = num(/Oferta\s*:?\s*([\d.]+)/i)
    const isCodeish = (l) => /^[A-Z0-9][A-Z0-9.\-\/ ()]{3,}$/.test(l) && /\d/.test(l) && !/\s[a-záéíóú]/.test(l)
    const head = lines.slice(0, codeLine >= 0 ? codeLine : priceLine).filter((l) => !isCodeish(l))
    const specs = lines.slice(codeLine >= 0 ? codeLine + 1 : priceLine, priceLine).filter((l) => !isCodeish(l)).map((l) => l.replace(/^[*•\-–]\s*/, '')).filter(Boolean).reduce((acc, l) => {
      const prev = acc.at(-1)
      if (prev && (/^[a-záéíóúñ(]/.test(l) || /[,:]$/.test(prev))) acc[acc.length - 1] = `${prev} ${l}`
      else acc.push(l)
      return acc
    }, [])

    // Foto: la imagen que ocupa más lugar en la diapositiva (los logos y
    // detalles son más chicos que la foto del producto), primero las que no
    // se repiten en otras diapositivas. Con el recorte que tiene en la
    // diapositiva (muchas son capturas de pantalla recortadas).
    const rels = relsOf(s)
    let best = null
    for (const m of xml.matchAll(/<p:(pic|sp)>([\s\S]*?)<\/p:\1>/g)) {
      const embed = m[2].match(/r:embed="([^"]+)"/)?.[1]
      const ext = m[2].match(/<a:xfrm\b[^>]*>\s*<a:off [^>]*\/>\s*<a:ext cx="(\d+)" cy="(\d+)"/)
      const rect = m[2].match(/<a:srcRect\b([^>]*)\/?>/)?.[1] ?? ''
      const crop = Object.fromEntries(['l', 't', 'r', 'b'].map((k) => [k, Math.max(0, Number(rect.match(new RegExp(`\\b${k}="(-?\\d+)"`))?.[1] ?? 0) / 100000)]))
      if (!embed || !rels.get(embed)) continue
      const target = path.join(slidesDir, rels.get(embed))
      // Algunas fotos vienen como .bin: sharp las reconoce por el contenido.
      // Sin tamaño propio (lo hereda del diseño) cuenta como la más chica.
      if (/\.(wdp|emf|wmf|svg)$/i.test(target) || !fs.existsSync(target)) continue
      const area = ext ? Number(ext[1]) * Number(ext[2]) : 1
      // Un recorte mínimo de una foto (menos del 15 %) es un parche para tapar
      // algo, no la foto del producto.
      if ((1 - crop.l - crop.r) * (1 - crop.t - crop.b) < 0.15) continue
      const unique =(uses.get(rels.get(embed)) ?? 0) <= 2
      if (!best || unique > best.unique || (unique === best.unique && area > best.area)) best = { target, area, crop, unique }
    }
    let image = null
    if (best) {
      try {
        const name = `${deck.replace(/[^\w]+/g, '_')}_s${n}.jpg`
        const meta = await sharp(best.target).metadata()
        const { l, t, r, b } = best.crop
        const box = { left: Math.round(meta.width * l), top: Math.round(meta.height * t), width: Math.round(meta.width * (1 - l - r)), height: Math.round(meta.height * (1 - t - b)) }
        const full = { left: 0, top: 0, width: meta.width, height: meta.height }
        // srcRect es sobre la imagen tal como está guardada (sin girar).
        await sharp(best.target).extract(box.width > 20 && box.height > 20 ? box : full).flatten({ background: '#ffffff' })
          .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 85 }).toFile(path.join(outDir, 'img', name))
        image = { file: name, width: meta.width, height: meta.height, source: path.basename(best.target) }
      } catch (e) {
        console.error(`${file} diapositiva ${n}: no se pudo leer la foto (${e.message})`)
      }
    }
    out.push({ file, page: n, code, matchedBy, title: head, specs, price, offer, image, lines })
  }
  console.error(`${file}: ${out.filter((o) => o.file === file).length} productos, ${out.filter((o) => o.file === file && o.code).length} con código de Aronium`)
}
fs.writeFileSync(path.join(outDir, 'catalog.json'), JSON.stringify(out, null, 1))
