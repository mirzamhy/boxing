import { JOINTS, RULES, calibrate, createPunchDetector, dist2, type PoseFrame, type PunchDetector } from '@jotos/shared';
import { createAvatar, type Avatar } from '../avatar/avatar';
import { cameraErrorMessage, openCamera, stopCamera } from '../camera/camera';
import { createPoseTracker, type PoseTracker } from '../camera/pose-tracker';
import { KIND_LABEL, fitCanvas } from '../game/draw';
import { drawSkeleton } from '../game/skeleton';

// Halaman percobaan: kamera atau rekaman di kiri, avatar 3D yang meniru gerakan di kanan.
// ?video=/local/x.mp4 memakai rekaman, tanpa itu memakai kamera.
// Model petinju dari repo survivor (scripts/build_boxer.py): sudut merah dan sudut biru.
const MODELS = { merah: '/models/petinju-merah.glb', biru: '/models/petinju-biru.glb' } as const;
const BASELINE_FRAMES = 20;
// Titik tengah pelan-pelan mengikuti pemain (sekitar 3 detik), jadi slip cepat terlihat
// tapi berdiri di tempat lain tidak membuat avatar keluar ring.
const FOLLOW = 0.01;

export function mountAvatar(root: HTMLElement): () => void {
  const params = new URLSearchParams(location.search);
  const video = params.get('video');
  const corner = params.get('warna') === 'biru' ? 'biru' : 'merah';
  const other = new URLSearchParams(params);
  other.set('warna', corner === 'merah' ? 'biru' : 'merah');
  root.innerHTML = `
    <main class="practice avatar-page">
      <header class="practice-hud">
        <a class="btn" href="/" data-link>Keluar</a>
        <div class="hud-actions">
          <a class="btn" href="/avatar" data-link>Pakai kamera</a>
          <a class="btn" href="/avatar?video=/local/latihan-12des.mp4" data-link>Pakai rekaman</a>
          <a class="btn" href="/avatar?${other.toString()}" data-link>Ganti ke ${corner === 'merah' ? 'biru' : 'merah'}</a>
          <button class="btn" type="button" id="mirror"></button>
          <button class="btn" type="button" id="angle"></button>
        </div>
      </header>
      <p class="turn" id="turn">Percobaan avatar: petinju sudut ${corner} meniru gerakanmu.</p>
      <div class="avatar-grid">
        <div class="stage" id="cam-box"><video id="video" muted playsinline></video><canvas id="cam-overlay"></canvas>
          <p class="stage-msg" id="msg" aria-live="polite">Menyiapkan…</p></div>
        <div class="stage avatar-stage" id="avatar-box"><canvas id="avatar"></canvas></div>
      </div>
    </main>`;

  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const el = $<HTMLVideoElement>('#video');
  const overlay = $<HTMLCanvasElement>('#cam-overlay');
  const ctx = overlay.getContext('2d')!;
  const avatarCanvas = $<HTMLCanvasElement>('#avatar');
  const msg = $('#msg');
  const mirrorBtn = $<HTMLButtonElement>('#mirror');

  let avatar: Avatar | null = null;
  // Cermin: avatar dibalik supaya searah dengan video. Mati: seperti yang dilihat lawan.
  let mirror = true;
  const setMirror = () => {
    avatarCanvas.style.transform = mirror ? 'scaleX(-1)' : '';
    mirrorBtn.textContent = mirror ? 'Tampilan: cermin' : 'Tampilan: dilihat lawan';
  };
  setMirror();
  // Jab lurus ke arah kamera sulit terlihat dari depan, jadi ada sudut samping.
  const angleBtn = $<HTMLButtonElement>('#angle');
  let side = false;
  const setAngle = () => {
    avatar?.setView(side ? 60 : 0);
    angleBtn.textContent = side ? 'Sudut: samping' : 'Sudut: depan';
  };
  setAngle();
  angleBtn.addEventListener('click', () => {
    side = !side;
    setAngle();
  });
  mirrorBtn.addEventListener('click', () => {
    mirror = !mirror;
    setMirror();
  });

  let stopped = false;
  let raf = 0;
  let tracker: PoseTracker | null = null;
  let stream: MediaStream | null = null;
  const baseline: PoseFrame[] = [];
  let zero: { x: number; y: number; s: number } | null = null;
  // Detektor pukulan yang sama dengan game. Kalibrasi otomatis dari 30 frame pertama yang badannya utuh.
  const calibFrames: PoseFrame[] = [];
  let detector: PunchDetector | null = null;
  let labelUntil = 0;
  const turn = $('#turn');
  const idleText = turn.textContent!;

  function detect(f: PoseFrame, t: number): void {
    if (!detector) {
      if (!JOINTS.every((k) => f.j[k].v >= RULES.calib.minVisibility)) return;
      calibFrames.push(f);
      if (calibFrames.length < 30) return;
      try {
        detector = createPunchDetector(calibrate(calibFrames));
      } catch {
        calibFrames.length = 0;
      }
      return;
    }
    for (const e of detector.update(f)) {
      avatar?.punch(e.hand, e.kind);
      turn.textContent = `${KIND_LABEL[e.kind]} ${e.hand === 'left' ? 'KIRI' : 'KANAN'}`;
      turn.className = 'turn mine';
      labelUntil = t + 700;
    }
    if (labelUntil && t > labelUntil) {
      labelUntil = 0;
      turn.textContent = idleText;
      turn.className = 'turn';
    }
  }

  function shiftOf(f: PoseFrame): { x: number; y: number } | null {
    const ok = f.j.nose.v > 0.5 && f.j.lShoulder.v > 0.5 && f.j.rShoulder.v > 0.5;
    if (!ok) return null;
    if (!zero) {
      baseline.push(f);
      if (baseline.length < BASELINE_FRAMES) return null;
      const avg = (g: (b: PoseFrame) => number) => baseline.reduce((a, b) => a + g(b), 0) / baseline.length;
      zero = { x: avg((b) => b.j.nose.ix), y: avg((b) => b.j.nose.iy), s: avg((b) => dist2(b.j.lShoulder, b.j.rShoulder)) };
    }
    zero.x += (f.j.nose.ix - zero.x) * FOLLOW;
    zero.y += (f.j.nose.iy - zero.y) * FOLLOW;
    zero.s += (dist2(f.j.lShoulder, f.j.rShoulder) - zero.s) * FOLLOW;
    const clamp = (n: number) => Math.max(-RULES.arena.halfWidth, Math.min(RULES.arena.halfWidth, n));
    return { x: clamp((f.j.nose.ix - zero.x) / zero.s), y: clamp((f.j.nose.iy - zero.y) / zero.s) };
  }

  function loop(t: number): void {
    if (stopped) return;
    raf = requestAnimationFrame(loop);
    fitCanvas(overlay, $('#cam-box'));
    const box = $('#avatar-box');
    avatar?.resize(box.clientWidth, box.clientHeight);
    if (tracker && el.readyState >= 2) {
      const f = tracker.detect(el, t);
      if (f) {
        detect(f, t);
        avatar?.update(tracker.landmarks(), shiftOf(f));
        ctx.clearRect(0, 0, overlay.width, overlay.height);
        drawSkeleton(ctx, tracker.skeleton(), { guard: null, punch: null });
      }
    }
    avatar?.render();
  }

  (async () => {
    try {
      msg.textContent = 'Memuat model 3D dan pendeteksi gerak…';
      [avatar, tracker] = await Promise.all([createAvatar(avatarCanvas, MODELS[corner]), createPoseTracker()]);
      if (stopped) return;
      setAngle();
      if (video) {
        el.src = video;
        el.loop = true;
        await el.play();
      } else {
        stream = await openCamera(el);
      }
      if (stopped) return;
      msg.hidden = true;
      raf = requestAnimationFrame(loop);
    } catch (e) {
      console.error(e);
      msg.textContent = /Tulang|glb|404|fetch/i.test(String(e))
        ? 'Model petinju gagal dimuat. Periksa apps/web/public/models/.'
        : video
          ? 'Rekaman gagal diputar. Periksa file di apps/web/public/local/.'
          : cameraErrorMessage(e);
    }
  })();

  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
    tracker?.close();
    avatar?.dispose();
    if (stream) stopCamera(stream);
    el.pause();
    el.removeAttribute('src');
  };
}
