import { dayRange, fillDaily, localDate, withLimit } from '../estadisticas'

describe('Panel → Estadísticas: armado de datos', () => {
  it('pasa una fecha a día de Paraguay (UTC-3)', () => {
    // 02:00 UTC del 5/12 todavía es 4/12 en Asunción.
    expect(localDate(new Date('2026-12-05T02:00:00Z'))).toBe('2026-12-04')
    expect(localDate(new Date('2026-12-05T15:00:00Z'))).toBe('2026-12-05')
  })

  it('arma los días del período, del más viejo a hoy (como "7daysAgo" a "today")', () => {
    const days = dayRange(7, new Date('2026-12-08T15:00:00Z'))
    expect(days).toHaveLength(8)
    expect(days[0]).toBe('2026-12-01')
    expect(days[7]).toBe('2026-12-08')
  })

  it('completa con ceros los días que Analytics no devuelve y suma los pedidos', () => {
    const rows = fillDaily(
      ['2026-12-01', '2026-12-02', '2026-12-03'],
      [{ date: '2026-12-01', users: 5, sessions: 6, views: 9 }, { date: '2026-12-03', users: 2, sessions: 2, views: 3 }],
      new Map([['2026-12-02', 1]]),
    )
    expect(rows).toEqual([
      { date: '2026-12-01', users: 5, sessions: 6, views: 9, orders: 0 },
      { date: '2026-12-02', users: 0, sessions: 0, views: 0, orders: 1 },
      { date: '2026-12-03', users: 2, sessions: 2, views: 3, orders: 0 },
    ])
  })

  it('no corre más tareas a la vez que el límite y respeta el orden de los resultados', async () => {
    let running = 0
    let peak = 0
    const task = (v: number) => async () => {
      running++
      peak = Math.max(peak, running)
      await new Promise((r) => setTimeout(r, 5))
      running--
      return v
    }
    const out = await withLimit([1, 2, 3, 4, 5, 6, 7].map(task), 3)
    expect(out).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(peak).toBe(3)
  })
})
