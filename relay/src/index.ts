// Clawd relay: Claude Code hook olaylarını durum makinesine çevirir ve Live Activity'yi
// APNs üzerinden günceller (uygulama kapalıyken de). Tek kullanıcılık: tek Durable Object.
//
//   POST /hook          Authorization: Bearer HOOK_KEY   {event, notification_type?, error?}
//   POST /app/register  Authorization: Bearer APP_KEY    {activityToken?, pushToStartToken?, weekEnd?, mode?, weekThresholdH?, fiveStart?}
//   GET  /app/state     Authorization: Bearer APP_KEY    -> {state, fiveStart, at, push}
//   GET  /health
import { DurableObject } from 'cloudflare:workers';

export interface Env {
  CLAWD: DurableObjectNamespace<ClawdState>;
  HOOK_KEY: string;
  APP_KEY: string;
  APNS_KEY_P8?: string;
  APNS_KEY_ID?: string;
  APNS_TEAM_ID?: string;
  APNS_BASE: string;
  APNS_TOPIC: string;
}

type State = 'working' | 'waiting' | 'sleeping' | 'missed' | 'sad' | 'question';
const LABEL: Record<State, string> = {
  working: 'Çalışıyor',
  waiting: 'Bekliyor',
  sleeping: 'Uyuyor',
  missed: 'Özledi',
  sad: 'Bir sorun var',
  question: 'Soru var',
};

const S = 1000;
const MIN = 60 * S;
const HOUR = 60 * MIN;
const FIVE_H = 5 * HOUR;
const WEEK = 7 * 24 * HOUR;
// Zaman eşikleri
const LONG_TOOL = 90 * S; // tek araç bu kadar sürerse "uzun iş": Bekliyor (uyuklama)
const QUIET_WORK = 10 * MIN; // çalışırken hiç olay gelmezse Bekliyor
const SLEEP_AFTER = 30 * MIN; // iş bittikten sonra bu kadar boşta: Uyuyor
const MISS_AFTER = 18 * HOUR; // çok uzun ara: Özledi
const SAD_FOR = 2 * HOUR; // hata yüzü en fazla bu kadar kalır, sonra Uyuyor
// iOS bir Live Activity'yi en fazla 8 saat canlı tutar; sonra yenisi push-to-start ile açılır.
const ACTIVITY_LIFE = 8 * HOUR - 10 * MIN;

interface Data {
  state: State;
  stateAt: number;
  lastActivity: number; // son "iş" olayı
  fiveStart: number | null;
  toolAt: number | null; // açık PreToolUse
  activityToken: string | null;
  activityAt: number | null; // token'ın ilk geldiği an
  startedAt: number | null; // son push-to-start
  pushToStartToken: string | null;
  weekEnd: number | null; // ms
  mode: 'auto' | 'five' | 'week';
  weekThresholdH: number;
  lastSig: string | null;
  lastPushAt: number | null;
  lastPushResult: string | null;
}

const INITIAL: Data = {
  state: 'sleeping',
  stateAt: 0,
  lastActivity: 0,
  fiveStart: null,
  toolAt: null,
  activityToken: null,
  activityAt: null,
  startedAt: null,
  pushToStartToken: null,
  weekEnd: null,
  mode: 'auto',
  weekThresholdH: 24,
  lastSig: null,
  lastPushAt: null,
  lastPushResult: null,
};

function safeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

