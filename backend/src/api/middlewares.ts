import { configureStoreSearch, defineMiddlewares } from '@medusajs/framework/http'
import { aroniumAgentAuth } from '../lib/aronium-agent-auth'
import { rateLimit } from '../lib/rate-limit'

// Login del panel y recuperación de contraseña: 10 intentos cada 15 minutos
// por IP (alcanza de sobra para equivocarse; frena a quien prueba contraseñas).
const loginLimit = rateLimit({ name: 'login', max: 10, windowMs: 15 * 60 * 1000 })
// Confirmar pedidos desde una misma IP: 20 por hora (evita llenar el panel y
// Aronium de pedidos falsos).
const orderLimit = rateLimit({ name: 'pedidos', max: 20, windowMs: 60 * 60 * 1000 })

// The product index declares filterable `status` and `sales_channel_ids`, so
// the route narrows it to published products in the key's sales channels.
export default defineMiddlewares({
  routes: [
    { method: ['POST'], matcher: '/auth/user/*', middlewares: [loginLimit] },
    { method: ['POST'], matcher: '/store/carts/:id/complete', middlewares: [orderLimit] },
    {
      method: ['POST'],
      matcher: '/store/search',
      middlewares: [
        configureStoreSearch({
          allowed_indexes: {
            product: true,
          },
        }),
      ],
    },
    {
      // Agentes viejos (clave secreta de administrador): el catálogo entero y
      // fotos (base64).
      method: ['POST'],
      matcher: '/admin/aronium/*',
      bodyParser: { sizeLimit: '25mb' },
    },
    {
      // Agente del local con su clave propia (lib/aronium-agent-auth.ts).
      matcher: '/aronium-agent/*',
      bodyParser: { sizeLimit: '25mb' },
      middlewares: [aroniumAgentAuth],
    },
  ],
})
