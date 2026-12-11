// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { ServiceWorkerRegister } from '@/components/pwa/service-worker-register';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, 'serviceWorker'); });

function setup(controlled: boolean, readyState: DocumentReadyState = 'complete') {
  const worker = Object.assign(new EventTarget(), {
    controller: controlled ? {} : null,
    register: vi.fn().mockResolvedValue({ update: vi.fn().mockResolvedValue(undefined) }),
  });
  Object.defineProperty(navigator, 'serviceWorker', { value: worker, configurable: true });
  vi.spyOn(document, 'readyState', 'get').mockReturnValue(readyState);
  const view = render(<ServiceWorkerRegister />);
  const reload = vi.fn();
  const change = (pathname: string) => {
    const actualWindow = window;
    // Only the synchronous external callback uses this browser navigation boundary.
    vi.stubGlobal('window', { location: { pathname, reload } });
    try { worker.dispatchEvent(new Event('controllerchange')); }
    finally { vi.stubGlobal('window', actualWindow); }
  };
  return { ...view, worker, reload, change };
}

it('does not discard an upload when the first service worker claims the page', () => {
  const browser = setup(false);
  browser.change('/app/produkte/example');
  expect(browser.reload).not.toHaveBeenCalled();
});

it('does not reload a fresh public page on its first service worker claim', () => {
  const browser = setup(false);
  browser.change('/katalog');
  expect(browser.reload).not.toHaveBeenCalled();
});

it.each(['/app/produkte/example', '/admin/produkte/example/bilder'])(
  'preserves product editing and queued uploads during an actual update on %s', pathname => {
    const browser = setup(true);
    browser.change(pathname);
    expect(browser.reload).not.toHaveBeenCalled();
  },
);

it('still refreshes a controlled public page once after a genuine worker update', () => {
  const browser = setup(true);
  browser.change('/katalog');
  browser.change('/katalog');
  expect(browser.reload).toHaveBeenCalledTimes(1);
});

it('removes its worker listener on unmount', () => {
  const browser = setup(true);
  browser.unmount();
  browser.change('/katalog');
  expect(browser.reload).not.toHaveBeenCalled();
});

it('does not register after unmount while waiting for page load', () => {
  const browser = setup(false, 'loading');
  browser.unmount();
  window.dispatchEvent(new Event('load'));
  expect(browser.worker.register).not.toHaveBeenCalled();
});
