import {
  RULES, blocksLeft, createPlayerFeed, guardHands,
  type BodyView, type Calibration, type GuardState, type PlayerFeed, type PoseFrame, type PunchEvent, type Side,
} from '@jotos/shared';
import { cameraErrorMessage } from '../camera/camera';
import { createCameraSource } from '../camera/camera-source';
import { createDemoSource } from '../camera/demo-source';
import type { PoseSource } from '../camera/source';
import { createCalibrationFlow, type CalibStatus } from '../game/calibration-flow';
import { createDebugPanel } from '../game/debug-panel';
import { debugMetrics } from '../game/debug-metrics';
import { KIND_COLOR, KIND_LABEL, drawGuide, drawIncoming, drawTarget, fitCanvas } from '../game/draw';
import { guideHtml } from '../game/guide';
import { Practice, type CueFrom, type PracticeEvent, type PracticeStats } from '../game/practice-engine';
import { punchReason, punchTitle, stance } from '../game/readout';
import { drawGrid, drawSkeleton } from '../game/skeleton';

type Phase = 'loading' | 'calib' | 'countdown' | 'session' | 'result' | 'error';

const COUNTDOWN_MS = 3000;
const PUNCH_GLOW_MS = 350;
const GUARD_LOW = 30;
const LOG_SIZE = 3;
const GUIDE_KEY = 'jotos.panduan';
const VIEW_KEY = 'jotos.tampilan';
const VIEWS = [
  { label: 'Kamera + rangka', video: true, bones: true },
  { label: 'Rangka saja', video: false, bones: true },
  { label: 'Kamera saja', video: true, bones: false },
] as const;
const CUE_TEXT: Record<CueFrom, string> = {
  kiri: 'HINDARI! Dari kiri',
  kanan: 'HINDARI! Dari kanan',
  atas: 'HINDARI! Dari atas',
};

const fmt = (x: number, digits = 0) => x.toLocaleString('id-ID', { maximumFractionDigits: digits });

