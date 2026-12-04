import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, Search, X } from 'lucide-react'
import { getBrandSettings } from '@/lib/medusa/brands'
import { listBrands, listCategories } from '@/lib/medusa/catalog'
import { listProductsByIds } from '@/lib/medusa/products'
import { SORTS, searchCatalog, type FacetField, type FacetValue, type SortKey } from '@/lib/medusa/search'
import {
  activeFilterCount,
  catalogHref,
  LIST_PARAMS,
  parseCatalogState,
  stateToEntries,
  toggleHref,
  type CatalogState,
  type ListParam,
  type RawSearchParams,
} from '@/lib/catalog-url'
import { colorSwatch } from '@/lib/colors'
import { absoluteUrl, brand } from '@/lib/brand'
import { formatMoney } from '@/lib/format'
import { ProductGrid } from '@/components/ProductCard'
import FilterPanel, { type FilterSection } from '@/components/catalog/FilterPanel'
import FiltersDrawer from '@/components/catalog/FiltersDrawer'
import SortSelect from '@/components/catalog/SortSelect'
import { brandTexts, categoryTexts, type SeoText } from '@/content/seo-texts'

const PAGE_SIZE = 24

type SearchParams = Promise<RawSearchParams>

/**
 * Búsquedas, filtros combinados, orden y páginas siguientes no van a Google
 * (serían casi copias). Sí el catálogo, cada categoría y cada marca solas.
 */
function hasOtherFilters(state: CatalogState): boolean {
  return Boolean(
    state.q ||
      state.oferta ||
      state.min !== null ||
      state.max !== null ||
      state.pagina > 1 ||
      LIST_PARAMS.some((p) => p !== 'categoria' && p !== 'marca' && state[p].length > 0) ||
      state.categoria.length > 1 ||
      state.marca.length > 1 ||
      (state.categoria.length > 0 && state.marca.length > 0),
  )
}

/** Texto propio de la página de una marca o categoría sola (content/seo-texts.ts). */
function landingText(state: CatalogState): SeoText | null {
  if (hasOtherFilters(state)) return null
  if (state.marca.length === 1) return brandTexts[state.marca[0]] ?? null
  if (state.categoria.length === 1) return categoryTexts[state.categoria[0]] ?? null
  return null
}

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const state = parseCatalogState(await searchParams)
  const [categories, brands] = await Promise.all([listCategories(), listBrands()])
  const category = state.categoria.length === 1 ? categories.find((c) => c.handle === state.categoria[0]) : null
  const brandItem = state.marca.length === 1 ? brands.find((b) => b.handle === state.marca[0]) : null

  // A Google van el catálogo, cada categoría y cada marca (hasOtherFilters).
  const otherFilters = hasOtherFilters(state)
  const landing = brandItem ?? category
  // Títulos como los busca la gente en Google: "Casio en Paraguay",
  // "Perfumes y decants en Asunción". "Relojes y productos" no servía para las
  // marcas de perfumes o ropa.
  const name = brandItem ? brandItem.title : category ? category.name : 'Catálogo'
  const path = brandItem ? `/catalogo?marca=${brandItem.handle}` : category ? `/catalogo?categoria=${category.handle}` : '/catalogo'
  return {
    title: brandItem
      ? `${name} en Paraguay: precios y stock`
      : category
        ? `${name} en Asunción y todo Paraguay`
        : 'Catálogo de relojes, perfumes y accesorios',
    description: landing
      ? `${name} en ${brand.legalName}: precios en guaraníes, stock al día y compra online. Local en Asunción y envíos a todo el país.`
      : `Catálogo de ${brand.legalName}: relojes, perfumes, decants y accesorios con precios en guaraníes, stock al día y envíos a todo el país.`,
    alternates: { canonical: path },
    openGraph: { url: absoluteUrl(path) },
    ...(otherFilters ? { robots: { index: false, follow: true } } : {}),
  }
}

// Cada filtro: parámetro de la URL ↔ campo del índice de búsqueda.
const SECTIONS: { param: ListParam; field: FacetField; title: string }[] = [
  { param: 'tipo', field: 'type', title: 'Tipo de producto' },
  { param: 'categoria', field: 'category', title: 'Categoría' },
  { param: 'marca', field: 'brand', title: 'Marca' },
  { param: 'color', field: 'color', title: 'Color' },
  { param: 'malla', field: 'strap', title: 'Malla' },
]

