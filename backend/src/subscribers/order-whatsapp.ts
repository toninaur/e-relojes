import type { SubscriberArgs, SubscriberConfig } from '@medusajs/framework'
import { ContainerRegistrationKeys } from '@medusajs/framework/utils'
import { sendOrderWhatsApp } from '../lib/order-whatsapp'

// Cada pedido web nuevo → WhatsApp al local por CallMeBot (lib/order-whatsapp.ts).
// Si falla, el pedido sigue igual: el error queda en el registro del servidor.
export default async function orderWhatsApp({ event, container }: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  try {
    const skipped = await sendOrderWhatsApp(container, event.data.id)
    if (skipped) logger.info(`[pedido-whatsapp] ${event.data.id}: no se mandó, ${skipped}`)
    else logger.info(`[pedido-whatsapp] ${event.data.id}: aviso enviado`)
  } catch (error) {
    logger.warn(`[pedido-whatsapp] ${event.data.id}: ${error instanceof Error ? error.message : error}`)
  }
}

export const config: SubscriberConfig = {
  event: 'order.placed',
}
