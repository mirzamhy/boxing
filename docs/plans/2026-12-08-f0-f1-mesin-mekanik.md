# F0–F1 Mesin Mekanik: Rencana Implementasi

> **Untuk agen yang mengerjakan:** WAJIB pakai superpowers:subagent-driven-development (disarankan) atau superpowers:executing-plans untuk menjalankan rencana ini per tugas. Langkah memakai checkbox (`- [ ]`).

**Tujuan:** Membangun monorepo dan paket `@jotos/shared` yang berisi seluruh aturan main dari `docs/mekanik.md` (kalibrasi, guard, posisi kepala, detektor pukulan, penilaian kena, damage, stamina, ronde, knockdown, KO), semuanya teruji.

**Arsitektur:** Kode TypeScript murni tanpa DOM dan jaringan. Waktu selalu dimasukkan sebagai argumen. Server (F4) dan browser (F2) nantinya memakai paket ini apa adanya.

**Teknologi:** Node 24, npm workspaces, TypeScript 5, Vitest.

## Batasan global

- Semua angka aturan diambil dari `RULES` di `packages/shared/src/rules.ts`. Tidak boleh ada angka aturan yang ditulis langsung di file lain.
- Tidak boleh memanggil `Date.now()` atau `performance.now()` di `packages/shared`.
- Koordinat mengikuti `docs/mekanik.md` bagian 1: `ix` naik ke kanan pemain, `iy` naik ke bawah. `wx` ke kanan pemain, `wy` ke atas, `wz` ke depan. Dunia dalam meter.
- Pesan commit dalam bahasa Indonesia, diawali `F0:` atau `F1:`. **Tanpa** baris `Co-Authored-By` atau tanda AI apa pun.
- Push ke `origin main` di akhir setiap tugas setelah tes lulus.

## Peta file

```
package.json                     root, workspaces, skrip test & typecheck
tsconfig.base.json               opsi TypeScript bersama
vitest.config.ts                 lokasi tes
packages/shared/
  package.json                   nama @jotos/shared
  tsconfig.json
  src/pose.ts                    JOINTS, tipe frame, dist2, dist3, elbowAngle, ARM
  src/rules.ts                   RULES
  src/calibration.ts             calibrate()
  src/body.ts                    headOffset, isGuard, bodyView, isTracked, isPlausible
  src/punch.ts                   createPunchDetector()
  src/resolve.ts                 resolvePunch, computeDamage
  src/match.ts                   class Match
  src/wire.ts                    encodeFrame, decodeFrame
  src/index.ts                   ekspor semua
  test/helpers.ts                pose netral & pengubah sendi
  test/*.test.ts
```

---

### Tugas 1: Fondasi monorepo dan geometri pose

**File:**
- Buat: `package.json`, `tsconfig.base.json`, `vitest.config.ts`
- Buat: `packages/shared/package.json`, `packages/shared/tsconfig.json`
- Buat: `packages/shared/src/pose.ts`
- Buat: `packages/shared/test/helpers.ts`, `packages/shared/test/pose.test.ts`

**Antarmuka:**
- Menghasilkan: `JOINTS`, `Joint`, `JointSample`, `PoseFrame`, `Side`, `ARM`, `dist2(a, b): number`, `dist3(a, b): number`, `elbowAngle(f: PoseFrame, side: Side): number` (derajat). Helper tes `neutral(t)`, `setJ(f, joint, patch)`.

- [ ] **Langkah 1: Buat file konfigurasi root**

`package.json`:
```json
{
  "name": "jotos",
  "private": true,
  "type": "module",
  "workspaces": ["packages/*", "apps/*"],
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc -p packages/shared --noEmit"
  },
  "engines": { "node": ">=24" }
}
```

`tsconfig.base.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "types": ["node"]
  }
}
```

`vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
  },
});
```

`packages/shared/package.json`:
```json
{
  "name": "@jotos/shared",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": { ".": "./src/index.ts" }
}
```

`packages/shared/tsconfig.json`:
```json
{
  "extends": "../../tsconfig.base.json",
  "include": ["src", "test"]
}
```

- [ ] **Langkah 2: Pasang dependensi**

Jalankan: `npm install -D typescript vitest @types/node`
Hasil: `node_modules/` terbentuk, `package-lock.json` dibuat, `devDependencies` di root terisi.

- [ ] **Langkah 3: Tulis helper tes**

`packages/shared/test/helpers.ts`:
```ts
import { JOINTS, type Joint, type JointSample, type PoseFrame } from '../src/pose';

// Pose siap (guard) dengan angka bulat. Lebar bahu gambar 0,20.
// Lengan atas 0,3 m dan lengan bawah 0,3 m, jadi armLength 0,6.
const BASE: Record<Joint, JointSample> = {
  nose:      { ix: 0.50, iy: 0.30, wx:  0.0, wy: 0.65, wz: 0.10, v: 1 },
  lShoulder: { ix: 0.40, iy: 0.40, wx: -0.2, wy: 0.50, wz: 0.00, v: 1 },
  rShoulder: { ix: 0.60, iy: 0.40, wx:  0.2, wy: 0.50, wz: 0.00, v: 1 },
  lElbow:    { ix: 0.38, iy: 0.52, wx: -0.2, wy: 0.20, wz: 0.00, v: 1 },
  rElbow:    { ix: 0.62, iy: 0.52, wx:  0.2, wy: 0.20, wz: 0.00, v: 1 },
  lWrist:    { ix: 0.45, iy: 0.32, wx: -0.2, wy: 0.44, wz: 0.18, v: 1 },
  rWrist:    { ix: 0.55, iy: 0.32, wx:  0.2, wy: 0.44, wz: 0.18, v: 1 },
  lHip:      { ix: 0.43, iy: 0.75, wx: -0.1, wy: 0.00, wz: 0.00, v: 1 },
  rHip:      { ix: 0.57, iy: 0.75, wx:  0.1, wy: 0.00, wz: 0.00, v: 1 },
};

export function neutral(t = 0): PoseFrame {
  const j = {} as Record<Joint, JointSample>;
  for (const k of JOINTS) j[k] = { ...BASE[k] };
  return { t, j };
}

export function setJ(f: PoseFrame, joint: Joint, patch: Partial<JointSample>): PoseFrame {
  f.j[joint] = { ...f.j[joint], ...patch };
  return f;
}
```

- [ ] **Langkah 4: Tulis tes yang gagal**

`packages/shared/test/pose.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { dist2, dist3, elbowAngle, JOINTS } from '../src/pose';
import { neutral, setJ } from './helpers';

describe('pose', () => {
  it('punya 9 sendi dengan urutan tetap', () => {
    expect(JOINTS).toEqual([
      'nose', 'lShoulder', 'rShoulder', 'lElbow', 'rElbow', 'lWrist', 'rWrist', 'lHip', 'rHip',
    ]);
  });

  it('dist2 memakai koordinat gambar', () => {
    const f = neutral();
    expect(dist2(f.j.lShoulder, f.j.rShoulder)).toBeCloseTo(0.2, 6);
  });

  it('dist3 memakai koordinat dunia', () => {
    const f = neutral();
    expect(dist3(f.j.rShoulder, f.j.rElbow)).toBeCloseTo(0.3, 6);
  });

  it('sudut siku pose guard sekitar 36,87 derajat', () => {
    expect(elbowAngle(neutral(), 'right')).toBeCloseTo(36.87, 1);
  });

  it('sudut siku lengan lurus 180 derajat', () => {
    const f = neutral();
    setJ(f, 'rElbow', { wx: 0.2, wy: 0.5, wz: 0.3 });
    setJ(f, 'rWrist', { wx: 0.2, wy: 0.5, wz: 0.6 });
    expect(elbowAngle(f, 'right')).toBeCloseTo(180, 4);
  });
});
```

- [ ] **Langkah 5: Jalankan, pastikan gagal**

Jalankan: `npm test`
Hasil: FAIL, `Failed to resolve import "../src/pose"`.

- [ ] **Langkah 6: Tulis implementasi**

