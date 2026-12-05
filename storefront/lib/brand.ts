// Datos del negocio, en un solo lugar. Para un cliente nuevo: editar este
// archivo, los textos de content/landing.ts, los colores de app/globals.css y
// las imágenes de public/brand y public/images. Ningún componente debería
// tener datos del cliente escritos a mano.
export const brand = {
  name: 'e-relojes',
  legalName: 'e-relojes Paraguay',
  description:
    'Relojes Tissot, Seiko, Citizen, Casio, Invicta y más, perfumes y decants, joyas y accesorios. Local en Asunción y envíos a todo el país.',
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:8000',
  // Sitio de demostración: aviso arriba de todo y fuera de Google.
  demo: process.env.NEXT_PUBLIC_DEMO_MODE === '1',
  logo: '/brand/logo.png',
  whatsapp: {
    number: '595992295298',
    display: '0992 295 298',
    greeting: 'Hola, e-relojes.',
  },
  // Catálogos en PDF que el local comparte por Drive.
  catalogsUrl: 'https://drive.google.com/drive/folders/1TznXmLfO0PEeuW9-vA1lI9IiPtmZvw0F',
  // Páginas legales (términos, cambios y devoluciones, privacidad): ocultas
  // hasta que e-relojes apruebe los textos (Panel → Páginas). En false dan 404 y
  // no aparecen en el pie, el carrito ni el sitemap.
  legalPagesVisible: false as boolean,
  social: [
    { label: 'Instagram', handle: '@e.relojes_paraguay', url: 'https://www.instagram.com/e.relojes_paraguay/' },
    { label: 'TikTok', handle: '@e.relojes_paraguay', url: 'https://www.tiktok.com/@e.relojes_paraguay' },
  ],
  location: {
    address: 'Radio Operadores del Chaco casi Celsa Speratti 968, barrio Mburicao, Asunción',
    hours: ['Lunes a viernes, 9:00 a 18:00', 'Sábados, 9:00 a 14:00'],
    // Lo mismo, para buscadores (datos estructurados). Mantener igual que hours.
    openingHours: [
      { days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '09:00', closes: '18:00' },
      { days: ['Saturday'], opens: '09:00', closes: '14:00' },
    ],
    city: 'Asunción',
    geo: { lat: -25.3031824, lng: -57.5984128 },
    mapsUrl:
      'https://www.google.com/maps/place/e-relojes+Paraguay/@-25.3029362,-57.5994267,18.08z/data=!4m6!3m5!1s0x945da888291a5e8d:0x49cdb17e548288ac!8m2!3d-25.3031824!4d-57.5984128!16s%2Fg%2F11gfj4_mtz',
    mapEmbedUrl: 'https://www.google.com/maps?q=-25.3031824,-57.5984128&z=17&output=embed',
    doorPhoto: '/images/porton.jpg',
    doorHint: 'Buscá el portón gris con el cartel de e-relojes y el número 968.',
  },
  // Datos para pagar por transferencia: se muestran al confirmar el pedido.
  // Cuenta confirmada por e-relojes el 19/11/2026. En Aronium estos pagos se
  // cargan con la forma de pago "Itaú" (connector/config.json).
  payment: {
    transferInstructions: [
      'Banco: Itaú',
      'Caja de ahorro: 720204760',
      'Titular: Gianni Iliou',
      'C.I.: 3.520.390',
      'Alias (celular): +595992295298',
    ].join('\n'),
  },
  reviews: {
    score: '4,7',
    count: 92,
    source: 'Google',
    url: 'https://www.google.com/maps/place/e-relojes+Paraguay/@-25.3029362,-57.5994267,18.08z/data=!4m6!3m5!1s0x945da888291a5e8d:0x49cdb17e548288ac!8m2!3d-25.3031824!4d-57.5984128!16s%2Fg%2F11gfj4_mtz',
    // Link directo para escribir una reseña: perfil de empresa de Google →
    // "Pedir reseñas" (g.page/r/…/review). Vacío: /resena lleva a la ficha.
    writeUrl: 'https://g.page/r/CayIglR-sc1JEBM/review' as string,
  },
}

export function absoluteUrl(path: string): string {
  return `${brand.siteUrl}${path}`
}

export function whatsappUrl(message?: string): string {
  const base = `https://wa.me/${brand.whatsapp.number}`
  return message ? `${base}?text=${encodeURIComponent(message)}` : base
}
