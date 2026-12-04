import { BUILTIN_BRAND_LOGOS } from '../brand-logos'
import { CONTENT } from '../site-content'

// Panel → Marcas: se guardan solo los cambios del cliente sobre los logos de
// fábrica, y al leer se vuelven a sumar.
describe('site-content: marcas', () => {
  const { schema, defaults, onRead, onWrite } = CONTENT.marcas
  const custom = { url: 'https://admin.test/static/logo-curren.png', width: 400, height: 120 }

  it('sin guardar: visible, solo "Decants" oculta (no es una marca) y todos los logos de fábrica', () => {
    const data = onRead(defaults)
    expect(data.enabled).toBe(true)
    expect(data.hidden).toEqual(['decants'])
    expect(data.logos.casio).toEqual(BUILTIN_BRAND_LOGOS.casio)
  })

  it('guarda solo lo que cambió: un logo nuevo, uno quitado (null) y no los de fábrica iguales', () => {
    const edited = onRead(defaults)
    edited.logos = { ...edited.logos, curren: custom, casio: null }
    const saved = onWrite(schema.parse({ ...edited, hidden: ['skmei', 'skmei'] }))
    expect(saved.logos).toEqual({ curren: custom, casio: null })
    expect(saved.hidden).toEqual(['skmei'])

    const read = onRead(saved)
    expect(read.logos.curren).toEqual(custom)
    expect(read.logos.casio).toBeNull()
    expect(read.logos.seiko).toEqual(BUILTIN_BRAND_LOGOS.seiko)
  })

  it('destacadas: vacías = automáticas (también lo guardado antes de que existieran), sin repetir y con tope', () => {
    expect(defaults.featured).toEqual([])
    expect(schema.parse({ enabled: true, hidden: [], logos: {} }).featured).toEqual([])
    expect(onWrite(schema.parse({ ...defaults, featured: ['casio', 'casio', 'seiko'] })).featured).toEqual(['casio', 'seiko'])
    expect(schema.safeParse({ ...defaults, featured: Array.from({ length: 17 }, (_, i) => `m${i}`) }).success).toBe(false)
  })

  it('rechaza un logo sin tamaño', () => {
    expect(schema.safeParse({ enabled: true, hidden: [], logos: { x: { url: '/a.png' } } }).success).toBe(false)
  })
})
