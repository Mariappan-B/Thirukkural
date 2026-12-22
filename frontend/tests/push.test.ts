import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getNotificationPermission,
  hasActivePushSubscription,
  isPushSupported,
  subscribeToPush,
  unsubscribeFromPush,
  urlBase64ToUint8Array
} from '@/lib/push';

function defineGlobal(target: object, key: string, value: unknown) {
  Object.defineProperty(target, key, {
    value,
    configurable: true,
    writable: true
  });
}

interface FakeBrowserOptions {
  permission?: NotificationPermission;
  requestPermission?: () => Promise<NotificationPermission>;
  registration?: unknown | null;
  existingSubscription?: unknown | null;
  subscribeResult?: unknown;
}

function installFakeBrowser(options: FakeBrowserOptions = {}) {
  const subscription = {
    endpoint: 'https://push.example/abc',
    toJSON: () => ({
      endpoint: 'https://push.example/abc',
      keys: { p256dh: 'p256dh-key', auth: 'auth-key' }
    }),
    unsubscribe: vi.fn(async () => true)
  };

  const pushManager = {
    getSubscription: vi.fn(async () =>
      options.existingSubscription === undefined ? null : options.existingSubscription
    ),
    subscribe: vi.fn(async (_options?: {
      userVisibleOnly?: boolean;
      applicationServerKey?: unknown;
    }) => (options.subscribeResult === undefined ? subscription : options.subscribeResult))
  };

  const registration = {
    pushManager,
    ...(typeof options.registration === 'object' && options.registration
      ? options.registration
      : {})
  };
  registration.pushManager = (
    typeof options.registration === 'object' &&
    options.registration &&
    'pushManager' in options.registration &&
    options.registration.pushManager
      ? options.registration.pushManager
      : pushManager
  ) as typeof pushManager;

  const requestPermission = vi.fn(
    options.requestPermission ?? (async () => options.permission ?? 'granted')
  );
  const serviceWorker = {
    getRegistration: vi.fn(async () => (options.registration ? registration : null)),
    register: vi.fn(async () => registration),
    ready: Promise.resolve(registration)
  };

  defineGlobal(window, 'PushManager', function PushManager() {});
  defineGlobal(window, 'Notification', {
    permission: options.permission ?? 'default',
    requestPermission
  });
  defineGlobal(navigator, 'serviceWorker', serviceWorker);

  return { subscription, pushManager, registration, serviceWorker, requestPermission };
}

function removeFakeBrowser() {
  delete (window as unknown as Record<string, unknown>).PushManager;
  delete (window as unknown as Record<string, unknown>).Notification;
  delete (navigator as unknown as Record<string, unknown>).serviceWorker;
}

afterEach(() => {
  removeFakeBrowser();
});

describe('Web Push helper', () => {
  it('reports unsupported honestly when browser APIs are missing', async () => {
    removeFakeBrowser();
    expect(isPushSupported()).toBe(false);
    expect(getNotificationPermission()).toBe('unsupported');
    await expect(subscribeToPush('public-key')).rejects.toThrow('PUSH_UNSUPPORTED');
    await expect(unsubscribeFromPush()).resolves.toBeNull();
    await expect(hasActivePushSubscription()).resolves.toBe(false);
  });

  it('decodes URL-safe VAPID public keys for applicationServerKey', () => {
    expect(Array.from(urlBase64ToUint8Array('aGVsbG8'))).toEqual([104, 101, 108, 108, 111]);
    expect(Array.from(urlBase64ToUint8Array('-_8'))).toEqual([251, 255]);
  });

  it('requests permission, registers the service worker, and returns subscription payload', async () => {
    const fake = installFakeBrowser();
    expect(isPushSupported()).toBe(true);
    expect(getNotificationPermission()).toBe('default');

    const payload = await subscribeToPush('test-public-key');

    expect(fake.requestPermission).toHaveBeenCalledTimes(1);
    expect(fake.serviceWorker.register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
    expect(fake.pushManager.subscribe).toHaveBeenCalledTimes(1);
    const subscribeOptions = fake.pushManager.subscribe.mock.calls[0]?.[0];
    expect(subscribeOptions?.userVisibleOnly).toBe(true);
    expect(subscribeOptions?.applicationServerKey).toBeInstanceOf(Uint8Array);
    expect(payload).toEqual({
      endpoint: 'https://push.example/abc',
      keys: { p256dh: 'p256dh-key', auth: 'auth-key' }
    });
  });

  it('reuses an existing browser subscription and an existing service worker registration', async () => {
    const existing = {
      endpoint: 'https://push.example/existing',
      toJSON: () => ({
        endpoint: 'https://push.example/existing',
        keys: { p256dh: 'existing-p256dh', auth: 'existing-auth' }
      }),
      unsubscribe: vi.fn(async () => true)
    };
    const fake = installFakeBrowser({
      registration: { scope: '/' },
      existingSubscription: existing
    });

    const payload = await subscribeToPush('test-public-key');
    expect(fake.serviceWorker.register).not.toHaveBeenCalled();
    expect(fake.pushManager.subscribe).not.toHaveBeenCalled();
    expect(payload.endpoint).toBe('https://push.example/existing');
  });

  it('rejects denied permission without registering a worker', async () => {
    const fake = installFakeBrowser({
      requestPermission: async () => 'denied'
    });
    await expect(subscribeToPush('test-public-key')).rejects.toThrow('PUSH_PERMISSION_DENIED');
    expect(fake.serviceWorker.register).not.toHaveBeenCalled();
    expect(fake.pushManager.subscribe).not.toHaveBeenCalled();
  });

  it('rejects when no public key or invalid subscription keys are present', async () => {
    const fake = installFakeBrowser();
    await expect(subscribeToPush('')).rejects.toThrow('PUSH_NOT_CONFIGURED');
    expect(fake.requestPermission).not.toHaveBeenCalled();

    const broken = installFakeBrowser({
      subscribeResult: {
        endpoint: 'https://push.example/broken',
        toJSON: () => ({ endpoint: 'https://push.example/broken', keys: {} }),
        unsubscribe: vi.fn(async () => true)
      }
    });
    await expect(subscribeToPush('test-public-key')).rejects.toThrow(
      'PUSH_SUBSCRIPTION_INVALID'
    );
    expect(broken.pushManager.subscribe).toHaveBeenCalled();
  });

  it('checks and removes an existing subscription', async () => {
    const existing = {
      endpoint: 'https://push.example/existing',
      toJSON: () => ({}),
      unsubscribe: vi.fn(async () => true)
    };
    const fake = installFakeBrowser({
      registration: { pushManager: { getSubscription: vi.fn(async () => existing) } }
    });
    await expect(hasActivePushSubscription()).resolves.toBe(true);
    await expect(unsubscribeFromPush()).resolves.toBe('https://push.example/existing');
    expect(existing.unsubscribe).toHaveBeenCalledTimes(1);
    expect(fake.serviceWorker.getRegistration).toHaveBeenCalledWith('/');
  });
});
