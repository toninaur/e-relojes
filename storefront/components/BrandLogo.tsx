import Image from 'next/image'
import type { BrandLogoAsset } from '@/lib/medusa/content'

// Logo de una marca en sus colores (PNG con transparencia: los de fábrica de
// public/brand/logos y los que se suben en Panel → Marcas). Sobre fondo oscuro
// (tone "light") va dentro de una placa blanca, para que un logo negro o de
// color se lea igual; sin logo, el nombre va en el color del texto.
//
// Tamaño óptico: un logo muy ancho ("CAROLINA HERRERA") con la misma altura
// que uno compacto (Under Armour) se ve mucho más grande. Se reparte la misma
// superficie entre todos: los anchos quedan más bajos y los compactos, más
// altos, siempre dentro de `height` × `maxWidth`.
//
// Sin logo, el nombre en la tipografía de la página.

/** Proporción (ancho/alto) que ocupa toda la altura disponible. */
const REFERENCE_RATIO = 3.2

export default function BrandLogo({
  logo,
  title,
  height,
  maxWidth,
  tone = 'dark',
  decorative = false,
  className = '',
  textClassName = '',
}: {
  logo: BrandLogoAsset | null
  title: string
  /** Alto máximo del logo, en px. */
  height: number
  /** Ancho máximo, en px. */
  maxWidth: number
  tone?: 'dark' | 'light'
  /** El nombre ya está al lado o en el link: el logo no se lee en voz alta. */
  decorative?: boolean
  className?: string
  textClassName?: string
}) {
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

  const ratio = logo.width / logo.height
  const area = height * height * REFERENCE_RATIO
  let displayHeight = Math.min(height, Math.max(height * 0.45, Math.sqrt(area / ratio)))
  let displayWidth = displayHeight * ratio
  if (displayWidth > maxWidth) {
    displayWidth = maxWidth
    displayHeight = maxWidth / ratio
  }

  const image = (
    <Image
      src={logo.url}
      alt={decorative ? '' : title}
      width={Math.round(displayWidth)}
      height={Math.round(displayHeight)}
      sizes={`${Math.round(displayWidth)}px`}
      className={`select-none ${className}`}
      draggable={false}
    />
  )
  if (tone === 'light') {
    return <span className="inline-flex items-center rounded-md bg-white px-2 py-1">{image}</span>
  }
  return image
}
