import type { AuthenticatedMedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { ContainerRegistrationKeys } from '@medusajs/framework/utils'
import { ga4Config, ga4ServiceEmail, runReport } from '../../../lib/ga4'

// GET /admin/estadisticas?dias=7|30|90: Panel → Estadísticas.
// Visitas de Google Analytics 4 (lib/ga4.ts) cruzadas con los pedidos web de
// Medusa del mismo período: los pedidos y las unidades vendidas salen de la
// tienda (son los reales, también los que se pagan por transferencia), y las
// visitas, de Analytics. Se guarda 10 minutos para no gastar la cuota de
// Google con cada recarga.

const PERIODS = [7, 30, 90]
const CACHE_MS = 10 * 60 * 1000
const cache = new Map<string, { at: number; body: unknown }>()

type OrderRow = {
  id: string
  status: string
  total: unknown
  currency_code: string
  created_at: string
  items?: { product_id: string | null; product_title: string | null; title: string; quantity: unknown }[]
}

async function webOrders(req: AuthenticatedMedusaRequest, since: Date) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: 'order',
    fields: ['id', 'status', 'total', 'currency_code', 'created_at', 'items.product_id', 'items.product_title', 'items.title', 'items.quantity'],
    filters: { created_at: { $gte: since.toISOString() } },
  })
  const orders = (data as unknown as OrderRow[]).filter((o) => o.status !== 'canceled' && o.status !== 'draft')
  const sold = new Map<string, { title: string; units: number }>()
  for (const o of orders) {
    for (const i of o.items ?? []) {
      if (!i.product_id) continue
      const prev = sold.get(i.product_id)
      sold.set(i.product_id, { title: prev?.title ?? i.product_title ?? i.title, units: (prev?.units ?? 0) + Number(i.quantity) })
    }
  }
  return {
    count: orders.length,
    revenue: orders.reduce((s, o) => s + Number(o.total ?? 0), 0),
    currency: (orders[0]?.currency_code ?? 'pyg').toUpperCase(),
    sold,
  }
}

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const days = PERIODS.includes(Number(req.query.dias)) ? Number(req.query.dias) : 30
  const since = new Date(Date.now() - days * 86_400_000)
  const config = ga4Config()

  const key = `${days}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS && req.query.refrescar === undefined) return res.json(hit.body)

  const orders = await webOrders(req, since)
  const base = {
    days,
    configured: Boolean(config),
    // Hay clave pero algo falla (mail para dar acceso en Analytics).
    service_account: ga4ServiceEmail(),
    orders: { count: orders.count, revenue: orders.revenue, currency: orders.currency },
  }
  if (!config) return res.json({ ...base, analytics: null })

  const start = `${days}daysAgo`
  try {
    const wa = 'whatsapp_click'
    const [totals, daily, channels, devices, items, waTotal, waPages, waSources] = await Promise.all([
      runReport(config, { metrics: ['activeUsers', 'sessions', 'screenPageViews', 'averageSessionDuration'], startDate: start }),
      runReport(config, { dimensions: ['date'], metrics: ['activeUsers', 'sessions'], startDate: start }),
      runReport(config, { dimensions: ['sessionDefaultChannelGroup'], metrics: ['sessions'], startDate: start, orderByMetric: 'sessions', limit: 10 }),
      runReport(config, { dimensions: ['deviceCategory'], metrics: ['activeUsers'], startDate: start, orderByMetric: 'activeUsers' }),
      runReport(config, {
        dimensions: ['itemId', 'itemName'],
        metrics: ['itemsViewed', 'itemsAddedToCart'],
        startDate: start,
        orderByMetric: 'itemsViewed',
        limit: 50,
      }),
      // Clics a WhatsApp (storefront lib/analytics.ts, trackWhatsApp).
      runReport(config, { metrics: ['eventCount', 'totalUsers'], startDate: start, eventName: wa }),
      runReport(config, {
        dimensions: ['pagePath', 'pageTitle'],
        metrics: ['eventCount'],
        startDate: start,
        eventName: wa,
        orderByMetric: 'eventCount',
        limit: 15,
      }),
      // El origen (botón flotante, ficha, tarjeta…) necesita la dimensión
      // personalizada "wa_source" registrada en Analytics; sin ella Google da
      // error y se muestra el resto igual.
      runReport(config, {
        dimensions: ['customEvent:wa_source'],
        metrics: ['eventCount'],
        startDate: start,
        eventName: wa,
        orderByMetric: 'eventCount',
      }).catch(() => null),
    ])
    const t = totals[0]?.values ?? [0, 0, 0, 0]
    // Productos: los más vistos y los vendidos, juntos.
    const products = new Map<string, { id: string; title: string; views: number; carts: number; units: number }>()
    for (const r of items) {
      const [id, name] = r.dims
      if (!id || id === '(not set)') continue
      products.set(id, { id, title: name, views: r.values[0], carts: r.values[1], units: orders.sold.get(id)?.units ?? 0 })
    }
    for (const [id, s] of orders.sold) {
      if (!products.has(id)) products.set(id, { id, title: s.title, views: 0, carts: 0, units: s.units })
    }
    const body = {
      ...base,
      analytics: {
        users: t[0],
        sessions: t[1],
        page_views: t[2],
        avg_session_seconds: Math.round(t[3]),
        daily: daily
          .map((r) => ({ date: `${r.dims[0].slice(0, 4)}-${r.dims[0].slice(4, 6)}-${r.dims[0].slice(6, 8)}`, users: r.values[0], sessions: r.values[1] }))
          .sort((a, b) => a.date.localeCompare(b.date)),
        channels: channels.map((r) => ({ name: r.dims[0], sessions: r.values[0] })),
        devices: devices.map((r) => ({ name: r.dims[0], users: r.values[0] })),
        products: [...products.values()].sort((a, b) => b.views - a.views || b.units - a.units).slice(0, 50),
        whatsapp: {
          clicks: waTotal[0]?.values[0] ?? 0,
          users: waTotal[0]?.values[1] ?? 0,
          pages: waPages.map((r) => ({ path: r.dims[0], title: r.dims[1], clicks: r.values[0] })),
          sources: waSources
            ? waSources.filter((r) => r.dims[0] && r.dims[0] !== '(not set)').map((r) => ({ name: r.dims[0], clicks: r.values[0] }))
            : null,
        },
      },
    }
    cache.set(key, { at: Date.now(), body })
    res.json(body)
  } catch (err) {
    res.json({ ...base, analytics: null, error: (err as Error).message })
  }
}
