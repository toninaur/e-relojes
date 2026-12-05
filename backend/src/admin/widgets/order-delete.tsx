import { defineWidgetConfig } from '@medusajs/admin-sdk'
import type { AdminOrder, DetailWidgetProps } from '@medusajs/framework/types'
import { Button, Container, Heading, Text, toast, usePrompt } from '@medusajs/ui'
import { useState } from 'react'
import { api } from '../lib/api'

// Panel → Pedidos → un pedido cancelado: botón para eliminarlo de la lista
// (borrado suave, ver lib/order-delete.ts). En los demás pedidos no aparece.

const OrderDelete = ({ data: order }: DetailWidgetProps<AdminOrder>) => {
  const prompt = usePrompt()
  const [busy, setBusy] = useState(false)

  if (order.status !== 'canceled') return null

  const remove = async () => {
    const ok = await prompt({
      title: `Eliminar el pedido #${order.display_id}`,
      description: 'El pedido deja de aparecer en la lista de pedidos y en las estadísticas. Solo se pueden eliminar pedidos cancelados.',
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
    })
    if (!ok) return
    setBusy(true)
    try {
      await api(`/admin/pedidos/${order.id}`, { method: 'DELETE' })
      toast.success(`Pedido #${order.display_id} eliminado`)
      window.location.assign('/app/orders')
    } catch (e) {
      toast.error((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">Eliminar pedido</Heading>
      </div>
      <div className="flex flex-col gap-y-3 px-6 py-4">
        <Text size="small" className="text-ui-fg-subtle">
          Este pedido está cancelado. Si no lo necesitás más, podés sacarlo de la lista.
        </Text>
        <div>
          <Button variant="danger" size="small" onClick={remove} isLoading={busy}>
            Eliminar pedido
          </Button>
        </div>
      </div>
    </Container>
  )
}

export const config = defineWidgetConfig({
  zone: 'order.details.side.after',
})

export default OrderDelete
