// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
const save = vi.hoisted(() => vi.fn());
vi.mock('@/app/(telegram)/tg/settings/actions', () => ({ updateNotificationSettings: save }));
import { NotificationSettingsForm } from '@/app/(telegram)/tg/settings/settings-form';
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('lets a customer retry a rejected preference save without a false success', async () => {
  save.mockResolvedValueOnce({ ok: false, error: 'Повторите попытку.' }).mockResolvedValueOnce({ ok: true });
  render(<NotificationSettingsForm initial={{ identityKey: 'customer:A:42', role: 'customer', alerts: true, digest: false }} />);
  expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(await screen.findByText('Повторите попытку.')).toBeInTheDocument();
  expect(screen.queryByText('Настройки сохранены.')).not.toBeInTheDocument();
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  // Error text may commit before React finishes the async transition.
  await waitFor(() => expect(screen.getByRole('button', { name: 'Сохранить' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(await screen.findByText('Настройки сохранены.')).toBeInTheDocument();
});
it('keeps admin alert and summary choices separate', () => {
  render(<NotificationSettingsForm initial={{ identityKey: 'admin:A:42', role: 'admin', alerts: false, digest: true }} />);
  expect(screen.getByRole('checkbox', { name: /Рабочие уведомления/ })).not.toBeChecked();
  expect(screen.getByRole('checkbox', { name: /Утренняя сводка/ })).toBeChecked();
});
it('resets preferences when Telegram authenticates a different account', () => {
  const view = render(<NotificationSettingsForm initial={{ identityKey: 'admin:A:42', role: 'admin', alerts: false, digest: true }} />);
  view.rerender(<NotificationSettingsForm initial={{ identityKey: 'admin:B:43', role: 'admin', alerts: true, digest: false }} />);
  expect(screen.getByRole('checkbox', { name: /Рабочие уведомления/ })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: /Утренняя сводка/ })).not.toBeChecked();
});