export default async function CatalogPage({ searchParams }: { searchParams: SearchParams }) {
  const state = parseCatalogState(await searchParams)
  const [categories, brands, brandSettings] = await Promise.all([listCategories(), listBrands(), getBrandSettings()])

  // categoria y marca van por handle en la URL; el índice guarda el nombre.
  const categoryName = new Map(categories.map((c) => [c.handle, c.name]))
  const categoryHandle = new Map(categories.map((c) => [c.name, c.handle]))
  const brandName = new Map(brands.map((b) => [b.handle, b.title]))
  const brandHandle = new Map(brands.map((b) => [b.title, b.handle]))
  const toIndex: Partial<Record<ListParam, (v: string) => string>> = {
    categoria: (h) => categoryName.get(h) ?? h,
    marca: (h) => brandName.get(h) ?? h,
  }
  const toUrl: Partial<Record<ListParam, (v: string) => string>> = {
    categoria: (n) => categoryHandle.get(n) ?? n,
    marca: (n) => brandHandle.get(n) ?? n,
  }
  const label = (param: ListParam, urlValue: string) => toIndex[param]?.(urlValue) ?? urlValue

  const result = await searchCatalog({
    q: state.q ?? undefined,
    facets: Object.fromEntries(SECTIONS.map((s) => [s.field, state[s.param].map((v) => label(s.param, v))])),
    priceMin: state.min ?? undefined,
    priceMax: state.max ?? undefined,
    onSale: state.oferta,
    sort: state.orden,
    limit: PAGE_SIZE,
    offset: (state.pagina - 1) * PAGE_SIZE,
  })
  const products = await listProductsByIds(result.ids)
  const pages = Math.max(1, Math.ceil(result.count / PAGE_SIZE))
  const seoText = landingText(state)

  const sections: FilterSection[] = SECTIONS.map(({ param, field, title }) => {
    const values: FacetValue[] = [...result.facets[field]]
    // Un valor elegido que ya no tiene resultados igual se muestra, para poder sacarlo.
    for (const selected of state[param]) {
      const name = label(param, selected)
      if (!values.some((v) => v.value === name)) values.push({ value: name, count: 0 })
    }
    if (param === 'categoria') {
      // En el orden del admin (rank), no por cantidad.
      const rank = new Map(categories.map((c, i) => [c.name, i]))
      values.sort((a, b) => (rank.get(a.value) ?? 99) - (rank.get(b.value) ?? 99))
    } else if (param === 'marca') {
      values.sort((a, b) => a.value.localeCompare(b.value, 'es'))
    }
    return {
      param,
      title,
      options: values.map((v) => {
        const urlValue = toUrl[param]?.(v.value) ?? v.value
        return {
          value: urlValue,
          label: v.value,
          count: v.count,
          selected: state[param].includes(urlValue),
          swatch: param === 'color' ? colorSwatch(v.value) : undefined,
        }
      }),
    }
  })

  const activeCount = activeFilterCount(state)
  const single = (param: ListParam) =>
    state[param].length === 1 && SECTIONS.every((s) => s.param === param || state[s.param].length === 0)
      ? label(param, state[param][0])
      : null
  const heading = single('categoria') ?? single('tipo') ?? single('marca') ?? 'Catálogo'

  // Chips de los filtros aplicados, cada uno con su link para sacarlo.
  const chips: { label: string; href: string }[] = [
    ...(state.q ? [{ label: `“${state.q}”`, href: catalogHref(state, { q: null }) }] : []),
    ...SECTIONS.flatMap(({ param }) =>
      state[param].map((v) => ({ label: label(param, v), href: toggleHref(state, param, v) })),
    ),
    ...(state.min || state.max
      ? [
          {
            label:
              state.min && state.max
                ? `${formatMoney(state.min)} a ${formatMoney(state.max)}`
                : state.min
                  ? `Desde ${formatMoney(state.min)}`
                  : `Hasta ${formatMoney(state.max!)}`,
            href: catalogHref(state, { min: null, max: null }),
          },
        ]
      : []),
    ...(state.oferta ? [{ label: 'En oferta', href: catalogHref(state, { oferta: false }) }] : []),
  ]
  const clearHref = catalogHref({ ...state, q: null }, { tipo: [], categoria: [], marca: [], color: [], malla: [], min: null, max: null, oferta: false })

  const sortOptions = (Object.keys(SORTS) as SortKey[]).map((key) => ({
    value: key,
    label: SORTS[key].label,
    href: catalogHref(state, { orden: key }),
  }))

  return (
    <>
      <div className="bg-ink text-white pt-12 pb-10 glow-dark">
        <div className="wrap">
          {/* Viendo una sola marca: volver al listado de marcas (si está publicado). */}
          {brandSettings.enabled && state.marca.length === 1 && heading === label('marca', state.marca[0]) && (
            <Link
              href="/marcas"
              className="group inline-flex items-center gap-1.5 mb-3 text-[0.9rem] font-semibold text-white/60 hover:text-white no-underline transition-colors"
            >
              <ArrowLeft aria-hidden className="w-4 h-4 transition-transform duration-300 group-hover:-translate-x-0.5" />
              Todas las marcas
            </Link>
          )}
          <h1 className="text-[clamp(2.2rem,5vw,3.6rem)] mb-2">{heading}</h1>
          <p className="text-white/70 m-0">
            {result.count} {result.count === 1 ? 'producto' : 'productos'}
            {state.q ? ` para “${state.q}”` : ''}
          </p>
          <form action="/catalogo" className="mt-6 flex gap-2 max-w-xl">
            {stateToEntries({ ...state, q: null, pagina: 1 }).map(([k, v], i) => (
              <input key={`${k}-${i}`} type="hidden" name={k} value={v} />
            ))}
            <label className="sr-only" htmlFor="q">
              Buscar
            </label>
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" aria-hidden />
              <input
                id="q"
                name="q"
                type="search"
                defaultValue={state.q ?? ''}
                placeholder="Buscar marca, modelo o referencia"
                className="w-full rounded-full bg-white text-ink pl-11 pr-4 py-3 outline-none"
              />
            </div>
            <button type="submit" className="btn btn-light">
              Buscar
            </button>
          </form>
        </div>
      </div>

      <section className="py-8 sm:py-12">
        <div className="wrap grid lg:grid-cols-[250px_1fr] gap-x-10 gap-y-4">
          <aside>
            <FiltersDrawer activeCount={activeCount} resultCount={result.count}>
              <FilterPanel
                state={state}
                sections={sections}
                priceCounts={result.priceCounts}
                onSaleCount={result.onSaleCount}
              />
            </FiltersDrawer>
          </aside>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 mb-6">
              {chips.length > 0 && (
                <ul className="flex flex-wrap gap-2 m-0 p-0 list-none flex-1 min-w-0" aria-label="Filtros aplicados">
                  {chips.map((chip) => (
                    <li key={chip.href}>
                      <Link
                        href={chip.href}
                        scroll={false}
                        aria-label={`Quitar filtro ${chip.label}`}
                        className="inline-flex items-center gap-1.5 bg-white border border-line rounded-full pl-3.5 pr-2.5 py-1.5 text-[0.9rem] font-semibold no-underline hover:border-ink"
                      >
                        {chip.label}
                        <X className="w-3.5 h-3.5" aria-hidden />
                      </Link>
                    </li>
                  ))}
                  <li>
                    <Link href={clearHref} className="inline-block py-1.5 text-[0.9rem] font-semibold text-accent no-underline hover:underline">
                      Limpiar todo
                    </Link>
                  </li>
                </ul>
              )}
              <div className="ml-auto">
                <SortSelect value={state.orden} options={sortOptions} />
              </div>
            </div>

            {result.failed ? (
              <div className="text-center py-20">
                <p className="text-muted mb-6">No pudimos cargar el catálogo. Probá de nuevo en un momento.</p>
              </div>
            ) : products.length > 0 ? (
              <ProductGrid products={products} />
            ) : (
              <div className="text-center py-20">
                <p className="text-muted mb-6">No encontramos productos con esos filtros.</p>
                <Link href="/catalogo" className="btn btn-dark">
                  Ver todo el catálogo
                </Link>
              </div>
            )}

            {pages > 1 && (
              <Pagination state={state} pages={pages} />
            )}
          </div>
        </div>
      </section>

      {/* Texto propio de la marca o categoría, para Google y para quien llega
          por una búsqueda. Debajo de los productos, para no correrlos. */}
      {seoText && (
        <section className="pb-14 sm:pb-20" aria-labelledby="sobre">
          <div className="wrap">
            <div className="max-w-[68ch] border-t border-line pt-10">
              <h2 id="sobre" className="text-[clamp(1.4rem,2.6vw,1.8rem)] mb-4">
                {seoText.title}
              </h2>
              {seoText.paragraphs.map((p) => (
                <p key={p} className="text-muted text-[1.02rem] leading-relaxed mb-3 last:mb-0">
                  {p}
                </p>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  )
}

function Pagination({ state, pages }: { state: CatalogState; pages: number }) {
  const page = state.pagina
  return (
    <nav aria-label="Páginas" className="flex justify-center items-center gap-3 mt-12">
      {page > 1 && (
        <Link href={catalogHref(state, { pagina: page - 1 })} className="btn btn-outline btn-sm">
          ← Anterior
        </Link>
      )}
      <span className="text-muted text-[0.95rem]">
        Página {page} de {pages}
      </span>
      {page < pages && (
        <Link href={catalogHref(state, { pagina: page + 1 })} className="btn btn-outline btn-sm">
          Siguiente →
        </Link>
      )}
    </nav>
  )
}
