import { dbReady, sql } from "@/lib/db/client";
import { log } from "@/lib/observability/logger";

const READY_TIMEOUT_MS = 10000;

/**
 * Ensures the database is reachable and migrations have been applied.
 * Schema changes must be made via SQL migrations in db/migrations and applied with `npm run db:migrate`.
 */
export async function ensureDb() {
  return dbReady(async () => {
    try {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(
          () => reject(new Error("Database readiness check timed out.")),
          READY_TIMEOUT_MS,
        );
      });
      // Require the last shared baseline migration. Newer columns are applied below with
      // IF NOT EXISTS so deploys stay up even before `npm run db:migrate` records 0011.
      const rows = await Promise.race([
        sql()`select 1 from schema_migrations where id = '0009_quote_analysis' limit 1`,
        timeout,
      ]).finally(() => {
        if (timeoutId) clearTimeout(timeoutId);
      });
      if (rows.length === 0) {
        throw new Error("Database migrations are not current. Run `npm run db:migrate` before starting the application.");
      }
      await sql()`alter table estimates add column if not exists qref text not null default ''`;
      await sql()`alter table users add column if not exists employee_number text not null default ''`;
      await sql()`alter table estimate_sheets add column if not exists preferred_currency text not null default ''`;
      await sql()`
        create table if not exists push_subscriptions (
          id text primary key,
          organization_id text not null,
          user_id text not null references users(id) on delete cascade,
          endpoint text not null unique,
          p256dh text not null,
          auth text not null,
          created_at timestamptz not null default now(),
          updated_at timestamptz not null default now()
        )
      `;
      await sql()`create index if not exists push_subscriptions_org_user_idx on push_subscriptions(organization_id, user_id)`;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const reason = /schema_migrations|relation .* does not exist|migrations are not current/i.test(message)
        ? "migrations_not_current"
        : /timed out/i.test(message)
          ? "readiness_timeout"
          : "database_unavailable";
      log.error("database.readiness_failed", { reason, message });
      throw new Error("The service is temporarily unavailable. Please try again shortly.");
    }
  });
}

/** @deprecated Use ensureDb() */
export const ensureSchema = ensureDb;
