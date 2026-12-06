import type { MedusaContainer } from '@medusajs/framework/types'
import { ContainerRegistrationKeys } from '@medusajs/framework/utils'
import { backupPhotos, photosBackupConfigFromEnv } from '../lib/photos-backup'

// Todas las noches copia las fotos nuevas al bucket de backups (lib/photos-backup.ts).
export default async function photosBackup(container: MedusaContainer) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const config = photosBackupConfigFromEnv()
  if (!config) return
  try {
    const { total, uploaded, failed } = await backupPhotos(config)
    const msg = `[backup-fotos] ${total} fotos en el volumen, ${uploaded} subidas al bucket`
    if (failed.length) logger.warn(`${msg}, ${failed.length} fallaron: ${failed.slice(0, 5).join(' | ')}`)
    else logger.info(msg)
  } catch (error) {
    logger.warn(`[backup-fotos] ${error instanceof Error ? error.message : error}`)
  }
}

export const config = {
  name: 'photos-backup',
  // 04:30 de Paraguay (UTC-3), después del backup de la base (04:00).
  schedule: '30 7 * * *',
}
