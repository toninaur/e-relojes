# Deploy en Railway

Todo en **un solo proyecto de Railway**, con tres servicios:

| Servicio | Qué es | Dominio |
|---|---|---|
| `Postgres` | Base de datos | — |
| `backend` | Medusa: API + admin (`/app`) | `api-….up.railway.app` |
| `storefront` | La tienda (Next.js) | `….up.railway.app` o el dominio propio |

Redis no hace falta para la demo (Medusa usa módulos en memoria). Para la
tienda real con tráfico, se agrega un servicio Redis y la variable `REDIS_URL`
en el backend: `medusa-config.ts` lo usa solo si existe.

Costo aproximado: plan Hobby (USD 5/mes, incluye USD 5 de uso); una demo con
poco tráfico anda en USD 5–15/mes.

## 1. Proyecto y base de datos

1. Crear el proyecto en [railway.com](https://railway.com) (cuenta propia o del cliente).
2. **+ New → Database → PostgreSQL.**

## 2. Backend

1. **+ New → GitHub Repo** → este repo. Renombrar el servicio a `backend`.
2. **Settings:**
   - *Source → Root Directory:* vacío (la raíz del repo).
   - *Source → Branch:* `main`.
   - *Build → Custom Build Command:* `npm run build -w @erelojes/backend`
   - *Deploy → Custom Start Command:* `sh backend/scripts/start-production.sh`
   - *Deploy → Healthcheck Path:* `/health` (timeout 600 s: el primer arranque
     migra la base y sube las fotos).
   - *Networking → Generate Domain* (puerto 9000).
3. **Variables** (las `${{…}}` son referencias de Railway, se escriben tal cual):

   ```
   NODE_ENV=production
   PORT=9000
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   MEDUSA_BACKEND_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}
   ADMIN_CORS=https://${{RAILWAY_PUBLIC_DOMAIN}}
   AUTH_CORS=https://${{RAILWAY_PUBLIC_DOMAIN}}
   STORE_CORS=https://${{storefront.RAILWAY_PUBLIC_DOMAIN}}
   JWT_SECRET=<texto largo al azar>
   COOKIE_SECRET=<otro texto largo al azar>
   SEED_DEMO=1
   ```

   `SEED_DEMO=1` carga el catálogo de demo al arrancar (si ya está, no hace
   nada). Para la tienda real con el catálogo del cliente, se borra.

   **ContiMarket** (opcional; sin estas tres, el conector no manda nada):

   ```
   CONTIMARKET_URL=https://www.contimarket.com
   CONTIMARKET_USER=<email del panel de ContiMarket del local>
   CONTIMARKET_PASSWORD=<contraseña del panel de ContiMarket>
   ```

   Después se enciende en el panel → ContiMarket. Ver
   [docs/conector-contimarket.md](docs/conector-contimarket.md).

   **Aviso de pedidos por mail** (opcional; sin estas dos, no se manda nada):

   ```
   RESEND_API_KEY=<clave de resend.com, empieza con re_>
   ORDER_EMAIL_TO=<gmail del local; varios separados por coma>
   ORDER_EMAIL_FROM=<opcional: "E-Relojes <pedidos@dominio>">
   ```

   Sin dominio propio verificado en Resend, el remitente es
   `onboarding@resend.dev` y Resend **solo deja mandar al email con el que se
   creó la cuenta de Resend**: crear la cuenta con el mismo gmail que va en
   `ORDER_EMAIL_TO`. Cada pedido nuevo manda un mail con el cliente, los
   productos, el total y el link al pedido en el panel; responder el mail le
   escribe al cliente. Si falla, el pedido sigue igual y queda
   `[pedido-mail]` en los logs (`lib/order-email.ts`).

   **Aviso de pedidos por WhatsApp** (opcional; con [CallMeBot](https://www.callmebot.com/blog/free-api-whatsapp-messages/), gratis):

   ```
   CALLMEBOT_WHATSAPP=<número:clave; varios separados por coma>
   ```

   Cada celular que recibe avisos se activa una vez: agendar el número de
   CallMeBot que figura en su página, mandarle por WhatsApp
   `I allow callmebot to send me messages` y anotar la clave (apikey) que
   responde. El número va con código de país, sin `+` ni espacios
   (ej. `595981123456:1234567`). Cada pedido nuevo manda cliente, teléfono,
   productos, total y link al panel. Si falla, el pedido sigue igual y queda
   `[pedido-whatsapp]` en los logs (`lib/order-whatsapp.ts`).

   **Redis** (producción): servicio Redis en el proyecto y
   `REDIS_URL=${{Redis.REDIS_URL}}` en el backend.

   **Backup de las fotos** (job de cada noche, `lib/photos-backup.ts`), al
   bucket de backups:

   ```
   PHOTOS_BACKUP_ENDPOINT=${{Bucket.ENDPOINT}}
   PHOTOS_BACKUP_BUCKET=${{Bucket.BUCKET}}
   PHOTOS_BACKUP_ACCESS_KEY_ID=${{Bucket.ACCESS_KEY_ID}}
   PHOTOS_BACKUP_SECRET_ACCESS_KEY=${{Bucket.SECRET_ACCESS_KEY}}
   ```
4. **Volumen para las fotos:** clic derecho en el servicio → *Attach Volume* →
   mount path `/app/backend/.medusa/server/static`. Sin volumen, las fotos se
   pierden en cada deploy.
5. Deploy. Al arrancar migra la base, crea región Paraguay, envíos y la clave
   publicable, y carga la demo (`backend/scripts/start-production.sh`).
6. **Usuario del admin** (una vez): en la terminal, con la
   [CLI de Railway](https://docs.railway.com/guides/cli) vinculada al proyecto:

   ```bash
   railway ssh --service backend
   cd backend/.medusa/server && npx medusa user -e <email> -p <contraseña>
   ```

7. Entrar a `https://<dominio-backend>/app` → *Settings → Publishable API Keys*
   → copiar la clave **Storefront**.

## 3. Storefront

1. **+ New → GitHub Repo** → el mismo repo. Renombrar a `storefront`.
2. **Settings:** Root Directory vacío, rama `main`, Build Command
   `npm run build -w @erelojes/storefront`, Start Command
   `npm run start -w @erelojes/storefront`, Healthcheck Path `/`,
   *Generate Domain* (puerto 8080).
3. **Variables:**

   ```
   PORT=8080
   NEXT_PUBLIC_MEDUSA_BACKEND_URL=https://${{backend.RAILWAY_PUBLIC_DOMAIN}}
   NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=<la clave del paso 2.7>
   NEXT_PUBLIC_SITE_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}
   NEXT_PUBLIC_DEMO_MODE=1
   ```

   Las `NEXT_PUBLIC_*` se graban en el build: si se cambian, hay que volver a
   hacer deploy. El backend tiene que estar andando antes (el build lee los
   productos del inicio).
4. Deploy y abrir el dominio.

## Backups

Los backups automáticos de Railway son solo del plan Pro, así que se usa la
plantilla oficial **Postgres Backup** (`railway deploy -t I4zGrH`): un bucket
(`Bucket`) y un cron (`Backup CRON`, `0 7 * * *` = 04:00 de Paraguay) que hace
`pg_dump` comprimido con `BACKUP_DATABASE_URL=${{Postgres.DATABASE_URL}}` y
`PG_VERSION=18`. Las fotos del volumen se copian al mismo bucket en `fotos/`
(job `photos-backup`, 04:30). Nada se borra solo del bucket.

- Correr un backup ya: `railway cron run --service "Backup CRON" --yes`.
- Restaurar: bajar el `.dump.gz` del bucket (Railway → Bucket → archivos),
  `gunzip` y `pg_restore --clean --no-owner -d <DATABASE_URL> archivo.dump`.

## Pasar a producción (cuando el cliente confirme)

- Storefront: borrar `NEXT_PUBLIC_DEMO_MODE`; dominio propio (*Networking →
  Custom Domain*) y actualizar `NEXT_PUBLIC_SITE_URL` y `STORE_CORS`.
- Backend: borrar `SEED_DEMO`, borrar los productos de demo desde el admin (o
  `medusa exec ./src/scripts/seed-demo-catalog.js reset` y borrar a mano) y
  cargar el catálogo real; agregar Redis (`REDIS_URL`).
- Datos reales de transferencia en `storefront/lib/brand.ts`.
- Pasarela de pago online, la que elija el cliente.
- Railway permite transferir el proyecto a la cuenta del cliente
  (*Project Settings → Transfer*).
