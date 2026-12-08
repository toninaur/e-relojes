import { defineRouteConfig } from '@medusajs/admin-sdk'
import { ArrowPath, ChartBar } from '@medusajs/icons'
import { Button, Container, Heading, Table, Text, toast } from '@medusajs/ui'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { api } from '../../lib/api'

// Panel → Estadísticas: visitas de la tienda (Google Analytics 4) junto con
// los pedidos web reales de Medusa. Los datos los arma
// /admin/estadisticas (backend/src/lib/ga4.ts). Sin Analytics conectado se
// muestran solo los pedidos y los pasos para conectarlo.
//
// Gráficos: SVG y HTML propios, sin librerías. Los colores van en variables
// CSS (.viz, más abajo) y en estilos en línea, no en clases de Tailwind con
// transparencia: "bg-ui-fg-interactive/70" no existe (el color de Medusa es
// una variable CSS) y por eso las barras por día salían vacías. Paleta
// validada para daltonismo en modo claro y oscuro (azul y naranja).

type Product = { id: string; title: string; views: number; carts: number; units: number }
type Totals = {
  users: number
  sessions: number
  page_views: number
  avg_session_seconds: number
  engagement_rate: number
  new_users: number
}
type Day = { date: string; users: number; sessions: number; views: number; orders: number }
type Stats = {
  days: number
  configured: boolean
  service_account: string | null
  error?: string
  orders: { count: number; revenue: number; currency: string }
  previous_orders?: { count: number; revenue: number }
  analytics:
    | null
    | (Totals & {
        previous?: Totals
        daily: Day[]
        channels: { name: string; sessions: number }[]
        sources?: { name: string; sessions: number }[]
        devices: { name: string; users: number }[]
        cities?: { name: string; users: number }[]
        new_vs_returning?: { name: string; users: number }[]
        pages?: { path: string; title: string; views: number; users: number }[]
        heatmap?: number[][]
        funnel?: { step: string; users: number }[]
        searches?: { term: string; count: number }[] | null
        products: Product[]
        whatsapp?: {
          clicks: number
          users: number
          pages: { path: string; title: string; clicks: number }[]
          sources: { name: string; clicks: number }[] | null
        }
      })
}

