import { landing } from '@/content/landing'
import { BRAND_LOGOS } from '../brand-logos'
import { sdk } from './client'
import { getContent, type BrandLogoAsset, type BrandsContent } from './content'

// Marcas para el menú "Marcas" del encabezado, la página /marcas y la cinta
// de la portada. Una marca es una colección de Medusa; acá se cuentan sus
// productos publicados y se toman hasta 3 fotos (las más nuevas). Se piden
// todos los productos con solo la marca y la foto (pocos KB) y se agrupan:
// tres pedidos en vez de uno por marca.
//
// Lo decide el panel (Panel → Marcas, backend/src/lib/site-content.ts):
// si la sección está publicada, qué marcas se ocultan y el logo de cada una.
// Nunca se muestra una marca sin productos publicados.

const REVALIDATE_SECONDS = 300
const PAGE = 200
const PHOTOS_PER_BRAND = 3

export type { BrandLogoAsset }

export interface BrandSummary {
  title: string
  handle: string
  /** Productos publicados de la marca. */
  count: number
  /** Hasta 3 fotos de sus productos más nuevos. */
  images: string[]
  /** Logo (de fábrica o subido en el panel); null: se muestra el nombre. */
  logo: BrandLogoAsset | null
  /** Está en la lista de la portada ("Algunas de las marcas que trabajamos"). */
  featured: boolean
}

export interface BrandDirectory {
  /** La sección Marcas (menú y página) está publicada. */
  enabled: boolean
  /** Las que se muestran, en orden alfabético. */
  all: BrandSummary[]
  /** Las destacadas que se muestran, en el orden de la portada. */
  featured: BrandSummary[]
  /** Productos publicados de las marcas que se muestran. */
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

/** Configuración del panel; si el backend no responde, la de fábrica. */
export async function getBrandSettings(): Promise<BrandsContent> {
  const content = await getContent('marcas')
  if (content) return content.data
  return {
    enabled: true,
    hidden: ['decants'],
    logos: Object.fromEntries(
      Object.entries(BRAND_LOGOS).map(([h, [width, height]]) => [h, { url: `/brand/logos/${h}.png`, width, height }]),
    ),
  }
}

export async function getBrandDirectory(): Promise<BrandDirectory> {
  const settings = await getBrandSettings()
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
    return { enabled: settings.enabled, all: [], featured: [], productCount: 0 }
  }

  const hidden = new Set(settings.hidden)
  const featuredOrder = new Map(landing.brands.list.map((name, i) => [name.toLowerCase(), i]))
  const byHandle = new Map<string, BrandSummary>()
  for (const row of rows) {
    const c = row.collection
    if (!c?.handle || hidden.has(c.handle)) continue
    let b = byHandle.get(c.handle)
    if (!b) {
      b = {
        title: c.title,
        handle: c.handle,
        count: 0,
        images: [],
        logo: settings.logos[c.handle] ?? null,
        featured: featuredOrder.has(c.title.toLowerCase()),
      }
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
  return { enabled: settings.enabled, all, featured, productCount: all.reduce((n, b) => n + b.count, 0) }
}
