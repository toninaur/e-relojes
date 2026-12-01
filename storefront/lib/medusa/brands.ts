import { landing } from '@/content/landing'
import { sdk } from './client'

// Marcas para el menú "Marcas" del encabezado y la página /marcas. Una marca
// es una colección de Medusa; acá se cuentan sus productos publicados y se
// toman hasta 3 fotos (las más nuevas) para mostrarla. Se piden todos los
// productos con solo la marca y la foto (pocos KB) y se agrupan: tres pedidos
// en vez de uno por marca. Las colecciones sin productos no se muestran.

const REVALIDATE_SECONDS = 300
const PAGE = 200
const PHOTOS_PER_BRAND = 3

export interface BrandSummary {
  title: string
  handle: string
  /** Productos publicados de la marca. */
  count: number
  /** Hasta 3 fotos de sus productos más nuevos. */
  images: string[]
  /** Está en la lista de la portada ("Algunas de las marcas que trabajamos"). */
  featured: boolean
}

export interface BrandDirectory {
  /** Todas, en orden alfabético. */
  all: BrandSummary[]
  /** Las destacadas, en el orden de la portada. */
  featured: BrandSummary[]
  /** Productos publicados con marca. */
  productCount: number
}

interface Row {
  thumbnail: string | null
  collection: { title: string; handle: string } | null
}

/** Link de una marca: el catálogo con esa marca ya elegida. */
export function brandHref(handle: string): string {
  return `/catalogo?marca=${encodeURIComponent(handle)}`
}

/** Primera letra para el índice A–Z ("#" para números y símbolos). */
export function brandLetter(title: string): string {
  const letter = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .charAt(0)
    .toUpperCase()
  return /[A-Z]/.test(letter) ? letter : '#'
}

export async function getBrandDirectory(): Promise<BrandDirectory> {
  const rows: Row[] = []
  try {
    for (let offset = 0; ; offset += PAGE) {
      const { products, count } = await sdk.client.fetch<{ products: Row[]; count: number }>('/store/products', {
        query: { fields: 'thumbnail,collection.title,collection.handle', order: '-created_at', limit: PAGE, offset },
        next: { revalidate: REVALIDATE_SECONDS },
      })
      rows.push(...products)
      if (offset + PAGE >= count) break
    }
  } catch (err) {
    console.error('[medusa] no se pudieron obtener las marcas', err)
    return { all: [], featured: [], productCount: 0 }
  }

  const featuredOrder = new Map(landing.brands.list.map((name, i) => [name.toLowerCase(), i]))
  const byHandle = new Map<string, BrandSummary>()
  for (const row of rows) {
    const c = row.collection
    if (!c?.handle) continue
    let b = byHandle.get(c.handle)
    if (!b) {
      b = { title: c.title, handle: c.handle, count: 0, images: [], featured: featuredOrder.has(c.title.toLowerCase()) }
      byHandle.set(c.handle, b)
    }
    b.count++
    // Los productos vienen del más nuevo al más viejo.
    if (row.thumbnail && b.images.length < PHOTOS_PER_BRAND && !b.images.includes(row.thumbnail)) b.images.push(row.thumbnail)
  }

  const all = [...byHandle.values()].sort((a, b) => a.title.localeCompare(b.title, 'es', { sensitivity: 'base' }))
  const featured = all
    .filter((b) => b.featured)
    .sort((a, b) => featuredOrder.get(a.title.toLowerCase())! - featuredOrder.get(b.title.toLowerCase())!)
  return { all, featured, productCount: all.reduce((n, b) => n + b.count, 0) }
}
