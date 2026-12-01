import { Migration } from "@medusajs/framework/mikro-orm/migrations";

// Reintentos con espera para los productos que ContiMarket rechazó (antes se
// reenviaban en cada pasada de 5 minutos).
export class Migration20261130120000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "contimarket_product" add column if not exists "attempts" integer not null default 0, add column if not exists "retry_at" timestamptz null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "contimarket_product" drop column if exists "attempts", drop column if exists "retry_at";`);
  }

}