`packages/shared/src/pose.ts`:
```ts
export const JOINTS = [
  'nose', 'lShoulder', 'rShoulder', 'lElbow', 'rElbow', 'lWrist', 'rWrist', 'lHip', 'rHip',
] as const;

export type Joint = (typeof JOINTS)[number];

export interface JointSample {
  ix: number; // gambar 0..1, naik ke kanan pemain
  iy: number; // gambar 0..1, naik ke bawah
  wx: number; // dunia meter, ke kanan pemain
  wy: number; // dunia meter, ke atas
  wz: number; // dunia meter, ke depan (arah kamera)
  v: number;  // keyakinan terlihat 0..1
}

export interface PoseFrame {
  t: number;
  j: Record<Joint, JointSample>;
}

export type Side = 'left' | 'right';

export const ARM: Record<Side, { shoulder: Joint; elbow: Joint; wrist: Joint }> = {
  left: { shoulder: 'lShoulder', elbow: 'lElbow', wrist: 'lWrist' },
  right: { shoulder: 'rShoulder', elbow: 'rElbow', wrist: 'rWrist' },
};

export function dist2(a: JointSample, b: JointSample): number {
  return Math.hypot(a.ix - b.ix, a.iy - b.iy);
}

export function dist3(a: JointSample, b: JointSample): number {
  return Math.hypot(a.wx - b.wx, a.wy - b.wy, a.wz - b.wz);
}

export function elbowAngle(f: PoseFrame, side: Side): number {
  const { shoulder, elbow, wrist } = ARM[side];
  const e = f.j[elbow];
  const s = f.j[shoulder];
  const w = f.j[wrist];
  const ax = s.wx - e.wx, ay = s.wy - e.wy, az = s.wz - e.wz;
  const bx = w.wx - e.wx, by = w.wy - e.wy, bz = w.wz - e.wz;
  const la = Math.hypot(ax, ay, az);
  const lb = Math.hypot(bx, by, bz);
  if (la === 0 || lb === 0) return 0;
  const cos = (ax * bx + ay * by + az * bz) / (la * lb);
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}
```

- [ ] **Langkah 7: Jalankan tes dan typecheck**

Jalankan: `npm test` lalu `npm run typecheck`
Hasil: 5 tes PASS, typecheck tanpa error.

- [ ] **Langkah 8: Commit dan push**

```bash
git add package.json package-lock.json tsconfig.base.json vitest.config.ts packages/shared
git commit -m "F0: fondasi monorepo dan geometri pose"
git push origin main
```

---

### Tugas 2: Angka aturan dan kalibrasi

**File:**
- Buat: `packages/shared/src/rules.ts`, `packages/shared/src/calibration.ts`
- Buat: `packages/shared/test/calibration.test.ts`

**Antarmuka:**
- Memakai: `JOINTS`, `ARM`, `dist2`, `dist3`, `PoseFrame` dari Tugas 1.
- Menghasilkan: `RULES` (objek konstanta), `Calibration { shoulderImg, noseX, noseY, upperArm, foreArm, armLength }`, `calibrate(frames: PoseFrame[]): Calibration` (melempar `Error('NO_VALID_FRAMES')`).

- [ ] **Langkah 1: Tulis `rules.ts`** (tidak punya logika, dipakai semua tugas berikutnya)

`packages/shared/src/rules.ts`:
```ts
// Padanan angka di docs/mekanik.md. Ubah keduanya bersamaan.
export const RULES = {
  calib: { minVisibility: 0.5 },
  defense: { duckY: -0.6, guardMaxNoseDist: 0.9, plausibleFactor: 1.5 },
  punch: {
    historyMs: 300,
    straightExt: 0.9,
    straightStartExt: 0.65,
    straightWindowMs: 300,
    straightMinAngle: 140,
    curveMinTravel: 1.2,
    curveWindowMs: 250,
    curveMinAngle: 60,
    curveMaxAngle: 140,
    rearmMs: 250,
    rearmExt: 0.75,
    straightRefSpeed: 4.0,
    curveRefSpeed: 8.0,
    minPower: 0.5,
  },
  hit: { travelMs: 150, headZoneMinAimY: -0.3, headLane: 0.6, bodyLane: 1.2 },
  damage: {
    base: { straight: 7, hook: 9, uppercut: 11 },
    body: 0.7,
    guardHead: 0.2,
    guardBody: 0.5,
    counter: 1.3,
    counterWindowMs: 500,
    weak: 0.4,
  },
  stamina: {
    max: 100,
    cost: { straight: 6, hook: 8, uppercut: 10 },
    blockCost: 3,
    regenPerSec: 8,
    regenDelayMs: 600,
  },
  rate: { maxPunchesPerSec: 5 },
  match: {
    rounds: 3,
    roundMs: 90_000,
    restMs: 30_000,
    hp: 100,
    getUpHp: 35,
    getUpGuardMs: 1_500,
    countMs: 10_000,
    maxKnockdowns: 3,
  },
} as const;
```

- [ ] **Langkah 2: Tulis tes kalibrasi yang gagal**

`packages/shared/test/calibration.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { calibrate } from '../src/calibration';
import { neutral, setJ } from './helpers';

describe('calibrate', () => {
  it('menghitung ukuran badan dari pose siap', () => {
    const c = calibrate([neutral(0), neutral(33), neutral(66)]);
    expect(c.shoulderImg).toBeCloseTo(0.2, 6);
    expect(c.noseX).toBeCloseTo(0.5, 6);
    expect(c.noseY).toBeCloseTo(0.3, 6);
    expect(c.upperArm).toBeCloseTo(0.3, 6);
    expect(c.foreArm).toBeCloseTo(0.3, 6);
    expect(c.armLength).toBeCloseTo(0.6, 6);
  });

  it('mengabaikan frame dengan sendi yang tidak terlihat', () => {
    const bad = setJ(neutral(10), 'nose', { ix: 0.9, v: 0.2 });
    const c = calibrate([neutral(0), bad]);
    expect(c.noseX).toBeCloseTo(0.5, 6);
  });

  it('melempar error kalau tidak ada frame yang layak', () => {
    const bad = setJ(neutral(0), 'lWrist', { v: 0.1 });
    expect(() => calibrate([bad])).toThrow('NO_VALID_FRAMES');
    expect(() => calibrate([])).toThrow('NO_VALID_FRAMES');
  });
});
```

- [ ] **Langkah 3: Jalankan, pastikan gagal**

Jalankan: `npm test -- calibration`
Hasil: FAIL, `Failed to resolve import "../src/calibration"`.

- [ ] **Langkah 4: Tulis implementasi**

`packages/shared/src/calibration.ts`:
```ts
import { ARM, JOINTS, dist2, dist3, type PoseFrame, type Side } from './pose';
import { RULES } from './rules';

export interface Calibration {
  shoulderImg: number; // satu S dalam satuan gambar
  noseX: number;
  noseY: number;
  upperArm: number; // meter
  foreArm: number;  // meter
  armLength: number; // upperArm + foreArm
}

export function calibrate(frames: PoseFrame[]): Calibration {
  const good = frames.filter((f) => JOINTS.every((k) => f.j[k].v >= RULES.calib.minVisibility));
  if (good.length === 0) throw new Error('NO_VALID_FRAMES');

  const avg = (fn: (f: PoseFrame) => number) =>
    good.reduce((sum, f) => sum + fn(f), 0) / good.length;
  const seg = (f: PoseFrame, side: Side, part: 'upper' | 'fore') => {
    const a = ARM[side];
    return part === 'upper'
      ? dist3(f.j[a.shoulder], f.j[a.elbow])
      : dist3(f.j[a.elbow], f.j[a.wrist]);
  };

  const upperArm = avg((f) => (seg(f, 'left', 'upper') + seg(f, 'right', 'upper')) / 2);
  const foreArm = avg((f) => (seg(f, 'left', 'fore') + seg(f, 'right', 'fore')) / 2);

  return {
    shoulderImg: avg((f) => dist2(f.j.lShoulder, f.j.rShoulder)),
    noseX: avg((f) => f.j.nose.ix),
    noseY: avg((f) => f.j.nose.iy),
    upperArm,
    foreArm,
    armLength: upperArm + foreArm,
  };
}
```

- [ ] **Langkah 5: Jalankan tes dan typecheck**

Jalankan: `npm test` lalu `npm run typecheck`
Hasil: semua PASS (8 tes), typecheck bersih.

- [ ] **Langkah 6: Commit dan push**

```bash
git add packages/shared/src/rules.ts packages/shared/src/calibration.ts packages/shared/test/calibration.test.ts
git commit -m "F1: angka aturan dan kalibrasi badan"
git push origin main
```

---

### Tugas 3: Posisi kepala, guard, dan kualitas frame

**File:**
- Buat: `packages/shared/src/body.ts`
- Buat: `packages/shared/test/body.test.ts`

**Antarmuka:**
- Memakai: `Calibration` (Tugas 2), `RULES`, `dist2`, `dist3`, `PoseFrame`.
- Menghasilkan: `BodyView { head: { x: number; y: number }; guard: boolean }`, `headOffset(f, c)`, `isGuard(f, c): boolean`, `bodyView(f, c): BodyView`, `isTracked(f): boolean`, `isPlausible(f, c): boolean`.

