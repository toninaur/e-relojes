// Armado de datos de Panel → Estadísticas (api/admin/estadisticas) que no
// depende de Google: días del período en hora de Paraguay, días sin visitas
// completados con ceros y un límite de consultas a la vez (Google acepta
// hasta 10 en paralelo por propiedad).

const TZ = 'America/Asuncion'
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })

/** Día (AAAA-MM-DD) de una fecha en hora de Paraguay. */
export const localDate = (d: Date) => dayFormat.format(d)

/** Los días de "{days}daysAgo" a "today" (days + 1), del más viejo a hoy. */
export function dayRange(days: number, now = new Date()): string[] {
  const out: string[] = []
  for (let i = days; i >= 0; i--) out.push(localDate(new Date(now.getTime() - i * 86_400_000)))
  return [...new Set(out)]
}

export type DailyVisits = { date: string; users: number; sessions: number; views: number }
export type DailyRow = DailyVisits & { orders: number }

/** Un renglón por día del período: Analytics omite los días sin visitas. */
export function fillDaily(dates: string[], visits: DailyVisits[], orders: Map<string, number>): DailyRow[] {
  const byDate = new Map(visits.map((v) => [v.date, v]))
  return dates.map((date) => {
    const v = byDate.get(date)
    return { date, users: v?.users ?? 0, sessions: v?.sessions ?? 0, views: v?.views ?? 0, orders: orders.get(date) ?? 0 }
  })
}

/** Corre las tareas con a lo sumo `limit` a la vez; los resultados, en orden. */
export async function withLimit<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const out = new Array<T>(tasks.length)
  let next = 0
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++
      out[i] = await tasks[i]()
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker))
  return out
}
