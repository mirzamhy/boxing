import { RULES, dist2, type PoseFrame } from '@jotos/shared';
import { createAvatar, type Avatar } from '../avatar/avatar';
import { cameraErrorMessage, openCamera, stopCamera } from '../camera/camera';
import { createPoseTracker, type PoseTracker } from '../camera/pose-tracker';
import { fitCanvas } from '../game/draw';
import { drawSkeleton } from '../game/skeleton';

// Halaman percobaan: kamera atau rekaman di kiri, avatar 3D yang meniru gerakan di kanan.
// ?video=/local/x.mp4 memakai rekaman, tanpa itu memakai kamera.
const MODEL_URL = '/local/avatar.glb';
const BASELINE_FRAMES = 20;
// Titik tengah pelan-pelan mengikuti pemain (sekitar 3 detik), jadi slip cepat terlihat
// tapi berdiri di tempat lain tidak membuat avatar keluar ring.
const FOLLOW = 0.01;

export function mountAvatar(root: HTMLElement): () => void {
  const video = new URLSearchParams(location.search).get('video');
  root.innerHTML = `
    <main class="practice avatar-page">
      <header class="practice-hud">
        <a class="btn" href="/" data-link>Keluar</a>
        <div class="hud-actions">
          <a class="btn" href="/avatar" data-link>Pakai kamera</a>
          <a class="btn" href="/avatar?video=/local/latihan-12des.mp4" data-link>Pakai rekaman</a>
          <button class="btn" type="button" id="mirror"></button>
        </div>
      </header>
      <p class="turn" id="turn">Percobaan avatar. Model ini sementara; model petinju dibuat nanti.</p>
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

  // Cermin: avatar dibalik supaya searah dengan video. Mati: seperti yang dilihat lawan.
  let mirror = true;
  const setMirror = () => {
    avatarCanvas.style.transform = mirror ? 'scaleX(-1)' : '';
    mirrorBtn.textContent = mirror ? 'Tampilan: cermin' : 'Tampilan: dilihat lawan';
  };
  setMirror();
  mirrorBtn.addEventListener('click', () => {
    mirror = !mirror;
    setMirror();
  });

  let stopped = false;
  let raf = 0;
  let tracker: PoseTracker | null = null;
  let avatar: Avatar | null = null;
  let stream: MediaStream | null = null;
  const baseline: PoseFrame[] = [];
  let zero: { x: number; y: number; s: number } | null = null;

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
      [avatar, tracker] = await Promise.all([createAvatar(avatarCanvas, MODEL_URL), createPoseTracker()]);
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
      raf = requestAnimationFrame(loop);
    } catch (e) {
      console.error(e);
      msg.textContent = /Tulang|glb|404|fetch/i.test(String(e))
        ? 'Model avatar belum ada. Salin model ke apps/web/public/local/avatar.glb.'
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
