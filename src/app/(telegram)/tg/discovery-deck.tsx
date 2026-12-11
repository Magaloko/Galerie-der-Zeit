'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUp, Heart, LayoutGrid, Loader2, RotateCcw, X } from 'lucide-react';
import { DiscoveryCard } from './discovery-card';
import { DiscoveryInquiry } from './discovery-inquiry';
import type { DiscoverProduct } from '@/lib/discovery/model';
import { haptic } from './fx';

interface Decision { id: string; kind: 'save' | 'skip'; added: boolean }
interface Round { items: DiscoverProduct[]; page: number; hasMore: boolean; total: number; history: Decision[] }
const rounds = new Map<string, Round>(); // Browser-memory only. Never persist dislikes.
const subscribers = new Map<string, Set<() => void>>();
const pendingActions = new Set<string>();
const roundErrors = new Map<string, string>();
const emptyRound = (): Round => ({ items: [], page: 0, hasMore: true, total: 0, history: [] });
const emptySnapshot = emptyRound();
const serverRound = () => emptySnapshot;
const serverBusy = () => false;
const serverError = () => null;
function notify(query: string) { subscribers.get(query)?.forEach(listener => listener()); }
function prune() {
  for (const query of rounds.keys()) {
    if (rounds.size <= 8) break;
    if (!pendingActions.has(query) && !subscribers.get(query)?.size) { rounds.delete(query); roundErrors.delete(query); }
  }
}
function remember(query: string, round: Round) {
  rounds.delete(query); rounds.set(query, round);
  prune(); notify(query);
}
function lockAction(query: string, locked: boolean) {
  if (locked) pendingActions.add(query); else pendingActions.delete(query);
  prune(); notify(query);
}
function message(error: unknown) { return error instanceof Error ? error.message : 'Action failed. Please try again.'; }
async function favourite(id: string, method: 'POST' | 'DELETE') {
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch('/api/wunschliste', { method, credentials: 'include', signal: controller.signal, headers: { 'Content-Type': 'application/json', 'x-gdt-surface': 'telegram' }, body: JSON.stringify({ produkt_id: id }) });
    const data = await response.json();
    if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not update favorites. Please try again.');
    return data as { added?: boolean };
  } finally { clearTimeout(timer); }
}

/** Parent keys this component by the complete filter query. Async actions only
 * ever update their own round, including when the customer changes category. */
