import { expect, it } from 'vitest';
import { excelCsv } from '../utils/csv';
it('escapes quotes, preserves Cyrillic and prevents spreadsheet formula execution', () => {
  expect(excelCsv([['Ваза "Империя"', '=HYPERLINK("bad")', '  +cmd', 42, null]]))
    .toBe('\uFEFF"Ваза ""Империя""";"\'=HYPERLINK(""bad"")";"\'  +cmd";"42";""\r\n');
});
