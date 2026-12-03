'use client'

import { useEffect, useRef } from 'react'
import Script from 'next/script'
import { usePathname } from 'next/navigation'

// Google Analytics 4 y Pixel de Meta. Cada uno se carga solo si su id está en
// las variables del servicio storefront en Railway:
//   NEXT_PUBLIC_GA_ID          G-XXXXXXXXXX
//   NEXT_PUBLIC_META_PIXEL_ID  número del Pixel
// Son NEXT_PUBLIC_: se leen al compilar, así que cambiarlas pide un deploy.
//
// GA4 cuenta solo los cambios de página de la tienda (medición mejorada,
// historial del navegador). El Pixel no: se le avisa en cada cambio de ruta.
// Los eventos de compra están en lib/analytics.ts.

const GA_ID = process.env.NEXT_PUBLIC_GA_ID?.trim()
const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim()

export default function Analytics() {
  const pathname = usePathname()
  const first = useRef(true)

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
      {GA_ID && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config',${JSON.stringify(GA_ID)});`}
          </Script>
        </>
      )}
      {PIXEL_ID && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(PIXEL_ID)});fbq('track','PageView');`}
        </Script>
      )}
    </>
  )
}
