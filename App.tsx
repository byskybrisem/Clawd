import { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { STATE_LIST, STATES, ClawdState } from './src/states';
import { loadLimitReset, nextResetDate, saveLimitReset } from './src/storage';
import { endLiveActivity, startLiveActivity, updateLiveActivity } from './src/liveActivity';

export default function App() {
  const [running, setRunning] = useState(false);
  const [state, setState] = useState<ClawdState>('working');
  const [reset, setReset] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    loadLimitReset().then((v) => v && setReset(v));
  }, []);

  const resetDate = () => nextResetDate(reset);

  const start = () => {
    if (reset && !resetDate()) return setError('Saat SS:DD biçiminde olmalı (örn. 17:30)');
    setError('');
    saveLimitReset(reset);
    const ok = startLiveActivity(state, resetDate());
    if (!ok) return setError('Live Activity başlatılamadı. Ayarlar > Clawd > Canlı Etkinlikler açık mı?');
    setRunning(true);
  };

  const stop = () => {
    endLiveActivity();
    setRunning(false);
  };

  const pick = (s: ClawdState) => {
    setState(s);
    if (running) updateLiveActivity(s, resetDate());
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <Text style={styles.title}>Clawd {STATES[state].emoji}</Text>
      <Text style={styles.hint}>{STATES[state].hint}</Text>

      <View style={styles.grid}>
        {STATE_LIST.map((s) => (
          <Pressable key={s.key} onPress={() => pick(s.key)} style={[styles.chip, state === s.key && styles.chipOn]}>
            <Text style={styles.chipText}>{s.emoji} {s.label}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Limit yenilenme saati</Text>
      <TextInput
        value={reset}
        onChangeText={setReset}
        onBlur={() => reset && saveLimitReset(reset)}
        placeholder="17:30"
        placeholderTextColor="#666"
        keyboardType="numbers-and-punctuation"
        style={styles.input}
      />
      {!!error && <Text style={styles.error}>{error}</Text>}

      <View style={styles.row}>
        <Pressable disabled={running} onPress={start} style={[styles.btn, styles.start, running && styles.off]}>
          <Text style={styles.btnText}>Başlat</Text>
        </Pressable>
        <Pressable disabled={!running} onPress={stop} style={[styles.btn, styles.stop, !running && styles.off]}>
          <Text style={styles.btnText}>Durdur</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#111', padding: 24, gap: 14 },
  title: { color: '#fff', fontSize: 34, fontWeight: '700', marginTop: 24 },
  hint: { color: '#aaa', fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 8 },
  chip: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: '#222' },
  chipOn: { backgroundColor: '#d97757' },
  chipText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  label: { color: '#aaa', marginTop: 8 },
  input: { backgroundColor: '#222', color: '#fff', borderRadius: 12, padding: 14, fontSize: 18 },
  error: { color: '#ff6b6b' },
  row: { flexDirection: 'row', gap: 12, marginTop: 12 },
  btn: { flex: 1, padding: 16, borderRadius: 14, alignItems: 'center' },
  start: { backgroundColor: '#2e9d5b' },
  stop: { backgroundColor: '#c0392b' },
  off: { opacity: 0.35 },
  btnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
