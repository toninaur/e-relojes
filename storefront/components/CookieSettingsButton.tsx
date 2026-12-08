'use client'

import { openConsent } from '@/lib/consent'

// Pie de página: vuelve a abrir el aviso de cookies para cambiar la elección.
export default function CookieSettingsButton() {
  return (
    <button type="button" onClick={openConsent} className="text-white/70 hover:underline hover:text-white cursor-pointer">
      Cookies
    </button>
  )
}
