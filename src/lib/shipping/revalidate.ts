import { revalidatePath } from 'next/cache';

export function revalidateShippingViews(orderId: string) {
  for (const base of ['/admin/bestellungen', '/app/bestellungen', '/tg/admin/orders', '/tg/orders', '/kunde/bestellungen']) {
    revalidatePath(base);
    if (base !== '/tg/admin/orders') revalidatePath(`${base}/${orderId}`);
  }
  revalidatePath('/admin/commerce/operations');
  revalidatePath('/app/commerce/operations');
}
