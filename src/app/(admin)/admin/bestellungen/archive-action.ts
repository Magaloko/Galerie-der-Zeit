'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireAdminSession } from '@/lib/auth/config';
import { setOrderAdminArchived } from '@/lib/db/order-admin-archive';

export async function orderArchiveAction(input: {id:string;archived:boolean}) {
  const session = await requireAdminSession();
  if (!session?.user?.id) return {ok:false,error:'Нет доступа. Войдите как администратор.'};
  const parsed = z.strictObject({id:z.string().uuid(),archived:z.boolean()}).safeParse(input);
  if (!parsed.success) return {ok:false,error:'Некорректный заказ.'};
  try {
    await setOrderAdminArchived(session.user.id,parsed.data.id,parsed.data.archived);
    for (const path of ['/admin','/admin/bestellungen','/app/bestellungen',`/admin/bestellungen/${parsed.data.id}`,`/app/bestellungen/${parsed.data.id}`]) revalidatePath(path);
    return {ok:true};
  } catch(error) {
    const code=error instanceof Error?error.message:'';
    return {ok:false,error:code==='archive-forbidden'?'Нет доступа. Обновите страницу.':code==='archive-missing'?'Заказ не найден.':'Не удалось изменить архив. Попробуйте ещё раз.'};
  }
}
