import { describe, expect, it } from "vitest";

import { migrationTrackingVergleichen } from "../lib/db-check-migrations.mjs";

describe("DB-Check Migration-Tracking", () => {
  it("behandelt die vorhandene Bootstrap-Migration nicht als DB-Orphan", () => {
    const result = migrationTrackingVergleichen(
      ["000_schema_migrations.sql", "001_init.sql"],
      ["000_schema_migrations.sql", "001_init.sql"],
    );

    expect(result.inDbNotFile).toEqual([]);
    expect(result.inFileNotDb).toEqual([]);
    expect(result.trackbareFiles).toEqual(["001_init.sql"]);
  });

  it("meldet wirklich geloeschte SQL-Dateien als DB-Orphan", () => {
    const result = migrationTrackingVergleichen(
      ["000_schema_migrations.sql", "001_init.sql"],
      ["000_schema_migrations.sql", "001_init.sql", "071_legacy.sql"],
    );

    expect(result.inDbNotFile).toEqual(["071_legacy.sql"]);
  });

  it("meldet noch nicht angewendete trackbare Migrationen", () => {
    const result = migrationTrackingVergleichen(
      ["000_schema_migrations.sql", "001_init.sql", "002_orders.sql"],
      ["000_schema_migrations.sql", "001_init.sql"],
    );

    expect(result.inFileNotDb).toEqual(["002_orders.sql"]);
  });
});
