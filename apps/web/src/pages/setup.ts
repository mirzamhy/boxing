import { RULES, createRoomCheck, lateralFromNose, type RoomIssue, type RoomState, type RoomStep } from '@jotos/shared';
import { cameraErrorMessage, openCamera, stopCamera } from '../camera/camera';
import { createPoseTracker, type PoseTracker } from '../camera/pose-tracker';
import { fitCanvas } from '../game/draw';
import { drawSkeleton } from '../game/skeleton';

// Persiapan ruang main 1 lawan 1 (docs/konsep-1v1.md bagian 1).
// ?video=/local/x.mp4 memakai rekaman untuk mencoba tampilannya.
export const ROOM_KEY = 'jotos.ruang';
const R = RULES.room;

const STEPS: { step: Exclude<RoomStep, 'selesai'>; label: string; ask: string }[] = [
  { step: 'tinggi', label: 'Tinggi kamera', ask: 'Taruh kamera setinggi dada dan menghadap lurus ke depan.' },
  { step: 'jarak', label: 'Jarak 2 meter', ask: 'Mundur sampai angka jarak hijau. Berdiri menghadap lurus ke kamera.' },
  { step: 'tangan', label: 'Rentang tangan', ask: 'Rentangkan kedua tangan lurus ke samping.' },
  { step: 'slipKiri', label: 'Slip ke kiri', ask: 'Slip: geser kepala ke kiri sejauh mungkin. Kaki tetap di tempat.' },
  { step: 'slipKanan', label: 'Slip ke kanan', ask: 'Sekarang geser kepala ke kanan sejauh mungkin.' },
  { step: 'duck', label: 'Merunduk', ask: 'Merunduk: tekuk lutut sampai kepala turun.' },
  { step: 'maju', label: 'Maju satu langkah', ask: 'Maju satu langkah besar ke arah kamera.' },
  { step: 'mundur', label: 'Mundur satu langkah', ask: 'Mundur melewati garis start, satu langkah di belakangnya.' },
];

const ISSUE: Record<RoomIssue, string> = {
  tidakAda: 'Badanmu belum terbaca. Berdiri di depan kamera.',
  kameraRendah: 'Kepalamu terlalu dekat tepi atas. Naikkan kamera atau miringkan sedikit ke bawah.',
  kameraTinggi: 'Kepalamu terlalu rendah di gambar. Turunkan kamera ke setinggi dada.',
  pinggul: 'Pinggul belum terlihat. Mundur sedikit.',
  dekat: 'Terlalu dekat. Mundur.',
  jauh: 'Terlalu jauh. Maju.',
  tangan: 'Rentangkan lebih lebar. Kedua tangan harus masuk gambar.',
  belum: '',
};

// Peta lantai dari atas: kamera di atas, kotak gerak 1,6 sampai 2,4 m, lebar ±0,8 m.
const PX = 70; // piksel per meter
const CAM_Y = 16;
const y = (m: number) => CAM_Y + m * PX;
const x = (m: number) => 100 + m * PX;

function floorSvg(): string {
  const near = R.startM - 0.4;
  const far = R.startM + 0.4;
  return `
    <svg viewBox="0 0 200 250" class="floor" role="img" aria-label="Posisimu di lantai dilihat dari atas">
      <rect x="85" y="6" width="30" height="12" rx="2" class="floor-cam" />
      <rect x="${x(-0.8)}" y="${y(near)}" width="${1.6 * PX}" height="${0.8 * PX}" class="floor-box" />
      <line x1="${x(-0.8)}" x2="${x(0.8)}" y1="${y(R.startM)}" y2="${y(R.startM)}" class="floor-start" />
      <text x="${x(0.8) + 4}" y="${y(near) + 4}">${near.toFixed(1).replace('.', ',')} m</text>
      <text x="${x(0.8) + 4}" y="${y(R.startM) + 4}">${R.startM.toFixed(1).replace('.', ',')} m</text>
      <text x="${x(0.8) + 4}" y="${y(far) + 4}">${far.toFixed(1).replace('.', ',')} m</text>
      <circle id="floor-me" r="7" cx="100" cy="${y(R.startM)}" />
    </svg>`;
}

const fmt = (m: number) => m.toFixed(1).replace('.', ',');

