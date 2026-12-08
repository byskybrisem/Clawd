import { isState, ClawdState } from './states';

// Relay (Cloudflare Worker) adresi ve uygulama anahtarı derleme anında gelir (GitHub Secrets).
// Repoda düz metin olarak yer almaz. Boşsa uygulama relay'siz (yerel) çalışır.
const URL_ = (process.env.EXPO_PUBLIC_CLAWD_RELAY_URL || '').replace(/\/+$/, '');
const KEY = process.env.EXPO_PUBLIC_CLAWD_APP_KEY || '';

export const relayConfigured = () => !!URL_ && !!KEY;
export const relayParams = () => ({ url: URL_, key: KEY });

export interface RelayState {
  state: ClawdState;
  fiveStart: number | null; // epoch ms
  at: number;
}

async function call(path: string, init?: RequestInit) {
  const res = await fetch(URL_ + path, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY, ...(init?.headers || {}) },
  });
  if (!res.ok) throw new Error('relay ' + res.status);
  return res.json();
}

export async function fetchState(): Promise<RelayState | null> {
  if (!relayConfigured()) return null;
  const j = await call('/app/state');
  return {
    state: isState(j.state) ? j.state : 'sleeping',
    fiveStart: typeof j.fiveStart === 'number' && j.fiveStart > 0 ? j.fiveStart : null,
    at: Number(j.at) || Date.now(),
  };
}

export async function register(body: {
  activityToken?: string;
  pushToStartToken?: string;
  weekEnd: number | null;
  mode: string;
  weekThresholdH: number;
  fiveStart: number | null;
}): Promise<boolean> {
  if (!relayConfigured()) return false;
  await call('/app/register', { method: 'POST', body: JSON.stringify(body) });
  return true;
}
