import { defineRouteConfig } from '@medusajs/admin-sdk'
import { ArrowUturnLeft, Tag, Trash } from '@medusajs/icons'
import { Badge, Button, Container, Heading, IconButton, Switch, Table, Text, Tooltip, toast } from '@medusajs/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, uploadImage, type Content } from '../../lib/api'
import { processLogo } from '../../lib/logo'

// Panel → Marcas: el menú "Marcas" y la página /marcas de la tienda.
// - Publicar o despublicar toda la sección.
// - Mostrar u ocultar cada marca (las que no tienen productos publicados no
//   aparecen nunca, aunque estén marcadas).
// - El logo de cada marca: los de fábrica vienen con la tienda; se pueden
//   reemplazar, quitar (se muestra el nombre) o subir uno nuevo.
// Se guarda en el módulo site-content (backend/src/lib/site-content.ts, clave
// "marcas").

type Logo = { url: string; width: number; height: number }
type Brands = { enabled: boolean; hidden: string[]; logos: Record<string, Logo | null> }
type Collection = { id: string; title: string; handle: string }

async function publishedCounts(): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  const limit = 200
  for (let offset = 0; ; offset += limit) {
    const { products, count } = await api<{ products: { collection_id: string | null }[]; count: number }>(
      `/admin/products?status[]=published&fields=id,collection_id&limit=${limit}&offset=${offset}`,
    )
    for (const p of products) if (p.collection_id) counts.set(p.collection_id, (counts.get(p.collection_id) ?? 0) + 1)
    if (offset + limit >= count) break
  }
  return counts
}