export function mountPractice(root: HTMLElement): () => void {
  const q = new URLSearchParams(location.search);
  const demo = q.has('demo');
  const debug = q.has('debug');

  root.innerHTML = `
    <main class="practice">
      <header class="practice-hud">
        <a class="btn" href="/" data-link>Keluar</a>
        <div class="hud-item"><span>Waktu</span><strong class="num" id="timer">60</strong></div>
        <div class="hud-item"><span>Skor</span><strong class="num" id="score">0</strong></div>
        <div class="hud-actions">
          <button class="btn" type="button" id="view"></button>
          <button class="btn" type="button" id="guide-open" disabled>Gerakan</button>
        </div>
      </header>
      <div class="practice-body">
      <div class="stage" id="stage">
        <video id="video" playsinline muted></video>
        <canvas id="overlay"></canvas>
        <div class="guard" id="guard">
          <p class="guard-head"><span>Guard</span><strong class="num" id="guard-num"></strong></p>
          <div class="guard-bar" id="guard-bar" role="meter" aria-label="Daya tahan guard" aria-valuemin="0" aria-valuemax="${RULES.guard.max}"><span></span></div>
          <p class="guard-left" id="guard-left"></p>
        </div>
        <p class="stance" id="stance"></p>
        <p class="stage-msg" id="msg" aria-live="polite">Menyiapkan kamera…</p>
        <p class="flash" id="flash" aria-hidden="true"></p>
        <div class="calib-bar" id="calib-bar"><span></span></div>
      </div>
      <aside class="readout" aria-label="Yang terdeteksi">
        <h2>Terdeteksi</h2>
        <ol id="punch-log"><li class="empty">Pukulanmu akan muncul di sini.</li></ol>
        <table>
          <tr><td></td><th>Kiri</th><th>Kanan</th></tr>
          <tr><th>Lengan lurus</th><td class="num" id="ext-left">–</td><td class="num" id="ext-right">–</td></tr>
          <tr><th>Sudut siku</th><td class="num" id="angle-left">–</td><td class="num" id="angle-right">–</td></tr>
          <tr><th>Posisi guard</th><td id="hand-left">–</td><td id="hand-right">–</td></tr>
        </table>
      </aside>
      </div>
      <dialog class="guide" id="guide" aria-labelledby="guide-title">${guideHtml()}</dialog>
      <section class="result" id="result" hidden aria-live="polite"></section>
      ${debug ? '<aside class="debug" id="debug"><pre></pre><button class="btn" type="button">Rekam 10 detik</button></aside>' : ''}
    </main>`;

  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const video = $<HTMLVideoElement>('#video');
  const canvas = $<HTMLCanvasElement>('#overlay');
  const stage = $('#stage');
  const msg = $('#msg');
  const flash = $('#flash');
  const timer = $('#timer');
  const scoreEl = $('#score');
  const result = $('#result');
  const calibBar = $('#calib-bar');
  const calibFill = $('#calib-bar > span');
  const ctx = canvas.getContext('2d')!;
  const panel = debug ? createDebugPanel($('#debug')) : null;

  let phase: Phase = 'loading';
  let source: PoseSource | null = null;
  let raf = 0;
  let closed = false;
  let flashTimer = 0;
  let calibFlow = createCalibrationFlow();
  let calib: Calibration | null = null;
  let feed: PlayerFeed | null = null;
  let practice: Practice | null = null;
  let countdownEnds = 0;
  let lastFrame: PoseFrame | null = null;
  let lastView: BodyView | null = null;
  let lastCalib: CalibStatus | null = null;
  let glow: { side: Side; color: string; until: number } | null = null;

  const guide = $<HTMLDialogElement>('#guide');
  const guideOpen = $<HTMLButtonElement>('#guide-open');
  const viewBtn = $<HTMLButtonElement>('#view');
  const guardBox = $('#guard');
  const guardNum = $('#guard-num');
  const guardBar = $('#guard-bar');
  const guardFill = $('#guard-bar > span');
  const guardLeft = $('#guard-left');
  const stanceEl = $('#stance');
  const log = $('#punch-log');
  const cells = {
    left: { ext: $('#ext-left'), angle: $('#angle-left'), hand: $('#hand-left') },
    right: { ext: $('#ext-right'), angle: $('#angle-right'), hand: $('#hand-right') },
  };

  let view = (Number(localStorage.getItem(VIEW_KEY)) || 0) % VIEWS.length;
  const showView = () => {
    viewBtn.textContent = `Tampilan: ${VIEWS[view]!.label}`;
    viewBtn.setAttribute('aria-label', `Tampilan: ${VIEWS[view]!.label}. Tekan untuk mengganti.`);
    video.hidden = demo || !VIEWS[view]!.video;
  };
  viewBtn.addEventListener('click', () => {
    view = (view + 1) % VIEWS.length;
    localStorage.setItem(VIEW_KEY, String(view));
    showView();
  });
  showView();

  $('#guide-close').addEventListener('click', () => guide.close());
  guideOpen.addEventListener('click', () => guide.showModal());
  guide.addEventListener('close', () => {
    localStorage.setItem(GUIDE_KEY, '1');
    if (phase !== 'calib') return;
    // Kalibrasi diulang dari awal: hitungan 3 detik tidak boleh ikut jalan selama panduan terbuka.
    calibFlow = createCalibrationFlow();
    lastCalib = null;
    if (demo) source = createDemoSource();
  });

  const setText = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };

  function showGuard(g: GuardState | null, t: number): void {
    const until = g?.brokenUntil ?? null;
    const value = g ? g.value : RULES.guard.max;
    guardBox.classList.toggle('broken', until !== null);
    guardBox.classList.toggle('low', until === null && value <= GUARD_LOW);
    guardFill.style.transform = `scaleX(${value / RULES.guard.max})`;
    guardBar.setAttribute('aria-valuenow', String(Math.ceil(value)));
    setText(guardNum, until !== null ? 'PECAH' : `${Math.ceil(value)}/${RULES.guard.max}`);
    if (until !== null) {
      setText(guardLeft, `Pulih ${fmt(Math.max(0, (until - t) / 1000), 1)} detik lagi. Slip atau duck!`);
    } else {
      setText(guardLeft, g
        ? `Pecah setelah ${blocksLeft(g, 'straight')} jab, ${blocksLeft(g, 'hook')} hook, atau ${blocksLeft(g, 'uppercut')} uppercut`
        : '');
    }
  }

  function showReadout(f: PoseFrame, c: Calibration): void {
    const hands = lastView ? guardHands(f, c) : null;
    const m = lastView ? debugMetrics(f, c) : null;
    const s = stance(lastView, hands, practice?.guard ?? null);
    setText(stanceEl, s.label);
    stanceEl.className = `stance ${s.cls}`;
    for (const side of ['left', 'right'] as const) {
      const ext = side === 'left' ? m?.extL : m?.extR;
      const angle = side === 'left' ? m?.angleL : m?.angleR;
      setText(cells[side].ext, ext === undefined ? '–' : `${Math.round(ext * 100)}%`);
      setText(cells[side].angle, angle === undefined ? '–' : `${Math.round(angle)}°`);
      setText(cells[side].hand, hands ? (hands[side] ? 'Ya' : 'Turun') : '–');
    }
  }

  function logPunch(p: PunchEvent, f: PoseFrame, c: Calibration): void {
    log.querySelector('.empty')?.remove();
    const li = document.createElement('li');
    li.className = `kind-${p.kind}`;
    const title = document.createElement('strong');
    title.textContent = punchTitle(p);
    const why = document.createElement('span');
    why.textContent = punchReason(p, debugMetrics(f, c));
    li.append(title, why);
    log.prepend(li);
    while (log.children.length > LOG_SIZE) log.lastElementChild!.remove();
  }

  function say(text: string, cls = ''): void {
    const nextClass = `stage-msg ${cls}`.trim();
    if (msg.textContent === text && msg.className === nextClass) return;
    msg.textContent = text;
    msg.className = nextClass;
    msg.hidden = text === '';
  }

  function showFlash(text: string, cls = ''): void {
    flash.textContent = text;
    flash.className = `flash show ${cls}`.trim();
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => flash.classList.remove('show'), 400);
  }

  video.addEventListener('loadedmetadata', () => {
    if (video.videoWidth > 0) {
      stage.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
      stage.style.setProperty('--stage-ar', String(video.videoWidth / video.videoHeight));
    }
  });

  async function start(): Promise<void> {
    try {
      const s = demo ? createDemoSource() : await createCameraSource(video);
      if (closed) {
        s.close();
        return;
      }
      source = s;
      guideOpen.disabled = false;
      if (!localStorage.getItem(GUIDE_KEY)) guide.showModal();
      phase = 'calib';
      raf = requestAnimationFrame(loop);
    } catch (e) {
      phase = 'error';
      calibBar.hidden = true;
      say(cameraErrorMessage(e));
    }
  }

  function loop(): void {
    raf = requestAnimationFrame(loop);
    if (guide.open) return;
    try {
      const t = performance.now();
      const f = source!.next(t);
      if (f) {
        lastFrame = f;
        panel?.frame(f, calib, t);
      }

      fitCanvas(canvas, stage);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawBody(t);

      if (phase === 'calib') stepCalib(t, f);
      else if (phase === 'countdown') stepCountdown(t, f);
      else if (phase === 'session') stepSession(t, f);

      if (lastFrame && calib) showReadout(lastFrame, calib);
      showGuard(practice?.guard ?? null, t);
    } catch (e) {
      console.error(e);
      cancelAnimationFrame(raf);
      phase = 'error';
      calibBar.hidden = true;
      source?.close();
      source = null;
      say('Ada masalah dengan kamera. Muat ulang halaman lalu coba lagi.');
    }
  }

  function drawBody(t: number): void {
    if (video.hidden) drawGrid(ctx);
    if (!VIEWS[view]!.bones) return;
    drawSkeleton(ctx, source!.skeleton(), {
      guard: lastView && lastFrame && calib ? guardHands(lastFrame, calib) : null,
      punch: glow && t < glow.until ? glow : null,
    });
  }

  function stepCalib(t: number, f: PoseFrame | null): void {
    if (f) lastCalib = calibFlow.update(f);
    const s = lastCalib;
    if (!s) return;
    say(s.message);
    calibFill.style.transform = `scaleX(${s.progress})`;
    drawGuide(ctx, s.step !== 'need-body' && s.step !== 'too-far');
    if (f && s.step === 'done' && s.calib) {
      calib = s.calib;
      feed = createPlayerFeed(calib);
      calib = feed.calib;
      beginCountdown(t);
    }
  }

  function beginCountdown(t: number): void {
    phase = 'countdown';
    practice = null;
    guideOpen.disabled = true;
    countdownEnds = t + COUNTDOWN_MS;
    calibBar.hidden = true;
    result.hidden = true;
    timer.textContent = '60';
    scoreEl.textContent = '0';
  }

  function accept(f: PoseFrame | null): PunchEvent[] {
    if (!f || !feed) return [];
    const r = feed.accept(f);
    lastView = r.view;
    for (const p of r.punches) {
      glow = { side: p.hand, color: KIND_COLOR[p.kind], until: performance.now() + PUNCH_GLOW_MS };
      showFlash(punchTitle(p));
      logPunch(p, f, calib!);
    }
    return r.punches;
  }

  function stepCountdown(t: number, f: PoseFrame | null): void {
    accept(f);
    const left = Math.ceil((countdownEnds - t) / 1000);
    if (left > 0) {
      say(String(left), 'big');
      return;
    }
    practice = new Practice(t, Math.random);
    phase = 'session';
    say('');
  }

  function stepSession(t: number, f: PoseFrame | null): void {
    const p = practice!;
    const punches = accept(f);
    for (const e of p.update(t, punches, lastView)) handle(e);

    timer.textContent = String(Math.ceil(Math.max(0, p.endsAt - t) / 1000));
    scoreEl.textContent = String(p.score);
    if (p.target && lastFrame && calib) drawTarget(ctx, lastFrame, calib, p.target, t);
    const next = p.combo?.punches[p.combo.next];
    if (p.combo && next && lastFrame && calib) {
      drawIncoming(ctx, lastFrame, calib, next.kind, 1 - (next.at - t) / RULES.practice.comboGapMs);
      say(`TAHAN! ${p.combo.punches.length - p.combo.next} pukulan lagi`, 'cue cue-tahan');
    }
  }

  function handle(e: PracticeEvent): void {
    switch (e.type) {
      case 'hit':
        showFlash(`+${e.points}`, 'gold');
        break;
      case 'cue':
        say(CUE_TEXT[e.cue.from], `cue cue-${e.cue.from}`);
        break;
      case 'dodge':
        say('');
        showFlash(e.ok ? `+${e.points} LOLOS` : `${e.points} KENA`, e.ok ? 'ok' : 'warn');
        break;
      case 'incoming': {
        const name = KIND_LABEL[e.kind];
        if (e.result === 'blocked') showFlash(`${name} DITAHAN +${e.points}`, 'ok');
        else if (e.result === 'miss') showFlash(`${name} LOLOS +${e.points}`, 'ok');
        else showFlash(`KENA ${name} ${e.points}`, 'warn');
        break;
      }
      case 'guardBreak':
        showFlash('GUARD PECAH!', 'warn');
        break;
      case 'guardBack':
        showFlash('GUARD PULIH', 'ok');
        break;
      case 'comboEnd':
        say('');
        break;
      case 'done':
        showResult(e.stats);
        break;
      default:
        break;
    }
  }

  function showResult(s: PracticeStats): void {
    phase = 'result';
    guideOpen.disabled = false;
    say('');
    result.hidden = false;
    result.innerHTML = `
      <h2>Hasil latihan</h2>
      <p class="result-score num">${fmt(s.score)}</p>
      <table>
        <tr><th>Target kena</th><td class="num">${s.hits} dari ${s.targets}</td></tr>
        <tr><th>Pukulan</th><td class="num">${s.thrown} (${fmt(s.punchesPerMin, 1)} per menit)</td></tr>
        <tr><th>Akurasi</th><td class="num">${fmt(s.accuracy * 100)}%</td></tr>
        <tr><th>Reaksi rata-rata</th><td class="num">${s.hits ? `${s.avgReactionMs} ms` : '–'}</td></tr>
        <tr><th>Hindari! berhasil</th><td class="num">${s.dodgesOk} dari ${s.dodges}</td></tr>
        <tr><th>Serangan ditahan guard</th><td class="num">${s.blocked}</td></tr>
        <tr><th>Serangan dihindari</th><td class="num">${s.evaded}</td></tr>
        <tr><th>Serangan masuk</th><td class="num">${s.taken}</td></tr>
        <tr><th>Guard pecah</th><td class="num">${s.guardBreaks} kali</td></tr>
      </table>
      <div class="result-actions">
        <button class="btn btn-primary" type="button" id="again">Ulangi</button>
        <a class="btn" href="/" data-link>Beranda</a>
      </div>`;
    result.querySelector('#again')!.addEventListener('click', () => beginCountdown(performance.now()));
  }

  void start();

  return () => {
    closed = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(flashTimer);
    source?.close();
  };
}
