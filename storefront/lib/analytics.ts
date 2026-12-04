// Eventos de compra para Google Analytics 4 y el Pixel de Meta. Los scripts
// los carga components/Analytics.tsx solo si están configurados
// (NEXT_PUBLIC_GA_ID, NEXT_PUBLIC_META_PIXEL_ID); sin ellos, estas funciones
// no hacen nada.
//
// El id de cada producto es el de Medusa (prod_…), el mismo que lleva el
// archivo de productos para Google y Meta (app/feed/productos.xml): así
// Analytics, Merchant Center y el catálogo de Meta hablan del mismo producto,
// y Panel → Estadísticas cruza las visitas con los pedidos.

export interface TrackedItem {
  id: string
  name: string
  brand?: string | null
  category?: string | null
  variant?: string | null
  price: number
  quantity?: number
}

type Gtag = (...args: unknown[]) => void
type Fbq = (...args: unknown[]) => void

function gtag(): Gtag | null {
  return typeof window !== 'undefined' && typeof (window as { gtag?: Gtag }).gtag === 'function'
    ? (window as unknown as { gtag: Gtag }).gtag
    : null
}

function fbq(): Fbq | null {
  return typeof window !== 'undefined' && typeof (window as { fbq?: Fbq }).fbq === 'function'
    ? (window as unknown as { fbq: Fbq }).fbq
    : null
}

const gaItems = (items: TrackedItem[]) =>
  items.map((i) => ({
    item_id: i.id,
    item_name: i.name,
    ...(i.brand ? { item_brand: i.brand } : {}),
    ...(i.category ? { item_category: i.category } : {}),
    ...(i.variant ? { item_variant: i.variant } : {}),
    price: i.price,
    quantity: i.quantity ?? 1,
  }))

const valueOf = (items: TrackedItem[]) => items.reduce((s, i) => s + i.price * (i.quantity ?? 1), 0)

function send(gaEvent: string, metaEvent: string, items: TrackedItem[], currency: string, extra: Record<string, unknown> = {}) {
  const value = (extra.value as number | undefined) ?? valueOf(items)
  try {
    gtag()?.('event', gaEvent, { currency, value, items: gaItems(items), ...extra })
    fbq()?.('track', metaEvent, {
      content_ids: [...new Set(items.map((i) => i.id))],
      content_type: 'product',
      contents: items.map((i) => ({ id: i.id, quantity: i.quantity ?? 1 })),
      num_items: items.reduce((s, i) => s + (i.quantity ?? 1), 0),
      currency,
      value,
    })
  } catch (err) {
    console.error('[analytics]', err)
  }
}

export const trackViewItem = (item: TrackedItem, currency: string) => send('view_item', 'ViewContent', [item], currency)

export const trackAddToCart = (item: TrackedItem, currency: string) => send('add_to_cart', 'AddToCart', [item], currency)

export const trackBeginCheckout = (items: TrackedItem[], currency: string) =>
  send('begin_checkout', 'InitiateCheckout', items, currency)

export const trackPurchase = (orderId: string, items: TrackedItem[], value: number, currency: string, shipping = 0) =>
  send('purchase', 'Purchase', items, currency, { transaction_id: orderId, value, shipping })

/**
 * Clic en un link de WhatsApp: en este negocio muchas ventas empiezan ahí.
 * GA4: evento `whatsapp_click` (marcarlo como evento clave en Analytics →
 * Administrar → Eventos) con el parámetro `wa_source` (registrarlo como
 * dimensión personalizada de evento "wa_source" para verlo por origen en
 * Panel → Estadísticas); Meta: evento estándar `Contact`. `source` dice de
 * dónde vino (ficha, tarjeta, encabezado, botón flotante…); con `item`, de qué
 * producto. Lo dispara components/Analytics.tsx para todos los links wa.me.
 */
export function trackWhatsApp(source: string, item?: TrackedItem & { currency?: string }) {
  try {
    const currency = item?.currency?.toUpperCase()
    gtag()?.('event', 'whatsapp_click', {
      wa_source: source,
      ...(item && currency ? { currency, value: item.price, items: gaItems([item]) } : {}),
    })
    fbq()?.(
      'track',
      'Contact',
      item && currency
        ? { content_ids: [item.id], content_type: 'product', content_name: item.name, currency, value: item.price }
        : {},
    )
  } catch (err) {
    console.error('[analytics]', err)
  }
}

/**
 * Atributos para un link de WhatsApp de un producto, así el clic se mide con
 * el producto: `<a href={whatsappUrl(…)} {...whatsappTracking('ficha', item)}>`.
 */
export function whatsappTracking(source: string, item?: TrackedItem & { currency?: string }) {
  return { 'data-wa-source': source, ...(item ? { 'data-wa-item': JSON.stringify(item) } : {}) }
}
