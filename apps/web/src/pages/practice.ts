import {
  RULES, type ArenaIssue, type ArenaStatus, blocksLeft, createPlayerFeed, guardHands,
  type BodyView, type Calibration, type GuardState, type PlayerFeed, type PoseFrame, type PunchEvent, type PunchKind, type Side,
} from '@jotos/shared';
import { cameraErrorMessage } from '../camera/camera';
import { createCameraSource } from '../camera/camera-source';
import { createDemoSource } from '../camera/demo-source';
import type { PoseSource } from '../camera/source';
import { createCalibrationFlow, type CalibStatus } from '../game/calibration-flow';
import { createDebugPanel } from '../game/debug-panel';
import { debugMetrics } from '../game/debug-metrics';
import { KIND_COLOR, KIND_LABEL, drawArena, drawDodgeZones, drawGuide, drawIncoming, drawTarget, fitCanvas, type DodgeHint } from '../game/draw';
import { exampleSvg } from '../game/figures';
import { LEGEND, guideHtml } from '../game/guide';
import { GUARD_HOLD_MS, INCOMING_MS, LESSON, Lesson, type LessonEvent, type LessonId } from '../game/lesson';
import { Practice, type CueFrom, type PracticeEvent, type PracticeStats } from '../game/practice-engine';
import { punchReason, punchTitle, stance } from '../game/readout';
import { drawGrid, drawSkeleton } from '../game/skeleton';

type Phase = 'loading' | 'calib' | 'lesson' | 'countdown' | 'session' | 'result' | 'error';

