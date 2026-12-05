import { MedusaContainer } from '@medusajs/framework'
import { MedusaError } from '@medusajs/framework/utils'
import { z } from 'zod'
import { SITE_CONTENT_MODULE } from '../modules/site-content'
import type SiteContentModuleService from '../modules/site-content/service'
import { BUILTIN_BRAND_LOGOS, type BrandLogo } from './brand-logos'
import { CAMBIOS, PRIVACIDAD, TERMINOS } from './legal-texts'

// Contenido de la tienda que el cliente edita en el panel:
// - Páginas → páginas legales (términos, cambios y devoluciones, privacidad).
// - Portada → productos destacados y la sección "Perfumes y decants".
// - Marcas → si se muestra la sección, marcas ocultas, destacadas y logos.
// Cada bloque tiene una clave fija, sus campos y lo que se muestra mientras
// nadie lo guardó. La tienda lo lee en GET /store/content/:key.

export const MAX_FEATURED = 8
/** Marcas destacadas: cinta de la portada y primeras en el menú y en /marcas. */
export const MAX_FEATURED_BRANDS = 16
export const MAX_COMBOS = 12

const text = (max: number) => z.string().trim().max(max)

const legalSchema = z.object({
  title: text(120).min(1, 'Falta el título'),
  // Texto libre: párrafos separados por una línea en blanco; una línea que
  // empieza con "# " es un subtítulo.
  body: z.string().max(100_000),
})

const featuredSchema = z.object({
  product_ids: z.array(z.string().min(1)).max(MAX_FEATURED, `Máximo ${MAX_FEATURED} productos destacados`),
})

const perfumesSchema = z.object({
  title: text(120).min(1, 'Falta el título'),
  text: text(1000),
  decant_title: text(120),
  decant_text: text(1000),
  photos: z.array(z.object({ url: z.string().trim().min(1), alt: text(200) })).max(2, 'Máximo 2 fotos'),
  combos_title: text(120),
  combo_product_ids: z.array(z.string().min(1)).max(MAX_COMBOS, `Máximo ${MAX_COMBOS} combos`),
})

const logoSchema = z.object({
  url: z.string().trim().min(1).max(1000),
  width: z.number().int().positive().max(10_000),
  height: z.number().int().positive().max(10_000),
})

// Marcas (menú y página /marcas de la tienda): si se muestra, qué marcas se
// ocultan (handle de la colección), cuáles son destacadas y el logo de cada una
// (null: sin logo, se muestra el nombre). Las marcas sin productos publicados
// nunca se muestran. `featured` vacío: automáticas, las que más productos
// publicados tienen; la tienda las ordena siempre de más a menos productos.
const brandsSchema = z.object({
  enabled: z.boolean(),
  hidden: z.array(z.string().trim().min(1).max(200)).max(1000),
  featured: z
    .array(z.string().trim().min(1).max(200))
    .max(MAX_FEATURED_BRANDS, `Máximo ${MAX_FEATURED_BRANDS} marcas destacadas`)
    .default([]),
  logos: z.record(z.string().trim().min(1).max(200), logoSchema.nullable()),
})
type BrandsData = z.infer<typeof brandsSchema>

const sameLogo = (a: BrandLogo | null | undefined, b: BrandLogo | null | undefined) =>
  (a ?? null) === (b ?? null) || (!!a && !!b && a.url === b.url && a.width === b.width && a.height === b.height)

type LegalData = z.infer<typeof legalSchema>

// Texto de fábrica (lib/legal-texts.ts); también si se guardó la página sin
// texto, así nunca queda una página legal vacía.
function legal(title: string, body: string) {
  return {
    schema: legalSchema,
    defaults: { title, body },
    onRead: (data: LegalData): LegalData => (data.body.trim() ? data : { ...data, body }),
  }
}

