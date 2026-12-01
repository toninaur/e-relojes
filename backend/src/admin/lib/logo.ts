// Prepara en el navegador un logo que sube el cliente (Panel → Marcas) para
// que quede igual que los de fábrica (storefront/public/brand/logos): negro
// sobre transparente, sin bordes vacíos y de 160 px de alto como máximo. La
// tienda lo pasa a blanco sobre fondo oscuro.
//
// - Con transparencia (PNG o SVG): se usa tal cual, pasado a negro.
// - Sin transparencia (JPG, captura de un catálogo): el color de las esquinas
//   se toma como fondo y se vuelve transparente; lo que se diferencia de ese
//   color queda en negro. Sirve tanto para un logo oscuro sobre blanco como
//   para letras blancas sobre un recuadro de color que ocupa toda la imagen.
//
// El resultado siempre es un PNG nuevo: de un SVG no se guarda nada más que
// los píxeles.

const MAX_HEIGHT = 160
const MAX_WIDTH = 1000
/** Tamaño de trabajo (de un SVG sin tamaño propio, o para no procesar fotos enormes). */
const WORK_HEIGHT = 600
const WORK_MAX_WIDTH = 3000

export type ProcessedLogo = { file: File; width: number; height: number; preview: string }

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('No se pudo leer la imagen. Probá con un PNG o JPG.'))
    img.src = url
  })
}

export async function processLogo(file: File): Promise<ProcessedLogo> {
  const img = await loadImage(file)
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)
  let w = img.naturalWidth || 600
  let h = img.naturalHeight || 200
  // Los SVG se dibujan grandes (son vectores); las fotos, nunca más grandes que el original.
  const scale = isSvg ? WORK_HEIGHT / h : Math.min(1, WORK_HEIGHT / h, WORK_MAX_WIDTH / w)
  w = Math.max(1, Math.round(w * scale))
  h = Math.max(1, Math.round(h * scale))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, w, h)
  URL.revokeObjectURL(img.src)
  const pixels = ctx.getImageData(0, 0, w, h)
  const d = pixels.data

  // ¿Tiene transparencia? Si las cuatro esquinas son opacas, no.
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].map((i) => i * 4)
  const opaque = corners.every((i) => d[i + 3] > 250)
  const bg = corners.reduce((acc, i) => [acc[0] + d[i] / 4, acc[1] + d[i + 1] / 4, acc[2] + d[i + 2] / 4], [0, 0, 0])

  let minX = w
  let minY = h
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      let alpha = d[i + 3]
      if (opaque) {
        // Cuánto se aleja del color de fondo (con un margen para el ruido del JPG).
        const diff = Math.max(Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2]))
        alpha = Math.max(0, Math.min(255, Math.round((diff - 24) * 2.2)))
      }
      d[i] = d[i + 1] = d[i + 2] = 0
      d[i + 3] = alpha
      if (alpha > 10) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < 0) throw new Error('No se encontró el logo en la imagen (¿está en blanco?).')
  ctx.putImageData(pixels, 0, 0)

  // Recorte y tamaño final.
  const cropW = maxX - minX + 1
  const cropH = maxY - minY + 1
  const fit = Math.min(1, MAX_HEIGHT / cropH, MAX_WIDTH / cropW)
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(cropW * fit))
  out.height = Math.max(1, Math.round(cropH * fit))
  const octx = out.getContext('2d')!
  octx.imageSmoothingQuality = 'high'
  octx.drawImage(canvas, minX, minY, cropW, cropH, 0, 0, out.width, out.height)

  const blob = await new Promise<Blob>((resolve, reject) =>
    out.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo generar el logo.'))), 'image/png'),
  )
  const name = `logo-${file.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-]+/gi, '-').toLowerCase() || 'marca'}.png`
  return {
    file: new File([blob], name, { type: 'image/png' }),
    width: out.width,
    height: out.height,
    preview: out.toDataURL('image/png'),
  }
}