const MarcasPage = () => {
  const [data, setData] = useState<Brands | null>(null)
  const [builtin, setBuiltin] = useState<Record<string, Logo | null>>({})
  const [collections, setCollections] = useState<Collection[]>([])
  const [counts, setCounts] = useState<Map<string, number>>(new Map())
  const [storefront, setStorefront] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [{ content }, { collections }, countMap, info] = await Promise.all([
        api<{ content: Content<Brands> }>('/admin/content/marcas'),
        api<{ collections: Collection[] }>('/admin/collections?limit=500&fields=id,title,handle'),
        publishedCounts(),
        api<{ storefront_url: string | null; builtin_logos: Record<string, Logo> }>('/admin/marcas-info'),
      ])
      setData(content.data)
      setBuiltin(info.builtin_logos)
      setCollections([...collections].sort((a, b) => a.title.localeCompare(b.title, 'es', { sensitivity: 'base' })))
      setCounts(countMap)
      setStorefront(info.storefront_url)
      setDirty(false)
    } catch (e) {
      toast.error(`No se pudieron cargar las marcas: ${(e as Error).message}`)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const update = (fn: (d: Brands) => Brands) => {
    setData((d) => (d ? fn(d) : d))
    setDirty(true)
  }
  const setLogo = (handle: string, logo: Logo | null | undefined) =>
    update((d) => {
      const logos = { ...d.logos }
      if (logo === undefined) {
        // Volver al de fábrica (o a ninguno).
        if (builtin[handle]) logos[handle] = builtin[handle]
        else delete logos[handle]
      } else logos[handle] = logo
      return { ...d, logos }
    })

  const upload = async (handle: string, file: File) => {
    setUploading(handle)
    try {
      const processed = await processLogo(file)
      const url = await uploadImage(processed.file)
      setLogo(handle, { url, width: processed.width, height: processed.height })
      toast.success('Logo listo. Revisalo y tocá Guardar.')
    } catch (e) {
      toast.error(`No se pudo subir el logo: ${(e as Error).message}`)
    } finally {
      setUploading(null)
    }
  }

  const save = async () => {
    if (!data) return
    setSaving(true)
    try {
      await api('/admin/content/marcas', { method: 'POST', body: JSON.stringify(data) })
      setDirty(false)
      toast.success('Marcas guardadas. En unos minutos se ve en la tienda.')
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const logoSrc = (logo: Logo) => (logo.url.startsWith('/') ? (storefront ? `${storefront}${logo.url}` : null) : logo.url)

  const visibleCount = useMemo(
    () => collections.filter((c) => (counts.get(c.id) ?? 0) > 0 && !data?.hidden.includes(c.handle)).length,
    [collections, counts, data],
  )
  const missingLogos = useMemo(
    () => collections.filter((c) => (counts.get(c.id) ?? 0) > 0 && !data?.logos[c.handle]).map((c) => c.title),
    [collections, counts, data],
  )

  if (!data) {
    return (
      <Container className="px-6 py-4">
        <Text>Cargando…</Text>
      </Container>
    )
  }

  return (
    <div className="flex flex-col gap-y-3">
      <Container className="flex items-start justify-between gap-x-6 px-6 py-4">
        <div>
          <Heading>Marcas</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            El menú "Marcas" del encabezado de la tienda y la página de marcas. Cada marca lleva al catálogo con esa marca
            elegida. Las marcas sin productos publicados no aparecen.
          </Text>
        </div>
        <Button size="small" onClick={save} isLoading={saving} disabled={!dirty || uploading !== null}>
          Guardar
        </Button>
      </Container>

      <Container className="flex items-center justify-between gap-x-6 px-6 py-4">
        <div>
          <Text weight="plus">Mostrar la sección Marcas en la tienda</Text>
          <Text size="small" className="text-ui-fg-subtle">
            {data.enabled
              ? `Publicada: se ven ${visibleCount} marcas en el menú y en la página.`
              : 'Despublicada: no aparece el menú "Marcas" y la página de marcas no existe.'}
          </Text>
        </div>
        <Switch checked={data.enabled} onCheckedChange={(enabled) => update((d) => ({ ...d, enabled }))} />
      </Container>

      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h2">Marcas y logos</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Subí el logo en PNG (mejor con fondo transparente), JPG o SVG. Se guarda en sus colores: si no tiene
            transparencia, se le quita el fondo (el color de las esquinas). En el menú oscuro va sobre una placa blanca,
            como se ve en la vista previa. Si queda un recuadro de fondo, probá con un PNG transparente.
            {missingLogos.length > 0 && ` Sin logo (se muestra el nombre): ${missingLogos.join(', ')}.`}
          </Text>
        </div>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Logo</Table.HeaderCell>
              <Table.HeaderCell>Marca</Table.HeaderCell>
              <Table.HeaderCell>Productos publicados</Table.HeaderCell>
              <Table.HeaderCell>En la tienda</Table.HeaderCell>
              <Table.HeaderCell className="text-right">Logo</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {collections.map((c) => {
              const count = counts.get(c.id) ?? 0
              const logo = data.logos[c.handle] ?? null
              const src = logo ? logoSrc(logo) : null
              const shown = !data.hidden.includes(c.handle)
              const isBuiltin = !!logo && logo.url === builtin[c.handle]?.url
              const canRestore = !!builtin[c.handle] && !isBuiltin
              return (
                <Table.Row key={c.id} className={count === 0 ? 'opacity-60' : undefined}>
                  <Table.Cell>
                    <LogoPreview src={src} title={c.title} hasLogo={!!logo} />
                  </Table.Cell>
                  <Table.Cell>
                    <Text size="small" weight="plus">
                      {c.title}
                    </Text>
                    {logo && (
                      <Text size="xsmall" className="text-ui-fg-subtle">
                        {isBuiltin ? 'Logo de fábrica' : 'Logo subido'}
                      </Text>
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    {count > 0 ? (
                      <Text size="small">{count}</Text>
                    ) : (
                      <Badge size="2xsmall" color="grey">
                        Sin productos: no aparece
                      </Badge>
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    <Switch
                      checked={shown}
                      onCheckedChange={(on) =>
                        update((d) => ({
                          ...d,
                          hidden: on ? d.hidden.filter((h) => h !== c.handle) : [...d.hidden, c.handle],
                        }))
                      }
                    />
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex items-center justify-end gap-x-2">
                      <label className="cursor-pointer">
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          className="hidden"
                          disabled={uploading !== null}
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            e.target.value = ''
                            if (file) upload(c.handle, file)
                          }}
                        />
                        <span className="txt-compact-small-plus block whitespace-nowrap rounded-md border px-2 py-1 shadow-buttons-neutral">
                          {uploading === c.handle ? 'Procesando…' : logo ? 'Cambiar' : 'Subir logo'}
                        </span>
                      </label>
                      {canRestore && (
                        <Tooltip content="Volver al logo de fábrica">
                          <IconButton size="small" variant="transparent" onClick={() => setLogo(c.handle, undefined)}>
                            <ArrowUturnLeft />
                          </IconButton>
                        </Tooltip>
                      )}
                      {logo && (
                        <Tooltip content="Quitar el logo (se muestra el nombre)">
                          <IconButton size="small" variant="transparent" onClick={() => setLogo(c.handle, null)}>
                            <Trash />
                          </IconButton>
                        </Tooltip>
                      )}
                    </div>
                  </Table.Cell>
                </Table.Row>
              )
            })}
          </Table.Body>
        </Table>
      </Container>
    </div>
  )
}

/** El logo como se ve en la tienda: sobre fondo claro y, en el menú oscuro, sobre una placa blanca. */
const LogoPreview = ({ src, title, hasLogo }: { src: string | null; title: string; hasLogo: boolean }) => {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  if (!hasLogo || !src || failed) {
    return (
      <div className="flex h-10 w-[200px] items-center rounded-md border border-dashed px-3">
        <Text size="xsmall" className="truncate text-ui-fg-muted">
          {hasLogo ? 'Logo de fábrica (vista previa no disponible)' : `Sin logo: "${title}"`}
        </Text>
      </div>
    )
  }
  return (
    <div className="flex h-10 w-[200px] overflow-hidden rounded-md border">
      <div className="grid flex-1 place-items-center bg-[#f5f4f1] px-2">
        <img src={src} alt="" className="max-h-6 max-w-full" onError={() => setFailed(true)} />
      </div>
      <div className="grid flex-1 place-items-center bg-[#0d0d0d] px-2">
        <span className="grid place-items-center rounded bg-white px-1.5 py-0.5">
          <img src={src} alt="" className="max-h-5 max-w-full" />
        </span>
      </div>
    </div>
  )
}

export const config = defineRouteConfig({
  label: 'Marcas',
  icon: Tag,
})

export default MarcasPage
