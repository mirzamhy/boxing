import { describe, expect, it } from 'vitest';
import { JOINTS, type PoseFrame } from '../src/pose';
import { createRoomCheck, distanceFromShoulder, type RoomCheck, type RoomState } from '../src/room';
import { RULES } from '../src/rules';
import { neutral, setJ } from './helpers';

// Lebar bahu di gambar untuk jarak d meter (kebalikan rumus jarak).
const shoulderAt = (d: number) => RULES.room.shoulderM / (d * 2 * Math.tan((35 * Math.PI) / 180));

// Pose netral diperkecil supaya lebar bahu cocok dengan jarak d, berpusat di hidung.
// aspect 1, jadi hidung di 30% tinggi gambar.
function at(t: number, d: number, dx = 0, dy = 0): PoseFrame {
  const f = neutral(t);
  const k = shoulderAt(d) / 0.2;
  for (const j of JOINTS) setJ(f, j, { ix: 0.5 + (f.j[j].ix - 0.5) * k + dx, iy: 0.3 + (f.j[j].iy - 0.3) * k + dy });
  return f;
}

function run(c: RoomCheck, from: number, to: number, make: (t: number) => PoseFrame): RoomState {
  let s!: RoomState;
  for (let t = from; t <= to; t += 33) s = c.update(make(t), 1);
  return s;
}

describe('perkiraan jarak', () => {
  it('bahu 0,127 lebar gambar = sekitar 2,1 m', () => {
    expect(distanceFromShoulder(0.127)).toBeCloseTo(2.14, 2);
  });
  it('kebalikan dari lebar bahu', () => {
    expect(distanceFromShoulder(shoulderAt(2))).toBeCloseTo(2, 6);
  });
});

describe('persiapan ruang', () => {
  it('urutan lengkap sampai selesai', () => {
    const c = createRoomCheck();
    let s = run(c, 0, 1100, (t) => at(t, 2));
    expect(s.step).toBe('jarak');
    s = run(c, 1133, 2700, (t) => at(t, 2));
    expect(s.step).toBe('tangan');
    const S = shoulderAt(2);
    s = run(c, 2733, 3300, (t) => {
      const f = at(t, 2);
      setJ(f, 'lWrist', { ix: 0.5 - 1.6 * S });
      return setJ(f, 'rWrist', { ix: 0.5 + 1.6 * S });
    });
    expect(s.step).toBe('slipKiri');
    s = run(c, 3333, 3600, (t) => at(t, 2, -0.7 * S));
    expect(s.step).toBe('slipKanan');
    s = run(c, 3633, 3900, (t) => at(t, 2, 0.7 * S));
    expect(s.step).toBe('duck');
    s = run(c, 3933, 4200, (t) => at(t, 2, 0, 0.7 * S));
    expect(s.step).toBe('maju');
    s = run(c, 4233, 5500, (t) => at(t, 1.7));
    expect(s.step).toBe('mundur');
    s = run(c, 5533, 7000, (t) => at(t, 2.3));
    expect(s.step).toBe('selesai');
    expect(s.result?.sempit).toBe(false);
    expect(s.result?.distanceM).toBeCloseTo(2, 1);
  });

  it('terlalu dekat dan terlalu jauh', () => {
    const c = createRoomCheck();
    run(c, 0, 1100, (t) => at(t, 2));
    expect(run(c, 1133, 2000, (t) => at(t, 1.4)).issue).toBe('dekat');
    expect(run(c, 2033, 3500, (t) => at(t, 2.8)).issue).toBe('jauh');
  });

  it('kepala terlalu dekat tepi atas berarti kamera terlalu rendah', () => {
    const c = createRoomCheck();
    expect(c.update(at(0, 2, 0, -0.25), 1).issue).toBe('kameraRendah');
  });

  it('pinggul tidak terlihat', () => {
    const c = createRoomCheck();
    const f = at(0, 2);
    setJ(f, 'lHip', { v: 0.1 });
    expect(c.update(f, 1).issue).toBe('pinggul');
  });

  it('slip setengah belum dihitung', () => {
    const c = createRoomCheck();
    run(c, 0, 2700, (t) => at(t, 2));
    const S = shoulderAt(2);
    run(c, 2733, 3300, (t) => {
      const f = at(t, 2);
      setJ(f, 'lWrist', { ix: 0.5 - 1.6 * S });
      return setJ(f, 'rWrist', { ix: 0.5 + 1.6 * S });
    });
    const s = run(c, 3333, 4000, (t) => at(t, 2, -0.3 * S));
    expect(s.step).toBe('slipKiri');
    expect(s.issue).toBe('belum');
  });

  it('ruang sempit melewati maju dan mundur', () => {
    const c = createRoomCheck();
    c.skipSteps(); // belum ada jarak, tidak berpengaruh
    run(c, 0, 2700, (t) => at(t, 2));
    c.skipSteps();
    const s = c.update(at(2733, 2), 1);
    expect(s.step).toBe('selesai');
    expect(s.result?.sempit).toBe(true);
  });
});

describe('jarak tidak loncat saat badan menyamping', () => {
  it('bahu yang sesaat menyempit tidak menambah jarak', () => {
    const c = createRoomCheck();
    run(c, 0, 1000, (t) => at(t, 2));
    // 300 ms badan menyamping: bahu terlihat 60% lebarnya.
    const s = run(c, 1033, 1300, (t) => {
      const f = at(t, 2);
      const mid = (f.j.lShoulder.ix + f.j.rShoulder.ix) / 2;
      setJ(f, 'lShoulder', { ix: mid + (f.j.lShoulder.ix - mid) * 0.6 });
      return setJ(f, 'rShoulder', { ix: mid + (f.j.rShoulder.ix - mid) * 0.6 });
    });
    expect(s.distanceM).toBeCloseTo(2, 2);
  });
});
