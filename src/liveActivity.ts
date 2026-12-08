import { Platform } from 'react-native';
import * as Widget from 'react-native-widget-extension';
import { STATES, ClawdState } from './states';

let activityId: string | null = null;

const ok = () => Platform.OS === 'ios' && Widget.areActivitiesEnabled();

// Swift tarafı (widget/Module.swift) ile aynı sırada: state, label, emoji, resetAt(sn, 0 = yok)
function payload(state: ClawdState, resetAt: Date | null) {
  const s = STATES[state];
  return [s.key, s.label, s.emoji, resetAt ? resetAt.getTime() / 1000 : 0] as const;
}

export function isActive() {
  return activityId !== null;
}

export function startLiveActivity(state: ClawdState, resetAt: Date | null): boolean {
  if (!ok()) return false;
  if (activityId) endLiveActivity();
  const id = Widget.startActivity('Clawd', ...payload(state, resetAt)) as unknown as string | undefined;
  activityId = id ?? null;
  return activityId !== null;
}

export function updateLiveActivity(state: ClawdState, resetAt: Date | null) {
  if (!activityId) return;
  Widget.updateActivity(activityId, ...payload(state, resetAt));
}

export function endLiveActivity() {
  if (!activityId) return;
  Widget.endActivity(activityId);
  activityId = null;
}