- [ ] **Langkah 1: Tulis tes yang gagal**

`packages/shared/test/body.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { bodyView, headOffset, isGuard, isPlausible, isTracked } from '../src/body';
import { calibrate } from '../src/calibration';
import { neutral, setJ } from './helpers';

const c = calibrate([neutral()]);

describe('headOffset', () => {
  it('nol saat netral', () => {
    const h = headOffset(neutral(), c);
    expect(h.x).toBeCloseTo(0, 6);
    expect(h.y).toBeCloseTo(0, 6);
  });

  it('geser 0,12 ke kanan = 0,6 S', () => {
    const h = headOffset(setJ(neutral(), 'nose', { ix: 0.62 }), c);
    expect(h.x).toBeCloseTo(0.6, 6);
  });

  it('menunduk 0,16 = -0,8 S', () => {
    const h = headOffset(setJ(neutral(), 'nose', { iy: 0.46 }), c);
    expect(h.y).toBeCloseTo(-0.8, 6);
  });
});

describe('isGuard', () => {
  it('aktif pada pose siap', () => {
    expect(isGuard(neutral(), c)).toBe(true);
  });

  it('mati kalau satu tangan di bawah bahu', () => {
    expect(isGuard(setJ(neutral(), 'rWrist', { iy: 0.6 }), c)).toBe(false);
  });

  it('mati kalau satu tangan jauh dari hidung', () => {
    expect(isGuard(setJ(neutral(), 'rWrist', { ix: 0.9, iy: 0.3 }), c)).toBe(false);
  });
});

describe('bodyView', () => {
  it('menggabungkan kepala dan guard', () => {
    const v = bodyView(setJ(neutral(), 'nose', { ix: 0.62 }), c);
    expect(v.head.x).toBeCloseTo(0.6, 6);
    expect(v.guard).toBe(true);
  });
});

describe('isTracked', () => {
  it('true kalau hidung dan kedua bahu terlihat', () => {
    expect(isTracked(neutral())).toBe(true);
  });

  it('false kalau bahu tidak terlihat', () => {
    expect(isTracked(setJ(neutral(), 'lShoulder', { v: 0.3 }))).toBe(false);
  });
});

describe('isPlausible', () => {
  it('true untuk pose normal', () => {
    expect(isPlausible(neutral(), c)).toBe(true);
  });

  it('false kalau lengan atas lebih dari 1,5 kali kalibrasi', () => {
    expect(isPlausible(setJ(neutral(), 'lElbow', { wy: -0.3 }), c)).toBe(false);
  });
});
```

- [ ] **Langkah 2: Jalankan, pastikan gagal**

Jalankan: `npm test -- body`
Hasil: FAIL, `Failed to resolve import "../src/body"`.

- [ ] **Langkah 3: Tulis implementasi**

`packages/shared/src/body.ts`:
```ts
import type { Calibration } from './calibration';
import { ARM, dist2, dist3, type PoseFrame, type Side } from './pose';
import { RULES } from './rules';

export interface BodyView {
  head: { x: number; y: number };
  guard: boolean;
}

export function headOffset(f: PoseFrame, c: Calibration): { x: number; y: number } {
  return {
    x: (f.j.nose.ix - c.noseX) / c.shoulderImg,
    y: -(f.j.nose.iy - c.noseY) / c.shoulderImg,
  };
}

export function isGuard(f: PoseFrame, c: Calibration): boolean {
  const shoulderY = (f.j.lShoulder.iy + f.j.rShoulder.iy) / 2;
  return [f.j.lWrist, f.j.rWrist].every(
    (w) =>
      w.iy < shoulderY &&
      dist2(w, f.j.nose) / c.shoulderImg <= RULES.defense.guardMaxNoseDist,
  );
}

export function bodyView(f: PoseFrame, c: Calibration): BodyView {
  return { head: headOffset(f, c), guard: isGuard(f, c) };
}

export function isTracked(f: PoseFrame): boolean {
  const min = RULES.calib.minVisibility;
  return f.j.nose.v >= min && f.j.lShoulder.v >= min && f.j.rShoulder.v >= min;
}

export function isPlausible(f: PoseFrame, c: Calibration): boolean {
  const k = RULES.defense.plausibleFactor;
  return (['left', 'right'] as Side[]).every((side) => {
    const a = ARM[side];
    return (
      dist3(f.j[a.shoulder], f.j[a.elbow]) <= c.upperArm * k &&
      dist3(f.j[a.elbow], f.j[a.wrist]) <= c.foreArm * k
    );
  });
}
```

- [ ] **Langkah 4: Jalankan tes dan typecheck**

Jalankan: `npm test` lalu `npm run typecheck`
Hasil: semua PASS (19 tes), typecheck bersih.

- [ ] **Langkah 5: Commit dan push**

```bash
git add packages/shared/src/body.ts packages/shared/test/body.test.ts
git commit -m "F1: posisi kepala, guard, dan cek kualitas frame"
git push origin main
```

---

### Tugas 4: Detektor pukulan lurus

**File:**
- Buat: `packages/shared/src/punch.ts`
- Buat: `packages/shared/test/punch-straight.test.ts`

**Antarmuka:**
- Memakai: `Calibration`, `RULES`, `ARM`, `dist3`, `elbowAngle`, `PoseFrame`, `Side`.
- Menghasilkan: `PunchKind = 'straight' | 'hook' | 'uppercut'`, `PunchEvent { hand: Side; kind: PunchKind; t: number; power: number; aimX: number; aimY: number }`, `PunchDetector { update(f: PoseFrame): PunchEvent[] }`, `createPunchDetector(c: Calibration): PunchDetector`.

- [ ] **Langkah 1: Tulis tes yang gagal**

`packages/shared/test/punch-straight.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { calibrate } from '../src/calibration';
import { createPunchDetector } from '../src/punch';
import type { PoseFrame } from '../src/pose';
import { neutral, setJ } from './helpers';

const c = calibrate([neutral()]);

// Tangan kanan maju ke kamera. ext = wz / 0,6 karena wx dan wy sama dengan bahu.
function rightAt(t: number, wz: number, extended = false): PoseFrame {
  const f = neutral(t);
  setJ(f, 'rWrist', { wx: 0.2, wy: 0.5, wz, ix: 0.6, iy: 0.38 });
  if (extended) setJ(f, 'rElbow', { wx: 0.2, wy: 0.5, wz: 0.3 });
  return f;
}

function run(frames: PoseFrame[]) {
  const d = createPunchDetector(c);
  return frames.map((f) => d.update(f));
}

describe('pukulan lurus', () => {
  it('tercatat saat ext naik dari guard ke lurus dalam 100 ms', () => {
    const out = run([neutral(0), rightAt(50, 0.36), rightAt(100, 0.6, true)]);
    expect(out[0]).toEqual([]);
    expect(out[1]).toEqual([]);
    expect(out[2]).toHaveLength(1);
    const p = out[2]![0]!;
    expect(p.hand).toBe('right');
    expect(p.kind).toBe('straight');
    expect(p.t).toBe(100);
    expect(p.power).toBe(1);
    expect(p.aimX).toBeCloseTo(0.5, 6);
    expect(p.aimY).toBeCloseTo(0.1, 6);
  });

  it('power mengikuti kecepatan: 0,316 ke 1,0 dalam 290 ms = 0,59', () => {
    const out = run([neutral(0), rightAt(150, 0.36), rightAt(290, 0.6, true)]);
    expect(out[2]![0]!.power).toBeCloseTo(0.59, 2);
  });

  it('tidak tercatat kalau terlalu lambat (awal di luar 300 ms)', () => {
    const out = run([neutral(0), rightAt(200, 0.48), rightAt(400, 0.6, true)]);
    expect(out.flat()).toEqual([]);
  });

  it('tidak tercatat kalau siku menekuk walau ext tinggi', () => {
    const f = rightAt(100, 0.6);
    setJ(f, 'rElbow', { wx: 0.45, wy: 0.5, wz: 0.3 });
    const out = run([neutral(0), f]);
    expect(out.flat()).toEqual([]);
  });

  it('satu pukulan yang ditahan hanya tercatat sekali', () => {
    const out = run([neutral(0), rightAt(100, 0.6, true), rightAt(150, 0.6, true)]);
    expect(out.flat()).toHaveLength(1);
  });

  it('pukulan kedua baru tercatat setelah tangan ditarik dan 250 ms lewat', () => {
    const out = run([
      neutral(0),
      rightAt(100, 0.6, true), // pukulan 1
      neutral(200),            // ditarik, tapi baru 100 ms
      rightAt(260, 0.6, true), // belum siap, tidak tercatat
      neutral(400),            // siap lagi
      rightAt(450, 0.36),
      rightAt(500, 0.6, true), // pukulan 2
    ]);
    expect(out.map((o) => o.length)).toEqual([0, 1, 0, 0, 0, 0, 1]);
  });
});
```

