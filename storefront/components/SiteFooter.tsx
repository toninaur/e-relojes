import Link from 'next/link'
import { brand, whatsappUrl } from '@/lib/brand'
import { LEGAL_PAGES } from '@/components/legal/LegalPage'
import StoreImage from '@/components/StoreImage'
import CookieSettingsButton from '@/components/CookieSettingsButton'

export default function SiteFooter() {
  return (
    <footer className="bg-ink text-white/75 pt-12 pb-[calc(3rem+env(safe-area-inset-bottom))]">
      <div className="wrap flex flex-wrap justify-between items-start gap-8">
        <StoreImage src={brand.logo} alt={brand.name} width={79} height={56} className="h-14 w-auto" />
        <nav className="flex flex-wrap gap-x-7 gap-y-5" aria-label="Pie">
          <Link href="/catalogo" className="text-white font-medium no-underline hover:underline">
            Catálogo
          </Link>
          <a href={brand.catalogsUrl} target="_blank" rel="noopener" className="text-white font-medium no-underline hover:underline">
            Catálogos PDF
          </a>
          {brand.social.map((s) => (
            <a key={s.url} href={s.url} target="_blank" rel="noopener" className="text-white font-medium no-underline hover:underline">
              {s.label}
            </a>
          ))}
          <a href={whatsappUrl()} target="_blank" rel="noopener" className="text-white font-medium no-underline hover:underline">
            WhatsApp
          </a>
        </nav>
        <div className="w-full border-t border-[#262626] pt-6 flex flex-wrap justify-between gap-x-8 gap-y-3">
          <small className="text-[0.85rem] text-white/55">
            © {new Date().getFullYear()} {brand.legalName}. Los precios están sujetos a variaciones y el stock de cada
            modelo es limitado.
          </small>
          <nav aria-label="Legales" className="flex flex-wrap gap-x-5 gap-y-2 text-[0.85rem]">
            {brand.legalPagesVisible &&
              LEGAL_PAGES.map((p) => (
                <Link key={p.path} href={p.path} className="text-white/70 no-underline hover:underline hover:text-white">
                  {p.label}
                </Link>
              ))}
            <CookieSettingsButton />
          </nav>
        </div>
      </div>
    </footer>
  )
}
