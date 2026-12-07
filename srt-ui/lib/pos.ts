import { API_BASE } from './api';

/** PIN sign-in for the in-truck screens (kitchen, counter, kiosk, status). */

const SESSION_KEY = 'srt-pin-session';
const REQUEST_TIMEOUT_MS = 8000;

export interface PinSession {
  token: string;
  /** Epoch seconds. */
  expiresAt: number;
  staffId: string;
  name: string;
  role: string;
  stationId: string | null;
  stationName: string | null;
}

export class PosError extends Error {
  readonly status: number;
  readonly retryAfter?: number;

  constructor(message: string, status: number, retryAfter?: number) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function isSession(value: unknown): value is PinSession {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.token === 'string' && typeof v.expiresAt === 'number' && typeof v.staffId === 'string'
    && typeof v.name === 'string' && typeof v.role === 'string';
}

/** The saved session if it has not expired, otherwise null. */
export function loadSession(): PinSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (isSession(parsed) && parsed.expiresAt * 1000 > Date.now()) return parsed;
  } catch {
    // Unreadable saved value: treated as signed out.
  }
  clearSession();
  return null;
}

export function saveSession(session: PinSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Storage blocked: the session lasts until the page is reloaded.
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Nothing to clear.
  }
}

async function send(path: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(`${API_BASE}${path}`, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Signs in with a PIN. Throws PosError: 401 wrong PIN, 429 locked (retryAfter seconds). */
export async function pinLogin(pin: string): Promise<PinSession> {
  let res: Response;
  try {
    res = await send('/srt/v1/auth/pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
  } catch {
    throw new PosError('Could not reach the server, check the connection', 0);
  }
  if (res.status === 401) throw new PosError('Wrong PIN', 401);
  if (res.status === 429) {
    const body: unknown = await res.json().catch(() => null);
    const seconds = typeof body === 'object' && body !== null && typeof (body as Record<string, unknown>).retryAfterSeconds === 'number'
      ? (body as { retryAfterSeconds: number }).retryAfterSeconds
      : Number(res.headers.get('Retry-After')) || 300;
    throw new PosError('Too many wrong PINs', 429, seconds);
  }
  if (res.status === 403) throw new PosError('This PIN cannot be used right now, ask a manager', 403);
  if (!res.ok) throw new PosError('Sign-in failed, try again', res.status);
  const session: unknown = await res.json();
  if (!isSession(session)) throw new PosError('Unexpected answer from the server', 500);
  saveSession(session);
  return session;
}

/** Ends the session on the server (best effort) and forgets it on this screen. */
export async function pinLogout(token: string): Promise<void> {
  clearSession();
  try {
    await send('/srt/v1/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  } catch {
    // The token expires on its own; the screen is already locked.
  }
}

/** A call that needs a PIN session. A 401 means the session ended: it is forgotten and PosError(401) is thrown. */
export async function posRequest<T>(token: string, method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await send(path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new PosError('Could not reach the server', 0);
  }
  if (res.status === 401) {
    clearSession();
    throw new PosError('Session ended, sign in again', 401);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new PosError(text || `Request failed (${res.status})`, res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
