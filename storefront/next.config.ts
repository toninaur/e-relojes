import type { NextConfig } from 'next'

// Optimización de imágenes (next/image): las fotos de productos que sirve el
// backend (`<backend>/static/...`) y las imágenes propias de la tienda
// (public/images y public/brand) se achican y se pasan a WebP/AVIF según la
// pantalla. Cualquier otra URL (por ejemplo una foto externa cargada en el
// banner) se muestra tal cual: ver lib/images.ts.
const backend = new URL(process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL ?? 'http://localhost:9000')
const backendIsLocal = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(backend.hostname)

// Dominio canónico: el de NEXT_PUBLIC_SITE_URL (www.erelojes.com.py). El
// dominio sin www redirige ahí, para que Google no vea dos copias de la tienda.
const site = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:8000')
const bareHost = site.hostname.startsWith('www.') ? site.hostname.slice(4) : null

// Cabeceras de seguridad en todas las páginas:
// - HSTS: el navegador usa siempre https (2 años).
// - nosniff: no adivinar el tipo de archivo (evita ejecutar algo como script).
// - frame-ancestors / X-Frame-Options: nadie puede meter la tienda en un
//   iframe ajeno (clickjacking).
// - Referrer: a otros sitios solo se manda el dominio, no la página.
// - Permissions: sin cámara, micrófono ni ubicación.
const SECURITY_HEADERS = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
]

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }]
  },
  async redirects() {
    return bareHost
      ? [{ source: '/:path*', has: [{ type: 'host' as const, value: bareHost }], destination: `${site.origin}/:path*`, permanent: true }]
      : []
  },
  images: {
    remotePatterns: [
      {
        protocol: backend.protocol === 'https:' ? 'https' : 'http',
        hostname: backend.hostname,
        port: backend.port,
        pathname: '/static/**',
      },
    ],
    localPatterns: [
      { pathname: '/images/**', search: '' },
      { pathname: '/brand/**', search: '' },
    ],
    // Obligatorio desde Next 16: las calidades permitidas.
    qualities: [75],
    formats: ['image/avif', 'image/webp'],
    // Medusa guarda cada foto subida con un nombre nuevo, así que una foto
    // optimizada no cambia: se puede cachear un mes.
    minimumCacheTTL: 2_678_400,
    // Next 16 no optimiza imágenes de IPs locales (protección SSRF). Solo se
    // permite cuando el backend es localhost, o sea en desarrollo.
    dangerouslyAllowLocalIP: backendIsLocal,
  },
}

export default nextConfig
