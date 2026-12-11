const BOOTSTRAP_MIGRATION = "000_schema_migrations.sql";

export function migrationTrackingVergleichen(allFiles, dbFilenames) {
  const repoNames = new Set(allFiles);
  const dbNames = new Set(dbFilenames);
  const trackbareFiles = allFiles.filter(file => file !== BOOTSTRAP_MIGRATION);

  return {
    trackbareFiles,
    inDbNotFile: [...dbNames].filter(name => !repoNames.has(name)),
    inFileNotDb: trackbareFiles.filter(name => !dbNames.has(name)),
  };
}