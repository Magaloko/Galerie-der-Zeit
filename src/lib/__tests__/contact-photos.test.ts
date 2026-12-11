import { expect, it } from 'vitest';
import sharp from 'sharp';
import { normalizeContactPhotos, readLimitedBody } from '@/lib/contact/photos';

it('normalizes orientation and removes original metadata from genuine image bytes', async () => {
  const jpeg = await sharp({ create: { width: 12, height: 24, channels: 3, background: 'red' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const [photo] = await normalizeContactPhotos([new File([new Uint8Array(jpeg)], 'photo.jpg', { type: 'image/jpeg' })]);
  const metadata = await sharp(photo).metadata();
  expect(metadata).toMatchObject({ format: 'webp', width: 24, height: 12 });
  expect(metadata.exif).toBeUndefined();
});
it('rejects fake images, MIME mismatches, empty images, excessive counts and sizes', async () => {
  await expect(normalizeContactPhotos([new File(['not an image'], 'fake.jpg', { type: 'image/jpeg' })])).rejects.toThrow();
  const png = await sharp({ create: { width: 1, height: 1, channels: 3, background: 'red' } }).png().toBuffer();
  await expect(normalizeContactPhotos([new File([new Uint8Array(png)], 'fake.jpg', { type: 'image/jpeg' })])).rejects.toThrow();
  const empty = new File([], 'empty.jpg', { type: 'image/jpeg' });
  await expect(normalizeContactPhotos([empty])).rejects.toThrow();
  await expect(normalizeContactPhotos([empty, empty, empty, empty])).rejects.toThrow();
  const large = new File(['x'], 'large.jpg', { type: 'image/jpeg' });
  Object.defineProperty(large, 'size', { value: 11 * 1024 * 1024 });
  await expect(normalizeContactPhotos([large])).rejects.toThrow();
});
it('limits streamed request bytes even with a dishonest Content-Length', async () => {
  const body = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(30)); controller.enqueue(new Uint8Array(30)); controller.close(); } });
  const request = new Request('http://localhost', { method: 'POST', headers: { 'Content-Length': '1' }, body, duplex: 'half' } as RequestInit);
  await expect(readLimitedBody(request, 50)).rejects.toMatchObject({ status: 413 });
});
