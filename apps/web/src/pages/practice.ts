import { createPlayerFeed, type BodyView, type Calibration, type PlayerFeed, type PoseFrame, type PunchEvent } from '@jotos/shared';
import { cameraErrorMessage } from '../camera/camera';
import { createCameraSource } from '../camera/camera-source';
import { createDemoSource } from '../camera/demo-source';
import type { PoseSource } from '../camera/source';
import { createCalibrationFlow, type CalibStatus } from '../game/calibration-flow';
import { createDebugPanel } from '../game/debug-panel';
import { KIND_LABEL, drawGuide, drawSkeleton, drawTarget, fitCanvas } from '../game/draw';
import { Practice, type CueFrom, type PracticeEvent, type PracticeStats } from '../game/practice-engine';

type Phase = 'loading' | 'calib' | 'countdown' | 'session' | 'result' | 'error';

const COUNTDOWN_MS = 3000;
const CUE_TEXT: Record<CueFrom, string> = {
  kiri: 'HINDARI! Pukulan dari kiri',
  kanan: 'HINDARI! Pukulan dari kanan',
  atas: 'HINDARI! Pukulan dari atas',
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
      </header>
      <div class="stage" id="stage">
        <video id="video" playsinline muted></video>
        <canvas id="overlay"></canvas>
        <p class="stage-msg" id="msg" aria-live="polite">Menyiapkan kamera…</p>
        <p class="flash" id="flash" aria-hidden="true"></p>
        <div class="calib-bar" id="calib-bar"><span></span></div>
      </div>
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
  const calibFlow = createCalibrationFlow();
  let calib: Calibration | null = null;
  let feed: PlayerFeed | null = null;
  let practice: Practice | null = null;
  let countdownEnds = 0;
  let lastFrame: PoseFrame | null = null;
  let lastView: BodyView | null = null;
  let lastCalib: CalibStatus | null = null;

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
      video.hidden = demo;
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
    try {
      const t = performance.now();
      const f = source!.next(t);
      if (f) {
        lastFrame = f;
        panel?.frame(f, calib, t);
      }

      fitCanvas(canvas, stage);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (lastFrame && (demo || debug)) drawSkeleton(ctx, lastFrame);

      if (phase === 'calib') stepCalib(t, f);
      else if (phase === 'countdown') stepCountdown(t, f);
      else if (phase === 'session') stepSession(t, f);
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
      beginCountdown(t);
    }
  }

  function beginCountdown(t: number): void {
    phase = 'countdown';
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
    for (const punch of punches) showFlash(KIND_LABEL[punch.kind]);
    for (const e of p.update(t, punches, lastView)) handle(e);

    timer.textContent = String(Math.ceil(Math.max(0, p.endsAt - t) / 1000));
    scoreEl.textContent = String(p.score);
    if (p.target && lastFrame && calib) drawTarget(ctx, lastFrame, calib, p.target, t);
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
      case 'done':
        showResult(e.stats);
        break;
      default:
        break;
    }
  }

  function showResult(s: PracticeStats): void {
    phase = 'result';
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
