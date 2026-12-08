import crypto from 'node:crypto'
import { ga4Config, runReport } from '../ga4'

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const account = {
  client_email: 'panel@proyecto.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
}

describe('Google Analytics (Panel → Estadísticas)', () => {
  const env = { ...process.env }
  afterEach(() => {
    process.env = { ...env }
    jest.restoreAllMocks()
  })

  it('sin variables no está configurado', () => {
    delete process.env.GA4_PROPERTY_ID
    delete process.env.GA4_SERVICE_ACCOUNT
    expect(ga4Config()).toBeNull()
  })

  it('acepta la clave JSON tal cual o en base64, y el id con "properties/"', () => {
    process.env.GA4_PROPERTY_ID = 'properties/123456'
    process.env.GA4_SERVICE_ACCOUNT = JSON.stringify(account)
    expect(ga4Config()?.propertyId).toBe('123456')
    process.env.GA4_SERVICE_ACCOUNT = Buffer.from(JSON.stringify(account)).toString('base64')
    expect(ga4Config()?.account.client_email).toBe(account.client_email)
    process.env.GA4_SERVICE_ACCOUNT = 'no es json'
    expect(ga4Config()).toBeNull()
  })

  it('pide el token con un JWT firmado y lee las filas del informe', async () => {
    const calls: { url: string; body: string }[] = []
    jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      calls.push({ url: String(url), body: String(init?.body) })
      if (String(url).includes('oauth2')) return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }))
      return new Response(JSON.stringify({ rows: [{ dimensionValues: [{ value: 'mobile' }], metricValues: [{ value: '42' }] }] }))
    })
    const rows = await runReport({ propertyId: '123', account }, { dimensions: ['deviceCategory'], metrics: ['activeUsers'], startDate: '7daysAgo' })
    expect(rows).toEqual([{ dims: ['mobile'], values: [42] }])

    const assertion = new URLSearchParams(calls[0].body).get('assertion')!
    const [h, p, s] = assertion.split('.')
    expect(crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`), publicKey, Buffer.from(s, 'base64url'))).toBe(true)
    expect(JSON.parse(Buffer.from(p, 'base64url').toString()).scope).toBe('https://www.googleapis.com/auth/analytics.readonly')
    expect(calls[1].url).toContain('properties/123:runReport')
  })

  it('filtra por evento (clics a WhatsApp)', async () => {
    let report: any
    jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).includes('oauth2')) return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }))
      report = JSON.parse(String(init?.body))
      return new Response(JSON.stringify({ rows: [] }))
    })
    await runReport({ propertyId: '123', account }, { metrics: ['eventCount'], startDate: '30daysAgo', eventName: 'whatsapp_click' })
    expect(report.dimensionFilter).toEqual({
      filter: { fieldName: 'eventName', stringFilter: { matchType: 'EXACT', value: 'whatsapp_click' } },
    })
  })

  it('filtra por varios eventos (embudo de compra)', async () => {
    let report: any
    jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).includes('oauth2')) return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }))
      report = JSON.parse(String(init?.body))
      return new Response(JSON.stringify({ rows: [] }))
    })
    await runReport({ propertyId: '123', account }, { dimensions: ['eventName'], metrics: ['totalUsers'], startDate: '7daysAgo', eventNames: ['view_item', 'purchase'] })
    expect(report.dimensionFilter).toEqual({ filter: { fieldName: 'eventName', inListFilter: { values: ['view_item', 'purchase'] } } })
  })
})
