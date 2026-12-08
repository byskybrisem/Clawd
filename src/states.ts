export type ClawdState = 'working' | 'missed' | 'question' | 'waiting';

export interface ClawdStateInfo {
  key: ClawdState;
  label: string;
  emoji: string;
  hint: string;
}

export const STATES: Record<ClawdState, ClawdStateInfo> = {
  working: { key: 'working', label: 'Çalışıyor', emoji: '⚙️', hint: 'Claude görev üzerinde çalışıyor' },
  missed: { key: 'missed', label: 'Özledi', emoji: '🥺', hint: 'Claude seni özledi, geri dön' },
  question: { key: 'question', label: 'Soru var', emoji: '❓', hint: 'Claude cevabını bekleyen bir soru sordu' },
  waiting: { key: 'waiting', label: 'Bekliyor', emoji: '⏳', hint: 'Limit yenilenmesi bekleniyor' },
};

export const STATE_LIST: ClawdStateInfo[] = Object.values(STATES);
