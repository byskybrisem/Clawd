import AsyncStorage from '@react-native-async-storage/async-storage';
import { DisplayMode } from './limits';

export interface Settings {
  weekEnd: number | null;        // haftalık limit bitişi (epoch ms), bir kez girilir
  mode: DisplayMode;             // dinamik adada hangi sayaç
  weekThresholdH: number;        // otomatik modda haftalık sayacın görünme eşiği (saat)
  fiveStart: number | null;      // 5 saatlik pencerenin başlangıcı (relay ilk aktivitede belirler; elle de başlatılabilir)
}

export const DEFAULTS: Settings = { weekEnd: null, mode: 'auto', weekThresholdH: 24, fiveStart: null };
const KEY = 'clawd.settings.v2';

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

export async function saveSettings(s: Settings): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(s));
}
