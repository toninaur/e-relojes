import { MedusaContainer } from '@medusajs/framework'
import { buildPayload, loadOrder, type WebSalePayload } from './aronium-web-sales'
import { formatMoney } from './order-email'

// Aviso por WhatsApp de cada pedido web al local (subscribers/order-whatsapp.ts).
// Va por CallMeBot (https://www.callmebot.com/blog/free-api-whatsapp-messages/):
// gratis, sin cuenta, y solo manda al número que lo activó.
//
// Activación (una vez por cada celular que tiene que recibir avisos):
//   1. Agendar el número de CallMeBot que figura en su página.
//   2. Mandarle por WhatsApp: I allow callmebot to send me messages
//   3. Responde con la clave (apikey) de ese celular.
//
// Variable de Railway (servicio backend):
//   CALLMEBOT_WHATSAPP  número:clave, con código de país y sin "+" ni espacios;
//                       varios separados por coma.
//                       Ej.: 595981123456:1234567,595982654321:7654321
//   Sin ella no se manda nada.

export interface WhatsAppRecipient {
  phone: string
  apiKey: string
}

export interface OrderWhatsAppConfig {
  recipients: WhatsAppRecipient[]
  adminUrl: string | null
}

export function orderWhatsAppConfigFromEnv(env: NodeJS.ProcessEnv = process.env): OrderWhatsAppConfig | null {
  const recipients = (env.CALLMEBOT_WHATSAPP ?? '')
    .split(',')
    .map((entry) => {
      const [phone, apiKey] = entry.split(':').map((s) => (s ?? '').trim())
      return { phone: (phone ?? '').replace(/[^\d]/g, ''), apiKey: apiKey ?? '' }
    })
    .filter((r) => r.phone && r.apiKey)
  if (!recipients.length) return null
  const backend = (env.MEDUSA_BACKEND_URL ?? '').trim().replace(/\/+$/, '')
  return { recipients, adminUrl: backend ? `${backend}/app/orders` : null }
}

/** Texto del aviso: corto, para leer en el celular. */
export function buildOrderWhatsApp(p: WebSalePayload, adminUrl: string | null = null): string {
  const money = (n: number) => formatMoney(n, p.currency)
  const c = p.customer
  const lines = [
    `🛒 *Nuevo pedido web #${p.display_id}*`,
    `Cliente: ${c.name}`,
    ...(c.phone ? [`Tel.: ${c.phone}`] : []),
    ...(p.delivery ? [`Entrega: ${p.delivery}`] : []),
    ...(p.address ? [`Dirección: ${p.address}`] : []),
    ...(p.payment_method ? [`Pago: ${p.payment_method}`] : []),
    ...(p.gift ? ['Para regalo: Sí'] : []),
    ...(p.notes ? [`Nota: ${p.notes}`] : []),
    '',
    ...p.lines.map((l) => `• ${l.quantity} × ${l.title} — ${money(l.total)}`),
    ...(p.shipping ? [`• Envío — ${money(p.shipping.total)}`] : []),
    `*TOTAL: ${money(p.total)}*`,
    ...(adminUrl ? ['', `${adminUrl}/${p.order_id}`] : []),
  ]
  return lines.join('\n')
}

/** Manda un mensaje a un celular por CallMeBot. Tira error si no salió. */
export async function sendCallMeBot(recipient: WhatsAppRecipient, text: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  const url = new URL('https://api.callmebot.com/whatsapp.php')
  url.searchParams.set('phone', recipient.phone)
  url.searchParams.set('text', text)
  url.searchParams.set('apikey', recipient.apiKey)
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(30_000) })
  const body = await response.text().catch(() => '')
  // CallMeBot responde 200 también en varios errores (clave mala, sin activar):
  // el texto de la respuesta es lo que dice si salió.
  if (!response.ok || /error|invalid|not (active|allowed)/i.test(body)) {
    const plain = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    throw new Error(`CallMeBot (${recipient.phone.slice(0, 5)}…) respondió ${response.status}: ${plain.slice(0, 200)}`)
  }
}

/** Manda el aviso de un pedido. Devuelve por qué no se mandó, o null si salió a todos. */
export async function sendOrderWhatsApp(
  container: MedusaContainer,
  orderId: string,
  options: { config?: OrderWhatsAppConfig | null; fetchImpl?: typeof fetch } = {}
): Promise<string | null> {
  const config = options.config === undefined ? orderWhatsAppConfigFromEnv() : options.config
  if (!config) return 'sin configurar (CALLMEBOT_WHATSAPP en Railway)'
  const order = await loadOrder(container, orderId)
  if (!order) return `no se encontró el pedido ${orderId}`
  const text = buildOrderWhatsApp(buildPayload(order), config.adminUrl)
  const errors: string[] = []
  for (const recipient of config.recipients) {
    try {
      await sendCallMeBot(recipient, text, options.fetchImpl)
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error))
    }
  }
  if (errors.length) throw new Error(errors.join(' | '))
  return null
}
