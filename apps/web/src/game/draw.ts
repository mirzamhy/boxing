import { RULES, type Calibration, type Joint, type PoseFrame, type PunchKind } from '@jotos/shared';
import type { Target } from './practice-engine';

const BONES: Array<[Joint, Joint]> = [
  ['lShoulder', 'rShoulder'],
  ['lShoulder', 'lElbow'],
  ['lElbow', 'lWrist'],
  ['rShoulder', 'rElbow'],
  ['rElbow', 'rWrist'],
  ['lShoulder', 'lHip'],
  ['rShoulder', 'rHip'],
  ['lHip', 'rHip'],
];

export const KIND_COLOR: Record<PunchKind, string> = {
  straight: '#FFFFFF',
  hook: '#F2B705',
  uppercut: '#2F6FDB',
};

export const KIND_LABEL: Record<PunchKind, string> = {
  straight: 'JAB',
  hook: 'HOOK',
  uppercut: 'UPPERCUT',
};

// ix dan iy sama-sama satuan lebar gambar, jadi titik gambar (ix, iy) ke kanvas = (ix * W, iy * W).
// Titik target dalam koordinat gambar, dari posisi target di ruang badan (S).
export function targetPoint(f: PoseFrame, c: Calibration, x: number, y: number): { ix: number; iy: number } {
  const midX = (f.j.lShoulder.ix + f.j.rShoulder.ix) / 2;
  const midY = (f.j.lShoulder.iy + f.j.rShoulder.iy) / 2;
  return { ix: midX + x * c.shoulderImg, iy: midY - y * c.shoulderImg };
}

export function fitCanvas(canvas: HTMLCanvasElement, box: HTMLElement): void {
  const w = box.clientWidth;
  const h = box.clientHeight;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

export function drawSkeleton(ctx: CanvasRenderingContext2D, f: PoseFrame): void {
  const W = ctx.canvas.width;
  ctx.save();
  ctx.strokeStyle = 'rgba(237, 230, 214, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [a, b] of BONES) {
    ctx.moveTo(f.j[a].ix * W, f.j[a].iy * W);
    ctx.lineTo(f.j[b].ix * W, f.j[b].iy * W);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(f.j.nose.ix * W, f.j.nose.iy * W, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// Panduan kalibrasi: kotak badan dan lingkaran kepala garis putus-putus, hijau kalau badan sudah pas.
export function drawGuide(ctx: CanvasRenderingContext2D, bodyOk: boolean): void {
  const { width: W, height: H } = ctx.canvas;
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = bodyOk ? '#3BB273' : '#EDE6D6';
  ctx.beginPath();
  ctx.arc(0.5 * W, 0.28 * H, 0.06 * W, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(0.36 * W, 0.4 * H, 0.28 * W, 0.42 * H);
  ctx.restore();
}

export function drawTarget(
  ctx: CanvasRenderingContext2D,
  f: PoseFrame,
  c: Calibration,
  t: Target,
  now: number,
): void {
  const W = ctx.canvas.width;
  const p = targetPoint(f, c, t.x, t.y);
  const r = RULES.practice.targetRadius * c.shoulderImg * W;
  const left = Math.max(0, (t.endsAt - now) / (t.endsAt - t.shownAt));
  ctx.save();
  ctx.lineWidth = 6;
  ctx.strokeStyle = KIND_COLOR[t.kind];
  ctx.fillStyle = 'rgba(14, 15, 18, 0.35)';
  ctx.beginPath();
  ctx.arc(p.ix * W, p.iy * W, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.ix * W, p.iy * W, r, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = KIND_COLOR[t.kind];
  ctx.font = `${Math.max(16, Math.round(r * 0.45))}px Anton, Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(KIND_LABEL[t.kind], p.ix * W, p.iy * W);
  ctx.restore();
}