Catatan tes siku menekuk: siku dipindah ke (0,45; 0,5; 0,3). Vektor siku→bahu (−0,25; 0; −0,3), siku→pergelangan (−0,25; 0; 0,3), sudutnya sekitar 100°, di bawah 140°. Perpindahan pergelangan di gambar hanya 0,39 S, jadi detektor hook juga tidak menyala.

- [ ] **Langkah 2: Jalankan, pastikan gagal**

Jalankan: `npm test -- punch-straight`
Hasil: FAIL, `Failed to resolve import "../src/punch"`.

- [ ] **Langkah 3: Tulis implementasi** (cabang hook/uppercut dibuat di Tugas 5; di sini `detectCurve` mengembalikan `null`)

`packages/shared/src/punch.ts`:
```ts
import type { Calibration } from './calibration';
import { ARM, dist3, elbowAngle, type JointSample, type PoseFrame, type Side } from './pose';
import { RULES } from './rules';

export type PunchKind = 'straight' | 'hook' | 'uppercut';

export interface PunchEvent {
  hand: Side;
  kind: PunchKind;
  t: number;
  power: number; // 0,5 sampai 1
  aimX: number;  // S, positif = sisi kanan penyerang
  aimY: number;  // S, positif = di atas garis bahu
}

export interface PunchDetector {
  update(f: PoseFrame): PunchEvent[];
}

interface Sample { t: number; ext: number; x: number; y: number }
interface HandState { history: Sample[]; armed: boolean; lastFire: number }
interface Detected { kind: PunchKind; power: number }

const P = RULES.punch;

function clampPower(x: number): number {
  return Math.min(1, Math.max(P.minPower, x));
}

export function createPunchDetector(c: Calibration): PunchDetector {
  const hands: Record<Side, HandState> = {
    left: { history: [], armed: true, lastFire: -Infinity },
    right: { history: [], armed: true, lastFire: -Infinity },
  };

  function detectStraight(h: HandState, ext: number, angle: number, t: number): Detected | null {
    if (ext < P.straightExt || angle < P.straightMinAngle) return null;
    let low: Sample | null = null;
    for (const s of h.history) {
      if (s.t >= t || t - s.t > P.straightWindowMs) continue;
      if (!low || s.ext < low.ext) low = s;
    }
    if (!low || low.ext > P.straightStartExt) return null;
    const speed = (ext - low.ext) / ((t - low.t) / 1000);
    return { kind: 'straight', power: clampPower(speed / P.straightRefSpeed) };
  }

  function detectCurve(
    _side: Side, _h: HandState, _wrist: JointSample, _angle: number, _t: number,
  ): Detected | null {
    return null;
  }

  function step(side: Side, f: PoseFrame): PunchEvent | null {
    const h = hands[side];
    const a = ARM[side];
    const wrist = f.j[a.wrist];
    const ext = dist3(wrist, f.j[a.shoulder]) / c.armLength;

    if (!h.armed) {
      if (f.t - h.lastFire >= P.rearmMs && ext <= P.rearmExt) h.armed = true;
      else return null;
    }

    h.history.push({ t: f.t, ext, x: wrist.ix, y: wrist.iy });
    h.history = h.history.filter((s) => f.t - s.t <= P.historyMs);

    const angle = elbowAngle(f, side);
    const hit = detectStraight(h, ext, angle, f.t) ?? detectCurve(side, h, wrist, angle, f.t);
    if (!hit) return null;

    h.armed = false;
    h.lastFire = f.t;
    h.history = [];

    const midX = (f.j.lShoulder.ix + f.j.rShoulder.ix) / 2;
    const midY = (f.j.lShoulder.iy + f.j.rShoulder.iy) / 2;
    return {
      hand: side,
      kind: hit.kind,
      t: f.t,
      power: hit.power,
      aimX: (wrist.ix - midX) / c.shoulderImg,
      aimY: -(wrist.iy - midY) / c.shoulderImg,
    };
  }

  return {
    update(f) {
      const out: PunchEvent[] = [];
      for (const side of ['left', 'right'] as const) {
        const e = step(side, f);
        if (e) out.push(e);
      }
      return out;
    },
  };
}
```

- [ ] **Langkah 4: Jalankan tes dan typecheck**

Jalankan: `npm test` lalu `npm run typecheck`
Hasil: semua PASS (25 tes), typecheck bersih.

- [ ] **Langkah 5: Commit dan push**

```bash
git add packages/shared/src/punch.ts packages/shared/test/punch-straight.test.ts
git commit -m "F1: detektor pukulan lurus"
git push origin main
```

---

### Tugas 5: Detektor hook dan uppercut

**File:**
- Ubah: `packages/shared/src/punch.ts` (isi `detectCurve`)
- Buat: `packages/shared/test/punch-curve.test.ts`

**Antarmuka:**
- Memakai: semua dari Tugas 4.
- Menghasilkan: tidak ada nama baru. `createPunchDetector` kini juga mengeluarkan `kind: 'hook'` dan `'uppercut'`.

- [ ] **Langkah 1: Tulis tes yang gagal**

`packages/shared/test/punch-curve.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { calibrate } from '../src/calibration';
import { createPunchDetector } from '../src/punch';
import type { PoseFrame } from '../src/pose';
import { neutral, setJ } from './helpers';

const c = calibrate([neutral()]);

function run(frames: PoseFrame[]) {
  const d = createPunchDetector(c);
  return frames.map((f) => d.update(f)).flat();
}

// Siku kanan menekuk 90 derajat di depan badan: ext 0,707, sudut siku 90.
function bentRight(f: PoseFrame): PoseFrame {
  setJ(f, 'rElbow', { wx: 0.2, wy: 0.5, wz: 0.3 });
  setJ(f, 'rWrist', { wx: -0.1, wy: 0.5, wz: 0.3 });
  return f;
}

describe('hook', () => {
  it('tangan kanan menyapu ke kiri 1,35 S dalam 100 ms', () => {
    const start = setJ(neutral(0), 'rWrist', { ix: 0.75, iy: 0.35 });
    const end = bentRight(setJ(neutral(100), 'rWrist', { ix: 0.48, iy: 0.33 }));
    setJ(end, 'rWrist', { ix: 0.48, iy: 0.33 });
    const out = run([start, end]);
    expect(out).toHaveLength(1);
    expect(out[0]!.kind).toBe('hook');
    expect(out[0]!.hand).toBe('right');
    expect(out[0]!.power).toBe(1);
    expect(out[0]!.aimX).toBeCloseTo(-0.1, 6);
    expect(out[0]!.aimY).toBeCloseTo(0.35, 6);
  });

  it('tangan kanan bergerak ke luar (ke kanan) diabaikan', () => {
    const start = setJ(neutral(0), 'rWrist', { ix: 0.5, iy: 0.35 });
    const end = bentRight(neutral(100));
    setJ(end, 'rWrist', { ix: 0.8, iy: 0.36 });
    expect(run([start, end])).toEqual([]);
  });

  it('perpindahan di bawah 1,2 S diabaikan', () => {
    const start = setJ(neutral(0), 'rWrist', { ix: 0.70, iy: 0.35 });
    const end = bentRight(neutral(100));
    setJ(end, 'rWrist', { ix: 0.50, iy: 0.35 });
    expect(run([start, end])).toEqual([]);
  });
});

describe('uppercut', () => {
  it('tangan kanan naik 1,4 S dalam 120 ms', () => {
    const start = setJ(neutral(0), 'rWrist', { ix: 0.58, iy: 0.62 });
    const end = neutral(120);
    // Siku 90 derajat dengan pergelangan naik: ext 0,68.
    setJ(end, 'rElbow', { wx: 0.2, wy: 0.3, wz: 0.2 });
    setJ(end, 'rWrist', { wx: 0.2, wy: 0.51, wz: 0.41, ix: 0.56, iy: 0.34 });
    const out = run([start, end]);
    expect(out).toHaveLength(1);
    expect(out[0]!.kind).toBe('uppercut');
  });
});
```

