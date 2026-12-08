import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Image, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { STATES, ClawdState } from './src/states';
import { FRAMES, FRAME_MS } from './src/frames';
import { DEFAULTS, Settings, loadSettings, saveSettings } from './src/settings';
import {
  DisplayMode,
  fiveEndFrom,
  fmtLeft,
  formatDateTime,
  parseDateTime,
  pickTimers,
  rollWeekEnd,
} from './src/limits';
import { activitiesEnabled, configureNativeRelay, onTokens, pushTokens, upsertLiveActivity } from './src/liveActivity';
import { fetchState, register, relayConfigured, relayParams } from './src/relay';

const MODES: { key: DisplayMode; label: string }[] = [
  { key: 'auto', label: 'Otomatik' },
  { key: 'five', label: 'Sadece 5 sa' },
  { key: 'week', label: 'Sadece haftalık' },
];

/** Durum karelerini döngüyle oynatır (çalışma: zıplama, bekleme: yavaş sallanma). */
function ClawdView({ state }: { state: ClawdState }) {
  const frames = FRAMES[state];
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    if (frames.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % frames.length), FRAME_MS[state]);
    return () => clearInterval(t);
  }, [state, frames.length]);
  return <Image source={frames[i % frames.length]} style={styles.clawd} resizeMode="contain" fadeDuration={0} />;
}