export function mountSetup(root: HTMLElement): () => void {
  const video = new URLSearchParams(location.search).get('video');
  root.innerHTML = `
    <main class="practice">
      <header class="practice-hud">
        <a class="btn" href="/" data-link>Keluar</a>
        <div class="hud-actions">
          <a class="btn" href="/siap" data-link>Ulangi</a>
        </div>
      </header>
      <p class="turn" id="ask">Menyiapkan…</p>
      <div class="practice-body">
        <div class="stage" id="cam-box"><video id="video" muted playsinline></video><canvas id="overlay"></canvas>
          <p class="stage-msg" id="msg" aria-live="polite">Menyalakan kamera…</p></div>
        <aside class="setup-panel">
          <div class="setup-dist">
            <span>Jarak ke kamera</span>
            <strong id="dist">–</strong>
            <small>perkiraan dari lebar bahu</small>
          </div>
          ${floorSvg()}
          <ol class="setup-steps" id="steps">
            ${STEPS.map((s) => `<li data-step="${s.step}"><span class="setup-hold"></span>${s.label}</li>`).join('')}
          </ol>
          <button class="btn" type="button" id="narrow">Ruanganku sempit</button>
          <div class="setup-done" id="done" hidden>
            <p id="done-text"></p>
            <a class="btn btn-primary" href="/latihan" data-link>Latihan 60 detik</a>
          </div>
        </aside>
      </div>
    </main>`;

  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const el = $<HTMLVideoElement>('#video');
  const overlay = $<HTMLCanvasElement>('#overlay');
  const ctx = overlay.getContext('2d')!;
  const msg = $('#msg');
  const ask = $('#ask');
  const distEl = $('#dist');
  const me = root.querySelector<SVGCircleElement>('#floor-me')!;
  const narrow = $<HTMLButtonElement>('#narrow');
  const check = createRoomCheck();
  let last: RoomState | null = null;

  narrow.addEventListener('click', () => {
    check.skipSteps();
  });

  function show(s: RoomState, noseIx: number | null): void {
    const d = s.distanceM;
    const okDist = d !== null && Math.abs(d - R.startM) <= R.startTolM;
    distEl.textContent = d === null ? '–' : `${fmt(d)} m`;
    distEl.className = d === null ? '' : okDist ? 'ok' : 'warn';
    if (d !== null) {
      const cy = y(Math.min(3.3, Math.max(0.6, d)));
      const cx = x(noseIx === null ? 0 : Math.max(-1.3, Math.min(1.3, lateralFromNose(noseIx, d))));
      me.setAttribute('cx', cx.toFixed(1));
      me.setAttribute('cy', cy.toFixed(1));
    }
    const at = STEPS.findIndex((x) => x.step === s.step);
    root.querySelectorAll<HTMLLIElement>('#steps li').forEach((li, i) => {
      li.className = s.step === 'selesai' || i < at ? 'done' : i === at ? 'now' : '';
      li.querySelector<HTMLElement>('.setup-hold')!.style.setProperty('--hold', i === at ? String(s.hold) : '0');
    });
    // Tombol ruang sempit hanya berguna setelah jarak tercatat dan sebelum selesai.
    narrow.hidden = !(at >= STEPS.findIndex((x) => x.step === 'tangan'));
    if (s.step === 'selesai' && s.result) {
      if (last?.step !== 'selesai') {
        localStorage.setItem(ROOM_KEY, JSON.stringify({ ...s.result, waktu: Date.now() }));
        $('#done').hidden = false;
        $('#done-text').textContent = s.result.sempit
          ? `Siap, mode ruang sempit. Jarakmu ${fmt(s.result.distanceM)} m, maju-mundur tidak dipakai.`
          : `Siap. Garis startmu ${fmt(s.result.distanceM)} m dari kamera. Ruang gerakmu cukup untuk maju, mundur, dan slip.`;
      }
      ask.textContent = 'Ruang main siap.';
      ask.className = 'turn mine';
      return;
    }
    const step = STEPS[at]!;
    const issue = s.issue && ISSUE[s.issue];
    ask.textContent = issue || (s.hold > 0 ? `${step.ask} Tahan…` : step.ask);
    ask.className = issue ? 'turn enemy' : 'turn';
  }

  let stopped = false;
  let raf = 0;
  let tracker: PoseTracker | null = null;
  let stream: MediaStream | null = null;
  let lastTime = -1;

  function loop(t: number): void {
    if (stopped) return;
    raf = requestAnimationFrame(loop);
    fitCanvas(overlay, $('#cam-box'));
    if (!tracker || el.readyState < 2 || el.currentTime === lastTime) return;
    lastTime = el.currentTime;
    const f = tracker.detect(el, t);
    if (!f) return;
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    drawSkeleton(ctx, tracker.skeleton(), { guard: null, punch: null });
    const s = check.update(f, el.videoHeight / el.videoWidth);
    show(s, f.j.nose.v >= R.minVisibility ? f.j.nose.ix : null);
    last = s;
  }

  (async () => {
    try {
      msg.textContent = 'Memuat pendeteksi gerak…';
      tracker = await createPoseTracker();
      if (stopped) return;
      if (video) {
        el.src = video;
        el.loop = true;
        await el.play();
      } else {
        stream = await openCamera(el);
      }
      if (stopped) return;
      msg.hidden = true;
      ask.textContent = STEPS[0]!.ask;
      raf = requestAnimationFrame(loop);
    } catch (e) {
      console.error(e);
      msg.textContent = video ? 'Rekaman gagal diputar. Periksa file di apps/web/public/local/.' : cameraErrorMessage(e);
    }
  })();

  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
    tracker?.close();
    if (stream) stopCamera(stream);
    el.pause();
    el.removeAttribute('src');
  };
}