Cek angka hook: `dx` = (0,48 − 0,75) / 0,2 = −1,35, `dy` = −(0,33 − 0,35) / 0,2 = 0,1. Jarak 1,354 ≥ 1,2, `|dx|` ≥ `dy`, tangan kanan bergerak ke kiri (`dx` < 0), jadi hook. Kecepatan 13,5 S/detik ÷ 8 dibatasi jadi 1.
Cek angka uppercut: `dx` = −0,1, `dy` = 1,4, `dy` > `|dx|`. Sudut siku: siku→bahu (0; 0,2; −0,2), siku→pergelangan (0; 0,21; 0,21), hasil kali titik 0, jadi 90°.

- [ ] **Langkah 2: Jalankan, pastikan gagal**

Jalankan: `npm test -- punch-curve`
Hasil: FAIL di tes "tangan kanan menyapu ke kiri" dan "tangan kanan naik" (`expected [] to have a length of 1`).

- [ ] **Langkah 3: Ganti `detectCurve` di `punch.ts`**

Ganti seluruh fungsi `detectCurve` dengan:
```ts
  function detectCurve(
    side: Side, h: HandState, wrist: JointSample, angle: number, t: number,
  ): Detected | null {
    if (angle < P.curveMinAngle || angle > P.curveMaxAngle) return null;
    let best: Sample | null = null;
    let bestD = 0;
    let bestDx = 0;
    let bestDy = 0;
    for (const s of h.history) {
      if (s.t >= t || t - s.t > P.curveWindowMs) continue;
      const dx = (wrist.ix - s.x) / c.shoulderImg;
      const dy = -(wrist.iy - s.y) / c.shoulderImg;
      const d = Math.hypot(dx, dy);
      if (d > bestD) { best = s; bestD = d; bestDx = dx; bestDy = dy; }
    }
    if (!best || bestD < P.curveMinTravel) return null;

    const power = clampPower(bestD / ((t - best.t) / 1000) / P.curveRefSpeed);
    if (bestDy > Math.abs(bestDx)) return { kind: 'uppercut', power };
    const towardCenter = side === 'right' ? bestDx < 0 : bestDx > 0;
    return towardCenter ? { kind: 'hook', power } : null;
  }
```

- [ ] **Langkah 4: Jalankan tes dan typecheck**

Jalankan: `npm test` lalu `npm run typecheck`
Hasil: semua PASS (29 tes, termasuk tes pukulan lurus dari Tugas 4), typecheck bersih.

- [ ] **Langkah 5: Commit dan push**

```bash
git add packages/shared/src/punch.ts packages/shared/test/punch-curve.test.ts
git commit -m "F1: detektor hook dan uppercut"
git push origin main
```

---

### Tugas 6: Penilaian kena dan damage

**File:**
- Buat: `packages/shared/src/resolve.ts`
- Buat: `packages/shared/test/resolve.test.ts`

**Antarmuka:**
- Memakai: `BodyView` (Tugas 3), `PunchEvent`, `PunchKind` (Tugas 4), `RULES`.
- Menghasilkan: `Zone = 'head' | 'body'`, `Outcome { result: 'hit' | 'blocked' | 'miss'; zone: Zone }`, `resolvePunch(p: Pick<PunchEvent, 'aimX' | 'aimY'>, def: BodyView | null): Outcome`, `DamageInput { kind; power; zone; blocked; counter; weak }`, `computeDamage(i: DamageInput): number`.

- [ ] **Langkah 1: Tulis tes yang gagal** (setiap baris tabel di `docs/mekanik.md` bagian 5 dan 6)

`packages/shared/test/resolve.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { computeDamage, resolvePunch } from '../src/resolve';

const view = (x: number, y = 0, guard = false) => ({ head: { x, y }, guard });
const rightStraight = { aimX: 0.5, aimY: 0.1 };

describe('resolvePunch ke kepala', () => {
  it('lawan diam di tengah: kena', () => {
    expect(resolvePunch(rightStraight, view(0))).toEqual({ result: 'hit', zone: 'head' });
  });
  it('lawan slip ke kanan dirinya 0,7: meleset', () => {
    expect(resolvePunch(rightStraight, view(0.7)).result).toBe('miss');
  });
  it('lawan slip ke kiri dirinya 0,7: kena (masuk jalur)', () => {
    expect(resolvePunch(rightStraight, view(-0.7)).result).toBe('hit');
  });
  it('lawan duck: meleset', () => {
    expect(resolvePunch(rightStraight, view(0, -0.8)).result).toBe('miss');
  });
  it('lawan guard: diblok', () => {
    expect(resolvePunch(rightStraight, view(0, 0, true))).toEqual({ result: 'blocked', zone: 'head' });
  });
  it('lawan tidak terbaca: dianggap di tengah tanpa guard', () => {
    expect(resolvePunch(rightStraight, null)).toEqual({ result: 'hit', zone: 'head' });
  });
});

describe('resolvePunch ke badan', () => {
  const bodyShot = { aimX: 0.5, aimY: -0.6 };
  it('slip dan duck tidak menyelamatkan badan', () => {
    expect(resolvePunch(bodyShot, view(0.9, -0.8))).toEqual({ result: 'hit', zone: 'body' });
  });
  it('bidikan terlalu lebar meleset', () => {
    expect(resolvePunch({ aimX: 1.5, aimY: -0.6 }, view(0)).result).toBe('miss');
  });
  it('guard memblok badan', () => {
    expect(resolvePunch(bodyShot, view(0, 0, true)).result).toBe('blocked');
  });
});

describe('computeDamage', () => {
  const base = { power: 1, zone: 'head' as const, blocked: false, counter: false, weak: false };
  it('hook power 0,8 ke kepala yang guard = 1,4', () => {
    expect(computeDamage({ ...base, kind: 'hook', power: 0.8, blocked: true })).toBe(1.4);
  });
  it('uppercut counter tanpa guard = 14,3', () => {
    expect(computeDamage({ ...base, kind: 'uppercut', counter: true })).toBe(14.3);
  });
  it('hook ke badan = 6,3', () => {
    expect(computeDamage({ ...base, kind: 'hook', zone: 'body' })).toBe(6.3);
  });
  it('lurus lemah = 2,8', () => {
    expect(computeDamage({ ...base, kind: 'straight', weak: true })).toBe(2.8);
  });
  it('lurus counter = 9,1', () => {
    expect(computeDamage({ ...base, kind: 'straight', counter: true })).toBe(9.1);
  });
});
```

- [ ] **Langkah 2: Jalankan, pastikan gagal**

Jalankan: `npm test -- resolve`
Hasil: FAIL, `Failed to resolve import "../src/resolve"`.

- [ ] **Langkah 3: Tulis implementasi**

`packages/shared/src/resolve.ts`:
```ts
import type { BodyView } from './body';
import type { PunchEvent, PunchKind } from './punch';
import { RULES } from './rules';

export type Zone = 'head' | 'body';

export interface Outcome {
  result: 'hit' | 'blocked' | 'miss';
  zone: Zone;
}

const CENTER: BodyView = { head: { x: 0, y: 0 }, guard: false };

export function resolvePunch(
  p: Pick<PunchEvent, 'aimX' | 'aimY'>,
  def: BodyView | null,
): Outcome {
  const d = def ?? CENTER;
  const H = RULES.hit;
  const zone: Zone = p.aimY >= H.headZoneMinAimY ? 'head' : 'body';

  if (zone === 'head') {
    if (d.head.y <= RULES.defense.duckY) return { result: 'miss', zone };
    // Berhadapan: sisi kanan penyerang = sisi kiri lawan, jadi tanda kepala lawan dibalik.
    if (Math.abs(p.aimX + d.head.x) > H.headLane) return { result: 'miss', zone };
  } else if (Math.abs(p.aimX) > H.bodyLane) {
    return { result: 'miss', zone };
  }
  return { result: d.guard ? 'blocked' : 'hit', zone };
}

export interface DamageInput {
  kind: PunchKind;
  power: number;
  zone: Zone;
  blocked: boolean;
  counter: boolean;
  weak: boolean;
}

export function computeDamage(i: DamageInput): number {
  const D = RULES.damage;
  const zone = i.zone === 'body' ? D.body : 1;
  const guard = i.blocked ? (i.zone === 'head' ? D.guardHead : D.guardBody) : 1;
  const raw =
    D.base[i.kind] * i.power * zone * guard * (i.counter ? D.counter : 1) * (i.weak ? D.weak : 1);
  return Math.round(raw * 10) / 10;
}
```

- [ ] **Langkah 4: Jalankan tes dan typecheck**

Jalankan: `npm test` lalu `npm run typecheck`
Hasil: semua PASS (43 tes), typecheck bersih.

