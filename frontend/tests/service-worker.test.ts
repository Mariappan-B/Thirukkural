import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const source = readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');

function loadServiceWorker() {
  const listeners: Record<string, (event: unknown) => void> = {};
  const showNotification = vi.fn(async () => undefined);
  const openWindow = vi.fn(async () => undefined);
  const focus = vi.fn(async () => undefined);
  const self = {
    skipWaiting: vi.fn(async () => undefined),
    clients: {
      claim: vi.fn(async () => undefined),
      matchAll: vi.fn(async () => [
        { url: 'https://thirukkural.example/library', focus, navigate: vi.fn() },
        { url: 'https://thirukkural.example/', focus, navigate: vi.fn() }
      ]),
      openWindow
    },
    location: { origin: 'https://thirukkural.example' },
    registration: { showNotification },
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      listeners[type] = listener;
    }
  };

  const run = new Function('self', source);
  run(self);
  return { listeners, showNotification, openWindow, focus, self };
}

describe('Web Push service worker', () => {
  it('shows the server-localized push payload without exposing audio or storage APIs', () => {
    expect(source).not.toMatch(/getUserMedia|MediaRecorder|indexedDB|caches\.open/);
    const { listeners, showNotification } = loadServiceWorker();

    let waitPromise: Promise<unknown> | undefined;
    listeners.push!({
      data: {
        json: () => ({
          title: "Today's Kural is waiting",
          body: 'A new day, a new Kural.',
          tag: 'daily-reminder-2026-12-01',
          url: '/',
          type: 'DAILY_REMINDER'
        })
      },
      waitUntil: (promise: Promise<unknown>) => {
        waitPromise = promise;
      }
    });

    return waitPromise!.then(() => {
      expect(showNotification).toHaveBeenCalledWith("Today's Kural is waiting", {
        body: 'A new day, a new Kural.',
        tag: 'daily-reminder-2026-12-01',
        data: { url: '/', type: 'DAILY_REMINDER' },
        renotify: false
      });
    });
  });

  it('falls back safely when a push payload is not JSON', async () => {
    const { listeners, showNotification } = loadServiceWorker();
    let waitPromise: Promise<unknown> | undefined;
    listeners.push!({
      data: {
        json: () => {
          throw new Error('not json');
        },
        text: () => 'plain text'
      },
      waitUntil: (promise: Promise<unknown>) => {
        waitPromise = promise;
      }
    });
    await waitPromise;
    expect(showNotification).toHaveBeenCalledWith('Thirukkural', expect.objectContaining({
      body: 'plain text'
    }));
  });

  it('focuses the existing tab for the notification link and opens a new window otherwise', async () => {
    const { listeners, focus, openWindow } = loadServiceWorker();

    let clickPromise: Promise<unknown> | undefined;
    listeners.notificationclick!({
      notification: {
        close: vi.fn(),
        data: { url: '/' }
      },
      waitUntil: (promise: Promise<unknown>) => {
        clickPromise = promise;
      }
    });
    await clickPromise;
    expect(focus).toHaveBeenCalledTimes(1);
    expect(openWindow).not.toHaveBeenCalled();

    let secondClick: Promise<unknown> | undefined;
    listeners.notificationclick!({
      notification: {
        close: vi.fn(),
        data: { url: '/journey/12' }
      },
      waitUntil: (promise: Promise<unknown>) => {
        secondClick = promise;
      }
    });
    await secondClick;
    expect(openWindow).toHaveBeenCalledWith('https://thirukkural.example/journey/12');
  });
});
