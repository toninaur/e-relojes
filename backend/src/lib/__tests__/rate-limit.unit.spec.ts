import { clientIp, rateLimit } from '../rate-limit'

const req = (ip: string) => ({ headers: { 'x-forwarded-for': `${ip}, 10.0.0.1` }, ip: '10.0.0.1' }) as never
const res = () => {
  const r = { statusCode: 200, body: null as unknown, headers: {} as Record<string, string> }
  return Object.assign(r, {
    setHeader: (k: string, v: string) => (r.headers[k] = v),
    status: (c: number) => ((r.statusCode = c), r),
    json: (b: unknown) => ((r.body = b), r),
  }) as never as { statusCode: number; headers: Record<string, string> }
}

describe('límite de intentos', () => {
  it('toma la IP del visitante, no la del proxy', () => {
    expect(clientIp(req('200.1.2.3'))).toBe('200.1.2.3')
    expect(clientIp({ headers: {}, ip: '1.1.1.1' } as never)).toBe('1.1.1.1')
  })

  it('deja pasar hasta el máximo y después responde 429, por IP', () => {
    const limit = rateLimit({ name: 'test', max: 3, windowMs: 60_000 })
    let passed = 0
    const next = () => passed++
    for (let i = 0; i < 5; i++) limit(req('200.1.2.3'), res() as never, next)
    expect(passed).toBe(3)
    const r = res()
    limit(req('200.1.2.3'), r as never, next)
    expect(r.statusCode).toBe(429)
    expect(r.headers['Retry-After']).toBeDefined()
    // Otra IP no se ve afectada.
    limit(req('181.9.9.9'), res() as never, next)
    expect(passed).toBe(4)
  })
})
