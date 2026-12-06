import { pendingUploads, photosBackupConfigFromEnv } from '../photos-backup'

describe('backup de fotos', () => {
  it('sin las cuatro variables no hace nada', () => {
    expect(photosBackupConfigFromEnv({ PHOTOS_BACKUP_BUCKET: 'b' })).toBeNull()
    expect(
      photosBackupConfigFromEnv({
        PHOTOS_BACKUP_ENDPOINT: 'https://s3.test',
        PHOTOS_BACKUP_BUCKET: 'b',
        PHOTOS_BACKUP_ACCESS_KEY_ID: 'k',
        PHOTOS_BACKUP_SECRET_ACCESS_KEY: 's',
        RAILWAY_VOLUME_MOUNT_PATH: '/app/static',
      })
    ).toEqual({ endpoint: 'https://s3.test', bucket: 'b', accessKeyId: 'k', secretAccessKey: 's', dir: '/app/static' })
  })

  it('sube solo lo que falta o cambió de tamaño', () => {
    const local = new Map([
      ['a.jpg', 10],
      ['b.jpg', 20],
      ['sub/c.webp', 30],
    ])
    const remote = new Map([
      ['a.jpg', 10],
      ['b.jpg', 19],
      ['viejo.jpg', 5],
    ])
    expect(pendingUploads(local, remote)).toEqual(['b.jpg', 'sub/c.webp'])
  })
})
