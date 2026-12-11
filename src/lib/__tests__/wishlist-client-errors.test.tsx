// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
const m = vi.hoisted(() => ({ add: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('next/image', () => ({ default: (props: { src: string; alt: string }) => <img src={props.src} alt={props.alt} /> }));
vi.mock('@/lib/cart', () => ({ useCart: () => m.add }));
vi.mock('@/app/(telegram)/tg/fx', () => ({ haptic: vi.fn(), confettiBurst: vi.fn() }));
import { WunschlisteClient } from '@/app/(telegram)/tg/wunschliste/wunschliste-client';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('preserves the displayed product currency when adding a favourite to the cart', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ kaufenAktiv: true, produkte: [{ id: 'eur', name: 'Euro vase', slug: 'eur-vase', preis: 100, waehrung: 'EUR', lagerbestand: 1 }] }) }));
  render(<WunschlisteClient />); await screen.findByText('Euro vase');
  fireEvent.click(screen.getByRole('button', { name: /В корзину/i }));
  expect(m.add).toHaveBeenCalledWith(expect.objectContaining({ waehrung: 'EUR', einzelpreis_cents: 10000 }));
});
it('keeps teaser favourites inquiry-only without exposing their price', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ kaufenAktiv: true, produkte: [{ id: 'teaser', name: 'Preview vase', slug: 'preview-vase', preis: 98765432, waehrung: 'EUR', lagerbestand: 1, b2c_mode: 'teaser' }] }) }));
  render(<WunschlisteClient />); await screen.findByText('Preview vase');
  expect(screen.queryByRole('button', { name: /В корзину/i })).toBeNull();
  expect(screen.getByText(/Цена по запросу/i)).toBeTruthy();
});
it('restores the saved product when deletion fails with HTTP 500', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ kaufenAktiv: false, produkte: [{ id: 'p', name: 'Audit vase', slug: 'audit-vase', preis: 100, waehrung: 'KZT', lagerbestand: 1 }] }) })
    .mockResolvedValueOnce({ ok: false, status: 500 }));
  render(<WunschlisteClient />);
  await screen.findByText('Audit vase');
  fireEvent.click(screen.getByRole('button', { name: /убрать|удалить/i }));
  await waitFor(() => expect(screen.queryByText('Audit vase')).not.toBeNull());
});
