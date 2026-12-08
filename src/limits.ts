// Sayaç kuralları. widget/Attributes.swift (ClawdTimers) ve relay/src/limits.js ile aynı mantık.
export type DisplayMode = 'auto' | 'five' | 'week';

export const FIVE_HOURS = 5 * 3600 * 1000;
export const WEEK = 7 * 24 * 3600 * 1000;

/** Haftalık bitiş geçmişte kaldıysa haftalık periyotla ileri taşınır (bir kez girilir, her hafta yenilenir). */
export function rollWeekEnd(weekEnd: number | null, now = Date.now()): number | null {
  if (!weekEnd) return null;
  let e = weekEnd;
  while (e <= now) e += WEEK;
  return e;
}

/** 5 saatlik pencere: başlangıçtan 5 saat; süresi dolmuşsa null. */
export function fiveEndFrom(fiveStart: number | null, now = Date.now()): number | null {
  if (!fiveStart) return null;
  const end = fiveStart + FIVE_HOURS;
  return end > now ? end : null;
}

export interface TimerPick {
  compact: { kind: '5 sa' | 'Hafta'; end: number } | null;
  expanded: { kind: '5 sa' | 'Hafta'; end: number }[];
}

export function pickTimers(
  fiveEnd: number | null,
  weekEnd: number | null,
  mode: DisplayMode,
  thresholdH: number,
  now = Date.now(),
): TimerPick {
  const five = fiveEnd && fiveEnd > now ? { kind: '5 sa' as const, end: fiveEnd } : null;
  const week = weekEnd && weekEnd > now ? { kind: 'Hafta' as const, end: weekEnd } : null;
  if (mode === 'five') return { compact: five, expanded: five ? [five] : [] };
  if (mode === 'week') return { compact: week, expanded: week ? [week] : [] };
  const weekVisible = !!week && week.end - now < thresholdH * 3600 * 1000;
  const list = [five, weekVisible ? week : null].filter(Boolean) as NonNullable<TimerPick['compact']>[];
  return { compact: list[0] ?? null, expanded: list.length === 2 ? [list[1], list[0]] : list };
}

export function fmtLeft(ms: number): string {
  if (ms <= 0) return '0:00';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (d > 0) return `${d}g ${h}:${pad(m)}`;
  return h > 0 ? `${h}:${pad(m)}:${pad(ss)}` : `${m}:${pad(ss)}`;
}

/** "GG.AA.YYYY SS:DD" -> epoch ms (yerel saat). Geçersizse null. */
export function parseDateTime(s: string): number | null {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const [d, mo, y, h, mi] = m.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const t = new Date(y, mo - 1, d, h, mi, 0, 0);
  return t.getMonth() === mo - 1 ? t.getTime() : null;
}

export function formatDateTime(ms: number): string {
  const t = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(t.getDate())}.${p(t.getMonth() + 1)}.${t.getFullYear()} ${p(t.getHours())}:${p(t.getMinutes())}`;
}
