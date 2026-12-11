function gleich(a, b) {
  return String(a ?? "").trim() === String(b ?? "").trim();
}

export function migrationsBaselineKlassifizieren({ orphans, drifts, baseline }) {
  const knownOrphans = [];
  const unexpectedOrphans = [];
  const knownDrifts = [];
  const unexpectedDrifts = [];

  for (const orphan of orphans) {
    const match = baseline.knownTrackingOrphans?.find(entry =>
      entry.filename === orphan.filename && gleich(entry.dbSha256, orphan.dbSha256));
    (match ? knownOrphans : unexpectedOrphans).push(orphan);
  }

  for (const drift of drifts) {
    const match = baseline.knownShaDrifts?.find(entry =>
      entry.filename === drift.filename
      && gleich(entry.dbSha256, drift.dbSha256)
      && gleich(entry.repoSha256, drift.repoSha256));
    (match ? knownDrifts : unexpectedDrifts).push(drift);
  }

  return { knownOrphans, unexpectedOrphans, knownDrifts, unexpectedDrifts };
}
