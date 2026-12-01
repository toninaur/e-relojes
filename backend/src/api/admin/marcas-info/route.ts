import type { AuthenticatedMedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { BUILTIN_BRAND_LOGOS } from '../../../lib/brand-logos'

// GET /admin/marcas-info: lo que Panel → Marcas necesita además del contenido
// guardado: la dirección de la tienda (los logos de fábrica viven en
// <tienda>/brand/logos/) y cuáles son esos logos, para poder volver a ellos.
// La dirección: STOREFRONT_URL, o el primer origen de STORE_CORS.
export async function GET(_req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const raw = process.env.STOREFRONT_URL || (process.env.STORE_CORS ?? '').split(',')[0] || ''
  res.json({ storefront_url: raw.trim().replace(/\/+$/, '') || null, builtin_logos: BUILTIN_BRAND_LOGOS })
}
