import { expect, it } from 'vitest';
import config from '../../../next.config';

it('accepts a 20MB product photo plus multipart overhead through server actions', () => {
  expect(config.experimental?.serverActions).toMatchObject({ bodySizeLimit: '25mb' });
});
