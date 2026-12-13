import { PGlite } from "@electric-sql/pglite";
import { createClient } from "@supabase/supabase-js";
import { readFile, readdir, mkdir } from "node:fs/promises";
import path from "node:path";
import type { DashboardData, Filters } from "./types";

export async function migrateLocal(db: PGlite) {
  await db.exec(`do $$ begin
    if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
    if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  end $$; create table if not exists public.local_migrations(name text primary key);`);
  const directory = path.join(process.cwd(), "supabase/migrations");
  for (const file of (await readdir(directory))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const applied = await db.query(
      "select name from public.local_migrations where name=$1",
      [file],
    );
    if (applied.rows.length) continue;
    await db.transaction(async (tx) => {
      await tx.exec(await readFile(path.join(directory, file), "utf8"));
      await tx.query("insert into public.local_migrations values($1)", [file]);
    });
  }
}

type LocalState = {
  promise?: Promise<PGlite>;
  timer?: NodeJS.Timeout;
  refreshing?: Promise<unknown>;
};
const state = globalThis as typeof globalThis & { hotelDb?: LocalState };
const local = (state.hotelDb ??= {});
export async function localDatabase() {
  if (process.env.VERCEL)
    throw new Error("Supabase configuration is required on Vercel");
  local.promise ??= (async () => {
    const directory = path.join(process.cwd(), ".tmp/hotel-db");
    await mkdir(directory, { recursive: true });
    const db = new PGlite(directory);
    await migrateLocal(db);
    await refreshLocal(db);
    local.timer ??= setInterval(() => {
      void refreshLocal(db).catch(() =>
        console.error("Local synthetic refresh failed"),
      );
    }, 60_000);
    local.timer.unref();
    return db;
  })().catch((error) => {
    local.promise = undefined;
    throw error;
  });
  return local.promise;
}
async function refreshLocal(db: PGlite) {
  local.refreshing ??= db.query("select private.refresh_demo()").finally(() => {
    local.refreshing = undefined;
  });
  await local.refreshing;
}

export async function getDashboard(filters: Filters): Promise<DashboardData> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let data: DashboardData;
  const source = url && key ? "supabase" : "local";
  if (source === "supabase") {
    const client = createClient(url!, key!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const response = await client.rpc("get_dashboard", {
      p_from: filters.from,
      p_to: filters.to,
      p_branches: filters.branches,
      p_scenario: filters.scenario,
    });
    if (response.error) {
      console.error("Supabase dashboard query failed", {
        code: response.error.code,
      });
      throw new Error("Database query failed");
    }
    data = response.data as DashboardData;
  } else {
    const db = await localDatabase();
    const result = await db.query<{ data: DashboardData }>(
      "select public.get_dashboard($1::date,$2::date,$3::text[],$4) data",
      [filters.from, filters.to, filters.branches, filters.scenario],
    );
    data = result.rows[0].data;
  }
  data.meta = {
    ...data.meta,
    source,
    scheduled: false,
    stale: Date.now() - new Date(data.meta.asOf).getTime() > 90 * 60_000,
  };
  return data;
}
