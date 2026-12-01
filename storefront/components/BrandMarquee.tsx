import Link from 'next/link'
import BrandLogo from './BrandLogo'

// Cinta de marcas que se desliza sola (portada → "Algunas de las marcas que
// trabajamos"). Cada marca va con su logo en gris oscuro (components/BrandLogo,
// archivos en public/brand/logos); la que no tiene logo, con su nombre en la
// tipografía de la página.
//
// La lista va dos veces seguidas y la animación corre la mitad del total, así
// el bucle no tiene salto. La segunda copia es solo visual: se oculta a los
// lectores de pantalla y no se puede enfocar con el teclado. Se frena con el
// mouse o el foco; con "reducir movimiento" va más lenta (estilos en
// app/globals.css, `.marquee`).

export interface MarqueeBrand {
  name: string
  handle: string | null
  href: string | null
}

// Velocidad pareja aunque cambie la cantidad de marcas.
const SECONDS_PER_BRAND = 3.5

export default function BrandMarquee({ brands }: { brands: MarqueeBrand[] }) {
  const duration = `${Math.max(20, brands.length * SECONDS_PER_BRAND)}s`
  return (
    <div className="marquee overflow-hidden" style={{ ['--marquee-duration' as string]: duration }}>
      <div className="marquee-track">
        <BrandList brands={brands} />
        <BrandList brands={brands} copy />
      </div>
    </div>
  )
}

function BrandList({ brands, copy = false }: { brands: MarqueeBrand[]; copy?: boolean }) {
  return (
    <ul className="flex items-center shrink-0 m-0 p-0 list-none" aria-hidden={copy || undefined}>
      {brands.map((b) => {
        const mark = (
          <BrandLogo
            handle={b.handle ?? ''}
            title={b.name}
            decorative={copy || Boolean(b.href)}
            height={44}
            maxWidth={170}
            // Gris oscuro en reposo; negro al pasar el mouse.
            className="opacity-75 transition-opacity duration-300 group-hover:opacity-100"
            textClassName="text-[#2b2b2b] transition-colors duration-300 group-hover:text-accent"
          />
        )
        return (
          <li key={b.name} className="flex items-center h-16 px-[clamp(1.5rem,3.5vw,2.75rem)]">
            {b.href ? (
              <Link
                href={b.href}
                tabIndex={copy ? -1 : undefined}
                aria-label={copy ? undefined : b.name}
                className="group flex items-center no-underline"
              >
                {mark}
              </Link>
            ) : (
              mark
            )}
          </li>
        )
      })}
    </ul>
  )
}
