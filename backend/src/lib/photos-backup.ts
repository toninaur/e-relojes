import { ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { createReadStream } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'

// Copia de las fotos de productos (el volumen del backend) al bucket de
// backups de Railway, el mismo donde "Backup CRON" deja la base de datos.
// Las fotos no se modifican (cada subida tiene nombre nuevo), así que solo se
// suben las que faltan o cambiaron de tamaño. Nunca borra nada del bucket.
//
// Variables de Railway (servicio backend), referencias al bucket:
//   PHOTOS_BACKUP_ENDPOINT=${{Bucket.ENDPOINT}}
//   PHOTOS_BACKUP_BUCKET=${{Bucket.BUCKET}}
//   PHOTOS_BACKUP_ACCESS_KEY_ID=${{Bucket.ACCESS_KEY_ID}}
//   PHOTOS_BACKUP_SECRET_ACCESS_KEY=${{Bucket.SECRET_ACCESS_KEY}}
// Sin ellas no hace nada.

export const PHOTOS_PREFIX = 'fotos/'

export interface PhotosBackupConfig {
  endpoint: string
  bucket: string
  accessKeyId: string
  secretAccessKey: string
  dir: string
}

export function photosBackupConfigFromEnv(env: NodeJS.ProcessEnv = process.env): PhotosBackupConfig | null {
  const endpoint = (env.PHOTOS_BACKUP_ENDPOINT ?? '').trim()
  const bucket = (env.PHOTOS_BACKUP_BUCKET ?? '').trim()
  const accessKeyId = (env.PHOTOS_BACKUP_ACCESS_KEY_ID ?? '').trim()
  const secretAccessKey = (env.PHOTOS_BACKUP_SECRET_ACCESS_KEY ?? '').trim()
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) return null
  // En Railway el volumen está montado en .medusa/server/static (cwd = .medusa/server).
  const dir = (env.RAILWAY_VOLUME_MOUNT_PATH ?? '').trim() || path.resolve('static')
  return { endpoint, bucket, accessKeyId, secretAccessKey, dir }
}

async function listLocal(dir: string, base = dir): Promise<Map<string, number>> {
  const files = new Map<string, number>()
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'lost+found') continue
      for (const [k, v] of await listLocal(full, base)) files.set(k, v)
    } else if (entry.isFile()) {
      files.set(path.relative(base, full).split(path.sep).join('/'), (await stat(full)).size)
    }
  }
  return files
}

async function listRemote(client: S3Client, bucket: string): Promise<Map<string, number>> {
  const files = new Map<string, number>()
  let token: string | undefined
  do {
    const page = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: PHOTOS_PREFIX, ContinuationToken: token }))
    for (const o of page.Contents ?? []) if (o.Key) files.set(o.Key.slice(PHOTOS_PREFIX.length), o.Size ?? -1)
    token = page.IsTruncated ? page.NextContinuationToken : undefined
  } while (token)
  return files
}

/** Qué archivos locales hay que subir (faltan en el bucket o cambió el tamaño). */
export function pendingUploads(local: Map<string, number>, remote: Map<string, number>): string[] {
  return [...local].filter(([k, size]) => remote.get(k) !== size).map(([k]) => k)
}

export async function backupPhotos(config: PhotosBackupConfig) {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: 'auto',
    forcePathStyle: false,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  })
  const [local, remote] = await Promise.all([listLocal(config.dir), listRemote(client, config.bucket)])
  const pending = pendingUploads(local, remote)
  let uploaded = 0
  const failed: string[] = []
  const put = (key: string) =>
    client.send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: PHOTOS_PREFIX + key,
        Body: createReadStream(path.join(config.dir, key)),
        ContentLength: local.get(key),
      })
    )
  for (const key of pending) {
    try {
      // El bucket corta si se le pide muy rápido ("reduce your request rate"):
      // un reintento con espera; lo que igual falle se sube la noche siguiente.
      await put(key).catch(async () => {
        await new Promise((r) => setTimeout(r, 3000))
        return put(key)
      })
      uploaded++
    } catch (error) {
      failed.push(`${key}: ${error instanceof Error ? error.message : error}`)
    }
  }
  return { total: local.size, uploaded, failed }
}
