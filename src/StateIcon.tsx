import { Text, View } from 'react-native';
import { ClawdPlaceholder } from './ClawdPlaceholder';
import { STATES, ClawdState } from './states';

// Uygulama içi ikonlar (native widget'taki SF Symbol karşılıklarıyla aynı anlam).
export function StateIcon({ state, size = 24 }: { state: ClawdState; size?: number }) {
  const s = STATES[state];
  switch (s.icon) {
    case 'heart':
      return (
        <Text style={{ color: s.color, fontSize: size, lineHeight: size * 1.1, width: size, textAlign: 'center' }}>{'♥'}</Text>
      );
    case 'alert': // "Soru var" => ünlem
      return (
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: s.color, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#111', fontWeight: '900', fontSize: size * 0.7, lineHeight: size * 0.85 }}>!</Text>
        </View>
      );
    case 'hourglass': {
      const w = size * 0.5;
      const tri = { width: 0, height: 0, borderLeftWidth: w / 2, borderRightWidth: w / 2, borderColor: 'transparent' } as const;
      return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ ...tri, borderTopWidth: size * 0.45, borderTopColor: s.color }} />
          <View style={{ ...tri, borderBottomWidth: size * 0.45, borderBottomColor: s.color }} />
        </View>
      );
    }
    default:
      return <ClawdPlaceholder size={size} color={s.color} />;
  }
}
