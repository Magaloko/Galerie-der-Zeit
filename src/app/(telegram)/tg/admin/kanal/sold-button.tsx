'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { markChannelPostSoldAction } from './actions';

export function SoldButton({ id }: { id: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; error?: string } | null>(null);
  const router = useRouter();
  return <div className="space-y-2">
    <button className="tg-editor-chip min-h-11 px-4" disabled={pending || result?.ok} onClick={() => startTransition(async () => {
      try {
        const next = await markChannelPostSoldAction(id);
        setResult(next);
        if (next.ok) router.refresh();
      } catch { setResult({ ok: false, error: 'Связь прервана. Проверьте канал и повторите действие.' }); }
    })}>{pending ? 'Обновление…' : result?.ok ? 'Отмечено «Продано»' : 'Отметить «Продано» в канале'}</button>
    <p className="text-sm">Сохранит текст и фото, добавит «Продано» и уберёт кнопки.</p>
    {result && <p role={result.ok ? 'status' : 'alert'} className="text-sm">{result.ok ? 'Публикация обновлена.' : result.error}</p>}
  </div>;
}
