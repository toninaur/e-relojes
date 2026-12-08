import type { AuthenticatedMedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { ContainerRegistrationKeys } from '@medusajs/framework/utils'
import { ga4Config, ga4ServiceEmail, runReport, type Ga4Config, type ReportRequest, type ReportRow } from '../../../lib/ga4'
import { dayRange, fillDaily, localDate, withLimit } from '../../../lib/estadisticas'

// GET /admin/estadisticas?dias=7|30|90: Panel → Estadísticas.
// Visitas de Google Analytics 4 (lib/ga4.ts) cruzadas con los pedidos web de
// Medusa del mismo período: los pedidos y las unidades vendidas salen de la
// tienda (son los reales, también los que se pagan por transferencia), y las
// visitas, de Analytics. Cada número trae el del período anterior para
// comparar. Se guarda 10 minutos para no gastar la cuota de Google con cada
// recarga, y se consulta de a 5 informes (Google acepta 10 a la vez).

const PERIODS = [7, 30, 90]
const CACHE_MS = 10 * 60 * 1000
const GA_PARALLEL = 5
const cache = new Map<string, { at: number; body: unknown }>()

// Pasos del embudo (eventos que manda la tienda: storefront lib/analytics.ts).
const FUNNEL = ['view_item', 'add_to_cart', 'begin_checkout', 'purchase']

type OrderRow = {
  id: string
  status: string
  total: unknown
  currency_code: string
  created_at: string
  items?: { product_id: string | null; product_title: string | null; title: string; quantity: unknown }[]
}

/** Pedidos web desde `since` (los cancelados y borradores no cuentan). */
async function webOrders(req: AuthenticatedMedusaRequest, since: Date): Promise<OrderRow[]> {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: 'order',
    fields: ['id', 'status', 'total', 'currency_code', 'created_at', 'items.product_id', 'items.product_title', 'items.title', 'items.quantity'],
    filters: { created_at: { $gte: since.toISOString() } },
  })
  return (data as unknown as OrderRow[]).filter((o) => o.status !== 'canceled' && o.status !== 'draft')
}

function summarize(orders: OrderRow[]) {
  const sold = new Map<string, { title: string; units: number }>()
  const perDay = new Map<string, number>()
  for (const o of orders) {
    const day = localDate(new Date(o.created_at))
    perDay.set(day, (perDay.get(day) ?? 0) + 1)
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
    perDay,
  }
}