- [ ] **Langkah 5: Commit dan push**

```bash
git add packages/shared/src/resolve.ts packages/shared/test/resolve.test.ts
git commit -m "F1: penilaian kena, blok, meleset, dan damage"
git push origin main
```

---

### Tugas 7: Wasit pertandingan (pukulan, stamina, counter, batas kecepatan)

**File:**
- Buat: `packages/shared/src/match.ts`
- Buat: `packages/shared/test/match-punch.test.ts`

**Antarmuka:**
- Memakai: `BodyView`, `PunchEvent`, `resolvePunch`, `computeDamage`, `Zone`, `RULES`.
- Menghasilkan: `PlayerId = 'a' | 'b'`, `other(p)`, `PlayerState`, `Phase`, `Winner`, `MatchEvent`, `Views = Record<PlayerId, BodyView | null>`, `class Match { phase; round; phaseEndsAt; players; winner; constructor(now: number); punch(attacker: PlayerId, p: PunchEvent, now: number): boolean; tick(now: number, views: Views): MatchEvent[] }`. Knockdown dan ronde ditambahkan di Tugas 8, tapi bentuk kelasnya sudah final di sini.

- [ ] **Langkah 1: Tulis tes yang gagal**

`packages/shared/test/match-punch.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { Match, type Views } from '../src/match';
import type { PunchEvent } from '../src/punch';

const center = { head: { x: 0, y: 0 }, guard: false };
const views = (b = center, a = center): Views => ({ a, b });
const jab = (o: Partial<PunchEvent> = {}): PunchEvent => ({
  hand: 'right', kind: 'straight', t: 0, power: 1, aimX: 0.5, aimY: 0.1, ...o,
});

describe('Match: pukulan', () => {
  it('kena 150 ms setelah dilempar, damage 7, stamina 94', () => {
    const m = new Match(0);
    expect(m.punch('a', jab(), 1000)).toBe(true);
    expect(m.tick(1100, views())).toEqual([]);
    const ev = m.tick(1150, views());
    expect(ev).toEqual([
      { type: 'hit', attacker: 'a', zone: 'head', kind: 'straight', damage: 7, counter: false, weak: false, t: 1150 },
    ]);
    expect(m.players.b.hp).toBe(93);
    expect(m.players.a.stamina).toBe(94);
    expect(m.players.a.score).toBe(7);
    expect(m.players.a.stats).toEqual({ thrown: 1, landed: 1, blocked: 0 });
  });

  it('meleset kalau lawan slip, lalu balasan lawan jadi counter (9,1)', () => {
    const m = new Match(0);
    m.punch('a', jab(), 1000);
    const miss = m.tick(1150, views({ head: { x: 0.7, y: 0 }, guard: false }));
    expect(miss).toEqual([{ type: 'miss', attacker: 'a', kind: 'straight', t: 1150 }]);
    m.punch('b', jab(), 1200);
    const ev = m.tick(1350, views());
    expect(ev[0]).toMatchObject({ type: 'hit', attacker: 'b', damage: 9.1, counter: true });
    expect(m.players.a.hp).toBeCloseTo(90.9, 6);
  });

  it('diblok guard: damage 1,4, stamina lawan berkurang 3', () => {
    const m = new Match(0);
    m.punch('a', jab(), 1000);
    const ev = m.tick(1150, views({ head: { x: 0, y: 0 }, guard: true }));
    expect(ev[0]).toMatchObject({ type: 'blocked', attacker: 'a', damage: 1.4 });
    expect(m.players.b.stamina).toBe(97);
    expect(m.players.b.hp).toBeCloseTo(98.6, 6);
  });

  it('lawan tidak terbaca dianggap kena', () => {
    const m = new Match(0);
    m.punch('a', jab(), 1000);
    expect(m.tick(1150, { a: center, b: null })[0]).toMatchObject({ type: 'hit' });
  });

  it('pukulan keenam dalam 1 detik ditolak', () => {
    const m = new Match(0);
    const ok = [0, 10, 20, 30, 40, 50].map((d) => m.punch('a', jab(), 1000 + d));
    expect(ok).toEqual([true, true, true, true, true, false]);
    expect(m.punch('a', jab(), 2001)).toBe(true);
  });

  it('stamina kurang: pukulan lemah, damage 2,8, stamina jadi 0', () => {
    const m = new Match(0);
    m.players.a.stamina = 3;
    m.punch('a', jab(), 1000);
    expect(m.tick(1150, views())[0]).toMatchObject({ type: 'hit', damage: 2.8, weak: true });
    expect(m.players.a.stamina).toBe(0);
  });

  it('stamina pulih 8 per detik setelah jeda 600 ms (diam 5 detik = +35,2)', () => {
    const m = new Match(0);
    m.players.a.stamina = 28;
    m.players.a.lastPunchAt = 0;
    m.tick(5000, views());
    expect(m.players.a.stamina).toBeCloseTo(63.2, 6);
  });
});
```

- [ ] **Langkah 2: Jalankan, pastikan gagal**

Jalankan: `npm test -- match-punch`
Hasil: FAIL, `Failed to resolve import "../src/match"`.

- [ ] **Langkah 3: Tulis implementasi**

`packages/shared/src/match.ts`:
```ts
import type { BodyView } from './body';
import type { PunchEvent, PunchKind } from './punch';
import { computeDamage, resolvePunch, type Zone } from './resolve';
import { RULES } from './rules';

export type PlayerId = 'a' | 'b';
export const other = (p: PlayerId): PlayerId => (p === 'a' ? 'b' : 'a');

export interface Down { since: number; guardSince: number | null }

export interface PlayerState {
  hp: number;
  stamina: number;
  knockdowns: number;
  score: number;
  down: Down | null;
  lastPunchAt: number;
  lastMissAt: number;
  recentPunches: number[];
  stats: { thrown: number; landed: number; blocked: number };
}

export type Phase = 'round' | 'rest' | 'over';
export type Winner = PlayerId | 'draw';
export type Views = Record<PlayerId, BodyView | null>;

export type MatchEvent =
  | { type: 'hit'; attacker: PlayerId; zone: Zone; kind: PunchKind; damage: number; counter: boolean; weak: boolean; t: number }
  | { type: 'blocked'; attacker: PlayerId; zone: Zone; kind: PunchKind; damage: number; t: number }
  | { type: 'miss'; attacker: PlayerId; kind: PunchKind; t: number }
  | { type: 'knockdown'; player: PlayerId; count: number; t: number }
  | { type: 'getup'; player: PlayerId; t: number }
  | { type: 'roundEnd'; round: number; t: number }
  | { type: 'roundStart'; round: number; t: number }
  | { type: 'matchEnd'; winner: Winner; method: 'ko' | 'tko' | 'points'; t: number };

interface Pending { attacker: PlayerId; punch: PunchEvent; weak: boolean; resolveAt: number }

const M = RULES.match;
const S = RULES.stamina;

function freshPlayer(): PlayerState {
  return {
    hp: M.hp,
    stamina: S.max,
    knockdowns: 0,
    score: 0,
    down: null,
    lastPunchAt: -Infinity,
    lastMissAt: -Infinity,
    recentPunches: [],
    stats: { thrown: 0, landed: 0, blocked: 0 },
  };
}

export class Match {
  phase: Phase = 'round';
  round = 1;
  phaseEndsAt: number;
  players: Record<PlayerId, PlayerState> = { a: freshPlayer(), b: freshPlayer() };
  winner: Winner | null = null;
  private pending: Pending[] = [];
  private lastTick: number;

  constructor(now: number) {
    this.phaseEndsAt = now + M.roundMs;
    this.lastTick = now;
  }

  punch(attacker: PlayerId, p: PunchEvent, now: number): boolean {
    if (this.phase !== 'round') return false;
    const me = this.players[attacker];
    if (me.down || this.players[other(attacker)].down) return false;

    me.recentPunches = me.recentPunches.filter((t) => now - t < 1000);
    if (me.recentPunches.length >= RULES.rate.maxPunchesPerSec) return false;
    me.recentPunches.push(now);

    const cost = S.cost[p.kind];
    const weak = me.stamina < cost;
    me.stamina = Math.max(0, me.stamina - cost);
    me.lastPunchAt = now;
    me.stats.thrown++;
    this.pending.push({ attacker, punch: p, weak, resolveAt: now + RULES.hit.travelMs });
    return true;
  }

  tick(now: number, views: Views): MatchEvent[] {
    if (this.phase === 'over') return [];
    const events: MatchEvent[] = [];
    const dt = now - this.lastTick;
    this.lastTick = now;

    this.regen(now, dt);

    if (this.phase === 'round') {
      const due = this.pending.filter((p) => p.resolveAt <= now).sort((x, y) => x.resolveAt - y.resolveAt);
      this.pending = this.pending.filter((p) => p.resolveAt > now);
      for (const d of due) {
        this.resolve(d, views, events);
        if (this.winner) return events;
      }
    }

    return events;
  }

  private regen(now: number, dt: number): void {
    for (const p of Object.values(this.players)) {
      const effective = Math.min(dt, now - p.lastPunchAt - S.regenDelayMs);
      if (effective > 0) p.stamina = Math.min(S.max, p.stamina + (S.regenPerSec * effective) / 1000);
    }
  }

  private resolve(d: Pending, views: Views, events: MatchEvent[]): void {
    const defId = other(d.attacker);
    const A = this.players[d.attacker];
    const D = this.players[defId];
    const t = d.resolveAt;
    if (A.down || D.down) return;

    const out = resolvePunch(d.punch, views[defId]);
    if (out.result === 'miss') {
      A.lastMissAt = t;
      events.push({ type: 'miss', attacker: d.attacker, kind: d.punch.kind, t });
      return;
    }

    const blocked = out.result === 'blocked';
    const counter = t - D.lastMissAt <= RULES.damage.counterWindowMs;
    const damage = computeDamage({
      kind: d.punch.kind, power: d.punch.power, zone: out.zone, blocked, counter, weak: d.weak,
    });
    D.hp = Math.max(0, D.hp - damage);
    A.score += damage;

    if (blocked) {
      D.stamina = Math.max(0, D.stamina - S.blockCost);
      A.stats.blocked++;
      events.push({ type: 'blocked', attacker: d.attacker, zone: out.zone, kind: d.punch.kind, damage, t });
    } else {
      A.stats.landed++;
      events.push({ type: 'hit', attacker: d.attacker, zone: out.zone, kind: d.punch.kind, damage, counter, weak: d.weak, t });
    }
  }
}
```

