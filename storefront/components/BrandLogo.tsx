import Image from 'next/image'
import { BRAND_LOGOS } from '@/lib/brand-logos'

// Logo de una marca en un solo color: negro sobre fondo claro (tone "dark") o
// blanco sobre fondo oscuro (tone "light"). Los PNG son negros con
// transparencia (lib/brand-logos.ts); el blanco se hace invirtiendo con CSS.
//
// Tamaño óptico: un logo muy ancho ("CAROLINA HERRERA") con la misma altura
// que uno compacto (Under Armour) se ve mucho más grande. Se reparte la misma
// superficie entre todos: los anchos quedan más bajos y los compactos, más
// altos, siempre dentro de `height` × `maxWidth`.
//
// Sin logo cargado, el nombre en la tipografía de la página.

/** Proporción (ancho/alto) que ocupa toda la altura disponible. */
const REFERENCE_RATIO = 3.2

export function hasBrandLogo(handle: string): boolean {
  return handle in BRAND_LOGOS
}

export default function BrandLogo({
  handle,
  title,
  height,
  maxWidth,
  tone = 'dark',
  decorative = false,
  className = '',
  textClassName = '',
}: {
  handle: string
  title: string
  /** El nombre ya está al lado o en el link: el logo no se lee en voz alta. */
  decorative?: boolean
  /** Alto máximo del logo, en px. */
  height: number
  /** Ancho máximo, en px. */
  maxWidth: number
  tone?: 'dark' | 'light'
  className?: string
  textClassName?: string
}) {
  const logo = BRAND_LOGOS[handle]
  if (!logo) {
    return (
      <span
        aria-hidden={decorative || undefined}
        className={`font-display font-semibold leading-none whitespace-nowrap ${textClassName}`}
        style={{ fontSize: Math.round(height * 0.62) }}
      >
        {title}
      </span>
    )
  }

  const [w, h] = logo
  const ratio = w / h
  const area = height * height * REFERENCE_RATIO
  let displayHeight = Math.min(height, Math.max(height * 0.45, Math.sqrt(area / ratio)))
  let displayWidth = displayHeight * ratio
  if (displayWidth > maxWidth) {
    displayWidth = maxWidth
    displayHeight = maxWidth / ratio
  }

  return (
    <Image
      src={`/brand/logos/${handle}.png`}
      alt={decorative ? '' : title}
      width={Math.round(displayWidth)}
      height={Math.round(displayHeight)}
      // El PNG ya es chico (160 px de alto); se sirve optimizado a 2x.
      sizes={`${Math.round(displayWidth)}px`}
      className={`select-none ${tone === 'light' ? 'invert' : ''} ${className}`}
      draggable={false}
    />
  )
}
