import { defineRouteConfig } from '@medusajs/admin-sdk'
import { ArrowPath, ChartBar } from '@medusajs/icons'
import { Button, Container, Heading, Table, Text, toast } from '@medusajs/ui'
import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api'

// Panel → Estadísticas: visitas de la tienda (Google Analytics 4) junto con
// los pedidos web reales de Medusa. Los datos los arma
// /admin/estadisticas (backend/src/lib/ga4.ts). Sin Analytics conectado se
// muestran solo los pedidos y los pasos para conectarlo.

type Product = { id: string; title: string; views: number; carts: number; units: number }
type Stats = {
  days: number
  configured: boolean
  service_account: string | null
  error?: string
  orders: { count: number; revenue: number; currency: string }
  analytics: null | {
    users: number
    sessions: number
    page_views: number
    avg_session_seconds: number
    daily: { date: string; users: number; sessions: number }[]
    channels: { name: string; sessions: number }[]
    devices: { name: string; users: number }[]
    products: Product[]
    whatsapp?: {
      clicks: number
      users: number
      pages: { path: string; title: string; clicks: number }[]
      sources: { name: string; clicks: number }[] | null
    }
  }
}

// Orígenes de los clics a WhatsApp (data-wa-source en la tienda).
const WA_SOURCES: Record<string, string> = {
  'boton-flotante': 'Botón flotante',
  ficha: 'Ficha del producto',
  tarjeta: 'Tarjeta en el catálogo',
  'portada-banner': 'Banner de la portada',
  'carrito-comprobante': 'Después de comprar (comprobante)',
  'marcas-no-encontrada': 'Marcas: "no encontré la mía"',
  'pagina-error': 'Página con error',
  encabezado: 'Encabezado',
  pie: 'Pie de página',
  pagina: 'Otra parte de la página',
}

const pageLabel = (path: string, title: string) => {
  if (path === '/') return 'Portada'
  const name = title.split(/\s+[|·–-]\s+/)[0]?.trim()
  return name && name !== '(not set)' ? `${name} (${path})` : path
}

const CHANNELS: Record<string, string> = {
  Direct: 'Directo (escribieron la dirección o WhatsApp)',
  'Organic Search': 'Google y otros buscadores',
  'Organic Social': 'Redes sociales',
  'Paid Social': 'Publicidad en redes',
  'Paid Search': 'Publicidad en Google',
  'Organic Shopping': 'Google Shopping',
  Referral: 'Otros sitios',
  Email: 'Correo',
  Unassigned: 'Sin identificar',
}
const DEVICES: Record<string, string> = { mobile: 'Celular', desktop: 'Computadora', tablet: 'Tablet' }