- [ ] **Langkah 4: Jalankan tes dan typecheck**

Jalankan: `npm test` lalu `npm run typecheck`
Hasil: semua PASS (50 tes), typecheck bersih.

- [ ] **Langkah 5: Commit dan push**

```bash
git add packages/shared/src/match.ts packages/shared/test/match-punch.test.ts
git commit -m "F1: wasit pukulan, stamina, counter, dan batas kecepatan"
git push origin main
```

---

### Tugas 8: Knockdown, KO, TKO, ronde, menang angka

**File:**
- Ubah: `packages/shared/src/match.ts`
- Buat: `packages/shared/test/match-rounds.test.ts`

**Antarmuka:**
- Memakai: `Match` dari Tugas 7.
- Menghasilkan: tidak ada nama baru. `tick` kini mengeluarkan `knockdown`, `getup`, `roundEnd`, `roundStart`, `matchEnd`.

- [ ] **Langkah 1: Tulis tes yang gagal**

`packages/shared/test/match-rounds.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { Match, type Views } from '../src/match';
import type { PunchEvent } from '../src/punch';

const center = { head: { x: 0, y: 0 }, guard: false };
const guard = { head: { x: 0, y: 0 }, guard: true };
const views = (b = center, a = center): Views => ({ a, b });
const jab: PunchEvent = { hand: 'right', kind: 'straight', t: 0, power: 1, aimX: 0.5, aimY: 0.1 };

function knockDownB(): Match {
  const m = new Match(0);
  m.players.b.hp = 5;
  m.punch('a', jab, 1000);
  return m;
}

describe('knockdown', () => {
  it('HP 0 membuat pemain jatuh', () => {
    const m = knockDownB();
    const ev = m.tick(1150, views());
    expect(ev.map((e) => e.type)).toEqual(['hit', 'knockdown']);
    expect(ev[1]).toEqual({ type: 'knockdown', player: 'b', count: 1, t: 1150 });
    expect(m.players.b.hp).toBe(0);
    expect(m.players.b.down).not.toBeNull();
  });

  it('pukulan dari dan ke pemain yang jatuh ditolak', () => {
    const m = knockDownB();
    m.tick(1150, views());
    expect(m.punch('a', jab, 1200)).toBe(false);
    expect(m.punch('b', jab, 1200)).toBe(false);
  });

  it('bangun setelah guard ditahan 1,5 detik, HP jadi 35, waktu ronde berhenti selama jatuh', () => {
    const m = knockDownB();
    m.tick(1150, views());
    expect(m.tick(2000, views(guard))).toEqual([]);
    expect(m.tick(3500, views(guard))).toEqual([{ type: 'getup', player: 'b', t: 3500 }]);
    expect(m.players.b.hp).toBe(35);
    expect(m.players.b.down).toBeNull();
    expect(m.phaseEndsAt).toBe(90_000 + 850 + 1500);
  });

  it('guard terputus mengulang hitungan bangun', () => {
    const m = knockDownB();
    m.tick(1150, views());
    m.tick(2000, views(guard));
    m.tick(3000, views(center));
    expect(m.tick(3600, views(guard))).toEqual([]);
    expect(m.tick(5100, views(guard))).toEqual([{ type: 'getup', player: 'b', t: 5100 }]);
  });

  it('tidak bangun dalam 10 detik: KO', () => {
    const m = knockDownB();
    m.tick(1150, views());
    m.tick(5000, views());
    const ev = m.tick(11_150, views());
    expect(ev).toEqual([{ type: 'matchEnd', winner: 'a', method: 'ko', t: 11_150 }]);
    expect(m.phase).toBe('over');
    expect(m.tick(12_000, views())).toEqual([]);
  });

  it('jatuh ketiga kalinya: TKO', () => {
    const m = knockDownB();
    m.players.b.knockdowns = 2;
    const ev = m.tick(1150, views());
    expect(ev.map((e) => e.type)).toEqual(['hit', 'knockdown', 'matchEnd']);
    expect(ev[2]).toEqual({ type: 'matchEnd', winner: 'a', method: 'tko', t: 1150 });
  });
});

describe('ronde', () => {
  it('3 ronde 90 detik dengan istirahat 30 detik, lalu seri kalau skor sama', () => {
    const m = new Match(0);
    expect(m.tick(90_000, views())).toEqual([{ type: 'roundEnd', round: 1, t: 90_000 }]);
    expect(m.phase).toBe('rest');
    expect(m.punch('a', jab, 90_500)).toBe(false);
    expect(m.tick(120_000, views())).toEqual([{ type: 'roundStart', round: 2, t: 120_000 }]);
    expect(m.phase).toBe('round');
    expect(m.phaseEndsAt).toBe(210_000);
    m.tick(210_000, views());
    m.tick(240_000, views());
    expect(m.round).toBe(3);
    expect(m.tick(330_000, views())).toEqual([
      { type: 'roundEnd', round: 3, t: 330_000 },
      { type: 'matchEnd', winner: 'draw', method: 'points', t: 330_000 },
    ]);
  });

  it('stamina penuh lagi di awal ronde', () => {
    const m = new Match(0);
    m.tick(90_000, views());
    m.players.a.stamina = 10;
    m.players.a.lastPunchAt = 119_999;
    m.tick(120_000, views());
    expect(m.players.a.stamina).toBe(100);
  });

  it('menang angka untuk skor lebih besar', () => {
    const m = new Match(0);
    m.players.a.score = 10;
    m.players.b.score = 20.5;
    m.tick(90_000, views());
    m.tick(120_000, views());
    m.tick(210_000, views());
    m.tick(240_000, views());
    const ev = m.tick(330_000, views());
    expect(ev[1]).toEqual({ type: 'matchEnd', winner: 'b', method: 'points', t: 330_000 });
  });
});
```

Cek angka `phaseEndsAt`: tick 1150 tidak menambah (jatuh terjadi di tick itu, sesudah cek jeda). Tick 2000: b sedang jatuh, `dt` = 850 ditambahkan. Tick 3500: `dt` = 1500 ditambahkan, lalu b bangun. Total 90 000 + 850 + 1500.

- [ ] **Langkah 2: Jalankan, pastikan gagal**

Jalankan: `npm test -- match-rounds`
Hasil: FAIL (tidak ada event `knockdown`, `getup`, `roundEnd`).

- [ ] **Langkah 3: Ubah `match.ts`**

