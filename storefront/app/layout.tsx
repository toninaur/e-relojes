import type { Metadata, Viewport } from 'next'
import { Figtree, Fraunces } from 'next/font/google'
import { brand } from '@/lib/brand'
import { CartProvider } from '@/lib/CartContext'
import { getBrandDirectory } from '@/lib/medusa/brands'
import SiteHeader from '@/components/SiteHeader'
import type { MenuBrand } from '@/components/BrandsMenu'
import SiteFooter from '@/components/SiteFooter'
import WhatsAppFloat from '@/components/WhatsAppFloat'
import MotionEffects from '@/components/MotionEffects'
import Analytics from '@/components/Analytics'
import './globals.css'

const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap' })
const figtree = Figtree({ subsets: ['latin'], variable: '--font-figtree', display: 'swap' })

export const metadata: Metadata = {
  metadataBase: new URL(brand.siteUrl),
  title: { default: `${brand.legalName} | Relojes, perfumes y accesorios en Asunción`, template: `%s | ${brand.name}` },
  description: brand.description,
  openGraph: { type: 'website', siteName: brand.legalName, locale: 'es_PY', images: ['/images/seiko-gmt.jpg'] },
  twitter: { card: 'summary_large_image' },
  // iPhone: que Safari no convierta en links de llamada los números de la
  // página (referencias, RUC, precios). El teléfono de contacto ya es un link
  // a WhatsApp.
  formatDetection: { telephone: false, address: false, email: false },
  // Nombre corto al agregar la tienda a la pantalla de inicio del iPhone (el
  // ícono es app/apple-icon.png).
  appleWebApp: { title: brand.name },
  // Verificación de Google Search Console y de dominio en Meta (variables del
  // servicio storefront en Railway; piden deploy).
  verification: {
    ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.NEXT_PUBLIC_META_DOMAIN_VERIFICATION
      ? { other: { 'facebook-domain-verification': process.env.NEXT_PUBLIC_META_DOMAIN_VERIFICATION } }
      : {}),
  },
  ...(brand.demo ? { robots: { index: false, follow: false } } : {}),
}

export const viewport: Viewport = {
  themeColor: '#0d0d0d',
  viewportFit: 'cover',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Marcas del menú "Marcas" del encabezado (cacheadas 5 min: lib/medusa/brands.ts).
  // Despublicadas en Panel → Marcas: sin menú.
  const directory = await getBrandDirectory()
  const featuredRank = new Map(directory.featured.map((b, i) => [b.handle, i]))
  const menuBrands: MenuBrand[] = directory.enabled
    ? directory.all.map((b) => ({
        title: b.title,
        handle: b.handle,
        count: b.count,
        image: b.images[0] ?? null,
        logo: b.logo,
        featuredRank: featuredRank.get(b.handle) ?? null,
      }))
    : []
  return (
    <html lang="es" className={`${fraunces.variable} ${figtree.variable}`}>
      {/* Columna de alto completo: con poco contenido (carrito vacío, 404) el
          pie queda abajo de la pantalla en vez de subir. */}
      <body className="min-h-dvh flex flex-col">
        {brand.demo && (
          <div className="bg-star text-ink text-center text-xs sm:text-sm font-medium px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
            Sitio de demostración: los productos, precios y pedidos no son reales.
          </div>
        )}
        <CartProvider>
          <SiteHeader brands={menuBrands} />
          <main className="flex-1">{children}</main>
          <SiteFooter />
          <WhatsAppFloat />
        </CartProvider>
        <MotionEffects />
        <Analytics />
      </body>
    </html>
  )
}
