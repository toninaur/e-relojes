'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { brand } from '@/lib/brand'
import { CONSENT_OPEN_EVENT, readConsent, saveConsent, type Consent } from '@/lib/consent'

// Aviso de cookies (reglas en lib/consent.ts). Aparece abajo hasta que el
// visitante elige; no bloquea la página. Se vuelve a abrir con el botón
// "Cookies" del pie. En el celular queda arriba del botón flotante de
// WhatsApp para no taparlo. Es fijo: no mueve el contenido (PageSpeed).
// Se muestra recién en el navegador: el servidor no sabe qué eligió cada uno.

export default function CookieBanner() {
  const [open, setOpen] = useState(false)
  const [reopened, setReopened] = useState(false)
  const firstButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (readConsent() === null) setOpen(true)
    const show = () => {
      setReopened(true)
      setOpen(true)
    }
    window.addEventListener(CONSENT_OPEN_EVENT, show)
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, show)
  }, [])

  // Abierto desde el pie: el foco va al aviso (teclado y lectores de pantalla).
  useEffect(() => {
    if (open && reopened) firstButton.current?.focus()
  }, [open, reopened])

  if (!open) return null

  const choose = (choice: Consent) => {
    saveConsent(choice)
    setOpen(false)
  }

  return (
    <section
      aria-label="Aviso de cookies"
      className="fixed z-[70] left-[calc(0.75rem+env(safe-area-inset-left))] right-[calc(0.75rem+env(safe-area-inset-right))] bottom-[calc(1.1rem+58px+0.75rem+env(safe-area-inset-bottom))] sm:right-auto sm:bottom-[calc(1.1rem+env(safe-area-inset-bottom))] sm:max-w-[26rem] rounded-2xl bg-ink text-white border border-ink-line shadow-[0_12px_40px_-8px_rgba(0,0,0,.55)] p-5 animate-panel-in"
    >
      <h2 className="text-[1.05rem] font-semibold mb-1.5">Cookies</h2>
      <p className="text-[0.92rem] leading-relaxed text-white/80">
        Usamos cookies para que funcione el carrito y, con Google Analytics, para medir las visitas y mejorar la tienda.
        Si aceptás, también las de publicidad. Si rechazás, dejamos de medir tu visita. Podés cambiarlo cuando quieras
        desde «Cookies», al pie de la página.
        {brand.legalPagesVisible && (
          <>
            {' '}
            <Link href="/privacidad" className="text-white underline underline-offset-2">
              Política de privacidad
            </Link>
            .
          </>
        )}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button ref={firstButton} type="button" onClick={() => choose('denied')} className="btn btn-sm btn-outline-light justify-center">
          Rechazar
        </button>
        <button type="button" onClick={() => choose('granted')} className="btn btn-sm btn-light justify-center">
          Aceptar
        </button>
      </div>
    </section>
  )
}