export const CONTENT = {
  'pagina-terminos': legal('Términos y condiciones', TERMINOS),
  'pagina-cambios-y-devoluciones': legal('Cambios y devoluciones', CAMBIOS),
  'pagina-privacidad': legal('Política de privacidad', PRIVACIDAD),
  // Sin guardar, la tienda muestra los productos con el tag "destacado".
  'portada-destacados': { schema: featuredSchema, defaults: { product_ids: [] as string[] } },
  'portada-perfumes': {
    schema: perfumesSchema,
    defaults: {
      title: 'Perfumes y decants',
      text: 'Perfumes árabes como Afnan, Armaf y Al Haramain, y de diseñador como Paco Rabanne, Jean Paul Gaultier, Armani y Valentino.',
      decant_title: '¿Qué es un decant?',
      decant_text:
        'Es una porción del perfume original en un frasco chico de 3, 5 o 10 ml. Ideal para probar una fragancia antes de comprar el frasco completo, o para llevar en la cartera o el bolso.',
      // Fotos que vienen con la tienda (carpeta public/images del storefront).
      photos: [
        { url: '/images/perfume-9pm.jpg', alt: 'Perfume Afnan 9PM con su decant de 10 ml' },
        { url: '/images/perfume-million.jpg', alt: 'Perfume Paco Rabanne 1 Million Elixir' },
      ],
      combos_title: 'Combos de 5 decants de 10 ml',
      combo_product_ids: [] as string[],
    },
  },
  // Se guardan solo los logos que el cliente cambió; al leer se suman los de
  // fábrica (lib/brand-logos.ts), así un logo de fábrica nuevo aparece solo.
  marcas: {
    schema: brandsSchema,
    // "Decants" es una colección del catálogo, no una marca: oculta de entrada.
    defaults: {
      enabled: true,
      hidden: ['decants'] as string[],
      featured: [] as string[],
      logos: {} as BrandsData['logos'],
    },
    onRead: (data: BrandsData): BrandsData => ({ ...data, logos: { ...BUILTIN_BRAND_LOGOS, ...data.logos } }),
    onWrite: (data: BrandsData): BrandsData => ({
      ...data,
      hidden: [...new Set(data.hidden)],
      featured: [...new Set(data.featured)],
      logos: Object.fromEntries(Object.entries(data.logos).filter(([h, logo]) => !sameLogo(logo, BUILTIN_BRAND_LOGOS[h]))),
    }),
  },
} as const

type Hooks = { onRead?: (data: never) => unknown; onWrite?: (data: never) => unknown }
const hooks = (key: ContentKey) => CONTENT[key] as Hooks

export type ContentKey = keyof typeof CONTENT

export function isContentKey(key: string): key is ContentKey {
  return Object.prototype.hasOwnProperty.call(CONTENT, key)
}

function assertKey(key: string): asserts key is ContentKey {
  if (!isContentKey(key)) throw new MedusaError(MedusaError.Types.NOT_FOUND, `No existe el contenido "${key}"`)
}

/** El bloque guardado, o el de fábrica. `configured`: si alguien lo guardó. */
export async function getContent(container: MedusaContainer, key: string) {
  assertKey(key)
  const service: SiteContentModuleService = container.resolve(SITE_CONTENT_MODULE)
  const [row] = await service.listSiteContents({ key }, { take: 1 })
  const { schema, defaults } = CONTENT[key]
  const parsed = row ? schema.safeParse(row.data) : null
  const data = parsed?.success ? parsed.data : defaults
  const onRead = hooks(key).onRead as ((d: typeof data) => typeof data) | undefined
  return {
    key,
    configured: Boolean(row),
    data: onRead ? onRead(data) : data,
    updated_at: row?.updated_at ?? null,
  }
}

export async function setContent(container: MedusaContainer, key: string, body: unknown) {
  assertKey(key)
  const parsed = CONTENT[key].schema.safeParse(body)
  if (!parsed.success) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, parsed.error.issues.map((i) => i.message).join('; '))
  }
  const onWrite = hooks(key).onWrite as ((d: typeof parsed.data) => typeof parsed.data) | undefined
  const data = onWrite ? onWrite(parsed.data) : parsed.data
  const service: SiteContentModuleService = container.resolve(SITE_CONTENT_MODULE)
  const [row] = await service.listSiteContents({ key }, { take: 1 })
  // Se reemplaza el bloque entero: actualizar un campo JSON en Medusa combina
  // lo nuevo con lo guardado, y una clave que se saca (un logo que vuelve al
  // de fábrica) quedaba pegada.
  if (row) await service.deleteSiteContents(row.id)
  await service.createSiteContents({ key, data })
  return getContent(container, key)
}
