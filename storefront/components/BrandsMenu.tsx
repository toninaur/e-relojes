'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight, ChevronDown } from 'lucide-react'
import type { BrandLogoAsset } from '@/lib/medusa/content'
import BrandLogo from './BrandLogo'
import StoreImage from './StoreImage'

// Menú "Marcas" del encabezado (computadora). Se abre al pasar el mouse o con
// un clic: un panel oscuro de lado a lado, debajo del encabezado, con las
// marcas destacadas (foto y logo) y todas las demás de la A a la Z. Cada
// marca lleva al catálogo con esa marca ya elegida. En el celular, "Marcas"
// es un link a /marcas (SiteHeader).

export interface MenuBrand {
  title: string
  handle: string
  count: number
  image: string | null
  logo: BrandLogoAsset | null
  /** Lugar en la lista de la portada; null si no es destacada. */
  featuredRank: number | null
}

// Demoras del hover: que no se abra al cruzar el mouse de pasada ni se cierre
// al bajar en diagonal hacia el panel.
const OPEN_DELAY_MS = 90
const CLOSE_DELAY_MS = 180
const MAX_FEATURED = 8

export default function BrandsMenu({
  brands,
  open,
  onOpenChange,
  className = '',
}: {
  brands: MenuBrand[]
  open: boolean
  onOpenChange: (open: boolean) => void
  className?: string
}) {
  const pathname = usePathname()
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // El panel va pegado abajo del encabezado (que es sticky).
  const [top, setTop] = useState(0)

  const setOpen = (next: boolean) => {
    clearTimeout(timer.current)
    if (next) setTop(document.querySelector('header')?.getBoundingClientRect().bottom ?? 0)
    onOpenChange(next)
  }
  const later = (next: boolean) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(next), next ? OPEN_DELAY_MS : CLOSE_DELAY_MS)
  }

  // Cambió de página: se cierra.
  useEffect(() => onOpenChange(false), [pathname])
  useEffect(() => () => clearTimeout(timer.current), [])

  // Escape cierra y devuelve el foco al botón; un clic afuera, también cierra.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  if (!brands.length) return null

  // En el orden de la portada (Tissot, Seiko, Citizen…), no alfabético.
  const featured = brands
    .filter((b) => b.featuredRank !== null)
    .sort((a, b) => a.featuredRank! - b.featuredRank!)
    .slice(0, MAX_FEATURED)
  const active = pathname.startsWith('/marcas')
  const close = () => setOpen(false)

  return (
    <div
      ref={rootRef}
      className={className}
      onPointerEnter={(e) => e.pointerType === 'mouse' && later(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && later(false)}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className={`relative inline-flex items-center gap-1 text-[0.95rem] font-medium transition-colors cursor-pointer ${
          active || open ? 'text-white' : 'text-white/75 hover:text-white'
        } after:absolute after:-bottom-2 after:left-0 after:right-0 after:h-0.5 after:bg-white after:transition-transform after:duration-300 after:ease-out ${
          active ? 'after:scale-x-100' : 'after:scale-x-0'
        }`}
      >
        Marcas
        <ChevronDown
          aria-hidden
          className={`w-4 h-4 transition-transform duration-300 ease-[var(--ease-out-soft)] ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          id={panelId}
          style={{ top }}
          className="animate-panel-in fixed inset-x-0 z-40 bg-ink text-white border-b border-[#262626] shadow-[0_24px_50px_-12px_rgb(0_0_0/0.55)] glow-dark"
        >
          <div className="wrap grid grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] gap-12 py-9">
            {featured.length > 0 && (
              <section aria-labelledby={`${panelId}-dest`}>
                <h2 id={`${panelId}-dest`} className="font-sans text-[0.78rem] font-semibold tracking-[0.14em] uppercase text-white/55 mb-5">
                  Destacadas
                </h2>
                <ul className="grid grid-cols-4 gap-3 m-0 p-0 list-none">
                  {featured.map((b) => (
                    <li key={b.handle}>
                      <Link
                        href={`/catalogo?marca=${encodeURIComponent(b.handle)}`}
                        onClick={close}
                        className="group block no-underline text-white rounded-xl p-2 -m-2 hover:bg-white/[0.04] transition-colors"
                      >
                        <span className="block aspect-square rounded-lg bg-white overflow-hidden">
                          {b.image && (
                            <StoreImage
                              src={b.image}
                              alt=""
                              width={160}
                              height={160}
                              className="w-full h-full object-contain p-2 transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:scale-[1.06]"
                            />
                          )}
                        </span>
                        <span className="flex items-center h-8 mt-2.5 opacity-90 group-hover:opacity-100 transition-opacity">
                          <BrandLogo logo={b.logo} title={b.title} tone="light" height={24} maxWidth={128} />
                        </span>
                        <span className="block text-[0.8rem] text-white/50">
                          {b.count} {b.count === 1 ? 'producto' : 'productos'}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby={`${panelId}-todas`} className="flex flex-col min-w-0">
              <h2 id={`${panelId}-todas`} className="font-sans text-[0.78rem] font-semibold tracking-[0.14em] uppercase text-white/55 mb-5">
                Todas las marcas
              </h2>
              <ul className="columns-3 gap-6 m-0 p-0 list-none">
                {brands.map((b) => (
                  <li key={b.handle} className="break-inside-avoid">
                    <Link
                      href={`/catalogo?marca=${encodeURIComponent(b.handle)}`}
                      onClick={close}
                      className="group flex items-baseline justify-between gap-2 py-[0.3rem] no-underline text-white/80 hover:text-white text-[0.93rem]"
                    >
                      <span className="truncate transition-transform duration-300 ease-[var(--ease-out-soft)] group-hover:translate-x-0.5">
                        {b.title}
                      </span>
                      <span className="text-[0.75rem] text-white/35 tabular-nums">{b.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link
                href="/marcas"
                onClick={close}
                className="group mt-auto pt-6 inline-flex items-center gap-2 self-start font-semibold text-white no-underline"
              >
                Ver todas las marcas
                <ArrowRight aria-hidden className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}
