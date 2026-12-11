export async function sequenceRowsLaden(primaryQuery, fallbackQuery) {
  try {
    const result = await primaryQuery();
    return result.rows;
  } catch {
    const fallbackResult = await fallbackQuery();
    return fallbackResult.rows;
  }
}

export async function sequenceValuesPruefen(sequences, querySequence) {
  const drifts = [];
  const errors = [];
  let checked = 0;

  for (const { seqname } of sequences) {
    try {
      const result = await querySequence(seqname);
      const lastValue = result.rows?.[0]?.last_value;
      checked++;
      if (lastValue <= 0) {
        drifts.push({ seqname, lastValue });
      }
    } catch (error) {
      errors.push({
        seqname,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { checked, drifts, errors };
}
