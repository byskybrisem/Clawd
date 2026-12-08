import { Platform } from 'react-native';
import * as Widget from 'react-native-widget-extension';
import { STATES, ClawdState } from './states';

let activityId: string | null = null;

const ok = () => Platform.OS === 'ios' && Widget.areActivitiesEnabled();

// widget/Module.swift ile aynı sırada: state, label, resetAt (sn, 0 = yok)
function payload(state: ClawdState, resetAt: Date | null) {
  return [state, STATES[state].label, resetAt ? resetAt.getTime() / 1000 : 0] as const;
}

export function startLiveActivity(state: ClawdState, resetAt: Date | null): boolean {
  if (!ok()) return false;
  if (activityId) endLiveActivity();
  const id = Widget.startActivity('Clawd', ...payload(state, resetAt)) as unknown as string | undefined;
  activityId = id ?? null;
  return activityId !== null;
}

/** Aktivite sistem tarafından kapatıldıysa false döner ve yerel kimliği temizler. */
export async function updateLiveActivity(state: ClawdState, resetAt: Date | null): Promise<boolean> {
  if (!activityId) return false;
  const found = (await Widget.updateActivity(activityId, ...payload(state, resetAt))) as unknown as boolean;
  if (!found) activityId = null;
  return found;
}

export function endLiveActivity() {
  if (!activityId) return;
  Widget.endActivity(activityId);
  activityId = null;
}
