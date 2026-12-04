import { redirect } from 'next/navigation'
import { brand } from '@/lib/brand'

// /resena: link corto para pedir reseñas en Google (por WhatsApp después de
// cada venta, o en un QR en el local). Lleva al formulario de reseña del
// perfil de Google (brand.reviews.writeUrl, el link "Pedir reseñas" del
// perfil de empresa) o, mientras no esté, a la ficha de Maps. Así el link que
// se comparte no cambia aunque cambie el destino.

export function GET() {
  redirect(brand.reviews.writeUrl || brand.reviews.url)
}
