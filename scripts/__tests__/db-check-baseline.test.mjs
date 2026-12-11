import { describe, expect, it } from "vitest";

import { migrationsBaselineKlassifizieren } from "../lib/db-check-baseline.mjs";

const baseline = {
  knownTrackingOrphans: [
    { filename: "071_legacy.sql", dbSha256: "old-hash" },
  ],
  knownShaDrifts: [
    { filename: "008_crm.sql", dbSha256: "db-hash", repoSha256: "repo-hash" },
  ],
};

describe("DB-Check Migration-Baseline", () => {
  it("stuft nur exakt passende historische Abweichungen als bekannt ein", () => {
    const result = migrationsBaselineKlassifizieren({
      orphans: [{ filename: "071_legacy.sql", dbSha256: "old-hash" }],
      drifts: [{ filename: "008_crm.sql", dbSha256: "db-hash", repoSha256: "repo-hash" }],
      baseline,
    });

    expect(result.knownOrphans).toHaveLength(1);
    expect(result.unexpectedOrphans).toEqual([]);
    expect(result.knownDrifts).toHaveLength(1);
    expect(result.unexpectedDrifts).toEqual([]);
  });

  it("meldet geaenderte DB- oder Repo-Hashes trotz gleichem Dateinamen als unerwartet", () => {
    const result = migrationsBaselineKlassifizieren({
      orphans: [{ filename: "071_legacy.sql", dbSha256: "new-db-hash" }],
      drifts: [{ filename: "008_crm.sql", dbSha256: "db-hash", repoSha256: "new-repo-hash" }],
      baseline,
    });

    expect(result.knownOrphans).toEqual([]);
    expect(result.unexpectedOrphans).toHaveLength(1);
    expect(result.knownDrifts).toEqual([]);
    expect(result.unexpectedDrifts).toHaveLength(1);
  });

  it("meldet nicht baselinierte Dateinamen als unerwartet", () => {
    const result = migrationsBaselineKlassifizieren({
      orphans: [{ filename: "999_unknown.sql", dbSha256: "x" }],
      drifts: [{ filename: "999_unknown.sql", dbSha256: "x", repoSha256: "y" }],
      baseline,
    });

    expect(result.unexpectedOrphans).toHaveLength(1);
    expect(result.unexpectedDrifts).toHaveLength(1);
  });
});
