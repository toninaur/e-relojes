'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { whatsappUrl } from '@/lib/brand'

// Si algo falla al mostrar una página (por ejemplo, el servidor de la tienda
// no responde un momento), en lugar de la pantalla de error del navegador se
// ve esto: reintentar, volver al inicio o escribir por WhatsApp.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[pagina]', error)
  }, [error])

  return (
    <section className="wrap section-y text-center max-w-xl mx-auto">
      <h1 className="text-[clamp(1.8rem,4vw,2.6rem)] mb-3">Algo no cargó bien</h1>
      <p className="text-muted mb-8">
        Puede ser un problema momentáneo. Probá de nuevo en unos segundos o escribinos por WhatsApp y te ayudamos.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className="btn btn-dark">
          Reintentar
        </button>
        <Link href="/" className="btn btn-outline">
          Ir al inicio
        </Link>
        <a href={whatsappUrl('Hola! Quise ver algo en la web y no cargó.')} data-wa-source="pagina-error" className="btn btn-outline" target="_blank" rel="noopener noreferrer">
          WhatsApp
        </a>
      </div>
    </section>
  )
}
