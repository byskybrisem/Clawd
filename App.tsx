import { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { STATE_LIST, STATES, ClawdState } from './src/states';
import { StateIcon } from './src/StateIcon';
import { TIME_RE, formatTimeInput, loadLimitReset, nextResetDate, saveLimitReset } from './src/storage';
import { endLiveActivity, startLiveActivity, updateLiveActivity } from './src/liveActivity';

export default function App() {
  const [running, setRunning] = useState(false);
  const [state, setState] = useState<ClawdState>('working');
  const [reset, setReset] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');

  // Kayıtlı saati aç; yüklenene kadar alan gösterilmez (placeholder'a düşmesin).
  useEffect(() => {
    loadLimitReset().then((v) => {
      setReset(v);
      setLoaded(true);
    });
  }, []);

  const valid = reset === '' || TIME_RE.test(reset);
  const resetDate = () => nextResetDate(reset);

  const onChangeReset = (text: string) => {
    const v = formatTimeInput(text);
    setReset(v);
    setError('');
    saveLimitReset(v); // her geçerli/boş değişiklikte hemen kaydedilir (klavyede "bitti" tuşu yok)
  };

  // Çalışırken saat değişirse Live Activity'yi de güncelle
  useEffect(() => {
    if (running && valid) updateLiveActivity(state, resetDate());
  }, [reset]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => {
    if (!valid) return setError('Saat SS:DD biçiminde olmalı (örn. 17:30) ya da boş bırak');
    setError('');
    if (!startLiveActivity(state, resetDate())) {
      return setError('Live Activity başlatılamadı. Ayarlar > Clawd > Canlı Etkinlikler açık mı?');
    }
    setRunning(true);
  };

  const stop = () => {
    endLiveActivity();
    setRunning(false);
  };

  const pick = async (s: ClawdState) => {
    setState(s);
    if (!running) return;
    const alive = await updateLiveActivity(s, resetDate());
    if (!alive) {
      setRunning(false);
      setError('Live Activity kapatılmış; yeniden Başlat\'a bas.');
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.titleRow}>
        <StateIcon state={state} size={40} />
        <Text style={styles.title}>Clawd</Text>
      </View>
      <Text style={styles.hint}>{STATES[state].hint}</Text>

      <View style={styles.grid}>
        {STATE_LIST.map((s) => (
          <Pressable key={s.key} onPress={() => pick(s.key)} style={[styles.chip, state === s.key && styles.chipOn]}>
            <StateIcon state={s.key} size={20} />
            <Text style={styles.chipText}>{s.label}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Limit yenilenme saati (isteğe bağlı)</Text>
      {loaded && (
        <TextInput
          value={reset}
          onChangeText={onChangeReset}
          placeholder="SS:DD"
          placeholderTextColor="#666"
          keyboardType="number-pad"
          maxLength={5}
          style={styles.input}
        />
      )}
      {loaded && TIME_RE.test(reset) && <Text style={styles.saved}>Kayıtlı: {reset}</Text>}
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 24 },
  saved: { color: '#6bd68d', fontSize: 13 },
  title: { color: '#fff', fontSize: 34, fontWeight: '700' },
  hint: { color: '#aaa', fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: '#222', borderWidth: 2, borderColor: 'transparent' },
  chipOn: { borderColor: '#d97757', backgroundColor: '#2d211c' },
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
