'use client'

import { useEffect, useRef } from 'react'
import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { trackWhatsApp, type TrackedItem } from '@/lib/analytics'
import { CONSENT_KEY } from '@/lib/consent'

// Google Analytics 4 y Pixel de Meta. Cada uno se carga solo si su id está en
// las variables del servicio storefront en Railway:
//   NEXT_PUBLIC_GA_ID          G-XXXXXXXXXX
//   NEXT_PUBLIC_META_PIXEL_ID  número del Pixel
// Son NEXT_PUBLIC_: se leen al compilar, así que cambiarlas pide un deploy.
//
// GA4 cuenta solo los cambios de página de la tienda (medición mejorada,
// historial del navegador). El Pixel no: se le avisa en cada cambio de ruta.
// Los eventos de compra están en lib/analytics.ts.
//
// Clics a WhatsApp: un solo detector para todos los links wa.me de la tienda
// (lib/analytics.ts, trackWhatsApp). El origen sale de `data-wa-source` o, si
// el link no lo tiene, de dónde está (encabezado, pie o la sección).

const GA_ID = process.env.NEXT_PUBLIC_GA_ID?.trim()
const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim()

function whatsappSource(link: HTMLAnchorElement): string {
  if (link.dataset.waSource) return link.dataset.waSource
  if (link.closest('header')) return 'encabezado'
  if (link.closest('footer')) return 'pie'
  const section = link.closest<HTMLElement>('section[id], [data-wa-section]')
  return section?.dataset.waSection ?? section?.id ?? 'pagina'
}

function onWhatsAppClick(event: MouseEvent) {
  // Clic normal o con la rueda (abre en otra pestaña).
  if (event.type === 'auxclick' && event.button !== 1) return
  const link = (event.target as Element | null)?.closest?.('a[href^="https://wa.me/"]')
  if (!(link instanceof HTMLAnchorElement)) return
  let item: (TrackedItem & { currency?: string }) | undefined
  try {
    item = link.dataset.waItem ? JSON.parse(link.dataset.waItem) : undefined
  } catch {
    item = undefined
  }
  trackWhatsApp(whatsappSource(link), item)
}

export default function Analytics() {
  const pathname = usePathname()
  const first = useRef(true)

  useEffect(() => {
    document.addEventListener('click', onWhatsAppClick, true)
    document.addEventListener('auxclick', onWhatsAppClick, true)
    return () => {
      document.removeEventListener('click', onWhatsAppClick, true)
      document.removeEventListener('auxclick', onWhatsAppClick, true)
    }
  }, [])

  useEffect(() => {
    // La primera página ya la cuenta el init del Pixel.
    if (first.current) {
      first.current = false
      return
    }
    const fbq = (window as { fbq?: (...args: unknown[]) => void }).fbq
    fbq?.('track', 'PageView')
  }, [pathname])

  return (
    <>
      {/* Google Analytics, parte 2: la librería (unos 170 KB) se baja cuando
          la página ya cargó, para no competir con lo que se ve primero
          (PageSpeed). La cola y la configuración están en app/layout.tsx. */}
      {GA_ID && (
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`} strategy="lazyOnload" />
      )}
      {PIXEL_ID && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');var c=null;try{c=localStorage.getItem(${JSON.stringify(CONSENT_KEY)})}catch(e){}fbq('consent',c==='granted'?'grant':'revoke');fbq('init',${JSON.stringify(PIXEL_ID)});fbq('track','PageView');`}
        </Script>
      )}
    </>
  )
}