function authed(req: Request, key: string | undefined): boolean {
  if (!key) return false;
  const h = req.headers.get('authorization') ?? '';
  return h.startsWith('Bearer ') && safeEqual(h.slice(7), key);
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const stub = env.CLAWD.get(env.CLAWD.idFromName('main'));
    try {
      if (url.pathname === '/health') return json({ ok: true });
      if (url.pathname === '/hook' && req.method === 'POST') {
        if (!authed(req, env.HOOK_KEY)) return json({ error: 'unauthorized' }, 401);
        const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
        const event = typeof body.event === 'string' ? body.event : '';
        if (!event) return json({ error: 'event required' }, 400);
        return json(
          await stub.hook({
            event,
            notification_type: typeof body.notification_type === 'string' ? body.notification_type : undefined,
            error: typeof body.error === 'string' ? body.error : undefined,
          }),
        );
      }
      if (url.pathname === '/app/register' && req.method === 'POST') {
        if (!authed(req, env.APP_KEY)) return json({ error: 'unauthorized' }, 401);
        const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
        return json(await stub.register(body));
      }
      if (url.pathname === '/app/state' && req.method === 'GET') {
        if (!authed(req, env.APP_KEY)) return json({ error: 'unauthorized' }, 401);
        return json(await stub.snapshot());
      }
      return json({ error: 'not found' }, 404);
    } catch (e) {
      // Ayrıntıyı (token vb.) dışarı sızdırma.
      console.log('relay error', (e as Error).name);
      return json({ error: 'internal' }, 500);
    }
  },
};

export class ClawdState extends DurableObject<Env> {
  private d: Data | null = null;
  private jwt: { token: string; at: number } | null = null;

  private async load(): Promise<Data> {
    if (!this.d) this.d = { ...INITIAL, ...((await this.ctx.storage.get<Data>('d')) ?? {}) };
    return this.d;
  }
  private async save() {
    if (this.d) await this.ctx.storage.put('d', this.d);
  }

  private setState(d: Data, s: State, now: number) {
    if (d.state !== s) {
      d.state = s;
      d.stateAt = now;
    }
  }

  async hook(h: { event: string; notification_type?: string; error?: string }) {
    const d = await this.load();
    const now = Date.now();
    const activity = () => {
      d.lastActivity = now;
      // 5 saatlik pencere ilk etkinlikle başlar; süresi dolmuşsa yeni etkinlik yenisini açar.
      if (d.fiveStart === null || now >= d.fiveStart + FIVE_H) d.fiveStart = now;
    };
    switch (h.event) {
      case 'UserPromptSubmit':
      case 'SubagentStart':
        activity();
        d.toolAt = null;
        this.setState(d, 'working', now);
        break;
      case 'PreToolUse':
        activity();
        d.toolAt = now;
        this.setState(d, 'working', now);
        break;
      case 'PostToolUse':
      case 'PostToolUseFailure':
        activity();
        d.toolAt = null;
        this.setState(d, 'working', now);
        break;
      case 'PermissionRequest':
        d.toolAt = null;
        this.setState(d, 'question', now);
        break;
      case 'Notification':
        if (h.notification_type === 'permission_prompt' || h.notification_type === 'elicitation_dialog') {
          d.toolAt = null;
          this.setState(d, 'question', now);
        }
        break;
      case 'Stop':
        d.toolAt = null;
        d.lastActivity = now;
        this.setState(d, 'waiting', now);
        break;
      case 'StopFailure':
        d.toolAt = null;
        d.lastActivity = now;
        this.setState(d, 'sad', now);
        break;
      case 'SessionEnd':
        d.toolAt = null;
        if (d.state === 'working') this.setState(d, 'waiting', now);
        break;
      default:
        break; // SessionStart, SubagentStop vb.: durum değişmez
    }
    await this.settle(now);
    return { state: d.state };
  }

  async register(b: Record<string, unknown>) {
    const d = await this.load();
    const now = Date.now();
    const str = (v: unknown) => (typeof v === 'string' && /^[0-9a-f]{16,256}$/i.test(v) ? v : undefined);
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
    const at = str(b.activityToken);
    if (at && at !== d.activityToken) {
      d.activityToken = at;
      d.activityAt = now;
      d.startedAt = null;
      d.lastSig = null; // yeni aktivite: bir sonraki güncellemeyi mutlaka gönder
    }
    const pst = str(b.pushToStartToken);
    if (pst) d.pushToStartToken = pst;
    if (b.weekEnd === null) d.weekEnd = null;
    else if (num(b.weekEnd)) d.weekEnd = num(b.weekEnd)!;
    if (b.mode === 'auto' || b.mode === 'five' || b.mode === 'week') d.mode = b.mode;
    const th = num(b.weekThresholdH);
    if (th && th > 0 && th <= 24 * 7) d.weekThresholdH = th;
    const fs = num(b.fiveStart);
    // Uygulamadaki "pencere şimdi başladı" düğmesi: daha yeni bir başlangıç kabul edilir.
    if (fs && fs <= now + MIN && (d.fiveStart === null || fs > d.fiveStart)) d.fiveStart = fs;
    await this.settle(now);
    return this.snapshot();
  }

