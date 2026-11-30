import type { AuthenticatedMedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { buildContimarketPayload } from '../../../../lib/contimarket-sync'

// GET /admin/contimarket/payload?codes=A,B: el JSON tal cual se manda a
// ContiMarket (POST /ImportProduct). Sin códigos, el de los rechazados.
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const raw = req.query.codes
  const codes = (Array.isArray(raw) ? raw.join(',') : String(raw ?? '')).split(',')
  res.json(await buildContimarketPayload(req.scope, codes))
}
