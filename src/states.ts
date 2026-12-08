export type ClawdState = 'working' | 'missed' | 'question' | 'waiting';

// icon: native tarafla (widget/StateIcon) aynı anahtarlar
export type ClawdIcon = 'clawd' | 'heart' | 'alert' | 'hourglass';

export interface ClawdStateInfo {
  key: ClawdState;
  label: string;
  icon: ClawdIcon;
  color: string;
  hint: string;
}

export const STATES: Record<ClawdState, ClawdStateInfo> = {
  working: { key: 'working', label: 'Çalışıyor', icon: 'clawd', color: '#d97757', hint: 'Claude görev üzerinde çalışıyor' },
  missed: { key: 'missed', label: 'Özledi', icon: 'heart', color: '#ff5fa2', hint: 'Claude seni özledi, geri dön' },
  question: { key: 'question', label: 'Soru var', icon: 'alert', color: '#ffd60a', hint: 'Claude cevabını bekleyen bir soru sordu' },
  waiting: { key: 'waiting', label: 'Bekliyor', icon: 'hourglass', color: '#32d2ee', hint: 'Limit yenilenmesi bekleniyor' },
};

export const STATE_LIST: ClawdStateInfo[] = Object.values(STATES);