  async snapshot() {
    const d = await this.load();
    return {
      state: d.state,
      fiveStart: d.fiveStart,
      at: d.stateAt,
      push: {
        configured: !!(this.env.APNS_KEY_P8 && this.env.APNS_KEY_ID && this.env.APNS_TEAM_ID),
        activity: !!d.activityToken,
        pushToStart: !!d.pushToStartToken,
        lastAt: d.lastPushAt,
        lastResult: d.lastPushResult,
      },
    };
  }

  async alarm() {
    await this.load();
    await this.settle(Date.now());
  }

  // Zamanla değişen geçişleri uygula, gerekirse push gönder, sonraki alarmı kur.
  private async settle(now: number) {
    const d = await this.load();
    if (d.weekEnd !== null && d.weekEnd <= now) {
      d.weekEnd += Math.ceil((now - d.weekEnd + 1) / WEEK) * WEEK;
    }
    if (d.state === 'working') {
      if (d.toolAt !== null && now - d.toolAt >= LONG_TOOL) this.setState(d, 'waiting', now);
      else if (d.toolAt === null && now - d.lastActivity >= QUIET_WORK) this.setState(d, 'waiting', now);
    }
    if (d.state === 'waiting' && d.toolAt === null && now - d.lastActivity >= SLEEP_AFTER) this.setState(d, 'sleeping', now);
    if (d.state === 'sad' && now - d.stateAt >= SAD_FOR) this.setState(d, 'sleeping', now);
    if (d.state === 'sleeping' && d.lastActivity > 0 && now - d.lastActivity >= MISS_AFTER) this.setState(d, 'missed', now);

    try {
      await this.maybePush(d, now);
    } catch (e) {
      // Push hatası durum kaydını engellemesin; bir sonraki olayda/alarmda yeniden denenir.
      d.lastPushAt = now;
      d.lastPushResult = 'error:' + (e as Error).name;
      console.log('push error', (e as Error).name);
    }
    await this.save();

    const next: number[] = [];
    if (d.state === 'working') next.push(d.toolAt !== null ? d.toolAt + LONG_TOOL : d.lastActivity + QUIET_WORK);
    if (d.state === 'waiting') next.push(d.lastActivity + SLEEP_AFTER);
    if (d.state === 'sad') next.push(d.stateAt + SAD_FOR);
    if (d.state === 'sleeping' && d.lastActivity > 0) next.push(d.lastActivity + MISS_AFTER);
    if (d.fiveStart !== null && d.fiveStart + FIVE_H > now) next.push(d.fiveStart + FIVE_H + S);
    if (d.weekEnd !== null) {
      const cross = d.weekEnd - d.weekThresholdH * HOUR;
      next.push(cross > now ? cross + S : d.weekEnd + S);
    }
    const future = next.filter((t) => t > now);
    if (future.length) await this.ctx.storage.setAlarm(Math.min(...future));
    else await this.ctx.storage.deleteAlarm();
  }

  private contentState(d: Data, now: number) {
    const fiveEnd = d.fiveStart !== null && d.fiveStart + FIVE_H > now ? (d.fiveStart + FIVE_H) / 1000 : 0;
    return {
      state: d.state,
      label: LABEL[d.state],
      fiveEnd,
      weekEnd: d.weekEnd !== null ? d.weekEnd / 1000 : 0,
      mode: d.mode,
      weekThresholdH: d.weekThresholdH,
    };
  }

  // Adadaki görünümü değiştiren her şey imzaya girer: durum, aktif sayaçlar, haftalık görünürlük.
  private signature(d: Data, now: number) {
    const cs = this.contentState(d, now);
    const weekVisible = cs.weekEnd > 0 && cs.weekEnd * 1000 - now < d.weekThresholdH * HOUR;
    return JSON.stringify([cs, weekVisible]);
  }

