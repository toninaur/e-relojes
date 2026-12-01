import type { ContimarketItem } from './contimarket'

// Cliente de la API de carga masiva de ContiMarket (PDF v1.5 y v2.2.1):
// - POST /ImportProduct: crea o actualiza productos por CodigoProducto.
//   Responde "Ok"; o 400 con [{ codigoproducto, mensaje }]; o 401. Solo
//   "Ok" cuenta como aceptado: un 2xx con otra cosa (por ejemplo la página
//   "Request Rejected" del firewall) es rechazo de la tanda.
// - POST /ImageManager: borra las fotos de los códigos ["G1700"]. 202 o 400.
// Autenticación Basic con el email y la contraseña del panel de ContiMarket
// del local (variables de entorno del servidor, nunca en la base).

export interface ContimarketCredentials {
  /** https://www.contimarket.com/ (producción) o el entorno de prueba. */
  url: string
  user: string
  password: string
}

export type ImportResult =
  | { ok: true; status: number; raw: string }
  | { ok: false; status: number; rejected: { code: string; message: string }[]; raw: string }

/** ¿Es el "Ok" de ContiMarket? (llega como JSON: "Ok", con comillas). */
export function isOkBody(text: string): boolean {
  return text.trim().replace(/^"([\s\S]*)"$/, '$1').trim().toLowerCase() === 'ok'
}

export class ContimarketAuthError extends Error {}

/** Cómo se identifica el conector ante ContiMarket (en vez del "node" de fetch). */
export const USER_AGENT = 'E-Relojes-Conector/1.0 (+https://www.erelojes.com.py)'

export function credentialsFromEnv(env: NodeJS.ProcessEnv = process.env): ContimarketCredentials | null {
  const url = (env.CONTIMARKET_URL ?? '').trim()
  const user = (env.CONTIMARKET_USER ?? '').trim()
  const password = env.CONTIMARKET_PASSWORD ?? ''
  if (!url || !user || !password) return null
  // Tolera que en Railway carguen "www.contimarket.com" sin https://
  // (fetch no acepta una URL sin protocolo: "Failed to parse URL").
  const withScheme = /^https?:\/\//i.test(url) ? url : `https://${url}`
  return { url: withScheme.replace(/\/+$/, ''), user, password }
}

export function createContimarketClient(credentials: ContimarketCredentials, fetchImpl: typeof fetch = fetch) {
  const auth = `Basic ${Buffer.from(`${credentials.user}:${credentials.password}`).toString('base64')}`

  async function post(path: string, body: unknown) {
    let response: Response
    try {
      response = await fetchImpl(`${credentials.url}${path}`, {
        method: 'POST',
        // User-Agent propio y charset explícito: el firewall de ContiMarket
        // (página "Request Rejected") puede bloquear el "node" que manda fetch
        // por defecto o un cuerpo con acentos sin charset declarado.
        headers: {
          'content-type': 'application/json; charset=utf-8',
          accept: 'application/json, text/plain, */*',
          'user-agent': USER_AGENT,
          authorization: auth,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120_000),
      })
    } catch (error) {
      throw new Error(`Sin conexión con ContiMarket (${credentials.url}): ${error instanceof Error ? error.message : error}`)
    }
    if (response.status === 401 || response.status === 403) {
      throw new ContimarketAuthError('ContiMarket rechazó el usuario o la contraseña (CONTIMARKET_USER / CONTIMARKET_PASSWORD en Railway).')
    }
    return { status: response.status, text: await response.text().catch(() => '') }
  }

  return {
    async importProducts(items: ContimarketItem[]): Promise<ImportResult> {
      const { status, text } = await post('/ImportProduct', items)
      const raw = text.slice(0, 2000)
      // Solo "Ok" es aceptado. El firewall de ContiMarket bloquea con un 200
      // y una página HTML ("Request Rejected … support ID"): eso es un
      // rechazo de la tanda entera, nunca un envío bueno.
      const blocked = firewallSupportId(text)
      if (blocked !== null) {
        return { ok: false, status, rejected: [], raw: `Bloqueado por el firewall de ContiMarket (support ID ${blocked || 'sin número'}). ${raw.slice(0, 200)}` }
      }
      const success = status >= 200 && status < 300
      if (success && isOkBody(text)) return { ok: true, status, raw }
      if (success || status === 400) {
        return { ok: false, status, rejected: parseRejected(text), raw: raw || `respuesta ${status} vacía` }
      }
      throw new Error(`ContiMarket respondió ${status}: ${text.slice(0, 500)}`)
    },
    async deleteImages(codes: string[]): Promise<boolean> {
      const { status } = await post('/ImageManager', codes)
      return status >= 200 && status < 300
    },
  }
}

/**
 * ¿Es la página de bloqueo del firewall de ContiMarket? Devuelve el support
 * ID (con él ContiMarket ve qué regla bloqueó), '' si no trae, o null si no
 * es esa página.
 */
export function firewallSupportId(text: string): string | null {
  if (!/Request Rejected|The requested URL was rejected/i.test(text)) return null
  return text.match(/support ID is:?\s*(\d+)/i)?.[1] ?? ''
}

/** [{ "codigoproducto": "1234", "mensaje": "Producto con Stock Invalido " }] → por código. */
export function parseRejected(text: string): { code: string; message: string }[] {
  try {
    const data = JSON.parse(text)
    const list = Array.isArray(data) ? data : Array.isArray(data?.errors) ? data.errors : []
    return list
      .map((e: Record<string, unknown>) => ({
        code: String(e.codigoproducto ?? e.CodigoProducto ?? e.codigoProducto ?? '').trim(),
        message: String(e.mensaje ?? e.Mensaje ?? e.message ?? '').trim(),
      }))
      .filter((e: { code: string; message: string }) => e.message)
  } catch {
    return []
  }
}
