// @vitest-environment jsdom
import React, { useRef, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { DiscoveryInquiry } from '@/app/(telegram)/tg/discovery-inquiry';
const product = { id: '11111111-1111-4111-8111-111111111111', slug: 'watch', name: 'Часы Cartier', category: 'Часы', price: 750000, currency: 'KZT' as const, photo: '/uploads/watch.jpg', condition: 'gut', era: null, location: 'unknown' as const };
function Fixture() {
  const [open, setOpen] = useState(false); const trigger = useRef<HTMLButtonElement>(null);
  return <><button ref={trigger} onClick={() => setOpen(true)}>Спросить</button>{open && <DiscoveryInquiry product={product} returnFocus={trigger} onClose={() => setOpen(false)} />}</>;
}
const fetchMock = vi.fn();
beforeEach(() => {
  vi.resetAllMocks(); vi.stubGlobal('fetch', fetchMock);
  Object.defineProperty(window, 'Telegram', { configurable: true, value: { WebApp: { initData: 'demo-init-data-for-component-test' } } });
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete window.Telegram; });
it('opens a blank product-specific form without sending and restores focus on escape', () => {
  render(<Fixture />); const trigger = screen.getByRole('button', { name: 'Спросить' }); trigger.focus(); fireEvent.click(trigger);
  const dialog = screen.getByRole('dialog', { name: 'Вопрос о товаре' });
  expect(screen.getByRole('textbox')).toHaveValue(''); expect(screen.getByRole('textbox')).toHaveFocus();
  expect(dialog).toHaveTextContent('Часы Cartier'); expect(fetchMock).not.toHaveBeenCalled();
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(trigger).toHaveFocus();
  expect(document.body.style.overflow).toBe('');
});
it('submits only after explicit action, with the selected product and one request for rapid duplicate submits', async () => {
  let finish!: () => void;
  fetchMock.mockImplementation(() => new Promise(resolve => { finish = () => resolve({ ok: true, json: async () => ({ ok: true }) }); }));
  render(<Fixture />); fireEvent.click(screen.getByRole('button', { name: 'Спросить' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Какая длина ремешка?' } });
  const form = screen.getByRole('textbox').closest('form')!;
  fireEvent.submit(form); fireEvent.submit(form);
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ produkt_id: product.id, betreff: 'Вопрос: Часы Cartier', text: 'Какая длина ремешка?' });
  finish(); await waitFor(() => expect(screen.getByText('Куратор скоро ответит')).toBeVisible());
});