export default function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [state, setState] = useState<ClawdState>('sleeping');
  const [relayAt, setRelayAt] = useState<number | null>(null);
  const [relayError, setRelayError] = useState('');
  const [weekInput, setWeekInput] = useState('');
  const [thresholdInput, setThresholdInput] = useState('24');
  const [now, setNow] = useState(Date.now());
  const [laError, setLaError] = useState('');

  // ---- ayarları yükle (uygulama kapanınca da korunur)
  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      setWeekInput(s.weekEnd ? formatDateTime(s.weekEnd) : '');
      setThresholdInput(String(s.weekThresholdH));
    });
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...(prev ?? DEFAULTS), ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  // ---- saat (sayaç önizlemesi ve eşik geçişi için)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // ---- durumu relay'den al (uygulama açıkken); asıl güncelleme push ile gelir
  const poll = useCallback(async () => {
    try {
      const r = await fetchState();
      if (!r) return;
      setState(r.state);
      setRelayAt(r.at);
      setRelayError('');
      if (r.fiveStart) {
        setSettings((prev) => {
          if (!prev || prev.fiveStart === r.fiveStart) return prev;
          const next = { ...prev, fiveStart: r.fiveStart };
          saveSettings(next);
          return next;
        });
      }
    } catch (e) {
      setRelayError(String((e as Error).message || e));
    }
  }, []);
  useEffect(() => {
    poll();
    const t = setInterval(poll, 15000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && poll());
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [poll]);

  // ---- türetilmiş sayaçlar
  const fiveEnd = settings ? fiveEndFrom(settings.fiveStart, now) : null;
  const weekEnd = settings ? rollWeekEnd(settings.weekEnd, now) : null;
  const timers = settings ? pickTimers(fiveEnd, weekEnd, settings.mode, settings.weekThresholdH, now) : null;
  // Görünürlük değiştiğinde (eşik geçişi, pencere bitişi) Live Activity yeniden çizilsin
  const visibilityKey = timers ? timers.expanded.map((t) => t.kind).join(',') : '';

  // ---- Live Activity: otomatik başlar ve güncellenir (Başlat butonu yok)
  useEffect(() => {
    if (!settings) return;
    upsertLiveActivity({ state, fiveEnd, weekEnd, mode: settings.mode, weekThresholdH: settings.weekThresholdH })
      .then((ok) => setLaError(ok ? '' : 'Canlı Etkinlik başlatılamadı: Ayarlar > Clawd > Canlı Etkinlikler açık mı?'))
      .catch((e) => setLaError(String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, fiveEnd, weekEnd, settings?.mode, settings?.weekThresholdH, visibilityKey]);

  // ---- token'ları ve ayarları relay'e bildir (uygulama kapalıyken push için)
  const lastReg = useRef('');
  const doRegister = useCallback(() => {
    if (!settings || !relayConfigured()) return;
    const t = pushTokens();
    const body = {
      activityToken: t.activity,
      pushToStartToken: t.pushToStart,
      weekEnd: settings.weekEnd,
      mode: settings.mode,
      weekThresholdH: settings.weekThresholdH,
      fiveStart: settings.fiveStart,
    };
    const sig = JSON.stringify(body);
    if (sig === lastReg.current) return;
    register(body)
      .then(() => (lastReg.current = sig))
      .catch((e) => setRelayError(String((e as Error).message || e)));
  }, [settings]);
  useEffect(() => {
    if (relayConfigured()) configureNativeRelay(relayParams().url, relayParams().key);
  }, []);
  useEffect(() => {
    doRegister();
    const t = setTimeout(doRegister, 4000); // token biraz geç gelebilir
    const off = onTokens(doRegister);
    return () => {
      clearTimeout(t);
      off();
    };
  }, [doRegister]);

  const weekParsed = useMemo(() => (weekInput.trim() ? parseDateTime(weekInput) : null), [weekInput]);

  if (!settings) return <SafeAreaView style={styles.root} />;

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <ClawdView state={state} />
          <Text style={[styles.stateLabel, { color: STATES[state].color }]}>{STATES[state].label}</Text>
          <Text style={styles.hint}>{STATES[state].hint}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Dinamik adada</Text>
          {timers && timers.expanded.length > 0 ? (
            <>
              <Text style={styles.row}>
                Compact: {timers.compact ? `${timers.compact.kind}  ${fmtLeft(timers.compact.end - now)}` : '—'}
              </Text>
              <Text style={styles.row}>
                Expanded: {timers.expanded.map((t) => `${t.kind} ${fmtLeft(t.end - now)}`).join('  ·  ')}
              </Text>
            </>
          ) : (
            <Text style={styles.muted}>Şu an gösterilecek sayaç yok.</Text>
          )}
          {!!laError && <Text style={styles.error}>{laError}</Text>}
          {!activitiesEnabled() && !laError && <Text style={styles.muted}>Canlı Etkinlikler kapalı.</Text>}
        </View>

        <Text style={styles.section}>Ayarlar</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>5 saatlik limit</Text>
          <Text style={styles.muted}>
            Claude Code'daki ilk aktiviteyle otomatik başlar ve 5 saat sayar. Haftalık sayaçtan bağımsızdır.
          </Text>
          <Text style={styles.row}>
            {fiveEnd ? `Kalan: ${fmtLeft(fiveEnd - now)}  (bitiş ${formatDateTime(fiveEnd)})` : 'Aktif pencere yok'}
          </Text>
          <Pressable style={styles.smallBtn} onPress={() => update({ fiveStart: Date.now() })}>
            <Text style={styles.smallBtnText}>Pencere şimdi başladı</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Haftalık limit</Text>
          <Text style={styles.muted}>Bitiş tarih-saatini bir kez gir; her hafta kendiliğinden yenilenir.</Text>
          <TextInput
            value={weekInput}
            onChangeText={(v) => {
              setWeekInput(v);
              const p = v.trim() ? parseDateTime(v) : null;
              if (!v.trim()) update({ weekEnd: null });
              else if (p) update({ weekEnd: p });
            }}
            placeholder="GG.AA.YYYY SS:DD"
            placeholderTextColor="#555"
            keyboardType="numbers-and-punctuation"
            style={styles.input}
          />
          {weekInput.trim() !== '' && !weekParsed && <Text style={styles.error}>Biçim: 14.12.2026 18:00</Text>}
          {weekEnd && <Text style={styles.row}>Kalan: {fmtLeft(weekEnd - now)}  (bitiş {formatDateTime(weekEnd)})</Text>}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Gösterim modu</Text>
          <View style={styles.segment}>
            {MODES.map((m) => (
              <Pressable
                key={m.key}
                onPress={() => update({ mode: m.key })}
                style={[styles.segBtn, settings.mode === m.key && styles.segOn]}
              >
                <Text style={styles.segText}>{m.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.muted}>
            Otomatik: 5 saatlik sayaç aktifken o gösterilir; haftalık sayaç kalan süre eşiğin altına düşünce görünür.
            İkisi birden gerekirse 5 saatlik compact'ta, haftalık expanded'da.
          </Text>
          <View style={styles.inline}>
            <Text style={styles.row}>Haftalık eşik (saat):</Text>
            <TextInput
              value={thresholdInput}
              onChangeText={(v) => {
                const clean = v.replace(/[^0-9]/g, '').slice(0, 3);
                setThresholdInput(clean);
                const n = Number(clean);
                if (n > 0) update({ weekThresholdH: n });
              }}
              keyboardType="number-pad"
              style={[styles.input, styles.smallInput]}
            />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Otomatik durum (relay)</Text>
          {relayConfigured() ? (
            <Text style={styles.row}>
              {relayError
                ? `Bağlantı hatası: ${relayError}`
                : relayAt
                  ? `Bağlı · son olay ${new Date(relayAt).toLocaleTimeString('tr-TR')}`
                  : 'Bağlanıyor…'}
            </Text>
          ) : (
            <Text style={styles.muted}>
              Relay yapılandırılmamış: durum Claude Code hook'larından gelemez. README'deki Faz 3 kurulumuna bak.
            </Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0b0d' },
  scroll: { padding: 20, gap: 14, paddingBottom: 60 },
  hero: { alignItems: 'center', marginTop: 8 },
  clawd: { width: 260, height: 260 },
  stateLabel: { fontSize: 26, fontWeight: '800', marginTop: 4 },
  hint: { color: '#9a9aa2', fontSize: 14, marginTop: 2 },
  section: { color: '#fff', fontSize: 20, fontWeight: '700', marginTop: 8 },
  card: { backgroundColor: '#16161a', borderRadius: 16, padding: 14, gap: 8 },
  cardTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  row: { color: '#e6e6ea', fontSize: 15 },
  muted: { color: '#8a8a92', fontSize: 13 },
  error: { color: '#ff6b6b', fontSize: 13 },
  input: { backgroundColor: '#222228', color: '#fff', borderRadius: 10, padding: 12, fontSize: 16 },
  smallInput: { width: 80, textAlign: 'center' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  segment: { flexDirection: 'row', gap: 8 },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: '#222228', alignItems: 'center' },
  segOn: { backgroundColor: '#d97757' },
  segText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  smallBtn: { alignSelf: 'flex-start', backgroundColor: '#2a2a31', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
  smallBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
});
