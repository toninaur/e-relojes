import { MedusaContainer } from '@medusajs/framework'
import { ContainerRegistrationKeys, MedusaError, Modules } from '@medusajs/framework/utils'
import { aroniumBlocksDelete } from './aronium-web-sales'

// Panel → Pedidos → un pedido cancelado → "Eliminar pedido". Borrado suave: el
// pedido deja de verse en el panel y en las estadísticas, pero queda en la base
// (deleted_at) por si hace falta recuperarlo. Solo pedidos cancelados, así una
// venta real nunca se borra por error.

export async function deleteCanceledOrder(container: MedusaContainer, orderId: string) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({ entity: 'order', fields: ['id', 'status', 'display_id'], filters: { id: orderId } })
  const order = data[0] as unknown as { id: string; status: string; display_id: number } | undefined
  if (!order) throw new MedusaError(MedusaError.Types.NOT_FOUND, 'El pedido no existe o ya se eliminó')
  if (order.status !== 'canceled') {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, 'Solo se pueden eliminar pedidos cancelados. Cancelalo primero.')
  }
  if (await aroniumBlocksDelete(container, orderId)) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      'Falta anular este pedido en Aronium (Panel → Aronium). Cuando se anule, lo vas a poder eliminar.'
    )
  }
  await container.resolve(Modules.ORDER).softDeleteOrders([orderId])
  return { id: order.id, display_id: order.display_id }
}
