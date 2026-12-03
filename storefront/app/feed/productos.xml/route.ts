import { absoluteUrl, brand } from '@/lib/brand'
import { listProducts, type UiProduct } from '@/lib/medusa/products'

// /feed/productos.xml: los productos publicados para Google Merchant Center
// (Google Shopping, fichas gratuitas) y el catálogo de Meta (Instagram y
// Facebook). Los dos leen este mismo formato (RSS 2.0 con atributos g:).
// En Merchant Center y en el Administrador de catálogos de Meta se carga esta
// dirección como "feed programado" (una vez por día).
//
// El id de cada producto es el de Medusa: el mismo que mandan los eventos de
// lib/analytics.ts, así el Pixel y Analytics reconocen el producto del catálogo.
// Sin precio o sin foto no se incluye (Google lo rechazaría).

export const revalidate = 3600

const PAGE = 200

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

const money = (amount: number, currency: string) => `${Math.round(amount)} ${currency.toUpperCase()}`

async function allProducts(): Promise<UiProduct[]> {
  const out: UiProduct[] = []
  for (let offset = 0; ; offset += PAGE) {
    const { products, count } = await listProducts({ limit: PAGE, offset, order: 'created_at' })
    out.push(...products)
    if (!products.length || offset + PAGE >= count) break
  }
  return out
}

function item(p: UiProduct): string | null {
  if (!(p.price > 0) || !p.images.length) return null
  const inStock = p.variants.some((v) => v.stock > 0)
  const description = (p.description?.trim() || p.specs.join(' · ') || p.name).slice(0, 4900)
  const fields: [string, string | null | undefined][] = [
    ['g:id', p.id],
    ['g:title', p.name.slice(0, 150)],
    ['g:description', description],
    ['g:link', absoluteUrl(`/producto/${p.slug}`)],
    ['g:image_link', p.images[0]],
    ['g:availability', inStock ? 'in_stock' : 'out_of_stock'],
    ['g:condition', 'new'],
    // Con precio anterior: price es el de lista y sale_price el de oferta.
    ['g:price', money(p.originalPrice ?? p.price, p.currency)],
    ['g:sale_price', p.originalPrice ? money(p.price, p.currency) : null],
    ['g:brand', p.brand],
    ['g:mpn', p.ref],
    // Sin código de barras: Google pide marca + código de modelo; si falta alguno, se avisa.
    ['g:identifier_exists', p.brand && p.ref ? 'yes' : 'no'],
    ['g:product_type', p.categories.map((c) => c.name).join(' > ') || null],
  ]
  const extra = p.images
    .slice(1, 11)
    .map((url) => `<g:additional_image_link>${esc(url)}</g:additional_image_link>`)
    .join('')
  const body = fields
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `<${k}>${esc(String(v))}</${k}>`)
    .join('')
  return `<item>${body}${extra}</item>`
}

export async function GET() {
  let items: string[] = []
  try {
    items = (await allProducts()).map(item).filter((x): x is string => Boolean(x))
  } catch (err) {
    console.error('[feed] no se pudieron obtener los productos', err)
    return new Response('No se pudieron obtener los productos', { status: 503 })
  }
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>` +
    `<title>${esc(brand.legalName)}</title><link>${esc(absoluteUrl('/'))}</link>` +
    `<description>${esc(brand.description)}</description>` +
    items.join('\n') +
    `</channel></rss>\n`
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8' } })
}