const gaDate = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`
const named = (rows: ReportRow[]) => rows.filter((r) => r.dims[0] && r.dims[0] !== '(not set)')

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const days = PERIODS.includes(Number(req.query.dias)) ? Number(req.query.dias) : 30
  const now = Date.now()
  const since = new Date(now - days * 86_400_000)
  const prevSince = new Date(now - 2 * days * 86_400_000)
  const config = ga4Config()

  const key = `${days}`
  const hit = cache.get(key)
  if (hit && now - hit.at < CACHE_MS && req.query.refrescar === undefined) return res.json(hit.body)

  const all = await webOrders(req, prevSince)
  const current = summarize(all.filter((o) => new Date(o.created_at) >= since))
  const previous = summarize(all.filter((o) => new Date(o.created_at) < since))
  const base = {
    days,
    configured: Boolean(config),
    // Hay clave pero algo falla (mail para dar acceso en Analytics).
    service_account: ga4ServiceEmail(),
    orders: { count: current.count, revenue: current.revenue, currency: current.currency },
    previous_orders: { count: previous.count, revenue: previous.revenue },
  }
  if (!config) return res.json({ ...base, analytics: null })

  try {
    const body = { ...base, analytics: await analytics(config, days, current) }
    cache.set(key, { at: now, body })
    res.json(body)
  } catch (err) {
    res.json({ ...base, analytics: null, error: (err as Error).message })
  }
}

async function analytics(config: Ga4Config, days: number, orders: ReturnType<typeof summarize>) {
  const start = `${days}daysAgo`
  const wa = 'whatsapp_click'
  type Req = Omit<ReportRequest, 'startDate'> & { startDate?: string }
  const report = (r: Req) => () => runReport(config, { startDate: start, ...r })
  // Informes secundarios o que pueden no existir (dimensión sin registrar,
  // búsqueda del sitio apagada): si fallan, esa parte no se muestra y el
  // resto sí. Los principales (totales, días, canales…) son obligatorios.
  const optional = (r: Req) => () => runReport(config, { startDate: start, ...r }).catch(() => null)
  const TOTALS = ['activeUsers', 'sessions', 'screenPageViews', 'averageSessionDuration', 'engagementRate', 'newUsers']

  const [
    totals, prevTotals, daily, channels, sources, devices, cities, newVsReturning, pages, heat, funnel, items,
    waTotal, waPages, waSources, searches,
  ] = await withLimit<ReportRow[] | null>(
    [
      report({ metrics: TOTALS }),
      optional({ metrics: TOTALS, startDate: `${2 * days + 1}daysAgo`, endDate: `${days + 1}daysAgo` }),
      report({ dimensions: ['date'], metrics: ['activeUsers', 'sessions', 'screenPageViews'] }),
      report({ dimensions: ['sessionDefaultChannelGroup'], metrics: ['sessions'], orderByMetric: 'sessions', limit: 10 }),
      optional({ dimensions: ['sessionSource'], metrics: ['sessions'], orderByMetric: 'sessions', limit: 10 }),
      report({ dimensions: ['deviceCategory'], metrics: ['activeUsers'], orderByMetric: 'activeUsers' }),
      optional({ dimensions: ['city'], metrics: ['activeUsers'], orderByMetric: 'activeUsers', limit: 10 }),
      optional({ dimensions: ['newVsReturning'], metrics: ['activeUsers'] }),
      optional({ dimensions: ['pagePath', 'pageTitle'], metrics: ['screenPageViews', 'activeUsers'], orderByMetric: 'screenPageViews', limit: 15 }),
      optional({ dimensions: ['dayOfWeek', 'hour'], metrics: ['sessions'] }),
      optional({ dimensions: ['eventName'], metrics: ['totalUsers'], eventNames: FUNNEL }),
      report({ dimensions: ['itemId', 'itemName'], metrics: ['itemsViewed', 'itemsAddedToCart'], orderByMetric: 'itemsViewed', limit: 50 }),
      // Clics a WhatsApp (storefront lib/analytics.ts, trackWhatsApp).
      report({ metrics: ['eventCount', 'totalUsers'], eventName: wa }),
      report({ dimensions: ['pagePath', 'pageTitle'], metrics: ['eventCount'], eventName: wa, orderByMetric: 'eventCount', limit: 15 }),
      // El origen (botón flotante, ficha, tarjeta…) necesita la dimensión
      // personalizada "wa_source" registrada en Analytics.
      optional({ dimensions: ['customEvent:wa_source'], metrics: ['eventCount'], eventName: wa, orderByMetric: 'eventCount' }),
      // Lo que buscan en la tienda (medición mejorada de Analytics: lee el
      // parámetro "q" del catálogo).
      optional({ dimensions: ['searchTerm'], metrics: ['eventCount'], eventName: 'view_search_results', orderByMetric: 'eventCount', limit: 15 }),
    ],
    GA_PARALLEL,
  )

  const totalsOf = (rows: ReportRow[] | null) => {
    const t = rows?.[0]?.values ?? [0, 0, 0, 0, 0, 0]
    return {
      users: t[0],
      sessions: t[1],
      page_views: t[2],
      avg_session_seconds: Math.round(t[3]),
      engagement_rate: t[4],
      new_users: t[5],
    }
  }

  // Productos: los más vistos y los vendidos, juntos.
  const products = new Map<string, { id: string; title: string; views: number; carts: number; units: number }>()
  for (const r of items ?? []) {
    const [id, name] = r.dims
    if (!id || id === '(not set)') continue
    products.set(id, { id, title: name, views: r.values[0], carts: r.values[1], units: orders.sold.get(id)?.units ?? 0 })
  }
  for (const [id, s] of orders.sold) {
    if (!products.has(id)) products.set(id, { id, title: s.title, views: 0, carts: 0, units: s.units })
  }

  // Visitas por día de la semana (0 = domingo) y hora: 7 × 24.
  const heatmap = Array.from({ length: 7 }, () => new Array<number>(24).fill(0))
  for (const r of heat ?? []) {
    const d = Number(r.dims[0])
    const h = Number(r.dims[1])
    if (d >= 0 && d < 7 && h >= 0 && h < 24) heatmap[d][h] += r.values[0]
  }

  const funnelUsers = new Map((funnel ?? []).map((r) => [r.dims[0], r.values[0]]))

  return {
    ...totalsOf(totals),
    previous: prevTotals ? totalsOf(prevTotals) : undefined,
    daily: fillDaily(
      dayRange(days),
      (daily ?? []).map((r) => ({ date: gaDate(r.dims[0]), users: r.values[0], sessions: r.values[1], views: r.values[2] })),
      orders.perDay,
    ),
    channels: (channels ?? []).map((r) => ({ name: r.dims[0], sessions: r.values[0] })),
    sources: sources ? named(sources).map((r) => ({ name: r.dims[0], sessions: r.values[0] })) : undefined,
    devices: (devices ?? []).map((r) => ({ name: r.dims[0], users: r.values[0] })),
    cities: cities ? named(cities).map((r) => ({ name: r.dims[0], users: r.values[0] })) : undefined,
    new_vs_returning: newVsReturning ? named(newVsReturning).map((r) => ({ name: r.dims[0], users: r.values[0] })) : undefined,
    pages: pages ? pages.map((r) => ({ path: r.dims[0], title: r.dims[1], views: r.values[0], users: r.values[1] })) : undefined,
    heatmap: heat ? heatmap : undefined,
    funnel: funnel ? FUNNEL.map((step) => ({ step, users: funnelUsers.get(step) ?? 0 })) : undefined,
    searches: searches ? named(searches).map((r) => ({ term: r.dims[0], count: r.values[0] })) : null,
    products: [...products.values()].sort((a, b) => b.views - a.views || b.units - a.units).slice(0, 50),
    whatsapp: {
      clicks: waTotal?.[0]?.values[0] ?? 0,
      users: waTotal?.[0]?.values[1] ?? 0,
      pages: (waPages ?? []).map((r) => ({ path: r.dims[0], title: r.dims[1], clicks: r.values[0] })),
      sources: waSources ? named(waSources).map((r) => ({ name: r.dims[0], clicks: r.values[0] })) : null,
    },
  }
}
