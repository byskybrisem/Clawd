import { View } from 'react-native';

// GEÇİCİ yer tutucu: basit piksel Clawd. Faz 2'de vektör Clawd ile değiştirilecek.
// Aynı çizimin Swift karşılığı: widget/StateIcon.swift (ClawdPlaceholder).
export function ClawdPlaceholder({ size = 28, color = '#d97757' }: { size?: number; color?: string }) {
  const u = size / 10;
  const block = (x: number, y: number, w: number, h: number, c = color) => (
    <View style={{ position: 'absolute', left: x * u, top: y * u, width: w * u, height: h * u, backgroundColor: c, borderRadius: u * 0.3 }} />
  );
  return (
    <View style={{ width: size, height: size }}>
      {block(1, 1, 8, 6)}
      {block(0, 3, 1, 2)}
      {block(9, 3, 1, 2)}
      {block(2, 7, 1, 2.5)}
      {block(4, 7, 1, 2.5)}
      {block(5, 7, 1, 2.5)}
      {block(7, 7, 1, 2.5)}
      {block(3, 3, 1, 1.6, '#111')}
      {block(6, 3, 1, 1.6, '#111')}
    </View>
  );
}
