import { RULES, type PoseFrame, type Side } from '@jotos/shared';
import type { Landmark } from '../camera/landmarks';

// Titik gambar kerangka, hanya untuk tampilan. Aturan main tetap memakai 9 sendi di PoseFrame.
// Nomor sendi: 0 hidung, 1 leher, 2-4 lengan kanan, 5-7 lengan kiri, 8-10 kaki kanan,
// 11-13 kaki kiri, 14-17 mata dan telinga.
export interface SkeletonPoint {
  x: number; // satuan lebar gambar, naik ke kanan pemain
  y: number; // satuan lebar gambar, naik ke bawah
  v: number;
}

const MP_POINTS = [0, -1, 12, 14, 16, 11, 13, 15, 24, 26, 28, 23, 25, 27, 5, 2, 8, 7] as const;
const NECK = 1;
const R_SHOULDER = 2;
const L_SHOULDER = 5;
const MIN_VISIBLE = 0.5;
// Tangan yang bergerak cepat terlihat kabur; batasnya sama dengan yang dipakai detektor pukulan.
const MIN_VISIBLE_ARM = RULES.punch.minVisibility;
const HANDS: Record<number, string> = { 4: 'KANAN', 7: 'KIRI' };

const ARM_POINTS: Record<Side, readonly number[]> = { right: [2, 3, 4], left: [5, 6, 7] };

const HEAD = '#E5343D';
const ARM = '#27D3E0';
const RIGHT_LEG = '#F28C28';
const LEFT_LEG = '#F5E02B';

const BONES: ReadonlyArray<readonly [number, number, string]> = [
  [0, 1, HEAD],
  [1, 2, ARM], [2, 3, ARM], [3, 4, ARM],
  [1, 5, ARM], [5, 6, ARM], [6, 7, ARM],
  [1, 8, RIGHT_LEG], [8, 9, RIGHT_LEG], [9, 10, RIGHT_LEG],
  [1, 11, LEFT_LEG], [11, 12, LEFT_LEG], [12, 13, LEFT_LEG],
];

function withNeck(p: SkeletonPoint[]): SkeletonPoint[] {
  const r = p[R_SHOULDER]!;
  const l = p[L_SHOULDER]!;
  p[NECK] = { x: (r.x + l.x) / 2, y: (r.y + l.y) / 2, v: Math.min(r.v, l.v) };
  return p;
}

export function skeletonFromLandmarks(img: readonly Landmark[] | undefined, aspect: number): SkeletonPoint[] {
  if (!img || img.length < 33) return [];
  return withNeck(
    MP_POINTS.map((i) => {
      const m = img[i];
      return m ? { x: 1 - m.x, y: m.y * aspect, v: m.visibility ?? 0 } : { x: 0, y: 0, v: 0 };
    }),
  );
}

// Dipakai mode demo, yang hanya punya 9 sendi: lutut, kaki, mata, dan telinga tidak terlihat.
export function skeletonFromFrame(f: PoseFrame): SkeletonPoint[] {
  const p: SkeletonPoint[] = MP_POINTS.map(() => ({ x: 0, y: 0, v: 0 }));
  const from = {
    0: 'nose', 2: 'rShoulder', 3: 'rElbow', 4: 'rWrist', 5: 'lShoulder', 6: 'lElbow', 7: 'lWrist', 8: 'rHip', 11: 'lHip',
  } as const;
  for (const [i, joint] of Object.entries(from)) {
    const s = f.j[joint];
    p[Number(i)] = { x: s.ix, y: s.iy, v: s.v };
  }
  return withNeck(p);
}

export interface SkeletonStyle {
  guard: Record<Side, boolean> | null; // pergelangan hijau kalau tangan itu menutup wajah
  punch: { side: Side; color: string } | null; // lengan yang baru memukul
}

export function drawSkeleton(ctx: CanvasRenderingContext2D, pts: readonly SkeletonPoint[], style: SkeletonStyle): void {
  const W = ctx.canvas.width;
  const line = Math.max(3, W * 0.005);
  const r = Math.max(8, W * 0.011);
  const seen = (i: number) => (pts[i]?.v ?? 0) >= (i === 3 || i === 4 || i === 6 || i === 7 ? MIN_VISIBLE_ARM : MIN_VISIBLE);

  ctx.save();
  ctx.lineCap = 'round';
  for (const [a, b, color] of BONES) {
    if (!seen(a) || !seen(b)) continue;
    const punching = style.punch !== null && ARM_POINTS[style.punch.side].includes(a);
    ctx.strokeStyle = punching ? style.punch!.color : color;
    ctx.lineWidth = punching ? line * 2.4 : line;
    ctx.beginPath();
    ctx.moveTo(pts[a]!.x * W, pts[a]!.y * W);
    ctx.lineTo(pts[b]!.x * W, pts[b]!.y * W);
    ctx.stroke();
  }

  ctx.font = `600 ${Math.round(r * 1.15)}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 1.5;
  pts.forEach((p, i) => {
    if (!seen(i)) return;
    const guarding = (i === 4 && style.guard?.right) || (i === 7 && style.guard?.left);
    const hand = HANDS[i];
    if (hand) {
      ctx.save();
      ctx.lineWidth = line;
      ctx.strokeStyle = guarding ? '#3BB273' : '#27D3E0';
      ctx.beginPath();
      ctx.arc(p.x * W, p.y * W, r * 2.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0E0F12';
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeText(hand, p.x * W, p.y * W + r * 3.9);
      ctx.fillText(hand, p.x * W, p.y * W + r * 3.9);
      ctx.restore();
    }
    ctx.fillStyle = guarding ? '#3BB273' : '#FFFFFF';
    ctx.strokeStyle = '#0E0F12';
    ctx.beginPath();
    ctx.arc(p.x * W, p.y * W, guarding ? r * 1.35 : r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0E0F12';
    ctx.fillText(String(i), p.x * W, p.y * W);
  });
  ctx.restore();
}

// Kotak-kotak latar untuk tampilan "rangka saja".
export function drawGrid(ctx: CanvasRenderingContext2D): void {
  const { width: W, height: H } = ctx.canvas;
  const step = W / 12;
  ctx.save();
  ctx.strokeStyle = '#2A2D34';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = step; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = step; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  ctx.restore();
}
