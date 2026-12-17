import { dist2, type PoseFrame } from './pose';
import { RULES } from './rules';

// Persiapan ruang main (docs/konsep-1v1.md bagian 1): tinggi kamera, jarak berdiri,
// rentang tangan, slip, merunduk, lalu maju dan mundur satu langkah.
const R = RULES.room;
const WIDTH_PER_M = 2 * Math.tan(((R.fovDeg / 2) * Math.PI) / 180);

export type RoomStep = 'tinggi' | 'jarak' | 'tangan' | 'slipKiri' | 'slipKanan' | 'duck' | 'maju' | 'mundur' | 'selesai';
export const ROOM_STEPS: readonly RoomStep[] = ['tinggi', 'jarak', 'tangan', 'slipKiri', 'slipKanan', 'duck', 'maju', 'mundur', 'selesai'];

// Kenapa langkah sekarang belum terpenuhi. null = sudah pas, tinggal ditahan.
export type RoomIssue =
  | 'tidakAda' // badan tidak terbaca
  | 'kameraRendah' // kepala terlalu dekat tepi atas
  | 'kameraTinggi'
  | 'pinggul' // pinggul tidak terlihat
  | 'dekat'
  | 'jauh'
  | 'tangan' // tangan belum terentang atau keluar gambar
  | 'belum'; // gerakan belum cukup jauh

export interface RoomResult {
  distanceM: number; // jarak berdiri saat langkah jarak selesai
  sempit: boolean; // maju-mundur dilewati
}

export interface RoomState {
  step: RoomStep;
  issue: RoomIssue | null;
  hold: number; // 0..1, berapa lama syarat sudah ditahan
  distanceM: number | null; // perkiraan jarak sekarang (diperhalus)
  result: RoomResult | null;
}

export interface RoomCheck {
  // aspect = tinggi / lebar video.
  update(f: PoseFrame, aspect: number): RoomState;
  // Ruangan sempit: lewati maju dan mundur.
  skipSteps(): void;
}

// Jarak kamera ke pemain dari lebar bahu di gambar. Pemain harus menghadap kamera,
// karena badan yang menyamping membuat bahu terlihat lebih sempit (jarak terbaca lebih jauh).
export function distanceFromShoulder(shoulderImg: number): number {
  return R.shoulderM / (shoulderImg * WIDTH_PER_M);
}

// Geser ke samping dalam meter dari tengah gambar (positif = ke kanan pemain).
export function lateralFromNose(noseIx: number, distanceM: number): number {
  return (noseIx - 0.5) * distanceM * WIDTH_PER_M;
}

// Pengukur jarak yang tenang: lebar bahu terlebar dalam jendela pendek, lalu diperhalus.
// Badan yang sesaat menyamping (memukul, menoleh) membuat bahu terlihat sempit dan jarak terbaca
// terlalu jauh. Mengembalikan null sampai bahu pernah terbaca.
export function createDistanceMeter(): (f: PoseFrame) => number | null {
  let dist: number | null = null;
  const widths: { t: number; s: number }[] = [];
  return (f) => {
    const s = dist2(f.j.lShoulder, f.j.rShoulder);
    if (f.j.lShoulder.v >= R.minVisibility && f.j.rShoulder.v >= R.minVisibility && s > 0) {
      widths.push({ t: f.t, s });
      while (widths[0]!.t < f.t - R.widestMs) widths.shift();
      const d = distanceFromShoulder(Math.max(...widths.map((w) => w.s)));
      dist = dist === null ? d : dist + (d - dist) * R.smooth;
    }
    return dist;
  };
}

export function createRoomCheck(): RoomCheck {
  let i = 0;
  let since: number | null = null;
  let dist: number | null = null;
  const meter = createDistanceMeter();
  let zero: { x: number; y: number; s: number; d: number } | null = null;
  let sempit = false;

  const result = (): RoomResult | null => (zero && ROOM_STEPS[i] === 'selesai' ? { distanceM: zero.d, sempit } : null);

  function issueOf(step: RoomStep, f: PoseFrame, aspect: number, s: number): RoomIssue | null {
    const { nose, lShoulder, rShoulder, lHip, rHip, lWrist, rWrist } = f.j;
    const seen = (v: number) => v >= R.minVisibility;
    if (!seen(nose.v) || !seen(lShoulder.v) || !seen(rShoulder.v)) return 'tidakAda';
    const d = dist!;
    switch (step) {
      case 'tinggi': {
        const h = nose.iy / aspect;
        if (h < R.noseTop) return 'kameraRendah';
        if (h > R.noseBottom) return 'kameraTinggi';
        return seen(lHip.v) && seen(rHip.v) ? null : 'pinggul';
      }
      case 'jarak':
        if (d < R.startM - R.startTolM) return 'dekat';
        if (d > R.startM + R.startTolM) return 'jauh';
        return null;
      case 'tangan': {
        const inFrame = (x: number) => x >= R.frameMargin && x <= 1 - R.frameMargin;
        const ok = seen(lWrist.v) && seen(rWrist.v) && inFrame(lWrist.ix) && inFrame(rWrist.ix);
        return ok && Math.abs(rWrist.ix - lWrist.ix) >= R.spreadS * s ? null : 'tangan';
      }
      case 'slipKiri':
        return (nose.ix - zero!.x) / zero!.s <= -R.slipS ? null : 'belum';
      case 'slipKanan':
        return (nose.ix - zero!.x) / zero!.s >= R.slipS ? null : 'belum';
      case 'duck':
        return (nose.iy - zero!.y) / zero!.s >= R.duckS ? null : 'belum';
      case 'maju':
        return d <= zero!.d - R.stepM ? null : 'belum';
      case 'mundur':
        return d >= zero!.d + R.stepM ? null : 'belum';
      case 'selesai':
        return null;
    }
  }

  function holdMs(step: RoomStep): number {
    if (step === 'tinggi' || step === 'jarak' || step === 'tangan') return R.holdMs[step];
    return R.holdMs.gerak;
  }

  return {
    update(f, aspect) {
      const step = ROOM_STEPS[i]!;
      const s = dist2(f.j.lShoulder, f.j.rShoulder);
      const body = f.j.lShoulder.v >= R.minVisibility && f.j.rShoulder.v >= R.minVisibility && s > 0;
      dist = meter(f);
      if (step === 'selesai') return { step, issue: null, hold: 1, distanceM: dist, result: result() };
      const issue = body ? issueOf(step, f, aspect, s) : 'tidakAda';
      if (issue) {
        since = null;
        return { step, issue, hold: 0, distanceM: dist, result: null };
      }
      since ??= f.t;
      const hold = Math.min(1, (f.t - since) / holdMs(step));
      if (hold < 1) return { step, issue: null, hold, distanceM: dist, result: null };
      // Langkah selesai. Posisi netral untuk slip dan langkah diambil saat jarak pas.
      if (step === 'jarak') zero = { x: f.j.nose.ix, y: f.j.nose.iy, s, d: dist! };
      since = null;
      i += 1;
      return { step: ROOM_STEPS[i]!, issue: null, hold: 0, distanceM: dist, result: result() };
    },
    skipSteps() {
      if (!zero) return;
      sempit = true;
      i = ROOM_STEPS.indexOf('selesai');
      since = null;
    },
  };
}
