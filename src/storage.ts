import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'clawd.limitReset'; // "HH:mm"

export async function saveLimitReset(hhmm: string): Promise<void> {
  await AsyncStorage.setItem(KEY, hhmm);
}

export async function loadLimitReset(): Promise<string | null> {
  return AsyncStorage.getItem(KEY);
}

/** "HH:mm" -> bir sonraki o saatin zamanı (geçmişse yarın). Geçersizse null. */
export function nextResetDate(hhmm: string, now = new Date()): Date | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  const d = new Date(now);
  d.setHours(h, min, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d;
}
