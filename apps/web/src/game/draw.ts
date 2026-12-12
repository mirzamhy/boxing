import { RULES, type Arena, type ArenaIssue, type Calibration, type PoseFrame, type PunchKind } from '@jotos/shared';
import type { Target } from './practice-engine';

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
  ctx.font = `600 ${Math.max(14, Math.round(r * 0.24))}px Inter, system-ui, sans-serif`;
  ctx.fillText('Pukul!', p.ix * W, p.iy * W + r * 0.5);
  ctx.restore();
}

// Pukulan latihan yang datang: cincin membesar di depan wajah, penuh tepat saat dinilai.
export function drawIncoming(
  ctx: CanvasRenderingContext2D,
  f: PoseFrame,
  c: Calibration,
  kind: PunchKind,
  progress: number,
): void {
  const W = ctx.canvas.width;
  const x = f.j.nose.ix * W;
  const y = f.j.nose.iy * W;
  const full = 0.75 * c.shoulderImg * W;
  ctx.save();
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(215, 38, 61, 0.5)';
  ctx.beginPath();
  ctx.arc(x, y, full, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#D7263D';
  ctx.beginPath();
  ctx.arc(x, y, full * Math.min(1, Math.max(0.1, progress)), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  const size = Math.max(20, Math.round(full * 0.4));
  ctx.font = `${size}px Anton, Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${KIND_LABEL[kind]} MUSUH`, x, Math.max(size + 8, y - full - 8), full * 1.5);
  ctx.restore();
}

export type DodgeHint = 'kiri' | 'kanan' | 'turun' | 'kanan-turun' | 'kiri-turun' | 'semua';

// Tali arena di kiri dan kanan. Bagian luar digelapkan; tali jadi merah tebal di sisi yang dilewati.
export function drawArena(ctx: CanvasRenderingContext2D, a: Arena, issue: ArenaIssue | null): void {
  const { width: W, height: H } = ctx.canvas;
  const sides = [
    { x: a.left * W, from: 0, hot: issue === 'kiri' },
    { x: a.right * W, from: a.right * W, hot: issue === 'kanan' },
  ];
  ctx.save();
  for (const s of sides) {
    ctx.fillStyle = s.hot ? 'rgba(215, 38, 61, 0.45)' : 'rgba(14, 15, 18, 0.5)';
    ctx.fillRect(s.from, 0, s.from === 0 ? s.x : W - s.x, H);
    ctx.lineWidth = s.hot ? 8 : 4;
    ctx.strokeStyle = s.hot ? '#D7263D' : '#EDE6D6';
    ctx.beginPath();
    ctx.moveTo(s.x, 0);
    ctx.lineTo(s.x, H);
    ctx.stroke();
  }
  ctx.restore();
}

// Daerah aman untuk kepala (titik 0) saat harus menghindar, memakai batas yang sama dengan penilaian.
export function drawDodgeZones(ctx: CanvasRenderingContext2D, a: Arena, c: Calibration, hint: DodgeHint): void {
  const { width: W, height: H } = ctx.canvas;
  const slip = RULES.practice.slipX * c.shoulderImg;
  const left = (c.noseX - slip) * W;
  const right = (c.noseX + slip) * W;
  const low = (c.noseY - RULES.defense.duckY * c.shoulderImg) * W;
  const zones: Array<readonly [number, number, number, number]> = [];
  if (/kiri|semua/.test(hint)) zones.push([a.left * W, 0, left - a.left * W, H]);
  if (/kanan|semua/.test(hint)) zones.push([right, 0, a.right * W - right, H]);
  if (/turun|semua/.test(hint)) {
    const from = /kiri|semua/.test(hint) ? left : a.left * W;
    const to = /kanan|semua/.test(hint) ? right : a.right * W;
    zones.push([from, low, to - from, H - low]);
  }
  ctx.save();
  ctx.fillStyle = 'rgba(59, 178, 115, 0.28)';
  ctx.strokeStyle = '#3BB273';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  for (const [x, y, w, h] of zones) {
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
  }
  ctx.restore();
}
