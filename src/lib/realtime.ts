import { io, Socket } from 'socket.io-client';
import { API_BASE } from './api';

export interface RealtimeAlertPayload {
  id: string;
  category: string;
  priority: 'critical' | 'high' | 'medium';
  title: string;
  body: string;
  leadId?: string;
  leadName?: string;
  phone?: string | null;
  url?: string;
  timestamp: string;
}

function getSocketOrigin(): string {
  if (!API_BASE) return window.location.origin;
  try {
    return new URL(API_BASE, window.location.origin).origin;
  } catch {
    return window.location.origin;
  }
}

export function createRealtimeSocket(token: string): Socket {
  return io(getSocketOrigin(), {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 2000,
  });
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function fetchVapidPublicKey(token: string): Promise<string | null> {
  const res = await fetch(`${API_BASE}/notifications/vapid-public-key`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.publicKey || null;
}

async function saveSubscriptionOnServer(token: string, subscription: PushSubscription): Promise<boolean> {
  const res = await fetch(`${API_BASE}/notifications/subscribe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ subscription: subscription.toJSON() }),
  });
  return res.ok;
}

export async function subscribeDeviceToWebPush(): Promise<{ ok: boolean; reason?: string }> {
  if (!isWebPushSupported()) {
    return { ok: false, reason: 'Push notifications are not supported on this browser.' };
  }

  const token = localStorage.getItem('token') || '';
  if (!token) {
    return { ok: false, reason: 'Please login first.' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, reason: 'Notification permission was blocked or dismissed.' };
  }

  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;

  const publicKey = await fetchVapidPublicKey(token);
  if (!publicKey) {
    return { ok: false, reason: 'Server VAPID public key unavailable.' };
  }

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
    });
  }

  const saved = await saveSubscriptionOnServer(token, subscription);
  if (!saved) {
    return { ok: false, reason: 'Failed to save push subscription on server.' };
  }

  return { ok: true };
}

export async function syncExistingPushSubscription(): Promise<boolean> {
  try {
    if (!isWebPushSupported() || Notification.permission !== 'granted') return false;
    const token = localStorage.getItem('token') || '';
    if (!token) return false;

    const registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const publicKey = await fetchVapidPublicKey(token);
      if (!publicKey) return false;
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
      });
    }
    return await saveSubscriptionOnServer(token, subscription);
  } catch {
    return false;
  }
}

export async function triggerTestRealtimeNotification(): Promise<boolean> {
  const token = localStorage.getItem('token') || '';
  if (!token) return false;
  const res = await fetch(`${API_BASE}/notifications/test`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ includeWhatsApp: false }),
  });
  return res.ok;
}