a. Di `tick`, ganti isi dari `this.regen(now, dt);` sampai `return events;` dengan:
```ts
    if (this.phase === 'round' && (this.players.a.down || this.players.b.down)) {
      this.phaseEndsAt += dt;
    }

    this.regen(now, dt);

    if (this.phase === 'round') {
      const due = this.pending.filter((p) => p.resolveAt <= now).sort((x, y) => x.resolveAt - y.resolveAt);
      this.pending = this.pending.filter((p) => p.resolveAt > now);
      for (const d of due) {
        this.resolve(d, views, events);
        if (this.winner) return events;
      }
      this.updateDowns(now, views, events);
      if (this.winner) return events;
    }

    this.updatePhase(now, events);
    return events;
```

b. Di akhir `resolve`, setelah blok `if (blocked) { ... } else { ... }`, tambahkan:
```ts
    if (D.hp <= 0) {
      D.knockdowns++;
      events.push({ type: 'knockdown', player: defId, count: D.knockdowns, t });
      if (D.knockdowns >= M.maxKnockdowns) {
        this.end(d.attacker, 'tko', t, events);
        return;
      }
      D.down = { since: t, guardSince: null };
      this.pending = [];
    }
```

c. Tambahkan method berikut di dalam kelas `Match`:
```ts
  private updateDowns(now: number, views: Views, events: MatchEvent[]): void {
    for (const id of ['a', 'b'] as const) {
      const p = this.players[id];
      if (!p.down) continue;
      if (views[id]?.guard) p.down.guardSince ??= now;
      else p.down.guardSince = null;

      if (p.down.guardSince !== null && now - p.down.guardSince >= M.getUpGuardMs) {
        p.hp = M.getUpHp;
        p.down = null;
        events.push({ type: 'getup', player: id, t: now });
      } else if (now - p.down.since >= M.countMs) {
        this.end(other(id), 'ko', now, events);
        return;
      }
    }
  }

  private updatePhase(now: number, events: MatchEvent[]): void {
    if (this.phase === 'round' && now >= this.phaseEndsAt) {
      events.push({ type: 'roundEnd', round: this.round, t: now });
      this.pending = [];
      if (this.round >= M.rounds) {
        const a = Math.round(this.players.a.score * 10);
        const b = Math.round(this.players.b.score * 10);
        this.end(a === b ? 'draw' : a > b ? 'a' : 'b', 'points', now, events);
      } else {
        this.phase = 'rest';
        this.phaseEndsAt = now + M.restMs;
      }
    } else if (this.phase === 'rest' && now >= this.phaseEndsAt) {
      this.round++;
      this.phase = 'round';
      this.phaseEndsAt = now + M.roundMs;
      for (const p of Object.values(this.players)) p.stamina = S.max;
      events.push({ type: 'roundStart', round: this.round, t: now });
    }
  }

  private end(winner: Winner, method: 'ko' | 'tko' | 'points', t: number, events: MatchEvent[]): void {
    this.winner = winner;
    this.phase = 'over';
    this.pending = [];
    events.push({ type: 'matchEnd', winner, method, t });
  }
```

- [ ] **Langkah 4: Jalankan tes dan typecheck**

Jalankan: `npm test` lalu `npm run typecheck`
Hasil: semua PASS (59 tes, termasuk 7 tes `match-punch`), typecheck bersih.

- [ ] **Langkah 5: Commit dan push**

```bash
git add packages/shared/src/match.ts packages/shared/test/match-rounds.test.ts
git commit -m "F1: knockdown, KO, TKO, ronde, dan menang angka"
git push origin main
```

---

### Tugas 9: Format kirim pose dan ekspor paket

**File:**
- Buat: `packages/shared/src/wire.ts`, `packages/shared/src/index.ts`
- Buat: `packages/shared/test/wire.test.ts`

**Antarmuka:**
- Memakai: `JOINTS`, `PoseFrame`, dan semua modul sebelumnya.
- Menghasilkan: `WireFrame { t: number; j: number[] }`, `encodeFrame(f: PoseFrame): WireFrame`, `decodeFrame(w: unknown): PoseFrame` (melempar `Error('BAD_FRAME')`). `index.ts` mengekspor semua nama dari Tugas 1 sampai 9.

- [ ] **Langkah 1: Tulis tes yang gagal**

`packages/shared/test/wire.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import * as shared from '../src/index';
import { decodeFrame, encodeFrame } from '../src/wire';
import { neutral, setJ } from './helpers';

describe('wire', () => {
  it('encode menghasilkan 54 angka dibulatkan 3 desimal', () => {
    const w = encodeFrame(setJ(neutral(12.3456), 'nose', { ix: 0.123456 }));
    expect(w.t).toBe(12.346);
    expect(w.j).toHaveLength(54);
    expect(w.j[0]).toBe(0.123);
  });

  it('decode(encode(f)) sama dengan f untuk angka 3 desimal', () => {
    const f = neutral(100);
    expect(decodeFrame(encodeFrame(f))).toEqual(f);
  });

  it('menolak bentuk yang salah', () => {
    expect(() => decodeFrame(null)).toThrow('BAD_FRAME');
    expect(() => decodeFrame({ t: 1, j: [1, 2, 3] })).toThrow('BAD_FRAME');
    expect(() => decodeFrame({ t: 'x', j: new Array(54).fill(0) })).toThrow('BAD_FRAME');
    expect(() => decodeFrame({ t: 1, j: [...new Array(53).fill(0), Number.NaN] })).toThrow('BAD_FRAME');
  });

  it('size JSON di bawah 400 byte', () => {
    expect(JSON.stringify({ type: 'pose', ...encodeFrame(neutral(18234.5)) }).length).toBeLessThan(400);
  });

  it('index mengekspor semua bagian mesin', () => {
    for (const name of [
      'JOINTS', 'dist2', 'dist3', 'elbowAngle', 'RULES', 'calibrate', 'headOffset', 'isGuard',
      'bodyView', 'isTracked', 'isPlausible', 'createPunchDetector', 'resolvePunch',
      'computeDamage', 'Match', 'other', 'encodeFrame', 'decodeFrame',
    ]) {
      expect(shared, name).toHaveProperty(name);
    }
  });
});
```

- [ ] **Langkah 2: Jalankan, pastikan gagal**

Jalankan: `npm test -- wire`
Hasil: FAIL, `Failed to resolve import "../src/index"`.

- [ ] **Langkah 3: Tulis implementasi**

`packages/shared/src/wire.ts`:
```ts
import { JOINTS, type Joint, type JointSample, type PoseFrame } from './pose';

export interface WireFrame { t: number; j: number[] }

const FIELDS = ['ix', 'iy', 'wx', 'wy', 'wz', 'v'] as const;
const LEN = JOINTS.length * FIELDS.length;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function encodeFrame(f: PoseFrame): WireFrame {
  const j: number[] = [];
  for (const k of JOINTS) for (const field of FIELDS) j.push(r3(f.j[k][field]));
  return { t: r3(f.t), j };
}

export function decodeFrame(w: unknown): PoseFrame {
  if (typeof w !== 'object' || w === null) throw new Error('BAD_FRAME');
  const { t, j } = w as { t?: unknown; j?: unknown };
  if (typeof t !== 'number' || !Number.isFinite(t)) throw new Error('BAD_FRAME');
  if (!Array.isArray(j) || j.length !== LEN) throw new Error('BAD_FRAME');
  if (!j.every((x) => typeof x === 'number' && Number.isFinite(x))) throw new Error('BAD_FRAME');

  const nums = j as number[];
  const out = {} as Record<Joint, JointSample>;
  JOINTS.forEach((k, i) => {
    const o = i * FIELDS.length;
    out[k] = {
      ix: nums[o]!, iy: nums[o + 1]!, wx: nums[o + 2]!, wy: nums[o + 3]!, wz: nums[o + 4]!, v: nums[o + 5]!,
    };
  });
  return { t, j: out };
}
```

`packages/shared/src/index.ts`:
```ts
export * from './pose';
export * from './rules';
export * from './calibration';
export * from './body';
export * from './punch';
export * from './resolve';
export * from './match';
export * from './wire';
```

- [ ] **Langkah 4: Jalankan tes dan typecheck**

Jalankan: `npm test` lalu `npm run typecheck`
Hasil: semua PASS (64 tes), typecheck bersih.

- [ ] **Langkah 5: Commit dan push**

```bash
git add packages/shared/src/wire.ts packages/shared/src/index.ts packages/shared/test/wire.test.ts
git commit -m "F1: format kirim pose dan ekspor paket shared"
git push origin main
```

---

## Setelah F1 selesai

- Centang F0 dan F1 di `docs/roadmap.md`, commit `Docs: F0 dan F1 selesai`.
- Tulis rencana F2 (kamera, pose, latihan) di `docs/plans/`.