const COUNTDOWN_MS = 3000;
const PUNCH_GLOW_MS = 350;
const GUARD_LOW = 30;
const LOG_SIZE = 3;
const LESSON_KEY = 'jotos.dasar';
const VIEW_KEY = 'jotos.tampilan';
const VIEWS = [
  { label: 'Kamera + rangka', video: true },
  { label: 'Rangka saja', video: false },
] as const;
const CUE_TEXT: Record<CueFrom, string> = {
  kiri: 'HINDARI! Geser ke kanan',
  kanan: 'HINDARI! Geser ke kiri',
  atas: 'HINDARI! Merunduk',
};
// Daerah aman yang diwarnai hijau saat menghindar.
const CUE_ZONE: Record<CueFrom, DodgeHint> = { kiri: 'kanan-turun', kanan: 'kiri-turun', atas: 'semua' };
const LESSON_ZONE: Partial<Record<LessonId, DodgeHint>> = { slipLeft: 'kiri', slipRight: 'kanan', duck: 'turun' };
const ARENA_TEXT: Record<ArenaIssue, string> = {
  kiri: 'Keluar arena! Geser ke kanan.',
  kanan: 'Keluar arena! Geser ke kiri.',
  dekat: 'Terlalu dekat! Mundur.',
  jauh: 'Terlalu jauh! Maju.',
};
// Kalimat di bilah atas video: siapa yang sedang memukul dan apa yang harus dilakukan.
const MY_TURN: Record<PunchKind, string> = {
  straight: 'Giliranmu: jab. Dorong kepalan ke kamera.',
  hook: 'Giliranmu: hook. Ayun dari samping ke lingkaran.',
  uppercut: 'Giliranmu: uppercut. Ayun dari bawah ke lingkaran.',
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
        <div class="hud-item" data-for="session"><span>Waktu</span><strong class="num" id="timer">60</strong></div>
        <div class="hud-item" data-for="session"><span>Skor</span><strong class="num" id="score">0</strong></div>
        <div class="hud-actions">
          <button class="btn" type="button" id="mode"></button>
          <button class="btn" type="button" id="view"></button>
          <button class="btn" type="button" id="guide-open" disabled>Gerakan</button>
        </div>
      </header>
      <div class="practice-body">
      <div class="stage-col">
      <p class="turn" id="turn"></p>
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
      </div>
      <aside class="lesson" data-for="lesson" aria-label="Pelajaran dasar">
        <div class="lesson-top"><p class="lesson-no" id="lesson-no"></p><button class="btn" type="button" id="lesson-skip">Lewati</button></div>
        <h2 id="lesson-title"></h2>
        <svg viewBox="0 0 120 110" id="lesson-fig" role="img"></svg>
        <div>
          <ol id="lesson-how"></ol>
          <p class="lesson-count" id="lesson-count"></p>
        </div>
      </aside>
      <aside class="readout" data-for="session" aria-label="Pukulanmu yang terdeteksi">
        <h2>Pukulanmu</h2>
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
  let arena: ArenaStatus = { issue: null, out: false };
  let lastCalib: CalibStatus | null = null;
  let glow: { side: Side; color: string; until: number } | null = null;

  // Pemain yang belum pernah menyelesaikan pelajaran dasar langsung diarahkan ke sana.
  let learning = q.has('dasar') || (!demo && !localStorage.getItem(LESSON_KEY));
  let lesson: Lesson | null = null;
  let shownLesson = '';
  const turn = $('#turn');
  const modeBtn = $<HTMLButtonElement>('#mode');
  const skipBtn = $<HTMLButtonElement>('#lesson-skip');
  const lessonFig = $('#lesson-fig');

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
    if (phase !== 'calib') return;
    // Kalibrasi diulang dari awal: hitungan 3 detik tidak boleh ikut jalan selama panduan terbuka.
    calibFlow = createCalibrationFlow();
    lastCalib = null;
    if (demo) source = createDemoSource();
  });

  const setText = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };

  function setTurn(text: string, cls: 'mine' | 'enemy' | 'idle'): void {
    setText(turn, text);
    turn.className = `turn ${cls}`;
  }

  function showMode(): void {
    for (const el of root.querySelectorAll<HTMLElement>('[data-for]')) {
      el.hidden = (el.dataset.for === 'lesson') !== learning;
    }
    modeBtn.textContent = learning ? 'Latihan 60 detik' : 'Belajar dasar';
    if (learning) showLesson(new Lesson(0));
  }

  modeBtn.addEventListener('click', () => {
    learning = !learning;
    if (learning) localStorage.removeItem(LESSON_KEY);
    else localStorage.setItem(LESSON_KEY, '1');
    showMode();
    if (feed) begin(performance.now());
  });
  skipBtn.addEventListener('click', () => {
    if (lesson && phase === 'lesson') for (const e of lesson.skip(performance.now())) handleLesson(e);
  });

  function begin(t: number): void {
    if (learning) beginLesson(t);
    else beginCountdown(t);
  }

  function beginLesson(t: number): void {
    phase = 'lesson';
    practice = null;
    lesson = new Lesson(t);
    guideOpen.disabled = true;
    skipBtn.disabled = false;
    calibBar.hidden = true;
    result.hidden = true;
    say('');
  }

  function showLesson(l: Lesson): void {
    const s = l.step;
    if (shownLesson !== s.id) {
      shownLesson = s.id;
      $('#lesson-no').textContent = `Langkah ${l.index + 1} dari ${LESSON.length}`;
      $('#lesson-title').textContent = s.title;
      $('#lesson-how').innerHTML = s.how.map((x) => `<li>${x}</li>`).join('');
      lessonFig.setAttribute('aria-label', `Contoh gerakan ${s.title}`);
    }
    setText($('#lesson-count'), s.id === 'guard'
      ? `Ditahan ${fmt(Math.min(l.holdMs, GUARD_HOLD_MS) / 1000, 1)} dari ${fmt(GUARD_HOLD_MS / 1000)} detik`
      : `Berhasil ${l.done} dari ${s.count}`);
    lessonFig.innerHTML = exampleSvg(s.id, performance.now());
  }

  function stepLesson(t: number, f: PoseFrame | null): void {
    const l = lesson!;
    const punches = accept(f);
    drawZones(l.paused ? undefined : LESSON_ZONE[l.step.id]);
    for (const e of l.update(t, punches, lastView)) handleLesson(e);
    if (l.finished) return;
    showLesson(l);
    setTurn(`${l.step.who}: ${l.step.title.toLowerCase()}`, l.step.id === 'block' ? 'enemy' : 'mine');
    if (l.incomingAt !== null && lastFrame && calib) {
      drawIncoming(ctx, lastFrame, calib, 'straight', 1 - (l.incomingAt - t) / INCOMING_MS);
    }
  }

  function handleLesson(e: LessonEvent): void {
    switch (e.type) {
      case 'good':
        say('');
        showFlash(e.count > 1 ? `BAGUS! ${e.done}/${e.count}` : 'BAGUS!', 'ok');
        break;
      case 'hint':
        say(e.text);
        break;
      case 'stepDone':
        say(`${e.step.title} selesai.`);
        break;
      case 'step':
        say('');
        break;
      case 'finished':
        showLessonDone();
        break;
    }
  }

  function showLessonDone(): void {
    phase = 'result';
    localStorage.setItem(LESSON_KEY, '1');
    guideOpen.disabled = false;
    skipBtn.disabled = true;
    say('');
    setTurn('Pelajaran dasar selesai', 'idle');
    result.hidden = false;
    result.innerHTML = `
      <h2>Dasarnya selesai</h2>
      <p>Di latihan 60 detik, lihat warnanya:</p>
      ${LEGEND}
      <div class="result-actions">
        <button class="btn btn-primary" type="button" id="go">Latihan 60 detik</button>
        <button class="btn" type="button" id="again">Ulangi dasar</button>
      </div>`;
    result.querySelector('#go')!.addEventListener('click', () => modeBtn.click());
    result.querySelector('#again')!.addEventListener('click', () => beginLesson(performance.now()));
  }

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
    const s = arena.out
      ? { label: 'KELUAR ARENA', cls: 'warn' }
      : stance(lastView, hands, practice?.guard ?? null);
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
      if (video.hidden) drawGrid(ctx);

      if (phase === 'calib') stepCalib(t, f);
      else if (phase === 'lesson') stepLesson(t, f);
      else if (phase === 'countdown') stepCountdown(t, f);
      else if (phase === 'session') stepSession(t, f);
      if (arena.issue && (phase === 'lesson' || phase === 'countdown' || phase === 'session')) {
        setTurn(ARENA_TEXT[arena.issue], 'enemy');
      }
      // Paling akhir, supaya target dan cincin serangan tidak menutupi penanda badan.
      drawBody(t);

      if (lastFrame && calib) showReadout(lastFrame, calib);
      showGuard(practice?.guard ?? (phase === 'lesson' ? lesson!.guard : null), t);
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

  function drawZones(hint?: DodgeHint): void {
    if (!feed) return;
    if (hint) drawDodgeZones(ctx, feed.arena, feed.calib, hint);
    drawArena(ctx, feed.arena, arena.issue);
  }

  function drawBody(t: number): void {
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
    setTurn('Persiapan: ikuti tulisan di bawah video', 'idle');
    drawGuide(ctx, s.step !== 'need-body' && s.step !== 'too-far');
    if (f && s.step === 'done' && s.calib) {
      calib = s.calib;
      feed = createPlayerFeed(calib);
      calib = feed.calib;
      begin(t);
    }
  }

  function beginCountdown(t: number): void {
    phase = 'countdown';
    lesson = null;
    setTurn('Merah = musuh memukul. Warna lain = kamu memukul.', 'idle');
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
    arena = r.arena;
    for (const p of r.punches) {
      glow = { side: p.hand, color: KIND_COLOR[p.kind], until: performance.now() + PUNCH_GLOW_MS };
      showFlash(punchTitle(p));
      logPunch(p, f, calib!);
    }
    return r.punches;
  }

  function stepCountdown(t: number, f: PoseFrame | null): void {
    accept(f);
    drawZones();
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
    drawZones(p.cue ? CUE_ZONE[p.cue.from] : undefined);
    for (const e of p.update(t, punches, lastView)) handle(e);

    timer.textContent = String(Math.ceil(Math.max(0, p.endsAt - t) / 1000));
    scoreEl.textContent = String(p.score);
    if (p.target && lastFrame && calib) drawTarget(ctx, lastFrame, calib, p.target, t);
    const next = p.combo?.punches[p.combo.next];
    if (p.combo && next && lastFrame && calib) {
      drawIncoming(ctx, lastFrame, calib, next.kind, 1 - (next.at - t) / RULES.practice.comboGapMs);
      say(`TAHAN! ${p.combo.punches.length - p.combo.next} pukulan lagi`, 'cue');
    }
    if (phase !== 'session') return;
    if (p.cue) setTurn('Musuh memukul. Hindari dengan kepala!', 'enemy');
    else if (p.combo) setTurn(p.guard.brokenUntil !== null ? 'Guard pecah. Geser kepala atau merunduk!' : 'Musuh memukul. Angkat guard!', 'enemy');
    else if (p.target) setTurn(p.target.kind === 'straight' && p.target.lane !== 'tengah'
      ? `Giliranmu: jab tangan ${p.target.lane}. Dorong kepalan ke kamera.`
      : MY_TURN[p.target.kind], 'mine');
    else setTurn('Siap. Tangan di depan dagu.', 'idle');
  }

  function handle(e: PracticeEvent): void {
    switch (e.type) {
      case 'hit':
        showFlash(`+${e.points}`, 'gold');
        break;
      case 'cue':
        say(CUE_TEXT[e.cue.from], 'cue');
        break;
      case 'dodge':
        say('');
        showFlash(e.ok ? `+${e.points} LOLOS` : `${e.points} KENA`, e.ok ? 'ok' : 'warn');
        break;
      case 'incoming': {
        const name = `${KIND_LABEL[e.kind]} MUSUH`;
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
    setTurn('Latihan selesai', 'idle');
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
        <button class="btn" type="button" id="learn">Belajar dasar</button>
        <a class="btn" href="/" data-link>Beranda</a>
      </div>`;
    result.querySelector('#learn')!.addEventListener('click', () => modeBtn.click());
    result.querySelector('#again')!.addEventListener('click', () => beginCountdown(performance.now()));
  }

  showMode();
  void start();

  return () => {
    closed = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(flashTimer);
    source?.close();
  };
}
