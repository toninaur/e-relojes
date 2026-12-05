import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { absoluteUrl, brand, whatsappUrl } from '@/lib/brand'
import { brandHref, brandLetter, getBrandDirectory, type BrandSummary } from '@/lib/medusa/brands'
import { landing } from '@/content/landing'
import BrandLogo from '@/components/BrandLogo'
import StoreImage from '@/components/StoreImage'
import { WhatsAppIcon } from '@/components/icons'

// /marcas: todas las marcas del local, para entrar al catálogo por marca sin
// usar los filtros. Arriba las destacadas (las de la portada) con fotos de sus
// productos; abajo todas de la A a la Z, con un índice de letras. Cada marca
// lleva al catálogo con esa marca elegida (/catalogo?marca=…).

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Marcas',
  description: `Todas las marcas de ${brand.legalName}: relojes Tissot, Seiko, Citizen, Casio, Invicta y más, lentes, bolsos y accesorios.`,
  alternates: { canonical: '/marcas' },
  openGraph: { url: absoluteUrl('/marcas') },
}

const ALPHABET = '#ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

const productsLabel = (n: number) => `${n} ${n === 1 ? 'producto' : 'productos'}`

export default async function BrandsPage() {
  const { enabled, all, featured, productCount } = await getBrandDirectory()
  // Despublicada en Panel → Marcas.
  if (!enabled) notFound()

  const groups = new Map<string, BrandSummary[]>()
  for (const b of all) {
    const letter = brandLetter(b.title)
    groups.set(letter, [...(groups.get(letter) ?? []), b])
  }
  const letters = ALPHABET.filter((l) => groups.has(l))

  return (
    <>
      {/* Encabezado oscuro, como el catálogo, con el índice de letras. */}
      <div className="bg-ink text-white pt-12 pb-9 glow-dark">
        <div className="wrap">
          <p className="text-[0.82rem] font-semibold tracking-[0.14em] uppercase text-white/55 mb-3">Marcas</p>
          <h1 className="text-[clamp(2.2rem,5vw,3.6rem)] mb-3">Elegí tu marca</h1>
          <p className="text-white/70 m-0 max-w-[56ch]">
            {all.length > 0
              ? `${all.length} marcas y ${productsLabel(productCount)}. Tocá una y mirá todo lo que tenemos de ella.`
              : 'Estamos cargando las marcas. Mientras tanto, mirá el catálogo completo.'}
          </p>

          {letters.length > 1 && (
            <nav aria-label="Marcas por letra" className="mt-7 -mx-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none]">
              <ul className="flex gap-1 m-0 p-0 px-1 list-none w-max">
                {ALPHABET.filter((l) => l !== '#' || groups.has('#')).map((l) =>
                  groups.has(l) ? (
                    <li key={l}>
                      <a
                        href={`#letra-${l === '#' ? 'numeros' : l}`}
                        className="grid place-items-center w-9 h-9 rounded-full font-display font-semibold text-[1.02rem] text-white no-underline border border-white/15 hover:bg-white hover:text-ink hover:border-white transition-colors"
                      >
                        {l}
                      </a>
                    </li>
                  ) : (
                    <li key={l} aria-hidden className="grid place-items-center w-9 h-9 font-display text-[1.02rem] text-white/20">
                      {l}
                    </li>
                  ),
                )}
              </ul>
            </nav>
          )}
        </div>
      </div>

      {all.length === 0 && (
        <section className="section-y text-center">
          <Link href="/catalogo" className="btn btn-dark">
            Ver el catálogo
          </Link>
        </section>
      )}

      {/* Destacadas: tarjetas grandes con fotos de sus productos. */}
      {featured.length > 0 && (
        <section className="section-y !pb-[clamp(3rem,6vw,4.5rem)]" aria-labelledby="destacadas">
          <div className="wrap">
            <div data-reveal className="flex flex-wrap justify-between items-end gap-x-12 gap-y-4 mb-[clamp(1.75rem,4vw,2.75rem)]">
              <h2 id="destacadas" className="h2-display">
                Marcas destacadas
              </h2>
              <p className="max-w-[46ch] text-[1.05rem] text-muted m-0">
                {landing.brands.title}: relojes, lentes y accesorios.
              </p>
            </div>
            <ul data-reveal-stagger className="grid grid-cols-2 min-[700px]:grid-cols-3 min-[1000px]:grid-cols-4 gap-3 sm:gap-5 m-0 p-0 list-none">
              {featured.map((b, i) => (
                <li key={b.handle} style={{ ['--i' as string]: i }}>
                  <FeaturedCard brand={b} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Todas, de la A a la Z. */}
      {letters.length > 0 && (
        <section className="section-y bg-white border-t border-line" aria-labelledby="todas">
          <div className="wrap">
            <h2 id="todas" data-reveal className="h2-display mb-[clamp(1.75rem,4vw,2.75rem)]">
              De la A a la Z
            </h2>
            <div className="border-t border-line">
              {letters.map((l) => (
                <div
                  key={l}
                  id={`letra-${l === '#' ? 'numeros' : l}`}
                  className="grid grid-cols-1 min-[480px]:grid-cols-[2.75rem_minmax(0,1fr)] sm:grid-cols-[5rem_minmax(0,1fr)] gap-x-4 gap-y-3 py-6 sm:py-8 border-b border-line scroll-mt-[100px]"
                >
                  <span aria-hidden className="font-display font-semibold text-[2.1rem] sm:text-[2.8rem] leading-none text-[#c9c4ba]">
                    {l}
                  </span>
                  <ul className="grid grid-cols-1 min-w-0 min-[560px]:grid-cols-2 min-[900px]:grid-cols-3 gap-2.5 m-0 p-0 list-none">
                    {groups.get(l)!.map((b) => (
                      <li key={b.handle}>
                        <BrandRow brand={b} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Cierre: una marca que no está. */}
      <section className="py-14 sm:py-16 bg-ink text-white glow-dark">
        <div data-reveal className="wrap flex flex-wrap items-center justify-between gap-6">
          <div>
            <h2 className="text-[clamp(1.6rem,3.2vw,2.2rem)] mb-2">¿Buscás una marca que no está?</h2>
            <p className="text-white/70 m-0">Escribinos y te ayudamos a encontrar lo que buscás.</p>
          </div>
          <a
            href={whatsappUrl(`${brand.whatsapp.greeting} Estoy buscando una marca que no vi en la web:`)}
            data-wa-source="marcas-no-encontrada"
            target="_blank"
            rel="noopener"
            className="btn btn-light"
          >
            <WhatsAppIcon />
            Consultar por WhatsApp
          </a>
        </div>
      </section>
    </>
  )
}

/** Marca destacada: collage de hasta 3 fotos (una grande y dos chicas), nombre y cantidad. */
function FeaturedCard({ brand: b }: { brand: BrandSummary }) {
  const [main, ...rest] = b.images
  return (
    <Link
      href={brandHref(b.handle)}
      className="group tilt-card flex flex-col h-full bg-white border border-line rounded-[var(--radius-card)] overflow-hidden no-underline text-ink"
    >
      <span
        className={`grid gap-px bg-line border-b border-line aspect-[4/3] ${rest.length ? 'grid-cols-[2fr_1fr]' : ''} ${
          rest.length > 1 ? 'grid-rows-2' : ''
        }`}
      >
        {main ? (
          <Photo src={main} className={rest.length > 1 ? 'row-span-2' : ''} sizes="(min-width: 1000px) 200px, 30vw" />
        ) : (
          <span className="grid place-items-center bg-ink text-white font-display text-[1.6rem] px-4 text-center">{b.title}</span>
        )}
        {rest.map((src) => (
          <Photo key={src} src={src} sizes="(min-width: 1000px) 100px, 15vw" />
        ))}
      </span>
      <span className="flex flex-col gap-2.5 p-3.5 sm:px-5 sm:pt-5 sm:pb-4">
        {/* El logo usa todo el ancho de la tarjeta (los muy anchos, como
            Tommy Hilfiger, si no quedan diminutos). */}
        <span className="flex items-center h-10 sm:h-11 min-w-0">
          <BrandLogo
            logo={b.logo}
            title={b.title}
            height={40}
            maxWidth={190}
            className="max-w-full h-auto"
            textClassName="truncate !text-[1.15rem] sm:!text-[1.4rem]"
          />
        </span>
        <span className="flex items-center justify-between gap-3">
          <span className="text-[0.82rem] sm:text-[0.9rem] text-muted">{productsLabel(b.count)}</span>
          <span
            aria-hidden
            className="hidden sm:grid place-items-center shrink-0 w-8 h-8 rounded-full border border-line transition-colors duration-300 group-hover:bg-ink group-hover:border-ink group-hover:text-white"
          >
            <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5" />
          </span>
        </span>
      </span>
    </Link>
  )
}

function Photo({ src, className = '', sizes }: { src: string; className?: string; sizes: string }) {
  return (
    <span className={`relative block bg-white overflow-hidden ${className}`}>
      <StoreImage
        src={src}
        alt=""
        fill
        sizes={sizes}
        className="object-contain p-2 transition-transform duration-700 ease-out group-hover:scale-[1.05] motion-reduce:group-hover:scale-100"
      />
    </span>
  )
}

/** Marca en el listado A–Z: logo (o la foto de un producto si no hay logo), nombre y cantidad. */
function BrandRow({ brand: b }: { brand: BrandSummary }) {
  const logo = b.logo
  return (
    <Link
      href={brandHref(b.handle)}
      className="group lift-card !shadow-none hover:!shadow-[var(--shadow-card)] flex items-center gap-3.5 p-2.5 pr-4 rounded-xl border border-line bg-white no-underline text-ink hover:border-[#cfcac1]"
    >
      <span
        className={`relative grid place-items-center h-14 shrink-0 rounded-lg overflow-hidden ${
          logo ? 'w-[5.5rem] min-[400px]:w-28 bg-paper px-2 min-[400px]:px-2.5' : 'w-14 border border-line bg-white'
        }`}
      >
        {logo ? (
          <BrandLogo logo={logo} title={b.title} decorative height={30} maxWidth={92} className="max-w-full h-auto" />
        ) : b.images[0] ? (
          <StoreImage src={b.images[0]} alt="" fill sizes="56px" className="object-contain p-1" />
        ) : (
          <span className="absolute inset-0 grid place-items-center bg-ink text-white font-display font-semibold">
            {b.title.charAt(0)}
          </span>
        )}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block font-semibold truncate">{b.title}</span>
        <span className="block text-[0.85rem] text-muted">{productsLabel(b.count)}</span>
      </span>
      <ArrowRight aria-hidden className="w-4 h-4 shrink-0 text-muted transition-transform duration-300 group-hover:translate-x-1 group-hover:text-ink" />
    </Link>
  )
}