// Colores de los gráficos. Modo oscuro: los mismos tonos un paso más claros.
const VIZ_CSS = `
.viz { --viz-1: #257de0; --viz-2: #f47230; --viz-surface: var(--bg-base); --viz-grid: var(--border-base); }
.dark .viz { --viz-1: #338ced; --viz-2: #e76624; }
`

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
  'AI Assistant': 'Asistentes de IA (ChatGPT, Gemini…)',
  Unassigned: 'Sin identificar',
}
const DEVICES: Record<string, string> = { mobile: 'Celular', desktop: 'Computadora', tablet: 'Tablet' }
const VISITOR_TYPES: Record<string, string> = { new: 'Primera vez', returning: 'Volvieron' }
const FUNNEL_STEPS: Record<string, string> = {
  view_item: 'Vieron un producto',
  add_to_cart: 'Agregaron al carrito',
  begin_checkout: 'Empezaron la compra',
  purchase: 'Compraron',
}
// Orígenes de Analytics (sessionSource) con nombre conocido. l.wl.co es el
// acortador de links de WhatsApp; "ig", Instagram; "--sanitized--", Google
// no lo identificó.
const sourceLabel = (s: string) => {
  if (s === '(direct)') return 'Directo'
  if (s === '--sanitized--') return 'Sin identificar'
  if (/(^|\.)wl\.co$|whatsapp|wa\.me/.test(s)) return 'WhatsApp'
  if (s === 'ig' || /instagram/.test(s)) return 'Instagram'
  if (s === 'fb' || /facebook|fb\.com/.test(s)) return 'Facebook'
  if (/tiktok/.test(s)) return 'TikTok'
  if (/chatgpt|openai/.test(s)) return 'ChatGPT'
  if (/gemini\.google|bard/.test(s)) return 'Gemini'
  if (/perplexity/.test(s)) return 'Perplexity'
  if (/copilot|bing/.test(s)) return s.includes('bing') ? 'Bing' : 'Copilot'
  if (s === 'google' || /(^|\.)google\./.test(s)) return 'Google'
  return s
}
// Mismo origen con distinto nombre (instagram.com, l.instagram.com, ig…):
// una sola fila.
const groupSources = (rows: { name: string; sessions: number }[]) => {
  const out = new Map<string, number>()
  for (const r of rows) out.set(sourceLabel(r.name), (out.get(sourceLabel(r.name)) ?? 0) + r.sessions)
  return [...out].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)
}
// Búsquedas: "Casio Edifice" y "casio edifice " son la misma.
const groupSearches = (rows: { term: string; count: number }[]) => {
  const out = new Map<string, { label: string; value: number }>()
  for (const r of rows) {
    const key = r.term.trim().toLocaleLowerCase('es')
    const prev = out.get(key)
    out.set(key, { label: prev?.label ?? r.term.trim(), value: (prev?.value ?? 0) + r.count })
  }
  return [...out.values()].sort((a, b) => b.value - a.value)
}
// Lunes primero (Analytics: 0 = domingo).
const WEEK = [
  { i: 1, name: 'Lunes', short: 'Lun' },
  { i: 2, name: 'Martes', short: 'Mar' },
  { i: 3, name: 'Miércoles', short: 'Mié' },
  { i: 4, name: 'Jueves', short: 'Jue' },
  { i: 5, name: 'Viernes', short: 'Vie' },
  { i: 6, name: 'Sábado', short: 'Sáb' },
  { i: 0, name: 'Domingo', short: 'Dom' },
]

const num = (n: number) => n.toLocaleString('es-PY')
const pct = (part: number, total: number) => (total > 0 ? `${((part / total) * 100).toLocaleString('es-PY', { maximumFractionDigits: 1 })}%` : '—')
const money = (n: number, currency: string) => `${currency === 'PYG' ? 'Gs.' : currency} ${Math.round(n).toLocaleString('es-PY')}`
const duration = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`)
const shortDate = (d: string) => d.split('-').reverse().slice(0, 2).join('/')
// "Domingo, 6 de diciembre": mayúscula solo al principio (la clase
// capitalize de CSS la pone en cada palabra).
const longDate = (d: string) => {
  const s = new Date(`${d}T12:00:00`).toLocaleDateString('es-PY', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toLocaleUpperCase('es') + s.slice(1)
}
const compact = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)} mil` : num(n))

/** Marcas del eje: 0 y números redondos (1, 2 o 5 × 10ⁿ). */
function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1]
  const raw = max / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const ticks: number[] = []
  for (let v = 0; v < max + step; v += step) ticks.push(Math.round(v))
  return ticks
}

// ---------------------------------------------------------------- piezas

const Delta = ({ current, previous, days }: { current: number; previous?: number; days: number }) => {
  if (previous === undefined) return null
  if (!previous) {
    return current ? <Text size="xsmall" className="mt-0.5 text-ui-fg-muted">sin datos para comparar</Text> : null
  }
  const change = (current - previous) / previous
  const same = Math.abs(change) < 0.005
  const up = change > 0
  return (
    <Text size="xsmall" className={`mt-0.5 ${same ? 'text-ui-fg-muted' : up ? 'text-ui-tag-green-text' : 'text-ui-tag-red-text'}`}>
      {same ? '= igual' : `${up ? '▲ subió' : '▼ bajó'} ${pct(Math.abs(current - previous), previous)}`}
      <span className="text-ui-fg-muted"> vs. {days} días anteriores</span>
    </Text>
  )
}

