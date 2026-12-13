import { PGlite } from "@electric-sql/pglite";
import { migrateLocal } from "../src/lib/database";
const db = new PGlite();
await migrateLocal(db);
console.time("generation");
console.log(
  (await db.query("select private.refresh_demo('2026-12-13T09:00:00Z') result"))
    .rows,
);
console.timeEnd("generation");
const result = await db.query<{ data: Record<string, unknown> }>(
  "select public.get_dashboard('2026-11-13','2026-12-12',array['myeongdong','hongdae','ddp','bukchon'],'normal') data",
);
console.log(
  "summary",
  result.rows[0].data.current,
  "quality",
  result.rows[0].data.quality,
);
await db.close();
