import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ query: vi.fn(), getFile: vi.fn(), download: vi.fn(), upload: vi.fn() }));
vi.mock('@/lib/db', () => ({ query: mocks.query, withTransaction: vi.fn() }));
vi.mock('@/lib/telegram/client', () => ({ getFile: mocks.getFile, downloadTelegramFile: mocks.download }));
vi.mock('@/lib/storage/upload', () => ({ bildVerarbeiten: mocks.upload }));
import { ChannelReviewSchema, prepareChannelMedia } from '@/lib/telegram/channel-import-review';
const message = { message_id: 1, caption: null, file_id: 'file-one', file_unique_id: 'unique-one' };
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Network forbidden'); }));
  Object.values(mocks).forEach(mock => mock.mockReset());
  mocks.query.mockResolvedValue({ rows: [{ access_token: 'local-test-only' }] });
  mocks.getFile.mockResolvedValue({ file_path: 'photos/test.jpg', file_size: 3 });
  mocks.download.mockResolvedValue(Buffer.from('jpg'));
  mocks.upload.mockResolvedValue({ url: 'https://example.test/photo.webp', sha256: 'testhash' });
});
afterEach(() => { expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });
it('uses the exact active webhook account and existing media pipeline without Telegram writes', async () => {
  expect(await prepareChannelMedia([message], 7)).toEqual([{ url: 'https://example.test/photo.webp', sha256: 'testhash' }]);
  expect(mocks.query.mock.calls[0][1]).toEqual([7]);
  expect(mocks.getFile).toHaveBeenCalledWith('local-test-only', 'file-one');
  expect(mocks.upload.mock.calls[0][0]).toBeInstanceOf(File);
});
it('refuses missing, unsupported, too large or unavailable photos instead of partial products', async () => {
  await expect(prepareChannelMedia([{ ...message, file_id: null }], 7)).rejects.toThrow('photos-required');
  expect(mocks.query).not.toHaveBeenCalled();
  mocks.getFile.mockResolvedValue({ file_path: 'photos/test.jpg', file_size: 11 * 1024 * 1024 });
  await expect(prepareChannelMedia([message], 7)).rejects.toThrow('photo-size');
  expect(mocks.download).not.toHaveBeenCalled();
  mocks.query.mockResolvedValue({ rows: [] });
  await expect(prepareChannelMedia([message], 7)).rejects.toThrow('account-unavailable');
});
it('requires all facts and explicit review without any default currency, condition or stock', () => {
  const review = { name: 'Ваза', description: '', price: '250.00', currency: 'EUR', condition: 'gut', stock: '1', confirmed: true };
  expect(ChannelReviewSchema.parse(review)).toEqual(review);
  for (const key of ['price','currency','condition','stock','confirmed']) {
    expect(ChannelReviewSchema.safeParse({ ...review, [key]: undefined }).success).toBe(false);
  }
  for (const price of ['1.000', '1,000', '0', '-1', '1e3', '']) expect(ChannelReviewSchema.safeParse({ ...review, price }).success).toBe(false);
});
