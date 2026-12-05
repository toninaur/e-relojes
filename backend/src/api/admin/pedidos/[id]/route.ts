import type { AuthenticatedMedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { deleteCanceledOrder } from '../../../../lib/order-delete'

// DELETE /admin/pedidos/:id: elimina (borrado suave) un pedido cancelado.
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const order = await deleteCanceledOrder(req.scope, req.params.id)
  res.json({ ...order, deleted: true })
}