export function DiscoveryDeck({ query, onGrid, onCategories }: { query: string; onGrid: () => void; onCategories: () => void }) {
  const subscribe = useCallback((listener: () => void) => {
    const listeners = subscribers.get(query) ?? new Set<() => void>();
    listeners.add(listener); subscribers.set(query, listeners);
    return () => { listeners.delete(listener); if (!listeners.size) subscribers.delete(query); };
  }, [query]);
  const getRound = useCallback(() => rounds.get(query) ?? emptySnapshot, [query]);
  const getBusy = useCallback(() => pendingActions.has(query), [query]);
  const getError = useCallback(() => roundErrors.get(query) ?? null, [query]);
  const round = useSyncExternalStore(subscribe, getRound, serverRound);
  const busy = useSyncExternalStore(subscribe, getBusy, serverBusy);
  const error = useSyncExternalStore(subscribe, getError, serverError);
  const setError = useCallback((value: string | null) => {
    if (value) {
      roundErrors.set(query, value);
      if (!rounds.has(query)) rounds.set(query, emptyRound());
      prune();
    } else roundErrors.delete(query);
    notify(query);
  }, [query]);
  const alive = useRef(false);
  const request = useRef<AbortController | null>(null);
  const askButton = useRef<HTMLButtonElement>(null);
  const [loading, setLoading] = useState(false);
  const [pageError, setPageError] = useState(false);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [inquiry, setInquiry] = useState<DiscoverProduct | null>(null);
  const activeProduct = (state: Round) => state.items[state.hasMore ? state.history.length : state.history.length % state.items.length];
  const current = activeProduct(round);
  const commit = useCallback((change: (previous: Round) => Round) => {
    remember(query, change(getRound()));
  }, [query, getRound]);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; request.current?.abort(); request.current = null; };
  }, []);
  useEffect(() => {
    const sdk = window.Telegram?.WebApp as { isVerticalSwipesEnabled?: boolean; isVersionAtLeast?: (version: string) => boolean; disableVerticalSwipes?: () => void; enableVerticalSwipes?: () => void } | undefined;
    if (!sdk?.disableVerticalSwipes || sdk.isVerticalSwipesEnabled === false || (sdk.isVersionAtLeast && !sdk.isVersionAtLeast('7.7'))) return;
    sdk.disableVerticalSwipes();
    return () => { sdk.enableVerticalSwipes?.(); };
  }, []);

  const loadMore = useCallback(async () => {
    if (request.current || !getRound().hasMore) return;
    const controller = new AbortController(); request.current = controller;
    const timer = setTimeout(() => controller.abort(), 10000);
    setLoading(true); setError(null); setPageError(false);
    const page = getRound().page + 1;
    try {
      const response = await fetch(`/api/telegram/discover?${query}&seite=${page}`, { signal: controller.signal, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.items) || data.page !== page) throw new Error(data.error ?? 'Could not load selection.');
      if (!alive.current || controller.signal.aborted) return;
      commit(previous => {
        const ids = new Set(previous.items.map(p => p.id));
        const incoming = (data.items as DiscoverProduct[]).filter(p => { if (ids.has(p.id)) return false; ids.add(p.id); return true; });
        return { ...previous, items: [...previous.items, ...incoming], page, hasMore: data.hasMore === true, total: data.total };
      });
    } catch (failure) {
      if (alive.current && request.current === controller) { setError(message(failure)); setPageError(true); }
    } finally {
      clearTimeout(timer);
      if (request.current === controller) { request.current = null; if (alive.current) setLoading(false); }
    }
  }, [query, commit, getRound, setError]);
  useEffect(() => {
    if (!round.items[round.history.length] && round.hasMore && !pageError) void loadMore();
  }, [round.items, round.page, round.history.length, round.hasMore, pageError, loadMore]);

  const refreshProduct = useCallback((product: DiscoverProduct) => commit(previous => ({ ...previous, items: previous.items.map(p => p.id === product.id ? { ...product, photo: p.photo ?? product.photo } : p) })), [commit]);
  const availability = useCallback((id: string, available: boolean) => setUnavailable(available ? null : id), []);
  const decide = async (kind: 'save' | 'skip' | 'ask') => {
    const state = getRound();
    if (!current || pendingActions.has(query) || inquiry || activeProduct(state)?.id !== current.id || (unavailable === current.id && kind !== 'skip')) return;
    if (kind === 'ask') { setInquiry(current); return; }
    lockAction(query, true); setError(null);
    try {
      const result = kind === 'save' ? await favourite(current.id, 'POST') : null;
      commit(previous => ({ ...previous, history: [...previous.history, { id: current.id, kind, added: result?.added === true }] }));
      if (alive.current) haptic(kind === 'save' ? 'light' : 'soft');
    } catch (failure) { setError(message(failure)); }
    finally { lockAction(query, false); }
  };
  const undo = async () => {
    const last = getRound().history.at(-1);
    if (!last || pendingActions.has(query) || inquiry) return;
    lockAction(query, true); setError(null);
    try {
      if (last.added) await favourite(last.id, 'DELETE');
      commit(previous => ({ ...previous, history: previous.history.slice(0, -1) }));
    } catch (failure) { setError(message(failure)); }
    finally { lockAction(query, false); }
  };
  const restart = () => { if (pendingActions.has(query)) return; setError(null); setPageError(false); commit(() => emptyRound()); };
  const closeInquiry = useCallback(() => setInquiry(null), []);

  return <section className="discover-deck" aria-label="Discover pieces">
    <div className="discover-toolbar">
      <button type="button" onClick={onCategories} disabled={busy} className="discover-control"><ArrowLeft aria-hidden="true" size={18} />Categories</button>
      <button type="button" onClick={onGrid} disabled={busy} className="discover-control"><LayoutGrid aria-hidden="true" size={18} />Grid View</button>
    </div>
    <p className="discover-progress" aria-live="polite">Viewed: {round.history.length}{round.total > 0 ? ` · In selection: ${round.total}` : ''}</p>
    {current && <>
      <DiscoveryCard key={current.id} product={current} disabled={busy || !!inquiry} onDecision={kind => void decide(kind)} onFresh={refreshProduct} onAvailability={availability} />
      <div className="discover-actions" role="group" aria-label="Piece actions">
        <button type="button" disabled={busy} onClick={() => void decide('skip')} className="discover-action"><X aria-hidden="true" /><span>Next</span></button>
        <button ref={askButton} type="button" disabled={busy || unavailable === current.id} onClick={() => void decide('ask')} className="discover-action"><ArrowUp aria-hidden="true" /><span>Inquire</span></button>
        <button type="button" disabled={busy || unavailable === current.id} onClick={() => void decide('save')} className="discover-action discover-action-save">{busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Heart aria-hidden="true" />}<span>Save</span></button>
      </div>
      <p className="discover-hint">Left — next · right — save · up — inquire</p>
    </>}
    {!current && loading && <p className="discover-empty" role="status"><Loader2 aria-hidden="true" className="animate-spin" />Loading pieces…</p>}
    {(error || pageError) && <div className="discover-error" role="alert"><p>{error ?? 'Could not load the next pieces.'}</p>{pageError && <button type="button" onClick={() => void loadMore()} className="discover-control">Retry</button>}</div>}
    {!current && !loading && !pageError && !round.hasMore && <div className="discover-empty">
      <h2>{round.items.length ? 'Selection complete' : 'No available pieces yet'}</h2>
      <p>View your saved pieces or choose another category.</p>
      <Link className="discover-control" href="/tg/wunschliste"><Heart aria-hidden="true" size={18} />Saved</Link>
      <button type="button" onClick={restart} className="discover-control">Start over</button>
    </div>}
    <button type="button" className="discover-control discover-undo" disabled={busy || !round.history.length} onClick={() => void undo()} aria-label="Previous card"><RotateCcw aria-hidden="true" size={17} />Undo last piece</button>
    {inquiry && <DiscoveryInquiry product={inquiry} returnFocus={askButton} onClose={closeInquiry} />}
  </section>;
}
