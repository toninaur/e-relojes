import type { WebSalePayload } from '../aronium-web-sales'
import { buildOrderWhatsApp, orderWhatsAppConfigFromEnv, sendCallMeBot, sendOrderWhatsApp } from '../order-whatsapp'

const payload: WebSalePayload = {
  order_id: 'order_1',
  display_id: 1042,
  tracking_code: 'PW-1042-R2',
  created_at: '2026-11-26T21:00:00.000Z',
  currency: 'PYG',
  total: 1080000,
  payment_method: 'Transferencia',
  delivery: 'Envío a domicilio',
  customer: {
    name: 'Ana Pérez',
    phone: '0981 123456',
    email: 'ana@example.com',
    ruc: null,
    business_name: null,
    address: { line1: 'Mcal. López 123', line2: null, city: 'Asunción', postal_code: null, country_code: 'PY' },
  },
  address: 'Mcal. López 123, Asunción',
  notes: null,
  gift: false,
  lines: [{ line_item_id: 'li_1', sku: 'EFV-C120D-1ADF', title: 'Casio Edifice', quantity: 1, unit_price: 1050000, total: 1050000 }],
  shipping: { name: 'Envío a domicilio', total: 30000 },
}

const fakeFetch = (status: number, body: string) =>
  (async () => ({ ok: status < 400, status, text: async () => body })) as unknown as typeof fetch

describe('aviso de pedido por WhatsApp (CallMeBot)', () => {
  it('lee uno o varios número:clave y limpia el número', () => {
    expect(orderWhatsAppConfigFromEnv({})).toBeNull()
    expect(orderWhatsAppConfigFromEnv({ CALLMEBOT_WHATSAPP: '595981123456' })).toBeNull()
    expect(
      orderWhatsAppConfigFromEnv({ CALLMEBOT_WHATSAPP: '+595 981 123456:111, 595982654321:222', MEDUSA_BACKEND_URL: 'https://admin.test/' })
    ).toEqual({
      recipients: [
        { phone: '595981123456', apiKey: '111' },
        { phone: '595982654321', apiKey: '222' },
      ],
      adminUrl: 'https://admin.test/app/orders',
    })
  })

  it('el mensaje tiene cliente, productos, total y link', () => {
    const text = buildOrderWhatsApp(payload, 'https://admin.test/app/orders')
    expect(text).toContain('Nuevo pedido web #1042')
    expect(text).toContain('Tel.: 0981 123456')
    expect(text).toContain('• 1 × Casio Edifice — Gs. 1.050.000')
    expect(text).toContain('*TOTAL: Gs. 1.080.000*')
    expect(text).toContain('https://admin.test/app/orders/order_1')
    expect(text).not.toContain('Para regalo')
  })

  it('arma la URL de CallMeBot y detecta errores aunque responda 200', async () => {
    let called = ''
    const capture = (async (url: URL) => {
      called = String(url)
      return { ok: true, status: 200, text: async () => 'Message queued. You will receive it in a few seconds.' }
    }) as unknown as typeof fetch
    await sendCallMeBot({ phone: '595981123456', apiKey: '111' }, 'Hola ñandú', capture)
    expect(called).toContain('phone=595981123456')
    expect(called).toContain('apikey=111')
    expect(called).toContain('text=Hola+%C3%B1and%C3%BA')

    await expect(sendCallMeBot({ phone: '595981123456', apiKey: 'x' }, 'hola', fakeFetch(200, '<b>APIKey is invalid</b>'))).rejects.toThrow(
      /APIKey is invalid/
    )
    await expect(sendCallMeBot({ phone: '595981123456', apiKey: 'x' }, 'hola', fakeFetch(503, 'down'))).rejects.toThrow(/503/)
  })

  it('sin configurar no manda nada', async () => {
    const container = { resolve: () => { throw new Error('no debería buscar el pedido') } } as any
    expect(await sendOrderWhatsApp(container, 'order_1', { config: null })).toMatch(/sin configurar/)
  })
})
