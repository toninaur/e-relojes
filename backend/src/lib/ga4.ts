import crypto from 'node:crypto'

// Lectura de Google Analytics 4 (Data API) para Panel → Estadísticas, con una
// cuenta de servicio de Google de solo lectura. Variables del backend:
//
//   GA4_PROPERTY_ID       número de la propiedad (Admin → Detalles de la
//                         propiedad; no es el G-XXXX de la tienda)
//   GA4_SERVICE_ACCOUNT   la clave JSON de la cuenta de servicio, tal cual o
//                         en base64
//
// La cuenta de servicio tiene que estar agregada como "Lector" en la
// propiedad de Analytics (Admin → Administración de acceso a la propiedad).
// Sin dependencias: el token se firma con node:crypto.

type ServiceAccount = { client_email: string; private_key: string; token_uri?: string }

export type Ga4Config = { propertyId: string; account: ServiceAccount }

export function ga4Config(): Ga4Config | null {
  const propertyId = (process.env.GA4_PROPERTY_ID ?? '').replace(/^properties\//, '').trim()
  const raw = (process.env.GA4_SERVICE_ACCOUNT ?? '').trim()
  if (!propertyId || !raw) return null
  try {
    const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')
    const account = JSON.parse(json) as ServiceAccount
    if (!account.client_email || !account.private_key) return null
    return { propertyId, account }
  } catch {
    return null
  }
}

/** El mail de la cuenta de servicio, para mostrar a quién hay que dar acceso. */
export function ga4ServiceEmail(): string | null {
  return ga4Config()?.account.client_email ?? null
}

let cachedToken: { email: string; token: string; expires: number } | null = null

async function accessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  if (cachedToken && cachedToken.email === account.client_email && cachedToken.expires > now + 60) return cachedToken.token
  const tokenUri = account.token_uri ?? 'https://oauth2.googleapis.com/token'
  const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url')
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/analytics.readonly',
    aud: tokenUri,
    iat: now,
    exp: now + 3600,
  })}`
  const signature = crypto.createSign('RSA-SHA256').update(unsigned).sign(account.private_key).toString('base64url')
  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
  })
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string }
  if (!res.ok || !body.access_token) throw new Error(`Google no dio acceso: ${body.error_description ?? res.status}`)
  cachedToken = { email: account.client_email, token: body.access_token, expires: now + (body.expires_in ?? 3600) }
  return body.access_token
}

export type ReportRequest = {
  dimensions?: string[]
  metrics: string[]
  startDate: string
  endDate?: string
  limit?: number
  orderByMetric?: string
  /** Solo las filas de este evento (p. ej. whatsapp_click). */
  eventName?: string
  /** Solo las filas de estos eventos (embudo de compra). */
  eventNames?: string[]
}

export type ReportRow = { dims: string[]; values: number[] }

function eventFilter(req: ReportRequest) {
  if (req.eventName) return { filter: { fieldName: 'eventName', stringFilter: { matchType: 'EXACT', value: req.eventName } } }
  if (req.eventNames?.length) return { filter: { fieldName: 'eventName', inListFilter: { values: req.eventNames } } }
  return null
}

export async function runReport(config: Ga4Config, req: ReportRequest): Promise<ReportRow[]> {
  const token = await accessToken(config.account)
  const filter = eventFilter(req)
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${config.propertyId}:runReport`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      dateRanges: [{ startDate: req.startDate, endDate: req.endDate ?? 'today' }],
      dimensions: (req.dimensions ?? []).map((name) => ({ name })),
      metrics: req.metrics.map((name) => ({ name })),
      ...(req.limit ? { limit: req.limit } : {}),
      ...(filter ? { dimensionFilter: filter } : {}),
      ...(req.orderByMetric ? { orderBys: [{ metric: { metricName: req.orderByMetric }, desc: true }] } : {}),
    }),
  })
  const body = (await res.json().catch(() => ({}))) as {
    rows?: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[]
    error?: { message?: string; status?: string }
  }
  if (!res.ok) {
    const msg = body.error?.message ?? `Error ${res.status}`
    throw new Error(
      body.error?.status === 'PERMISSION_DENIED'
        ? `La cuenta de servicio no tiene acceso a la propiedad ${config.propertyId}: agregala como Lector en Analytics.`
        : msg,
    )
  }
  return (body.rows ?? []).map((r) => ({
    dims: (r.dimensionValues ?? []).map((d) => d.value),
    values: (r.metricValues ?? []).map((m) => Number(m.value) || 0),
  }))
}
