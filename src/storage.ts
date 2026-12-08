import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'clawd.limitReset'; // "HH:mm"

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveLimitReset(hhmm: string): Promise<void> {
  if (hhmm === '') await AsyncStorage.removeItem(KEY);
  else if (TIME_RE.test(hhmm)) await AsyncStorage.setItem(KEY, hhmm);
}

export async function loadLimitReset(): Promise<string> {
  const v = await AsyncStorage.getItem(KEY);
  return v && TIME_RE.test(v) ? v : '';
}

/** Yazarken "1730" -> "17:30" */
export function formatTimeInput(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
}

/** "HH:mm" -> bir sonraki o saatin zamanı (geçmişse yarın). Geçersizse null. */
export function nextResetDate(hhmm: string, now = new Date()): Date | null {
  if (!TIME_RE.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d;
}
