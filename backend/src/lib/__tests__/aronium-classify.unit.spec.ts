import { casioLine, classify } from '../aronium-classify'
import { BRANDS, CATEGORIES } from '../catalog-taxonomy'

// Casos reales del Aronium del local (base del 18/11/2026).
const run = (name: string, group: string | null) =>
  classify(
    { name, group },
    CATEGORIES.map((c) => c.name),
    [...BRANDS]
  )

describe('clasificación de productos nuevos de Aronium', () => {
  it('la marca sale del grupo cuando el nombre no la dice', () => {
    expect(run('Remera Nautica negra - Talle M', 'Nautica').brand).toBe('Nautica')
    expect(run('Dorado Caballeros C02A-003PY', 'QyQ').brand).toBe('Q&Q')
    expect(run('AR11521 Dos tonos', 'Armani').brand).toBe('Emporio Armani')
  })

  it('los Armani AX son de Armani Exchange, y ASAD es de Lattafa', () => {
    expect(run('Armani AX1325 Caucho Blanco', 'Armani').brand).toBe('Armani Exchange')
    expect(run('Armani Cuero Marrón Dial Azul AX2501', 'Armani').brand).toBe('Armani Exchange')
    expect(run('Armani Plateado Dial Negro AR2460', 'Armani').brand).toBe('Emporio Armani')
    expect(run('Kit egy orient masculino mini ASAD - 5 de 30ml', null).brand).toBe('Lattafa')
  })

  it('el nombre manda sobre el grupo', () => {
    expect(run('Emporio Armani AR11521 Dos tonos', 'Varios').brand).toBe('Emporio Armani')
  })

  it('los subgrupos de Casio van a Casio', () => {
    expect(run('Edifice EFR-526D-1AVUDF', 'Casio Edifice').category).toBe('Casio')
    expect(run('GA-2100-1ADR', 'Casio G-Shock').category).toBe('Casio')
  })

  it('Casio Edifice y Casio G-Shock son marcas aparte, en la categoría Casio', () => {
    expect(run('Casio Edifice EFR-526D-1AVUDF Plateado Dial Negro', 'Casio Edifice')).toMatchObject({ brand: 'Casio Edifice', category: 'Casio' })
    expect(run('Casio Edifce Tachymeter', 'Casio Edifice')).toMatchObject({ brand: 'Casio Edifice', category: 'Casio', type: 'Reloj' })
    expect(run('Edifice EFR-526D-1AVUDF', 'Casio Edifice').brand).toBe('Casio Edifice')
    expect(run('Casio G-Shock GA-2100-1A1DR', 'Casio G-Shock')).toMatchObject({ brand: 'Casio G-Shock', category: 'Casio' })
    expect(run('Casio G-Shock Verde DW-5610SU-3DR', 'Casio').brand).toBe('Casio G-Shock')
    expect(run('GA-2100-1ADR', 'Casio G-Shock').brand).toBe('Casio G-Shock')
    // Baby-G y los DW-291H siguen siendo Casio.
    expect(run('Casio Baby-G BGD-10-4ADR Rosado', 'Casio').brand).toBe('Casio')
    expect(run('Casio Deportivo DW-291H-1AVDF', 'Casio').brand).toBe('Casio')
  })

  it('línea de Casio de un producto ya cargado: por el nombre o por el grupo', () => {
    expect(casioLine('Casio Edifce Tachymeter', null)).toBe('Casio Edifice')
    expect(casioLine('Casio G-Shock Pantalla Negra', 'Casio')).toBe('Casio G-Shock')
    expect(casioLine('Casio Pantalla Negra', 'Casio G-Shock')).toBe('Casio G-Shock')
    expect(casioLine('Casio Baby-G BGD-10-1ADR Negro', 'Casio')).toBeNull()
    expect(casioLine('Casio DW-291H-9AVCF Deportivo', 'Casio')).toBeNull()
  })

  it('un reloj Casio va a Casio y también a Damas o a Caballeros', () => {
    expect(run('Casio Damas Vintage LA670WGA-9DF', 'Casio')).toMatchObject({ category: 'Casio', extraCategories: ['Damas'] })
    expect(run('Casio LTP-V007D-7E Mujer', null)).toMatchObject({ category: 'Casio', extraCategories: ['Damas'] })
    expect(run('Baby-G BA-110XRG-7ADR', 'Casio G-Shock')).toMatchObject({ category: 'Casio', extraCategories: ['Damas'] })
    expect(run('Casio MTP-V001SG-9BUDF', 'Casio')).toMatchObject({ category: 'Casio', extraCategories: ['Caballeros'] })
    expect(run('Edifice EFR-526D-1AVUDF', 'Casio Edifice').extraCategories).toEqual(['Caballeros'])
    // Otras marcas: Damas es la categoría principal, sin extra.
    expect(run('Curren Damas 9024 Gold', 'Curren')).toMatchObject({ category: 'Damas', extraCategories: [] })
  })

  it('un reloj con "Damas" o "Caballeros" en el nombre va a esa categoría', () => {
    expect(run('Curren Damas 9024 Gold', 'Curren')).toMatchObject({ category: 'Damas', brand: 'Curren', type: 'Reloj' })
    expect(run('Invicta Caballeros Pro Diver 8926', 'Invicta').category).toBe('Caballeros')
  })

  it('un reloj sin "Damas" va a Caballeros (así nombra el local)', () => {
    expect(run('Curren 8415 Negro Dial Verde', 'Curren')).toMatchObject({ category: 'Caballeros', type: 'Reloj' })
    // Lo que no se sabe si es reloj no se toca.
    expect(run('Tommy Hilfiger Gunmetal', 'Tommy Hilfiger').category).toBe(null)
  })

  it('relojes de marcas que venden de todo: por palabras o código de modelo', () => {
    expect(run('Tommy Hilfiger bisel negro', 'Tommy Hilfiger')).toMatchObject({ type: 'Reloj', category: 'Caballeros' })
    expect(run('Michael Kors Dos Tonos MK3709', 'Michael Kors').type).toBe('Reloj')
    expect(run('Fossil Damas Rosegold ES4791', 'Fossil')).toMatchObject({ type: 'Reloj', category: 'Damas' })
    // Un lente con código MK sigue siendo lente.
    expect(run('Michael Kors Lente MK2175U-300587-54 Charleston Damas', 'Michael Kors').type).toBe('Lentes de sol')
  })

  it('ropa, lentes y bolsos', () => {
    expect(run('Tommy Hilfiger Remera roja - Talle L', 'Tommy Hilfiger')).toMatchObject({ type: 'Remera', category: 'Ropa' })
    expect(run('Corbata Calvin Klein Gris S52099', 'Calvin Klein')).toMatchObject({ type: 'Corbata', category: 'Ropa' })
    expect(run('Lente Lacoste L848S-001-54 Negro', 'Lacoste').category).toBe('Lentes de sol')
    expect(run('Club Room Bolsón Verde 100148440', 'Club Room').category).toBe('Bolsos y billeteras')
    // "Crema" es un color, no un producto de limpieza.
    expect(run('Casio Damas Dial Crema LTP-1241D-7A2DF', 'Casio').type).toBe('Reloj')
  })

  it('las mallas van a accesorios', () => {
    expect(run('Malla de silicona 22 mm negra', 'Mallas de relojes').category).toBe('Organizadores y accesorios')
  })
})