  private async maybePush(d: Data, now: number) {
    if (!(this.env.APNS_KEY_P8 && this.env.APNS_KEY_ID && this.env.APNS_TEAM_ID)) return;
    if (d.activityToken && d.activityAt !== null && now - d.activityAt > ACTIVITY_LIFE) {
      d.activityToken = null; // iOS süresi dolan aktiviteyi kapatmıştır
      d.lastSig = null;
    }
    if (!d.activityToken && !d.pushToStartToken) return;
    const sig = this.signature(d, now);
    if (sig === d.lastSig) return;
    const cs = this.contentState(d, now);
    const ts = Math.floor(now / 1000);
    const urgent = d.state === 'question' || d.state === 'sad';
    let result = 'skip';
    if (d.activityToken) {
      const r = await this.send(d.activityToken, { aps: { timestamp: ts, event: 'update', 'content-state': cs } }, urgent ? 10 : 5);
      result = 'update:' + r.status;
      if (r.status === 410 || (r.status === 400 && /BadDeviceToken|ExpiredToken/.test(r.reason))) d.activityToken = null;
    }
    if (!d.activityToken && d.pushToStartToken && d.startedAt !== null && now - d.startedAt < ACTIVITY_LIFE) {
      // Başlatıldı; yeni aktivitenin token'ı (uygulama arka planda uyandırılınca) bekleniyor.
      // Tekrar "start" göndermek adada ikinci bir aktivite açardı.
      result += ' await-token';
    } else if (!d.activityToken && d.pushToStartToken) {
      // Aktivite yoksa (uygulama hiç açılmadı ya da kapatıldı) push-to-start (iOS 17.2+).
      const r = await this.send(
        d.pushToStartToken,
        {
          aps: {
            timestamp: ts,
            event: 'start',
            'content-state': cs,
            'attributes-type': 'ClawdAttributes',
            attributes: { name: 'Clawd' },
            'input-push-token': 1,
            alert: { title: 'Clawd', body: cs.label },
          },
        },
        10,
      );
      result += ' start:' + r.status;
      if (r.status === 200) d.startedAt = now;
      if (r.status === 410 || (r.status === 400 && /BadDeviceToken|ExpiredToken/.test(r.reason))) d.pushToStartToken = null;
    }
    d.lastPushAt = now;
    d.lastPushResult = result;
    if (/:200/.test(result)) d.lastSig = sig;
  }

  private async send(token: string, payload: unknown, priority: 5 | 10): Promise<{ status: number; reason: string }> {
    const jwt = await this.providerToken();
    const res = await fetch(`${this.env.APNS_BASE}/3/device/${token}`, {
      method: 'POST',
      headers: {
        authorization: `bearer ${jwt}`,
        'apns-push-type': 'liveactivity',
        'apns-topic': this.env.APNS_TOPIC,
        'apns-priority': String(priority),
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    let reason = '';
    if (res.status !== 200) {
      reason = String(((await res.json().catch(() => ({}))) as { reason?: string }).reason ?? '');
      if (res.status === 403 && reason === 'ExpiredProviderToken') this.jwt = null;
      console.log('apns', res.status, reason); // token/anahtar asla loglanmaz
    }
    return { status: res.status, reason };
  }

  // APNs sağlayıcı JWT'si (ES256). 20-60 dk arası yenilenmeli; 45 dk önbellek.
  private async providerToken(): Promise<string> {
    const now = Date.now();
    if (this.jwt && now - this.jwt.at < 45 * MIN) return this.jwt.token;
    const pem = this.env.APNS_KEY_P8!.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
    const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const b64u = (buf: ArrayBuffer | Uint8Array) =>
      btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    const enc = (o: unknown) => b64u(new TextEncoder().encode(JSON.stringify(o)));
    const head = enc({ alg: 'ES256', kid: this.env.APNS_KEY_ID });
    const claims = enc({ iss: this.env.APNS_TEAM_ID, iat: Math.floor(now / 1000) });
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${head}.${claims}`));
    this.jwt = { token: `${head}.${claims}.${b64u(sig)}`, at: now };
    return this.jwt.token;
  }
}
