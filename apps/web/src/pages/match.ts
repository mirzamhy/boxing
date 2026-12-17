import {
  JOINTS,
  RULES,
  calibrate,
  createBot,
  createDistanceMeter,
  createPunchDetector,
  distanceFromShoulder,
  inReach,
  isGuard,
  zoneOf,
  type Calibration,
  type PoseFrame,
  type PunchDetector,
  type PunchKind,
  type Side,
  type V3,
} from '@jotos/shared';
import { cameraErrorMessage, openCamera, stopCamera } from '../camera/camera';
import { createPoseTracker, type PoseTracker } from '../camera/pose-tracker';
import { KIND_LABEL, fitCanvas } from '../game/draw';
import { drawSkeleton } from '../game/skeleton';
import { createMatchScene, type MatchScene } from '../match/scene';

// Tanding dari mata sendiri melawan bot (docs/konsep-1v1.md bagian 4).
// ?video=/local/x.mp4 memakai rekaman.
const BOT_MODEL = '/models/petinju-biru.glb';
const G = RULES.ring;
const S_M = RULES.room.shoulderM; // satu lebar bahu dalam meter
const CALIB_FRAMES = 30;
const COUNTDOWN_MS = 3000;
// Sarung di layar: sedikit di bawah dan di depan mata, supaya lawan tetap terlihat.
const GLOVE_DROP = 0.24;
const GLOVE_FRONT = 0.4;
const PUNCH_IN_MS = 90;
const PUNCH_HOLD_MS = 110;
const PUNCH_OUT_MS = 200;

type Phase = 'loading' | 'calib' | 'countdown' | 'fight' | 'over';

const clamp = (n: number, m: number) => Math.max(-m, Math.min(m, n));

function punchWeight(age: number): number {
  if (age < 0) return 0;
  if (age < PUNCH_IN_MS) return age / PUNCH_IN_MS;
  if (age < PUNCH_IN_MS + PUNCH_HOLD_MS) return 1;
  const out = (age - PUNCH_IN_MS - PUNCH_HOLD_MS) / PUNCH_OUT_MS;
  return out >= 1 ? 0 : 1 - out * out;
}

