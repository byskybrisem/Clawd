import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { STATES, ClawdState } from './states';
import { DisplayMode } from './limits';

// widget/Module.swift
type Native = {
  areActivitiesEnabled(): boolean;
  upsertActivity(json: string): Promise<string | null>;
  endAll(): Promise<void>;
  pushTokens(): { activity?: string; pushToStart?: string };
  configureRelay?(url: string, key: string): void;
  addListener(event: 'onPushToken' | 'onPushToStartToken', cb: (e: { token: string }) => void): { remove(): void };
};

const native = Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('ReactNativeWidgetExtension') : null;

export interface Content {
  state: ClawdState;
  fiveEnd: number | null; // epoch ms
  weekEnd: number | null; // epoch ms
  mode: DisplayMode;
  weekThresholdH: number;
}

// Swift ContentState ile birebir aynı anahtarlar (saniye cinsinden zaman).
export function toContentState(c: Content) {
  return {
    state: c.state,
    label: STATES[c.state].label,
    fiveEnd: c.fiveEnd ? c.fiveEnd / 1000 : 0,
    weekEnd: c.weekEnd ? c.weekEnd / 1000 : 0,
    mode: c.mode,
    weekThresholdH: c.weekThresholdH,
  };
}

export const activitiesEnabled = () => !!native && native.areActivitiesEnabled();

export async function upsertLiveActivity(c: Content): Promise<boolean> {
  if (!native || !native.areActivitiesEnabled()) return false;
  const id = await native.upsertActivity(JSON.stringify(toContentState(c)));
  return !!id;
}

export const pushTokens = () => native?.pushTokens() ?? {};

// Token'lar arka planda da (uygulama açılmadan) relay'e gidebilsin diye yerelde saklanır.
export const configureNativeRelay = (url: string, key: string) => native?.configureRelay?.(url, key);

export function onTokens(cb: () => void): () => void {
  if (!native) return () => {};
  const a = native.addListener('onPushToken', cb);
  const b = native.addListener('onPushToStartToken', cb);
  return () => {
    a.remove();
    b.remove();
  };
}