const Kpi = ({ label, value, hint, delta }: { label: string; value: string; hint?: string; delta?: ReactNode }) => (
  <div className="rounded-lg border px-4 py-3">
    <Text size="small" className="text-ui-fg-subtle">{label}</Text>
    <Text size="xlarge" weight="plus" className="mt-1 tabular-nums">{value}</Text>
    {hint && <Text size="xsmall" className="mt-0.5 text-ui-fg-muted">{hint}</Text>}
    {delta}
  </div>
)

// 6 por fila en pantallas comunes de computadora (≥ 1000 px de contenido);
// 3 o 2 en pantallas más chicas.
const kpiGrid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem' }

const Empty = () => <Text size="small" className="text-ui-fg-muted">Todavía no hay datos.</Text>

/** Barras horizontales ordenadas: nombre, cifra y la barra debajo. */
const PERSONAS: [string, string] = ['persona', 'personas']
const VECES: [string, string] = ['vez', 'veces']

const Bars = ({ rows, total: givenTotal, unit }: { rows: { label: string; value: number }[]; total?: number; unit?: [string, string] }) => {
  const max = Math.max(1, ...rows.map((r) => r.value))
  const total = givenTotal ?? rows.reduce((s, r) => s + r.value, 0)
  if (!rows.length) return <Empty />
  return (
    <div className="flex flex-col gap-2.5">
      {rows.map((r, i) => (
        <div key={`${r.label}-${i}`}>
          <div className="flex justify-between gap-3">
            <Text size="small" className="min-w-0 truncate" title={r.label}>{r.label}</Text>
            <Text size="small" className="shrink-0 text-ui-fg-subtle tabular-nums">
              {num(r.value)}{unit ? ` ${unit[r.value === 1 ? 0 : 1]}` : ''} · {pct(r.value, total)}
            </Text>
          </div>
          <div className="mt-1 rounded" style={{ height: 8, background: 'var(--bg-subtle)' }}>
            <div
              style={{
                height: 8,
                width: `${(r.value / max) * 100}%`,
                minWidth: r.value > 0 ? 2 : 0,
                background: 'var(--viz-1)',
                borderRadius: '0 4px 4px 0',
              }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

const TableToggle = ({ open, onClick }: { open: boolean; onClick: () => void }) => (
  <Button size="small" variant="transparent" onClick={onClick} aria-expanded={open}>
    {open ? 'Ver gráfico' : 'Ver tabla'}
  </Button>
)

const Card = ({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) => (
  <Container className="px-6 py-4">
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <Heading level="h2">{title}</Heading>
        {subtitle && <Text size="small" className="text-ui-fg-subtle">{subtitle}</Text>}
      </div>
      {action}
    </div>
    {children}
  </Container>
)

/**
 * Ancho del contenedor del gráfico. Con ref de función: se vuelve a medir
 * cada vez que el contenedor aparece (al volver de "Ver tabla" el gráfico es
 * un elemento nuevo; con useRef + useEffect quedaba con ancho 0 y no se
 * dibujaba).
 */
function useWidth<T extends HTMLElement>() {
  const [width, setWidth] = useState(0)
  const observer = useRef<ResizeObserver | null>(null)
  const ref = useCallback((el: T | null) => {
    observer.current?.disconnect()
    observer.current = null
    if (!el) return
    setWidth(el.clientWidth)
    observer.current = new ResizeObserver(([e]) => {
      if (e.contentRect.width > 0) setWidth(e.contentRect.width)
    })
    observer.current.observe(el)
  }, [])
  useEffect(() => () => observer.current?.disconnect(), [])
  return [ref, width] as const
}

// ------------------------------------------------- visitantes por día (líneas)

const SERIES = [
  { key: 'users', label: 'Visitantes', color: 'var(--viz-1)' },
  { key: 'sessions', label: 'Visitas', color: 'var(--viz-2)' },
] as const

const LineKey = ({ color }: { color: string }) => (
  <span aria-hidden style={{ display: 'inline-block', width: 14, height: 2, borderRadius: 1, background: color, verticalAlign: 'middle' }} />
)

const Trend = ({ rows: allRows }: { rows: Day[] }) => {
  // Los días del principio sin ningún dato son de antes de que Analytics
  // empezara a medir: no se dibujan (parecería que nadie entró).
  const firstData = allRows.findIndex((d) => d.users || d.sessions || d.views || d.orders)
  const rows = firstData > 0 ? allRows.slice(firstData) : allRows
  const [boxRef, width] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const H = 240
  const pad = { l: 44, r: 56, t: 12, b: 28 }
  const plotW = Math.max(1, width - pad.l - pad.r)
  const plotH = H - pad.t - pad.b
  const ticks = niceTicks(Math.max(...rows.map((r) => Math.max(r.users, r.sessions))))
  const top = ticks[ticks.length - 1] || 1
  const x = (i: number) => pad.l + (rows.length <= 1 ? plotW / 2 : (i * plotW) / (rows.length - 1))
  const y = (v: number) => pad.t + plotH * (1 - v / top)
  const path = (key: 'users' | 'sessions') => rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r[key]).toFixed(1)}`).join('')
  const step = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor(plotW / 70))))
  const xLabels = rows.map((_, i) => i).filter((i) => i % step === 0 || i === rows.length - 1)
  const last = rows[rows.length - 1]
  // Cifra al final de cada línea, salvo que queden encimadas (ahí alcanzan
  // la leyenda y el detalle al pasar el mouse).
  const endLabels = last && Math.abs(y(last.users) - y(last.sessions)) >= 14

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - box.left
    const i = rows.length <= 1 ? 0 : Math.round(((px - pad.l) / plotW) * (rows.length - 1))
    setActive(Math.min(rows.length - 1, Math.max(0, i)))
  }
  const keys = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    setActive((i) => Math.min(rows.length - 1, Math.max(0, (i ?? rows.length - 1) + (e.key === 'ArrowRight' ? 1 : -1))))
  }
  const a = active !== null ? rows[active] : null
  const tipLeft = active !== null ? Math.min(Math.max(x(active) + 12, 0), Math.max(0, width - 200)) : 0
  const flip = active !== null && x(active) + 212 > width

  return (
    <Card
      title="Visitantes y visitas por día"
      subtitle={
        'Una persona puede entrar varias veces: cada entrada es una visita.' +
        (firstData > 0 ? ` Hay datos desde el ${shortDate(rows[0].date)}.` : '')
      }
      action={<TableToggle open={table} onClick={() => setTable((t) => !t)} />}
    >
      {table ? (
        <div className="max-h-96 overflow-auto">
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Día</Table.HeaderCell>
                <Table.HeaderCell className="text-right">Visitantes</Table.HeaderCell>
                <Table.HeaderCell className="text-right">Visitas</Table.HeaderCell>
                <Table.HeaderCell className="text-right">Páginas vistas</Table.HeaderCell>
                <Table.HeaderCell className="text-right">Pedidos web</Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {[...rows].reverse().map((r) => (
                <Table.Row key={r.date}>
                  <Table.Cell>{longDate(r.date)}</Table.Cell>
                  <Table.Cell className="text-right tabular-nums">{num(r.users)}</Table.Cell>
                  <Table.Cell className="text-right tabular-nums">{num(r.sessions)}</Table.Cell>
                  <Table.Cell className="text-right tabular-nums">{num(r.views)}</Table.Cell>
                  <Table.Cell className="text-right tabular-nums">{num(r.orders)}</Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </div>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap gap-4">
            {SERIES.map((s) => (
              <Text key={s.key} size="small" className="flex items-center gap-1.5 text-ui-fg-subtle">
                <LineKey color={s.color} /> {s.label}
              </Text>
            ))}
          </div>
          <div ref={boxRef} className="relative">
            {width > 0 && (
              <svg
                width={width}
                height={H}
                role="img"
                aria-label={`Visitantes por día, del ${shortDate(rows[0].date)} al ${shortDate(last.date)}. Con las flechas se recorre día por día; "Ver tabla" muestra todos los números.`}
                tabIndex={0}
                onPointerMove={pick}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(rows.length - 1)}
                onBlur={() => setActive(null)}
                onKeyDown={keys}
                style={{ display: 'block', outline: 'none', touchAction: 'pan-y' }}
              >
                {ticks.map((t) => (
                  <g key={t}>
                    <line x1={pad.l} x2={pad.l + plotW} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" strokeWidth={1} />
                    <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--fg-muted)">
                      {compact(t)}
                    </text>
                  </g>
                ))}
                {xLabels.map((i) => (
                  <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--fg-muted)">
                    {shortDate(rows[i].date)}
                  </text>
                ))}
                {active !== null && <line x1={x(active)} x2={x(active)} y1={pad.t} y2={pad.t + plotH} stroke="var(--border-strong)" strokeWidth={1} />}
                {SERIES.map((s) => (
                  <path key={s.key} d={path(s.key)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                ))}
                {active !== null &&
                  SERIES.map((s) => (
                    <circle key={s.key} cx={x(active)} cy={y(rows[active][s.key])} r={4} fill={s.color} stroke="var(--viz-surface)" strokeWidth={2} />
                  ))}
                {endLabels &&
                  SERIES.map((s) => (
                    <text key={s.key} x={x(rows.length - 1) + 8} y={y(last[s.key])} dy="0.32em" fontSize={12} fill="var(--fg-subtle)">
                      {num(last[s.key])}
                    </text>
                  ))}
              </svg>
            )}
            {a && active !== null && (
              <div
                role="status"
                className="pointer-events-none absolute rounded-lg border px-3 py-2 shadow-elevation-flyout"
                style={{ top: 4, left: flip ? Math.max(0, x(active) - 212) : tipLeft, width: 200, background: 'var(--bg-base)' }}
              >
                <Text size="xsmall" className="mb-1 text-ui-fg-subtle">{longDate(a.date)}</Text>
                {SERIES.map((s) => (
                  <div key={s.key} className="flex items-center gap-2">
                    <LineKey color={s.color} />
                    <Text size="small" weight="plus" className="tabular-nums">{num(a[s.key])}</Text>
                    <Text size="small" className="text-ui-fg-subtle">{s.label.toLowerCase()}</Text>
                  </div>
                ))}
                <Text size="small" className="mt-1 text-ui-fg-subtle">
                  <span className="tabular-nums text-ui-fg-base">{num(a.views)}</span> páginas vistas ·{' '}
                  <span className="tabular-nums text-ui-fg-base">{num(a.orders)}</span> {a.orders === 1 ? 'pedido' : 'pedidos'}
                </Text>
              </div>
            )}
          </div>
        </>
      )}
    </Card>
  )
}

// --------------------------------------------------- cuándo visitan (mapa)

const Heatmap = ({ grid }: { grid: number[][] }) => {
  const [table, setTable] = useState(false)
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null)
  const max = Math.max(0, ...grid.flat())
  const total = grid.flat().reduce((s, v) => s + v, 0)
  let best = { d: 0, h: 0, v: -1 }
  for (const { i } of WEEK) for (let h = 0; h < 24; h++) if (grid[i][h] > best.v) best = { d: i, h, v: grid[i][h] }
  const dayName = (i: number) => WEEK.find((w) => w.i === i)!.name
  const slot = (d: number, h: number) => `${dayName(d)} de ${h} a ${h + 1} h: ${num(grid[d][h])} ${grid[d][h] === 1 ? 'visita' : 'visitas'}`
  const shade = (v: number) => (v <= 0 || max <= 0 ? 'var(--bg-subtle)' : `color-mix(in srgb, var(--viz-1) ${Math.round(12 + (v / max) * 88)}%, var(--viz-surface))`)

  return (
    <Card
      title="Cuándo visitan la tienda"
      subtitle="Visitas por día de la semana y hora (Paraguay). Sirve para elegir cuándo publicar o responder."
      action={<TableToggle open={table} onClick={() => setTable((t) => !t)} />}
    >
      {total === 0 ? (
        <Empty />
      ) : table ? (
        <div className="overflow-auto">
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Día</Table.HeaderCell>
                {[0, 3, 6, 9, 12, 15, 18, 21].map((h) => (
                  <Table.HeaderCell key={h} className="text-right">{h}–{h + 3} h</Table.HeaderCell>
                ))}
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {WEEK.map((w) => (
                <Table.Row key={w.i}>
                  <Table.Cell>{w.name}</Table.Cell>
                  {[0, 3, 6, 9, 12, 15, 18, 21].map((h) => (
                    <Table.Cell key={h} className="text-right tabular-nums">{num(grid[w.i][h] + grid[w.i][h + 1] + grid[w.i][h + 2])}</Table.Cell>
                  ))}
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <div
              role="img"
              aria-label={`Mapa de visitas por día y hora. El momento con más visitas: ${slot(best.d, best.h)}. "Ver tabla" muestra los números.`}
              style={{ display: 'grid', gridTemplateColumns: '2.5rem repeat(24, minmax(14px, 1fr))', gap: 2, minWidth: 420 }}
              onPointerLeave={() => setHover(null)}
            >
              {WEEK.map((w) => (
                <div key={w.i} style={{ display: 'contents' }}>
                  <Text size="xsmall" className="self-center text-ui-fg-muted">{w.short}</Text>
                  {grid[w.i].map((v, h) => (
                    <div
                      key={h}
                      title={slot(w.i, h)}
                      onPointerEnter={() => setHover({ d: w.i, h })}
                      style={{
                        height: 20,
                        borderRadius: 3,
                        background: shade(v),
                        outline: hover?.d === w.i && hover?.h === h ? '2px solid var(--fg-base)' : undefined,
                        outlineOffset: -1,
                      }}
                    />
                  ))}
                </div>
              ))}
              <div />
              {Array.from({ length: 24 }, (_, h) => (
                <Text key={h} size="xsmall" className="text-center text-ui-fg-muted">{h % 3 === 0 ? h : ''}</Text>
              ))}
            </div>
          </div>
          <Text size="small" className="mt-3 text-ui-fg-subtle" aria-live="polite">
            {hover ? slot(hover.d, hover.h) : `Más visitas: ${slot(best.d, best.h)}. Más oscuro = más visitas.`}
          </Text>
        </>
      )}
    </Card>
  )
}

// --------------------------------------------------------- embudo de compra

const Funnel = ({ steps, orders }: { steps: { step: string; users: number }[]; orders: number }) => {
  const first = steps[0]?.users ?? 0
  const max = Math.max(1, ...steps.map((s) => s.users))
  return (
    <Card title="Del producto a la compra" subtitle="Personas que llegaron a cada paso (según Analytics).">
      {first === 0 && steps.every((s) => !s.users) ? (
        <Empty />
      ) : (
        <div className="flex flex-col gap-3">
          {steps.map((s, i) => {
            const prev = i > 0 ? steps[i - 1].users : 0
            return (
              <div key={s.step}>
                <div className="flex justify-between gap-3">
                  <Text size="small">{FUNNEL_STEPS[s.step] ?? s.step}</Text>
                  <Text size="small" className="shrink-0 tabular-nums">
                    <span className="font-medium">{num(s.users)}</span>
                    <span className="text-ui-fg-subtle"> · {pct(s.users, first)} del total</span>
                  </Text>
                </div>
                <div className="mt-1" style={{ height: 14, background: 'var(--bg-subtle)', borderRadius: 4 }}>
                  <div style={{ height: 14, width: `${(s.users / max) * 100}%`, minWidth: s.users ? 2 : 0, background: 'var(--viz-1)', borderRadius: '0 4px 4px 0' }} />
                </div>
                {/* Más de 100% no se muestra: pasa cuando alguien agregó al
                    carrito antes del período y compró dentro de él. */}
                {i > 0 && prev > 0 && s.users <= prev && (
                  <Text size="xsmall" className="mt-0.5 text-ui-fg-muted">{pct(s.users, prev)} de los del paso anterior siguió</Text>
                )}
              </div>
            )
          })}
          <Text size="xsmall" className="text-ui-fg-muted">
            Pedidos web reales del período: {num(orders)}. Pueden no coincidir con "Compraron": Analytics no cuenta a quien rechaza las cookies o
            usa un bloqueador.
          </Text>
        </div>
      )}
    </Card>
  )
}

// ------------------------------------------------------------------ página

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
  const p = a?.previous
  const po = data?.previous_orders

  return (
    <div className="viz flex flex-col gap-4">
      <style>{VIZ_CSS}</style>
      <Container className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Heading level="h1">Estadísticas</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Visitas de la tienda (Google Analytics) y pedidos web del mismo período, comparados con el período anterior.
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
        <Container className="px-6 py-4" style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .2s' }}>
          <div style={kpiGrid}>
            <Kpi label="Visitantes" value={a ? num(a.users) : '—'} hint={a ? `${num(a.new_users)} por primera vez` : undefined} delta={a && <Delta current={a.users} previous={p?.users} days={days} />} />
            <Kpi label="Visitas" value={a ? num(a.sessions) : '—'} hint={a ? `${duration(a.avg_session_seconds)} en promedio` : undefined} delta={a && <Delta current={a.sessions} previous={p?.sessions} days={days} />} />
            <Kpi label="Páginas vistas" value={a ? num(a.page_views) : '—'} hint={a && a.sessions ? `${(a.page_views / a.sessions).toLocaleString('es-PY', { maximumFractionDigits: 1 })} por visita` : undefined} delta={a && <Delta current={a.page_views} previous={p?.page_views} days={days} />} />
            <Kpi label="Visitas con interés" value={a ? pct(a.engagement_rate, 1) : '—'} hint="más de 10 s, 2 páginas o una compra" delta={a && <Delta current={a.engagement_rate} previous={p?.engagement_rate} days={days} />} />
            <Kpi label="Pedidos web" value={o ? num(o.count) : '—'} hint={o ? money(o.revenue, o.currency) : undefined} delta={o && <Delta current={o.count} previous={po?.count} days={days} />} />
            <Kpi label="Visitas que compran" value={a && o ? pct(o.count, a.sessions) : '—'} hint="pedidos / visitas" />
          </div>
        </Container>
      )}

      {a && (
        <div className="flex flex-col gap-4" style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .2s' }}>
          {a.daily.length > 0 && <Trend rows={a.daily} />}

          <div className="grid gap-4 lg:grid-cols-2">
            {a.funnel && <Funnel steps={a.funnel} orders={o?.count ?? 0} />}
            <Card title={a.new_vs_returning ? 'Visitantes nuevos y los que vuelven' : 'Desde qué dispositivo'}>
              {a.new_vs_returning && (
                <Bars rows={a.new_vs_returning.map((r) => ({ label: VISITOR_TYPES[r.name] ?? r.name, value: r.users }))} total={a.users} unit={PERSONAS} />
              )}
              <div className={a.new_vs_returning ? 'mt-6' : undefined}>
                <Text size="small" weight="plus" className="mb-2">Desde qué dispositivo</Text>
                <Bars rows={a.devices.map((d) => ({ label: DEVICES[d.name] ?? d.name, value: d.users }))} unit={PERSONAS} />
              </div>
            </Card>
          </div>

          {a.heatmap && <Heatmap grid={a.heatmap} />}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="De dónde llegan" subtitle="Visitas por canal.">
              <Bars rows={a.channels.map((c) => ({ label: CHANNELS[c.name] ?? c.name, value: c.sessions }))} />
            </Card>
            {a.sources && (
              <Card title="Sitios y redes que los traen" subtitle="Visitas por origen.">
                <Bars rows={groupSources(a.sources)} total={a.sessions} />
              </Card>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {a.cities && (
              <Card title="Ciudades" subtitle="Aproximada, según la conexión de cada visitante.">
                <Bars rows={a.cities.map((c) => ({ label: c.name, value: c.users }))} total={a.users} unit={PERSONAS} />
              </Card>
            )}
            <Card title="Lo que buscan en la tienda" subtitle="Búsquedas en el catálogo.">
              {a.searches === null ? (
                <Text size="small" className="text-ui-fg-muted">
                  Activar en Analytics → Administrar → Flujos de datos → la tienda → Medición mejorada → "Búsqueda en el sitio" (parámetro q).
                </Text>
              ) : (
                <Bars rows={groupSearches(a.searches ?? [])} unit={VECES} />
              )}
            </Card>
          </div>

          {a.pages && (
            <Container className="p-0">
              <div className="px-6 py-4">
                <Heading level="h2">Páginas más vistas</Heading>
              </div>
              {a.pages.length ? (
                <Table>
                  <Table.Header>
                    <Table.Row>
                      <Table.HeaderCell>Página</Table.HeaderCell>
                      <Table.HeaderCell className="text-right">Vistas</Table.HeaderCell>
                      <Table.HeaderCell className="text-right">Personas</Table.HeaderCell>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {/* La misma dirección puede venir con varios títulos
                        (/catalogo con distintos filtros). */}
                    {a.pages.map((pg, i) => (
                      <Table.Row key={`${pg.path}-${i}`}>
                        <Table.Cell className="max-w-0 truncate" title={pg.path}>{pageLabel(pg.path, pg.title)}</Table.Cell>
                        <Table.Cell className="text-right tabular-nums">{num(pg.views)}</Table.Cell>
                        <Table.Cell className="text-right tabular-nums">{num(pg.users)}</Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table>
              ) : (
                <div className="px-6 pb-4"><Empty /></div>
              )}
            </Container>
          )}

          {a.whatsapp && (
            <Container className="px-6 py-4">
              <Heading level="h2">Consultas por WhatsApp</Heading>
              <Text size="small" className="text-ui-fg-subtle">
                Clics en los botones de WhatsApp de la tienda. Muchas ventas empiezan ahí, aunque no pasen por el carrito.
              </Text>
              <div className="mt-3" style={kpiGrid}>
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
                  <Bars rows={a.whatsapp.pages.map((pg) => ({ label: pageLabel(pg.path, pg.title), value: pg.clicks }))} />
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
                {a.products.map((pr) => (
                  <Table.Row key={pr.id}>
                    <Table.Cell>
                      <a href={`/app/products/${pr.id}`} className="text-ui-fg-interactive hover:underline">{pr.title}</a>
                    </Table.Cell>
                    <Table.Cell className="text-right tabular-nums">{num(pr.views)}</Table.Cell>
                    <Table.Cell className="text-right tabular-nums">{num(pr.carts)}</Table.Cell>
                    <Table.Cell className="text-right tabular-nums">{num(pr.units)}</Table.Cell>
                    <Table.Cell className="text-right tabular-nums">{pr.views ? pct(pr.units, pr.views) : '—'}</Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </Container>
        </div>
      )}
    </div>
  )
}

export const config = defineRouteConfig({
  label: 'Estadísticas',
  icon: ChartBar,
})

export default EstadisticasPage
