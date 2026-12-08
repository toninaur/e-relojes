// Aviso de cookies: la elección del visitante y cómo se les avisa a Google y
// a Meta (Consent Mode v2 y el consentimiento del Pixel).
//
// Decisión de e-relojes: mientras el visitante no elige, Google Analytics
// mide (sin publicidad). "Aceptar" activa todo, también la publicidad y el
// Pixel de Meta; "Rechazar" apaga Analytics y publicidad y borra las cookies
// de medición que ya hubiera. El estado inicial lo fija el script del
// layout (app/layout.tsx) antes de que cargue Analytics, leyendo la misma
// clave; tienen que coincidir.

export type Consent = 'granted' | 'denied'

export const CONSENT_KEY = 'cookie-consent'
/** Evento para volver a mostrar el aviso (botón "Cookies" del pie). */
export const CONSENT_OPEN_EVENT = 'cookie-consent:open'

type Fn = (...args: unknown[]) => void

export function readConsent(): Consent | null {
  try {
    const v = window.localStorage.getItem(CONSENT_KEY)
    return v === 'granted' || v === 'denied' ? v : null
  } catch {
    return null
  }
}

/** Lo que se le manda a Google con cada estado (también lo usa el layout). */
export function googleConsent(choice: Consent | null) {
  const ads = choice === 'granted' ? 'granted' : 'denied'
  return {
    ad_storage: ads,
    ad_user_data: ads,
    ad_personalization: ads,
    analytics_storage: choice === 'denied' ? 'denied' : 'granted',
  }
}

// Cookies de medición de Google (_ga, _ga_XXXX, _gid) y Meta (_fbp, _fbc).
const TRACKING_COOKIE = /^(_ga|_gid|_gat|_fbp|_fbc)/

function deleteTrackingCookies() {
  const host = window.location.hostname
  const domains = ['', host, `.${host}`, `.${host.replace(/^www\./, '')}`]
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0]?.trim()
    if (!name || !TRACKING_COOKIE.test(name)) continue
    for (const d of domains) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ''}`
    }
  }
}

export function saveConsent(choice: Consent) {
  try {
    window.localStorage.setItem(CONSENT_KEY, choice)
  } catch {
    // Navegación privada sin almacenamiento: vale para esta página.
  }
  const w = window as { gtag?: Fn; fbq?: Fn }
  w.gtag?.('consent', 'update', googleConsent(choice))
  w.fbq?.('consent', choice === 'granted' ? 'grant' : 'revoke')
  if (choice === 'denied') deleteTrackingCookies()
}

export function openConsent() {
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))
}
