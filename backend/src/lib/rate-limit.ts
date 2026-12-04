import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from '@medusajs/framework/http'

// Límite de pedidos por IP, en memoria (un solo servidor): el login del panel
// (frena a quien prueba contraseñas una tras otra) y la confirmación de
// pedidos (frena pedidos falsos en masa). Pasado el límite responde 429.

type Bucket = { count: number; reset: number }

/**
 * La IP del visitante: la primera de X-Forwarded-For (la que vio el proxy de
 * Railway). Se elige la primera a propósito: si alguien la falsea solo se
 * salta su propio límite; nunca hace que todos los visitantes compartan un
 * mismo contador (que sí pasaría si se tomara la IP de un proxy intermedio).
 */
export function clientIp(req: Pick<MedusaRequest, 'headers' | 'ip'>): string {
  const first = String(req.headers['x-forwarded-for'] ?? '').split(',')[0]?.trim()
  return first || String(req.headers['x-real-ip'] ?? '') || req.ip || 'desconocida'
}

export function rateLimit({ name, max, windowMs }: { name: string; max: number; windowMs: number }) {
  const buckets = new Map<string, Bucket>()
  // Limpieza: que el mapa no crezca sin fin.
  setInterval(() => {
    const now = Date.now()
    for (const [ip, b] of buckets) if (b.reset <= now) buckets.delete(ip)
  }, windowMs).unref()

  return (req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) => {
    const ip = clientIp(req)
    const now = Date.now()
    let b = buckets.get(ip)
    if (!b || b.reset <= now) {
      b = { count: 0, reset: now + windowMs }
      buckets.set(ip, b)
    }
    b.count++
    if (b.count > max) {
      const retry = Math.ceil((b.reset - now) / 1000)
      res.setHeader('Retry-After', String(retry))
      console.warn(`[limite] ${name}: ${ip} superó ${max} intentos`)
      return res.status(429).json({
        type: 'too_many_requests',
        message: `Demasiados intentos. Probá de nuevo en ${Math.ceil(retry / 60)} min.`,
      })
    }
    next()
  }
}
