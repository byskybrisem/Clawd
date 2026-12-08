// Durumlar relay'den (Claude Code hook olayları) gelir; uygulamada manuel seçim yok.
export type ClawdState = 'working' | 'waiting' | 'sleeping' | 'missed' | 'sad' | 'question';

export const STATES: Record<ClawdState, { label: string; color: string; hint: string }> = {
  working: { label: 'Çalışıyor', color: '#d97757', hint: 'Claude Code bir görev üzerinde' },
  waiting: { label: 'Bekliyor', color: '#8cc7ff', hint: 'Uzun bir iş sürüyor, Clawd uyukluyor' },
  sleeping: { label: 'Uyuyor', color: '#9fd1ff', hint: 'Bir süredir iş yok' },
  missed: { label: 'Özledi', color: '#ff5fa2', hint: 'Uzun zamandır görüşmediniz' },
  sad: { label: 'Bir sorun var', color: '#f2614f', hint: 'Claude Code bir hatayla durdu' },
  question: { label: 'Soru var', color: '#f2a516', hint: 'İzin ya da cevap bekleniyor' },
};

export const isState = (s: unknown): s is ClawdState => typeof s === 'string' && s in STATES;
