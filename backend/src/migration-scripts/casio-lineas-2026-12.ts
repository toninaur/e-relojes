import { MedusaContainer } from '@medusajs/framework'
import { ContainerRegistrationKeys } from '@medusajs/framework/utils'
import { updateProductsWorkflow } from '@medusajs/medusa/core-flows'
import { applyCatalogTaxonomy } from '../lib/apply-catalog-taxonomy'
import { casioLine } from '../lib/aronium-classify'
import { reindexProducts } from '../lib/reindex-products'

// Casio Edifice y Casio G-Shock como marcas aparte de Casio (pedido del local,
// 4/12/2026). Crea las dos marcas (lib/catalog-taxonomy.ts) y pasa a cada una
// los productos de la marca Casio que son de esa línea: por el nombre o por el
// grupo de Aronium (lib/aronium-classify.ts, casioLine). Los nuevos de Aronium
// ya entran con la marca que corresponde. Siguen todos en la categoría Casio.
// Corre una sola vez, con `medusa db:migrate`; solo mueve productos que están
// en la marca Casio.
export default async function casio_lineas_2026_12({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  await applyCatalogTaxonomy(container)

  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: collections } = await query.graph({
    entity: 'product_collection',
    fields: ['id', 'title'],
    filters: { title: ['Casio', 'Casio Edifice', 'Casio G-Shock'] },
  })
  const id = (title: string) => collections.find((c) => c.title === title)?.id
  const casio = id('Casio')
  const lines = { 'Casio Edifice': id('Casio Edifice'), 'Casio G-Shock': id('Casio G-Shock') }
  if (!casio || !lines['Casio Edifice'] || !lines['Casio G-Shock']) return

  const { data: products } = await query.graph({
    entity: 'product',
    fields: ['id', 'title', 'metadata', 'type.value'],
    filters: { collection_id: casio },
  })
  const moves = products
    // Solo relojes: una malla "para Casio G-Shock" sigue en Casio.
    .filter((p) => !p.type?.value || p.type.value === 'Reloj')
    .map((p) => {
      const group = typeof p.metadata?.aronium_group === 'string' ? p.metadata.aronium_group : null
      const line = casioLine(p.title ?? '', group)
      return line ? { id: p.id, line, collection_id: lines[line]! } : null
    })
    .filter((m): m is NonNullable<typeof m> => m !== null)
  if (!moves.length) return

  await updateProductsWorkflow(container).run({
    input: { products: moves.map((m) => ({ id: m.id, collection_id: m.collection_id })) },
  })
  const edifice = moves.filter((m) => m.line === 'Casio Edifice').length
  logger.info(`[catálogo] Casio: ${edifice} productos a Casio Edifice y ${moves.length - edifice} a Casio G-Shock`)
  await reindexProducts(container, 'Casio Edifice y Casio G-Shock como marcas')
}