export function mountMatch(root: HTMLElement): () => void {
  const video = new URLSearchParams(location.search).get('video');
  root.innerHTML = `
    <main class="fight">
      <canvas id="view" class="fight-view"></canvas>
      <div class="fight-vignette" id="vignette"></div>
      <header class="fight-hud">
        <div class="fight-hp"><span>KAMU</span><div class="bar"><i id="hp-me"></i></div></div>
        <div class="fight-clock"><strong id="clock">1:30</strong><span id="read">baca –</span></div>
        <div class="fight-hp enemy"><span>BOT BIRU</span><div class="bar"><i id="hp-bot"></i></div></div>
      </header>
      <p class="fight-banner" id="banner" aria-live="polite">Memuat ring…</p>
      <p class="fight-flash" id="flash"></p>
      <div class="fight-pip"><video id="video" muted playsinline></video><canvas id="pip"></canvas></div>
      <canvas class="fight-map" id="map" width="180" height="120" aria-label="Peta ring dari atas"></canvas>
      <a class="btn fight-exit" href="/" data-link>Keluar</a>
      <div class="fight-over" id="over" hidden>
        <h2 id="over-title"></h2>
        <p id="over-text"></p>
        <div class="hud-actions">
          <a class="btn btn-primary" href="${location.pathname + location.search}" data-link>Main lagi</a>
          <a class="btn" href="/" data-link>Beranda</a>
        </div>
      </div>
    </main>`;

  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const view = $<HTMLCanvasElement>('#view');
  const el = $<HTMLVideoElement>('#video');
  const pip = $<HTMLCanvasElement>('#pip');
  const pipCtx = pip.getContext('2d')!;
  const map = $<HTMLCanvasElement>('#map');
  const mapCtx = map.getContext('2d')!;
  const banner = $('#banner');
  const flashEl = $('#flash');
  const vignette = $('#vignette');

  let phase: Phase = 'loading';
  let stage: MatchScene | null = null;
  let tracker: PoseTracker | null = null;
  let stream: MediaStream | null = null;
  let stopped = false;
  let raf = 0;
  let lastVideoTime = -1;

  const calibFrames: PoseFrame[] = [];
  let calib: Calibration | null = null;
  let detector: PunchDetector | null = null;
  let d0 = 2;
  const meter = createDistanceMeter();
  const bot = createBot();
  let phaseStart = 0;
  let hpMe: number = RULES.match.hp;
  let hpBot: number = RULES.match.hp;
  const stats = { thrown: 0, landed: 0, botThrown: 0, dodged: 0, blocked: 0, counters: 0 };

  // Kepala pemain di ring (meter) dan sarungnya.
  const head: V3 = { x: 0, y: 1.6, z: G.startGapM };
  const wrist: Record<Side, { x: number; y: number }> = { left: { x: -0.15, y: -0.05 }, right: { x: 0.15, y: -0.05 } };
  const myPunch: Partial<Record<Side, { kind: PunchKind; start: number }>> = {};
  let guard = false;

  function flash(text: string, tone: 'ok' | 'warn' | 'gold' | 'bad'): void {
    flashEl.textContent = text;
    flashEl.className = `fight-flash show ${tone}`;
    requestAnimationFrame(() => (flashEl.className = `fight-flash ${tone}`));
  }

  function setHp(): void {
    $('#hp-me').style.width = `${Math.max(0, hpMe)}%`;
    $('#hp-bot').style.width = `${Math.max(0, hpBot)}%`;
    $('#read').textContent = stats.botThrown ? `baca ${Math.round((100 * stats.dodged) / stats.botThrown)}%` : 'baca –';
  }

  function readPlayer(f: PoseFrame): void {
    if (!calib || !stage) return;
    const { nose } = f.j;
    const S = calib.shoulderImg;
    const d = meter(f);
    if (nose.v >= RULES.room.minVisibility) {
      head.x = clamp(((nose.ix - calib.noseX) / S) * S_M, G.halfWidthM);
      head.y = stage.bot.noseY + clamp((-(nose.iy - calib.noseY) / S) * S_M, 0.6);
    }
    if (d !== null) head.z = G.startGapM - clamp(d0 - d, G.maxStepM);
    // Badan tidak bisa menembus lawan.
    head.z = Math.max(head.z, bot.view().z + G.minGapM);
    for (const side of ['left', 'right'] as const) {
      const w = f.j[side === 'left' ? 'lWrist' : 'rWrist'];
      if (w.v < 0.3) continue;
      // Kiri-kanan gambar sudah searah kanan pemain (ix naik ke kanan pemain).
      wrist[side] = { x: ((w.ix - nose.ix) / S) * S_M, y: (-(w.iy - nose.iy) / S) * S_M };
    }
    guard = isGuard(f, calib);
  }

  function gloves(now: number, botHead: V3): Record<Side, V3> {
    const out = {} as Record<Side, V3>;
    for (const side of ['left', 'right'] as const) {
      const w = wrist[side];
      const rest = { x: head.x + w.x * 1.3, y: head.y + Math.min(w.y, 0) * 0.8 - GLOVE_DROP, z: head.z - GLOVE_FRONT };
      const p = myPunch[side];
      const k = p ? punchWeight(now - p.start) : 0;
      if (k <= 0) {
        out[side] = rest;
        continue;
      }
      // Pukulan dibantu animasi: sarung menuju wajah lawan, sejauh jangkauan.
      const reach = Math.min(head.z - botHead.z - 0.1, 0.7);
      const hookSide = side === 'left' ? -1 : 1;
      const tip = {
        x: botHead.x * 0.6 + head.x * 0.4 + (p!.kind === 'hook' ? hookSide * 0.08 : 0),
        y: botHead.y - (p!.kind === 'uppercut' ? 0.05 : 0.02),
        z: head.z - Math.max(GLOVE_FRONT, reach),
      };
      out[side] = { x: rest.x + (tip.x - rest.x) * k, y: rest.y + (tip.y - rest.y) * k, z: rest.z + (tip.z - rest.z) * k };
    }
    return out;
  }

  function myHits(f: PoseFrame, now: number): void {
    if (!detector) return;
    for (const e of detector.update(f)) {
      myPunch[e.hand] = { kind: e.kind, start: now };
      if (phase !== 'fight') continue;
      stats.thrown += 1;
      const gap = head.z - bot.view().z;
      if (!inReach(e.kind, gap)) {
        flash(e.kind === 'straight' ? 'KEJAUHAN' : `${KIND_LABEL[e.kind]}: MAJU DULU`, 'warn');
        continue;
      }
      const r = bot.receive();
      let dmg = RULES.damage.base[e.kind] * e.power;
      if (r.blocked) dmg *= RULES.damage.guardHead;
      if (r.counter) dmg *= G.counter;
      hpBot -= Math.round(dmg * 10) / 10;
      stats.landed += r.blocked ? 0 : 1;
      if (r.counter) stats.counters += 1;
      if (!r.blocked) stage!.botHit();
      flash(r.counter ? 'MENDARAT DULUAN!' : r.blocked ? 'DITAHAN' : `${KIND_LABEL[e.kind]} KENA`, r.counter ? 'gold' : r.blocked ? 'warn' : 'ok');
      setHp();
    }
  }

  function botTurn(now: number): void {
    if (!stage) return;
    for (const e of bot.update(now, head, stage.bot.noseY)) {
      if (e.type === 'throw') stage.botPunch(e.hand, e.kind);
      if (e.type !== 'land' || phase !== 'fight') continue;
      stats.botThrown += 1;
      if (!e.hit) {
        stats.dodged += 1;
        flash('LEWAT', 'ok');
      } else if (guard) {
        stats.blocked += 1;
        hpMe -= RULES.damage.base[e.kind] * 0.8 * RULES.damage.guardHead;
        flash('DITAHAN GUARD', 'warn');
        stage.shake();
      } else {
        hpMe -= RULES.damage.base[e.kind] * 0.8;
        flash(`KENA ${KIND_LABEL[e.kind]}`, 'bad');
        stage.shake();
        vignette.className = 'fight-vignette show';
        requestAnimationFrame(() => (vignette.className = 'fight-vignette'));
      }
      setHp();
    }
  }

  function drawMap(): void {
    const W = map.width;
    const H = map.height;
    const px = 60; // piksel per meter
    const botZ = bot.view().z;
    const gap = head.z - botZ;
    const toX = (x: number) => W / 2 + x * px;
    const toY = (z: number) => 18 + (z - botZ) * px;
    mapCtx.clearRect(0, 0, W, H);
    mapCtx.fillStyle = 'rgba(14,15,18,0.75)';
    mapCtx.fillRect(0, 0, W, H);
    // Pita jarak dari bot: dekat (merah), jab (kuning), jauh (abu).
    const bands: [number, number, string][] = [
      [0, G.closeMaxM, 'rgba(215,38,61,0.28)'],
      [G.closeMaxM, G.jabMaxM, 'rgba(242,183,5,0.28)'],
    ];
    for (const [a, b, c] of bands) {
      mapCtx.fillStyle = c;
      mapCtx.fillRect(toX(-G.halfWidthM), toY(botZ + a), G.halfWidthM * 2 * px, (b - a) * px);
    }
    // Kotak lantai pemain dan garis slip.
    mapCtx.strokeStyle = 'rgba(59,178,115,0.8)';
    mapCtx.setLineDash([4, 3]);
    mapCtx.strokeRect(toX(-G.halfWidthM), toY(G.startGapM - G.maxStepM), G.halfWidthM * 2 * px, G.maxStepM * 2 * px);
    mapCtx.setLineDash([]);
    mapCtx.fillStyle = '#2F6FDB';
    mapCtx.beginPath();
    mapCtx.arc(toX(0), toY(botZ), 6, 0, Math.PI * 2);
    mapCtx.fill();
    const edge = Math.abs(head.x) > G.halfWidthM * 0.85 || Math.abs(G.startGapM - head.z) > G.maxStepM * 0.85;
    mapCtx.fillStyle = edge && Math.floor(performance.now() / 200) % 2 ? '#FFFFFF' : '#D7263D';
    mapCtx.beginPath();
    mapCtx.arc(toX(head.x), toY(head.z), 6, 0, Math.PI * 2);
    mapCtx.fill();
    mapCtx.fillStyle = '#EDE6D6';
    mapCtx.font = '600 12px Inter, system-ui, sans-serif';
    const zone = zoneOf(gap);
    mapCtx.fillText(`${gap.toFixed(2).replace('.', ',')} m · ${zone === 'jab' ? 'jarak jab' : zone}`, 8, H - 8);
  }

  function calibrateFrom(f: PoseFrame, now: number): void {
    if (!JOINTS.every((k) => f.j[k].v >= RULES.calib.minVisibility)) {
      calibFrames.length = 0;
      banner.textContent = 'Berdiri di garis start, badan sampai pinggul terlihat, angkat guard.';
      return;
    }
    calibFrames.push(f);
    banner.textContent = `Tahan… ${Math.round((100 * calibFrames.length) / CALIB_FRAMES)}%`;
    if (calibFrames.length < CALIB_FRAMES) return;
    try {
      calib = calibrate(calibFrames);
      detector = createPunchDetector(calib);
      d0 = distanceFromShoulder(calib.shoulderImg);
      phase = 'countdown';
      phaseStart = now;
    } catch {
      calibFrames.length = 0;
    }
  }

  function finish(): void {
    phase = 'over';
    banner.hidden = true;
    const win = hpBot < hpMe;
    $('#over-title').textContent = hpMe <= 0 ? 'KO' : hpBot <= 0 ? 'MENANG KO' : win ? 'MENANG ANGKA' : hpBot === hpMe ? 'SERI' : 'KALAH ANGKA';
    $('#over-text').textContent =
      `Pukulanmu kena ${stats.landed} dari ${stats.thrown}, ${stats.counters} mendarat duluan. ` +
      `Pukulan bot: ${stats.dodged} kamu hindari, ${stats.blocked} kamu tahan, dari ${stats.botThrown}.`;
    $('#over').hidden = false;
  }

  function loop(t: number): void {
    if (stopped) return;
    raf = requestAnimationFrame(loop);
    if (!stage || !tracker) return;
    const box = view.parentElement!;
    stage.resize(box.clientWidth, box.clientHeight);
    fitCanvas(pip, pip.parentElement!);
    if (el.readyState >= 2 && el.currentTime !== lastVideoTime) {
      lastVideoTime = el.currentTime;
      const f = tracker.detect(el, t);
      if (f) {
        pipCtx.clearRect(0, 0, pip.width, pip.height);
        drawSkeleton(pipCtx, tracker.skeleton(), { guard: null, punch: null });
        if (phase === 'calib') calibrateFrom(f, t);
        else {
          readPlayer(f);
          myHits(f, t);
        }
      }
    }
    if (phase === 'countdown') {
      const left = COUNTDOWN_MS - (t - phaseStart);
      banner.textContent = left > 0 ? String(Math.ceil(left / 1000)) : 'MULAI!';
      if (left <= 0) {
        phase = 'fight';
        phaseStart = t;
        setTimeout(() => phase === 'fight' && (banner.hidden = true), 700);
      }
    }
    if (phase === 'fight' || phase === 'countdown') botTurn(t);
    if (phase === 'fight') {
      const left = Math.max(0, G.roundMs - (t - phaseStart));
      $('#clock').textContent = `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`;
      if (left === 0 || hpMe <= 0 || hpBot <= 0) finish();
    }
    const bv = bot.view();
    stage.setBot(bv, t);
    const botHead = { x: 0, y: stage.bot.noseY, z: bv.z };
    stage.setPlayer(head, gloves(t, botHead));
    drawMap();
    stage.render();
  }

  (async () => {
    try {
      [stage, tracker] = await Promise.all([createMatchScene(view, BOT_MODEL), createPoseTracker()]);
      if (stopped) return;
      head.y = stage.bot.noseY;
      if (video) {
        el.src = video;
        el.loop = true;
        await el.play();
      } else {
        stream = await openCamera(el);
      }
      if (stopped) return;
      phase = 'calib';
      banner.textContent = 'Berdiri di garis start dan angkat guard.';
      setHp();
      raf = requestAnimationFrame(loop);
    } catch (e) {
      console.error(e);
      banner.textContent = /Tulang|glb|404|fetch/i.test(String(e))
        ? 'Model petinju gagal dimuat.'
        : video
          ? 'Rekaman gagal diputar.'
          : cameraErrorMessage(e);
    }
  })();

  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
    tracker?.close();
    stage?.dispose();
    if (stream) stopCamera(stream);
    el.pause();
    el.removeAttribute('src');
  };
}
