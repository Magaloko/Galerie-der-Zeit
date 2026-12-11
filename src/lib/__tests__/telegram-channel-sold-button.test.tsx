// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ action: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: m.refresh }) }));
vi.mock('@/app/(telegram)/tg/admin/kanal/actions', () => ({ markChannelPostSoldAction: m.action }));
import { SoldButton } from '@/app/(telegram)/tg/admin/kanal/sold-button';
afterEach(() => { cleanup(); vi.resetAllMocks(); });
it('shows pending feedback then success and prevents duplicate clicks', async () => {
  let finish!: (value: { ok: boolean }) => void;
  m.action.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<SoldButton id="post" />);
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('button')).toBeDisabled(); expect(screen.getByText('Обновление…')).toBeInTheDocument();
  await act(async () => finish({ ok: true }));
  expect(screen.getByRole('status')).toHaveTextContent('Публикация обновлена.');
  expect(screen.getByRole('button')).toBeDisabled(); expect(m.refresh).toHaveBeenCalledOnce();
});
it('shows error and allows an explicit retry', async () => {
  m.action.mockResolvedValue({ ok: false, error: 'Проверьте канал' });
  render(<SoldButton id="post" />);
  await act(async () => fireEvent.click(screen.getByRole('button')));
  expect(screen.getByRole('alert')).toHaveTextContent('Проверьте канал');
  expect(screen.getByRole('button')).toBeEnabled(); expect(m.refresh).not.toHaveBeenCalled();
});