const num = (n: number) => n.toLocaleString('es-PY')
const pct = (part: number, total: number) => (total > 0 ? `${((part / total) * 100).toLocaleString('es-PY', { maximumFractionDigits: 1 })}%` : '—')
const money = (n: number, currency: string) => `${currency === 'PYG' ? 'Gs.' : currency} ${Math.round(n).toLocaleString('es-PY')}`
const duration = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`)

const Kpi = ({ label, value, hint }: { label: string; value: string; hint?: string }) => (
  <div className="rounded-lg border px-4 py-3">
    <Text size="small" className="text-ui-fg-subtle">{label}</Text>
    <Text size="xlarge" weight="plus" className="mt-1">{value}</Text>
    {hint && <Text size="xsmall" className="mt-0.5 text-ui-fg-muted">{hint}</Text>}
  </div>
)

const Bars = ({ rows }: { rows: { label: string; value: number }[] }) => {
  const max = Math.max(1, ...rows.map((r) => r.value))
  const total = rows.reduce((s, r) => s + r.value, 0)
  if (!rows.length) return <Text size="small" className="text-ui-fg-muted">Todavía no hay datos.</Text>
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex justify-between gap-3">
            <Text size="small">{r.label}</Text>
            <Text size="small" className="text-ui-fg-subtle tabular-nums">{num(r.value)} · {pct(r.value, total)}</Text>
          </div>
          <div className="mt-1 h-1.5 rounded bg-ui-bg-subtle">
            <div className="h-1.5 rounded bg-ui-fg-interactive" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

const Daily = ({ rows }: { rows: { date: string; users: number }[] }) => {
  const max = Math.max(1, ...rows.map((r) => r.users))
  if (!rows.length) return null
  return (
    <div>
      <div className="flex h-28 items-end gap-px">
        {rows.map((r) => (
          <div
            key={r.date}
            title={`${r.date.split('-').reverse().join('/')}: ${num(r.users)} visitantes`}
            className="flex-1 rounded-t bg-ui-fg-interactive/70 hover:bg-ui-fg-interactive"
            style={{ height: `${Math.max(2, (r.users / max) * 100)}%` }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between">
        <Text size="xsmall" className="text-ui-fg-muted">{rows[0].date.split('-').reverse().join('/')}</Text>
        <Text size="xsmall" className="text-ui-fg-muted">{rows[rows.length - 1].date.split('-').reverse().join('/')}</Text>
      </div>
    </div>
  )
}

const EstadisticasPage = () => {
  const [days, setDays] = useState(30)
  const [data, setData] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (refresh = false) => {
    setLoading(true)
    try {
      setData(await api<Stats>(`/admin/estadisticas?dias=${days}${refresh ? '&refrescar=1' : ''}`))
    } catch (e) {
      toast.error(`No se pudieron cargar las estadísticas: ${(e as Error).message}`)
    } finally {
      setLoading(false)
    }
  }, [days])

  useEffect(() => {
    load()
  }, [load])

  const a = data?.analytics
  const o = data?.orders

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Heading level="h1">Estadísticas</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Visitas de la tienda (Google Analytics) y pedidos web del mismo período.
          </Text>
        </div>
        <div className="flex items-center gap-2">
          {[7, 30, 90].map((d) => (
            <Button key={d} size="small" variant={d === days ? 'primary' : 'secondary'} onClick={() => setDays(d)}>
              {d} días
            </Button>
          ))}
          <Button size="small" variant="transparent" onClick={() => load(true)} isLoading={loading} title="Actualizar">
            <ArrowPath />
          </Button>
        </div>
      </Container>

      {data && !data.configured && (
        <Container className="px-6 py-4">
          <Heading level="h2">Conectá Google Analytics</Heading>
          <Text size="small" className="mt-2 text-ui-fg-subtle">
            Las visitas aparecen acá cuando Analytics está conectado. Mientras tanto se muestran los pedidos web.
          </Text>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-ui-fg-subtle">
            <li>Crear la propiedad de Google Analytics 4 de la tienda y cargar su ID (G-…) en la tienda: variable NEXT_PUBLIC_GA_ID del servicio storefront.</li>
            <li>Crear una cuenta de servicio de Google con acceso a la "Google Analytics Data API" y bajar su clave JSON.</li>
            <li>En Analytics → Administrar → Administración de acceso a la propiedad: agregar el mail de la cuenta de servicio como Lector.</li>
            <li>En el servicio backend: GA4_PROPERTY_ID (el número de la propiedad) y GA4_SERVICE_ACCOUNT (la clave JSON).</li>
          </ol>
        </Container>
      )}

      {data?.error && (
        <Container className="px-6 py-4">
          <Text size="small" className="text-ui-fg-error">No se pudo leer Google Analytics: {data.error}</Text>
          {data.service_account && (
            <Text size="small" className="mt-1 text-ui-fg-subtle">Cuenta de servicio: {data.service_account}</Text>
          )}
        </Container>
      )}

      {data && (
        <Container className="grid grid-cols-2 gap-3 px-6 py-4 lg:grid-cols-5">
          <Kpi label="Visitantes" value={a ? num(a.users) : '—'} />
          <Kpi label="Visitas" value={a ? num(a.sessions) : '—'} hint={a ? `${duration(a.avg_session_seconds)} en promedio` : undefined} />
          <Kpi label="Páginas vistas" value={a ? num(a.page_views) : '—'} />
          <Kpi label="Pedidos web" value={o ? num(o.count) : '—'} hint={o ? money(o.revenue, o.currency) : undefined} />
          <Kpi label="Visitas que compran" value={a && o ? pct(o.count, a.sessions) : '—'} hint="pedidos / visitas" />
        </Container>
      )}

      {a && (
        <>
          <Container className="px-6 py-4">
            <Heading level="h2" className="mb-3">Visitantes por día</Heading>
            <Daily rows={a.daily} />
          </Container>
          <div className="grid gap-4 lg:grid-cols-2">
            <Container className="px-6 py-4">
              <Heading level="h2" className="mb-3">De dónde llegan</Heading>
              <Bars rows={a.channels.map((c) => ({ label: CHANNELS[c.name] ?? c.name, value: c.sessions }))} />
            </Container>
            <Container className="px-6 py-4">
              <Heading level="h2" className="mb-3">Desde qué dispositivo</Heading>
              <Bars rows={a.devices.map((d) => ({ label: DEVICES[d.name] ?? d.name, value: d.users }))} />
            </Container>
          </div>
          {a.whatsapp && (
            <Container className="px-6 py-4">
              <Heading level="h2">Consultas por WhatsApp</Heading>
              <Text size="small" className="text-ui-fg-subtle">
                Clics en los botones de WhatsApp de la tienda. Muchas ventas empiezan ahí, aunque no pasen por el carrito.
              </Text>
              <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
                <Kpi label="Clics a WhatsApp" value={num(a.whatsapp.clicks)} />
                <Kpi label="Personas que escribieron" value={num(a.whatsapp.users)} />
                <Kpi label="Visitas que consultan" value={pct(a.whatsapp.users, a.users)} hint="personas / visitantes" />
              </div>
              <div className="mt-4 grid gap-6 lg:grid-cols-2">
                <div>
                  <Text size="small" weight="plus" className="mb-2">Desde qué botón</Text>
                  {a.whatsapp.sources ? (
                    <Bars rows={a.whatsapp.sources.map((s) => ({ label: WA_SOURCES[s.name] ?? s.name, value: s.clicks }))} />
                  ) : (
                    <Text size="small" className="text-ui-fg-muted">
                      Falta registrar en Analytics → Administrar → Definiciones personalizadas la dimensión de evento "wa_source".
                    </Text>
                  )}
                </div>
                <div>
                  <Text size="small" weight="plus" className="mb-2">Desde qué página</Text>
                  <Bars rows={a.whatsapp.pages.map((p) => ({ label: pageLabel(p.path, p.title), value: p.clicks }))} />
                </div>
              </div>
            </Container>
          )}
          <Container className="p-0">
            <div className="px-6 py-4">
              <Heading level="h2">Productos</Heading>
              <Text size="small" className="text-ui-fg-subtle">
                Los más vistos y los vendidos por la web. Muchas visitas y pocas ventas: revisar precio, fotos o descripción.
              </Text>
            </div>
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.HeaderCell>Producto</Table.HeaderCell>
                  <Table.HeaderCell className="text-right">Vistas</Table.HeaderCell>
                  <Table.HeaderCell className="text-right">Al carrito</Table.HeaderCell>
                  <Table.HeaderCell className="text-right">Vendidos</Table.HeaderCell>
                  <Table.HeaderCell className="text-right">Vistas que compran</Table.HeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {a.products.map((p) => (
                  <Table.Row key={p.id}>
                    <Table.Cell>
                      <a href={`/app/products/${p.id}`} className="text-ui-fg-interactive hover:underline">{p.title}</a>
                    </Table.Cell>
                    <Table.Cell className="text-right tabular-nums">{num(p.views)}</Table.Cell>
                    <Table.Cell className="text-right tabular-nums">{num(p.carts)}</Table.Cell>
                    <Table.Cell className="text-right tabular-nums">{num(p.units)}</Table.Cell>
                    <Table.Cell className="text-right tabular-nums">{p.views ? pct(p.units, p.views) : '—'}</Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </Container>
        </>
      )}
    </div>
  )
}

export const config = defineRouteConfig({
  label: 'Estadísticas',
  icon: ChartBar,
})

export default EstadisticasPage
