export const MAX_CONTACT_PHOTOS = 3;
export const MAX_CONTACT_PHOTO_BYTES = 10 * 1024 * 1024;
export const CONTACT_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_STORED_PHOTO_BYTES = 2 * 1024 * 1024;

export function contactPhotoError(files: Pick<File, "type" | "size">[]): string | null {
  if (files.length > MAX_CONTACT_PHOTOS) return "Можно добавить не больше 3 фото.";
  if (files.some(file => !CONTACT_PHOTO_TYPES.includes(file.type))) return "Выберите фото JPEG, PNG или WebP.";
  if (files.some(file => file.size === 0 || file.size > MAX_CONTACT_PHOTO_BYTES)) return "Каждое фото должно быть не больше 10 МБ и не пустым.";
  return null;
}
