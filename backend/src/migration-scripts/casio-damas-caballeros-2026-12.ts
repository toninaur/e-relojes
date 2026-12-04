import { MedusaContainer } from '@medusajs/framework'
import { ContainerRegistrationKeys } from '@medusajs/framework/utils'
import { updateProductsWorkflow } from '@medusajs/medusa/core-flows'
import { casioGenderCategory, normalize } from '../lib/aronium-classify'
import { reindexProducts } from '../lib/reindex-products'

// Los relojes Casio también van a "Damas" o a "Caballeros" (pedido del local,
// 4/12/2026): filtrando por Caballeros no aparecían los Casio de hombre. Los de
// mujer ya estaban en Damas (casio-damas-2026-11.ts), salvo los Baby-G que no
// dicen "Damas". Los nuevos de Aronium ya entran así (lib/aronium-classify.ts).
// Corre una sola vez, con `medusa db:migrate`; solo agrega una categoría, no
// saca ninguna, y no toca los que ya están en Damas o Caballeros (pueden estar
// corregidos a mano).
export default async function casio_damas_caballeros_2026_12({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const products = await casioWatchesWithoutGender(container)
  if (!products.length) return
  await updateProductsWorkflow(container).run({
    input: { products: products.map((p) => ({ id: p.id, category_ids: [...p.categoryIds, p.addId] })) },
  })
  const women = products.filter((p) => p.add === 'Damas').length
  logger.info(`[catálogo] relojes Casio: ${products.length - women} agregados a Caballeros y ${women} a Damas`)
  await reindexProducts(container, 'Casio en Damas y Caballeros')
}

/** Relojes Casio que todavía no están ni en "Damas" ni en "Caballeros". */
export async function casioWatchesWithoutGender(container: MedusaContainer) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: categories } = await query.graph({
    entity: 'product_category',
    fields: ['id', 'name'],
    filters: { name: ['Casio', 'Damas', 'Caballeros'] },
  })
  const id = (name: string) => categories.find((c) => c.name === name)?.id
  const casio = id('Casio')
  const genderId = { Damas: id('Damas'), Caballeros: id('Caballeros') }
  if (!casio || !genderId.Damas || !genderId.Caballeros) return []
  // Los productos de "Casio" y, aparte, sus categorías leídas del producto: a
  // través de la categoría, las categorías de cada producto vienen vacías, y
  // guardar eso le sacaría "Casio" (ver casio-damas-2026-11.ts).
  const { data: rows } = await query.graph({ entity: 'product_category', fields: ['id', 'products.id'], filters: { id: casio } })
  const ids = (rows[0]?.products ?? []).map((p) => p?.id).filter((pid): pid is string => Boolean(pid))
  if (!ids.length) return []
  const { data } = await query.graph({ entity: 'product', fields: ['id', 'title', 'type.value', 'categories.id'], filters: { id: ids } })
  return (
    data
      .filter((p) => !p.type?.value || p.type.value === 'Reloj')
      .map((p) => {
        const add = casioGenderCategory(normalize(p.title ?? ''))
        return { id: p.id, title: p.title, categoryIds: (p.categories ?? []).map((c) => c!.id), add, addId: genderId[add]! }
      })
      // Nunca guardar sin "Casio" (la lista nueva reemplaza a la anterior).
      .filter(
        (p) =>
          p.categoryIds.includes(casio) &&
          !p.categoryIds.includes(genderId.Damas!) &&
          !p.categoryIds.includes(genderId.Caballeros!),
      )
  )
}
