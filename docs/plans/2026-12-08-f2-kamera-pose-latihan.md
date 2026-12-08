# F2 Kamera, Pose, Latihan: Rencana Implementasi

> **Untuk agen yang mengerjakan:** WAJIB pakai superpowers:subagent-driven-development (disarankan) atau superpowers:executing-plans untuk menjalankan rencana ini per tugas. Langkah memakai checkbox (`- [ ]`).

**Tujuan:** Membuka `/latihan` di browser, kalibrasi dengan kamera, lalu main sesi latihan 60 detik (target, "Hindari!", skor, layar hasil), plus panel `?debug=1` dan rekaman pose ke file JSON. Mode `?demo=1` memakai gerakan buatan supaya halaman bisa dicoba dan diuji tanpa kamera.

**Arsitektur:** Semua logika yang bisa diuji ditulis sebagai fungsi murni. Penyaring frame (`createPlayerFeed`) masuk `packages/shared` karena server F4 memakainya juga. Mesin latihan, alur kalibrasi, konversi MediaPipe, sumber demo, router, metrik debug, dan perekam ada di `apps/web/src` sebagai modul murni yang diuji Vitest. Kode DOM (kamera, MediaPipe, kanvas, halaman) hanya merangkai modul murni itu dan diperiksa lewat browser di Tugas 9.

**Teknologi:** Vite (port 5200), TypeScript tanpa framework UI, `@mediapipe/tasks-vision` PoseLandmarker (model lite, mode VIDEO, GPU), Vitest.

**Uji kering:** semua kode dan tes di rencana ini sudah dicoba di salinan repo sebelum rencana di-commit: 141 tes lulus (81 lama + 60 baru), `tsc` lulus untuk `packages/shared` dan `apps/web` (kecuali import MediaPipe yang memang belum terpasang saat itu).

## Batasan global

- Semua angka aturan diambil dari `RULES` di `packages/shared/src/rules.ts`. Tidak boleh ada angka aturan yang ditulis langsung di file lain. Angka tampilan (ukuran huruf, durasi animasi, panjang rekaman debug, hitung mundur 3 detik) boleh ditulis di kode web.
- Tidak boleh memanggil `Date.now()` atau `performance.now()` di `packages/shared` dan di modul murni `apps/web/src` (yang punya tes). Waktu selalu masuk lewat argumen. Hanya halaman dan sumber kamera yang membaca `performance.now()`.
- Modul murni di `apps/web/src` tidak boleh menyentuh `window`, `document`, atau `navigator`, dan tidak boleh meng-import `@mediapipe/tasks-vision` (kecuali `import type`).
- Koordinat mengikuti `docs/mekanik.md` bagian 1. Video sendiri ditampilkan seperti cermin (`transform: scaleX(-1)`), sehingga titik `ix` digambar di layar pada `ix × lebar` tanpa dibalik lagi.
- Teks di layar dalam bahasa Indonesia santai, tanpa istilah teknis ("pose", "landmark", "latency"), sesuai `docs/gaya-web.md` bagian 9.
- Pesan commit dalam bahasa Indonesia, diawali `F2:`. **Tanpa** baris `Co-Authored-By` atau tanda AI apa pun.
- Push ke `origin main` di akhir setiap tugas setelah `npm test` dan `npm run typecheck` lulus.

## Peta file

```
packages/shared/
  src/rules.ts                 + calib.holdMs, tracking, practice
  src/feed.ts                  createPlayerFeed(calib): saring frame -> detektor + bodyView
  src/index.ts                 + ekspor feed
  test/boundaries.test.ts      tes batas angka bagian 3 dan 5, cermin RULES §11
  test/feed.test.ts            tes penyaring
  test/flow.test.ts            frame -> feed -> Match sampai kena/blok
apps/web/
  package.json                 @jotos/web, skrip dev/build, predev salin wasm
  tsconfig.json                DOM + vite/client
  vite.config.ts               port 5200
  index.html
  scripts/copy-mediapipe.mjs   salin wasm MediaPipe ke public/mediapipe/wasm
  src/main.ts                  titik masuk, pilih halaman per rute
  src/router.ts                matchRoute (murni) + startRouter (DOM)
  src/pages/home.ts            beranda
  src/pages/soon.ts            halaman sementara (lobi, room, 404)
  src/pages/practice.ts        halaman latihan (merangkai semua)
  src/camera/landmarks.ts      MediaPipe -> PoseFrame (murni)
  src/camera/camera.ts         getUserMedia, pesan galat kamera
  src/camera/pose-tracker.ts   PoseLandmarker
  src/camera/source.ts         tipe PoseSource
  src/camera/camera-source.ts  kamera + tracker -> PoseSource
  src/camera/demo-source.ts    gerakan buatan untuk ?demo=1 (murni)
  src/game/calibration-flow.ts mesin status kalibrasi (murni)
  src/game/practice-engine.ts  mesin latihan (murni)
  src/game/draw.ts             gambar kerangka, panduan, target (targetPoint murni)
  src/game/debug-metrics.ts    angka panel debug (murni)
  src/game/recorder.ts         perekam frame (murni)
  src/game/debug-panel.ts      panel debug (DOM)
  src/styles/tokens.css        warna dan ukuran dari gaya-web
  src/styles/base.css          dasar, tombol, input
  src/styles/screens.css       beranda dan latihan
  test/*.test.ts
.claude/launch.json            konfigurasi pratinjau "web"
```

---

### Tugas 1: Angka latihan di RULES dan tes batas

**File:**
- Ubah: `packages/shared/src/rules.ts`
- Buat: `packages/shared/test/boundaries.test.ts`

- [ ] **Langkah 1: Tulis tes yang gagal**

`packages/shared/test/boundaries.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { isGuard, isTracked } from '../src/body';
import { calibrate } from '../src/calibration';
import { resolvePunch } from '../src/resolve';
import { RULES } from '../src/rules';
import { neutral, setJ } from './helpers';

const open = { head: { x: 0, y: 0 }, guard: false };
const c = calibrate([neutral()]);

describe('batas penilaian kena (mekanik bagian 5)', () => {
  it('lajur kepala: |aimX + headX| = 0,6 masih kena, 0,61 meleset', () => {
    expect(resolvePunch({ aimX: 0.6, aimY: 0 }, open).result).toBe('hit');
    expect(resolvePunch({ aimX: -0.6, aimY: 0 }, open).result).toBe('hit');
    expect(resolvePunch({ aimX: 0.61, aimY: 0 }, open).result).toBe('miss');
  });

  it('lajur badan: |aimX| = 1,2 masih kena, 1,21 meleset', () => {
    expect(resolvePunch({ aimX: 1.2, aimY: -1 }, open).result).toBe('hit');
    expect(resolvePunch({ aimX: -1.2, aimY: -1 }, open).result).toBe('hit');
    expect(resolvePunch({ aimX: 1.21, aimY: -1 }, open).result).toBe('miss');
  });

  it('zona: aimY = −0,3 masih kepala, −0,31 sudah badan', () => {
    expect(resolvePunch({ aimX: 0, aimY: -0.3 }, open).zone).toBe('head');
    expect(resolvePunch({ aimX: 0, aimY: -0.31 }, open).zone).toBe('body');
  });

  it('duck: kepala y = −0,6 sudah lolos, −0,59 masih kena', () => {
    expect(resolvePunch({ aimX: 0, aimY: 0 }, { head: { x: 0, y: -0.6 }, guard: false }).result).toBe('miss');
    expect(resolvePunch({ aimX: 0, aimY: 0 }, { head: { x: 0, y: -0.59 }, guard: false }).result).toBe('hit');
  });
});

describe('batas bertahan dan pelacakan (mekanik bagian 3 dan 10)', () => {
  function wristsAt(sNose: number) {
    const f = neutral();
    const d = sNose * c.shoulderImg;
    setJ(f, 'lWrist', { ix: 0.5 - d, iy: 0.3 });
    setJ(f, 'rWrist', { ix: 0.5 + d, iy: 0.3 });
    return f;
  }

  it('guard: pergelangan 0,85 S dari hidung masih guard, 0,95 S tidak', () => {
    expect(isGuard(wristsAt(0.85), c)).toBe(true);
    expect(isGuard(wristsAt(0.95), c)).toBe(false);
  });

  it('terlacak: v = 0,5 masih terlacak, 0,49 tidak', () => {
    const a = neutral();
    setJ(a, 'nose', { v: 0.5 });
    expect(isTracked(a)).toBe(true);
    const b = neutral();
    setJ(b, 'nose', { v: 0.49 });
    expect(isTracked(b)).toBe(false);
    const d = neutral();
    setJ(d, 'lShoulder', { v: 0.49 });
    expect(isTracked(d)).toBe(false);
  });
});

describe('RULES sama dengan mekanik bagian 2, 10, 11', () => {
  it('kalibrasi ditahan 3 detik', () => {
    expect(RULES.calib.holdMs).toBe(3000);
  });

  it('jeda 5 detik, kalah setelah 30 detik', () => {
    expect(RULES.tracking).toEqual({ pauseAfterMs: 5000, forfeitAfterMs: 30_000 });
  });

  it('angka latihan', () => {
    expect(RULES.practice).toEqual({
      sessionMs: 60_000,
      targetLifeMs: 1200,
      targetGapMs: 300,
      hitPoints: 10,
      speedBonusMax: 5,
      targetRadius: 0.5,
      headY: 0.3,
      bodyY: -0.8,
      laneX: 0.6,
      dodgeMinMs: 8000,
      dodgeMaxMs: 12_000,
      dodgeWindowMs: 600,
      dodgeOk: 15,
      dodgeFail: -10,
      slipX: 0.6,
    });
  });
});
```

- [ ] **Langkah 2: Jalankan, pastikan gagal**

Jalankan: `npm test -- boundaries`
Hasil yang diharapkan: tes bagian 5 dan 3 lulus (aturan sudah ada), tiga tes `RULES` gagal karena `holdMs`, `tracking`, `practice` belum ada. `npm run typecheck` juga gagal di file ini.

- [ ] **Langkah 3: Tambah angka ke RULES**

Di `packages/shared/src/rules.ts`, ubah baris `calib` dan tambahkan dua kelompok baru sebelum penutup objek `RULES` (biarkan kelompok lain apa adanya):

```ts
  calib: { minVisibility: 0.5, minShoulderImg: 0.05, minSegment: 0.15, maxSegment: 0.5, holdMs: 3000 },
```

```ts
  tracking: { pauseAfterMs: 5000, forfeitAfterMs: 30_000 },
  practice: {
    sessionMs: 60_000,
    targetLifeMs: 1200,
    targetGapMs: 300,
    hitPoints: 10,
    speedBonusMax: 5,
    targetRadius: 0.5,
    headY: 0.3,
    bodyY: -0.8,
    laneX: 0.6,
    dodgeMinMs: 8000,
    dodgeMaxMs: 12_000,
    dodgeWindowMs: 600,
    dodgeOk: 15,
    dodgeFail: -10,
    slipX: 0.6,
  },
```

Kalau `RULES` diakhiri `as const`, biarkan.

- [ ] **Langkah 4: Jalankan semua tes dan typecheck**

Jalankan: `npm test` lalu `npm run typecheck`
Hasil yang diharapkan: semua lulus (81 tes lama + 9 tes baru).

- [ ] **Langkah 5: Commit dan push**

```bash
git add packages/shared/src/rules.ts packages/shared/test/boundaries.test.ts
git commit -m "F2: angka latihan dan pelacakan di RULES, tes batas"
git push origin main
```

---

### Tugas 2: Penyaring frame `createPlayerFeed`

**File:**
- Buat: `packages/shared/src/feed.ts`
- Ubah: `packages/shared/src/index.ts`
- Buat: `packages/shared/test/feed.test.ts`
- Buat: `packages/shared/test/flow.test.ts`
- Ubah: `packages/shared/test/helpers.ts` (tambah `jab`)

Aturan (mekanik bagian 10), dicek berurutan untuk setiap frame:
1. Waktu tidak maju (`t` ≤ `t` frame terakhir yang diterima) atau bukan angka → `dropped: 'time'`, tanpa pukulan, `view` = view terakhir, `untrackedMs` tidak berubah.
2. Tidak terlacak (`isTracked` salah) → `view: null`, tanpa pukulan, detektor tidak dijalankan. `untrackedMs` = `t` − waktu frame terlacak terakhir (atau frame pertama kalau belum pernah terlacak).
3. Terlacak tapi tidak masuk akal (`isPlausible` salah) → `dropped: 'implausible'`, tanpa pukulan, `view` = view terakhir, `untrackedMs` = 0.
4. Selain itu → detektor dijalankan, `view` = `bodyView`, `untrackedMs` = 0.

- [ ] **Langkah 1: Tulis tes yang gagal**

Tambahkan di akhir `packages/shared/test/helpers.ts`:

```ts
// Jab kanan ke kamera. Siku ikut maju separuh jarak supaya panjang lengan tetap wajar.
export function jab(t: number, wz: number): PoseFrame {
  const f = neutral(t);
  const k = (wz - 0.18) / 0.42;
  setJ(f, 'rElbow', { wy: 0.2 + 0.3 * k, wz: 0.3 * k });
  setJ(f, 'rWrist', { wx: 0.2, wy: 0.44 + 0.06 * k, wz, ix: 0.55 + 0.05 * k, iy: 0.32 + 0.06 * k });
  return f;
}
```

`packages/shared/test/feed.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { calibrate } from '../src/calibration';
import { createPlayerFeed } from '../src/feed';
import type { PoseFrame } from '../src/pose';
import { RULES } from '../src/rules';
import { jab, neutral, setJ } from './helpers';

const c = calibrate([neutral()]);

function untracked(t: number): PoseFrame {
  const f = neutral(t);
  setJ(f, 'nose', { v: 0.2 });
  return f;
}

describe('createPlayerFeed', () => {
  it('frame normal memberi view dan tidak dibuang', () => {
    const r = createPlayerFeed(c).accept(neutral(0));
    expect(r.dropped).toBeNull();
    expect(r.punches).toEqual([]);
    expect(r.untrackedMs).toBe(0);
    expect(r.view?.guard).toBe(true);
    expect(r.view?.head.x).toBeCloseTo(0, 6);
  });

  it('membuang frame yang waktunya mundur atau sama, view tetap yang terakhir', () => {
    const feed = createPlayerFeed(c);
    const first = feed.accept(neutral(100));
    const back = feed.accept(neutral(50));
    expect(back.dropped).toBe('time');
    expect(back.view).toEqual(first.view);
    expect(feed.accept(neutral(100)).dropped).toBe('time');
    expect(feed.accept(neutral(150)).dropped).toBeNull();
  });

  it('frame tidak terlacak: view null dan lama hilang dihitung', () => {
    const feed = createPlayerFeed(c);
    feed.accept(neutral(0));
    const a = feed.accept(untracked(100));
    expect(a.view).toBeNull();
    expect(a.dropped).toBeNull();
    expect(a.untrackedMs).toBe(100);
    const b = feed.accept(untracked(5000));
    expect(b.untrackedMs).toBe(RULES.tracking.pauseAfterMs);
    expect(feed.accept(neutral(5100)).untrackedMs).toBe(0);
  });

  it('frame yang mundur waktunya tidak mengubah lama hilang', () => {
    const feed = createPlayerFeed(c);
    feed.accept(neutral(0));
    feed.accept(untracked(300));
    expect(feed.accept(untracked(200)).untrackedMs).toBe(300);
  });

  it('belum pernah terlacak: lama hilang dihitung dari frame pertama', () => {
    const feed = createPlayerFeed(c);
    expect(feed.accept(untracked(1000)).untrackedMs).toBe(0);
    expect(feed.accept(untracked(1400)).untrackedMs).toBe(400);
  });

  it('frame tidak masuk akal dibuang tanpa pukulan, view tetap yang terakhir', () => {
    const feed = createPlayerFeed(c);
    const first = feed.accept(neutral(0));
    const f = neutral(33);
    setJ(f, 'rWrist', { wx: 0.2, wy: 0.44, wz: 0.9 }); // lengan bawah 0,93 m > 1,5 x 0,3 m
    const r = feed.accept(f);
    expect(r.dropped).toBe('implausible');
    expect(r.punches).toEqual([]);
    expect(r.view).toEqual(first.view);
    expect(r.untrackedMs).toBe(0);
  });

  it('frame sah diteruskan ke detektor: jab kanan tercatat', () => {
    const feed = createPlayerFeed(c);
    feed.accept(neutral(0));
    expect(feed.accept(jab(50, 0.36)).punches).toEqual([]);
    const r = feed.accept(jab(100, 0.6));
    expect(r.punches).toHaveLength(1);
    expect(r.punches[0]!.kind).toBe('straight');
    expect(r.punches[0]!.hand).toBe('right');
    expect(r.punches[0]!.aimX).toBeCloseTo(0.5, 6);
    expect(r.punches[0]!.aimY).toBeCloseTo(0.1, 6);
  });

  it('frame tidak terlacak tidak masuk detektor', () => {
    const feed = createPlayerFeed(c);
    feed.accept(neutral(0));
    feed.accept(jab(50, 0.36));
    const f = jab(100, 0.6);
    setJ(f, 'nose', { v: 0.1 });
    expect(feed.accept(f).punches).toEqual([]);
  });
});
```

`packages/shared/test/flow.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { calibrate } from '../src/calibration';
import { createPlayerFeed } from '../src/feed';
import { Match, type MatchEvent } from '../src/match';
import type { PoseFrame } from '../src/pose';
import { jab, neutral, setJ } from './helpers';

const c = calibrate([neutral()]);

function handsDown(t: number): PoseFrame {
  const f = neutral(t);
  setJ(f, 'lWrist', { iy: 0.6 });
  setJ(f, 'rWrist', { iy: 0.6 });
  return f;
}

function fight(defender: (t: number) => PoseFrame) {
  const a = createPlayerFeed(c);
  const b = createPlayerFeed(c);
  const m = new Match(0);
  const events: MatchEvent[] = [];
  const frames: Array<[number, PoseFrame]> = [[0, neutral(0)], [50, jab(50, 0.36)], [100, jab(100, 0.6)], [250, neutral(250)]];
  for (const [t, fa] of frames) {
    const ra = a.accept(fa);
    const rb = b.accept(defender(t));
    for (const p of ra.punches) m.punch('a', p, t);
    events.push(...m.tick(t, { a: ra.view, b: rb.view }));
  }
  return { m, events };
}

describe('aliran frame -> feed -> Match', () => {
  it('jab kanan ke lawan yang tangannya turun: kena 7', () => {
    const { m, events } = fight(handsDown);
    expect(events).toEqual([
      { type: 'hit', attacker: 'a', zone: 'head', kind: 'straight', damage: 7, counter: false, weak: false, t: 250 },
    ]);
    expect(m.players.b.hp).toBe(93);
  });

  it('jab kanan ke lawan yang guard: diblok', () => {
    const { events } = fight(neutral);
    expect(events).toHaveLength(1);
    expect(events[0]!.type).toBe('blocked');
  });
});
```

Catatan: `jab` ditaruh di `helpers.ts` karena dipakai dua file tes. Jangan meng-import satu file tes dari file tes lain, karena Vitest akan ikut menjalankan isinya dua kali.

- [ ] **Langkah 2: Jalankan, pastikan gagal**

Jalankan: `npm test -- feed flow`
Hasil yang diharapkan: GAGAL, modul `../src/feed` tidak ditemukan.

- [ ] **Langkah 3: Tulis implementasi**

`packages/shared/src/feed.ts`:

```ts
import { bodyView, isPlausible, isTracked, type BodyView } from './body';
import type { Calibration } from './calibration';
import type { PoseFrame } from './pose';
import { createPunchDetector, type PunchEvent } from './punch';

export type DropReason = 'time' | 'implausible';

export interface FeedResult {
  punches: PunchEvent[];
  view: BodyView | null;
  dropped: DropReason | null;
  untrackedMs: number;
}

export interface PlayerFeed {
  accept(f: PoseFrame): FeedResult;
}

// Penyaring frame satu pemain (mekanik bagian 10). Dipakai browser (latihan) dan server (F4).
export function createPlayerFeed(c: Calibration): PlayerFeed {
  const detector = createPunchDetector(c);
  let lastT = -Infinity;
  let lastTrackedT: number | null = null;
  let lastView: BodyView | null = null;
  let untrackedMs = 0;

  return {
    accept(f) {
      if (!Number.isFinite(f.t) || f.t <= lastT) {
        return { punches: [], view: lastView, dropped: 'time', untrackedMs };
      }
      lastT = f.t;
      lastTrackedT ??= f.t;

      if (!isTracked(f)) {
        lastView = null;
        untrackedMs = f.t - lastTrackedT;
        return { punches: [], view: null, dropped: null, untrackedMs };
      }
      lastTrackedT = f.t;
      untrackedMs = 0;

      if (!isPlausible(f, c)) {
        return { punches: [], view: lastView, dropped: 'implausible', untrackedMs };
      }
      lastView = bodyView(f, c);
      return { punches: detector.update(f), view: lastView, dropped: null, untrackedMs };
    },
  };
}
```

Di `packages/shared/src/index.ts` tambahkan baris:

```ts
export * from './feed';
```

- [ ] **Langkah 4: Jalankan semua tes dan typecheck**

Jalankan: `npm test` lalu `npm run typecheck`
Hasil yang diharapkan: semua lulus.

- [ ] **Langkah 5: Commit dan push**

```bash
git add packages/shared/src/feed.ts packages/shared/src/index.ts packages/shared/test/helpers.ts packages/shared/test/feed.test.ts packages/shared/test/flow.test.ts
git commit -m "F2: penyaring frame createPlayerFeed dan tes aliran ke Match"
git push origin main
```

---

### Tugas 3: Kerangka `apps/web` (Vite, router, beranda, gaya)

**File:**
- Buat: `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/vite.config.ts`, `apps/web/index.html`
- Buat: `apps/web/scripts/copy-mediapipe.mjs`
- Buat: `apps/web/src/main.ts`, `apps/web/src/router.ts`, `apps/web/src/pages/home.ts`, `apps/web/src/pages/soon.ts`
- Buat: `apps/web/src/styles/tokens.css`, `apps/web/src/styles/base.css`, `apps/web/src/styles/screens.css`
- Buat: `apps/web/test/router.test.ts`
- Buat: `.claude/launch.json`
- Ubah: `package.json` (root, skrip typecheck), `.gitignore`

- [ ] **Langkah 1: Paket dan dependensi**

`apps/web/package.json`:

```json
{
  "name": "@jotos/web",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "predev": "node scripts/copy-mediapipe.mjs",
    "dev": "vite",
    "prebuild": "node scripts/copy-mediapipe.mjs",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "@jotos/shared": "*"
  }
}
```

Lalu dari root:

```bash
npm install -w @jotos/web @mediapipe/tasks-vision
npm install -D -w @jotos/web vite
```

Kedua perintah menulis versi terbaru ke `apps/web/package.json` dan `package-lock.json`. Jangan ubah versinya dengan tangan.

`apps/web/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["vite/client"]
  },
  "include": ["src", "test"]
}
```

`apps/web/vite.config.ts`:

```ts
import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5200, strictPort: true },
  preview: { port: 5200, strictPort: true },
});
```

Di `package.json` root, ganti skrip `typecheck`:

```json
"typecheck": "tsc -p packages/shared --noEmit && tsc -p apps/web --noEmit"
```

Di `.gitignore` tambahkan:

```
apps/web/public/mediapipe/
```

- [ ] **Langkah 2: Skrip salin wasm MediaPipe**

MediaPipe butuh file `.wasm` yang disajikan dari situs sendiri. Skrip ini menyalinnya dari `node_modules` sebelum `dev` dan `build`.

`apps/web/scripts/copy-mediapipe.mjs`:

```js
import { cpSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = resolve(here, '../public/mediapipe/wasm');

let dir = resolve(here, '..');
let source = null;
for (;;) {
  const candidate = join(dir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
  if (existsSync(candidate)) {
    source = candidate;
    break;
  }
  const up = dirname(dir);
  if (up === dir) break;
  dir = up;
}

if (!source) {
  console.error('Folder wasm @mediapipe/tasks-vision tidak ditemukan. Jalankan npm install dulu.');
  process.exit(1);
}
cpSync(source, target, { recursive: true });
console.log(`wasm MediaPipe disalin ke ${target}`);
```

- [ ] **Langkah 3: Tulis tes router yang gagal**

`apps/web/test/router.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { matchRoute } from '../src/router';

describe('matchRoute', () => {
  it('rute utama', () => {
    expect(matchRoute('/')).toEqual({ name: 'home' });
    expect(matchRoute('/latihan')).toEqual({ name: 'practice' });
    expect(matchRoute('/latihan/')).toEqual({ name: 'practice' });
    expect(matchRoute('/main')).toEqual({ name: 'lobby' });
  });

  it('room dengan kode 6 karakter, dijadikan huruf kapital', () => {
    expect(matchRoute('/r/ab12cd')).toEqual({ name: 'room', code: 'AB12CD' });
  });

  it('kode room yang salah dan rute lain jadi notFound', () => {
    expect(matchRoute('/r/abc')).toEqual({ name: 'notFound' });
    expect(matchRoute('/r/abcdefg')).toEqual({ name: 'notFound' });
    expect(matchRoute('/r/ab-12c')).toEqual({ name: 'notFound' });
    expect(matchRoute('/apa')).toEqual({ name: 'notFound' });
  });
});
```

Jalankan: `npm test -- router`
Hasil yang diharapkan: GAGAL, modul `../src/router` tidak ditemukan.

- [ ] **Langkah 4: Router**

`apps/web/src/router.ts`:

```ts
export type Route =
  | { name: 'home' }
  | { name: 'practice' }
  | { name: 'lobby' }
  | { name: 'room'; code: string }
  | { name: 'notFound' };

export function matchRoute(path: string): Route {
  const p = path.replace(/\/+$/, '') || '/';
  if (p === '/') return { name: 'home' };
  if (p === '/latihan') return { name: 'practice' };
  if (p === '/main') return { name: 'lobby' };
  const m = /^\/r\/([A-Za-z0-9]{6})$/.exec(p);
  if (m) return { name: 'room', code: m[1]!.toUpperCase() };
  return { name: 'notFound' };
}

// Setiap halaman mengembalikan fungsi bersih-bersih (hentikan kamera, animasi, listener).
export type Mount = (root: HTMLElement, route: Route) => () => void;

export function startRouter(root: HTMLElement, mount: Mount): void {
  let cleanup: (() => void) | null = null;

  const render = () => {
    cleanup?.();
    root.replaceChildren();
    cleanup = mount(root, matchRoute(location.pathname));
  };

  document.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[data-link]') : null;
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const next = a.pathname + a.search;
    if (next !== location.pathname + location.search) history.pushState(null, '', next);
    render();
  });
  window.addEventListener('popstate', render);
  render();
}
```

Jalankan: `npm test -- router`
Hasil yang diharapkan: lulus.

- [ ] **Langkah 5: Gaya dasar**

`apps/web/src/styles/tokens.css`:

```css
:root {
  --bg: #0e0f12;
  --surface: #181a1f;
  --line: #2a2d34;
  --canvas: #ede6d6;
  --muted: #9a958a;
  --red: #d7263d;
  --blue: #2f6fdb;
  --gold: #f2b705;
  --hit: #ffffff;
  --ok: #3bb273;
  --warn: #f28c28;

  --font-display: 'Anton', Impact, 'Arial Narrow', sans-serif;
  --font-body: 'Inter', system-ui, sans-serif;

  --fs-14: 14px;
  --fs-16: 16px;
  --fs-20: 20px;
  --fs-28: 28px;
  --fs-40: 40px;
  --fs-64: 64px;
  --fs-120: 120px;
}
```

`apps/web/src/styles/base.css`:

```css
*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  min-height: 100%;
  background: var(--bg);
  color: var(--canvas);
  font-family: var(--font-body);
  font-size: var(--fs-16);
}

h1,
h2 {
  font-family: var(--font-display);
  font-weight: 400;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  margin: 0;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 56px;
  padding: 0 24px;
  border-radius: 4px;
  font-family: var(--font-display);
  font-size: var(--fs-20);
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-decoration: none;
  cursor: pointer;
  color: var(--canvas);
  border: 2px solid var(--canvas);
  background: transparent;
}

.btn-primary {
  background: var(--red);
  border-color: var(--red);
}

.btn:focus-visible,
input:focus-visible {
  outline: 3px solid var(--gold);
  outline-offset: 2px;
}

.btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.field {
  display: grid;
  gap: 8px;
  color: var(--muted);
}

.field input {
  height: 56px;
  padding: 0 16px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--surface);
  color: var(--canvas);
  font: inherit;
  font-size: var(--fs-20);
}

.num {
  font-variant-numeric: tabular-nums;
}
```

`apps/web/src/styles/screens.css`:

```css
.home,
.soon {
  max-width: 560px;
  margin: 0 auto;
  padding: 64px 24px;
  display: grid;
  gap: 28px;
}

.home .title {
  font-size: var(--fs-120);
  line-height: 1;
  color: var(--canvas);
}

.home .lead,
.soon p {
  font-size: var(--fs-20);
  color: var(--muted);
  margin: 0;
}

.home .actions {
  display: grid;
  gap: 12px;
}
```

- [ ] **Langkah 6: Halaman, titik masuk, HTML**

`apps/web/src/pages/home.ts`:

```ts
const NICK_KEY = 'jotos.nama';

export function mountHome(root: HTMLElement): () => void {
  root.innerHTML = `
    <main class="home">
      <h1 class="title">Jotos</h1>
      <p class="lead">Adu jotos lewat kamera. Pukulanmu sungguhan, lawanmu juga.</p>
      <label class="field">
        <span>Nama panggilan</span>
        <input id="nick" maxlength="16" autocomplete="nickname" />
      </label>
      <nav class="actions" aria-label="Menu utama">
        <a class="btn btn-primary" href="/main" data-link>Main dengan teman</a>
        <a class="btn" href="/main" data-link>Cari lawan</a>
        <a class="btn" href="/latihan" data-link>Latihan</a>
      </nav>
    </main>`;

  const nick = root.querySelector<HTMLInputElement>('#nick')!;
  nick.value = localStorage.getItem(NICK_KEY) ?? '';
  const save = () => localStorage.setItem(NICK_KEY, nick.value.trim());
  nick.addEventListener('change', save);
  return () => nick.removeEventListener('change', save);
}
```

`apps/web/src/pages/soon.ts`:

```ts
export function mountSoon(root: HTMLElement, text: string): () => void {
  root.innerHTML = `
    <main class="soon">
      <h1>Jotos</h1>
      <p></p>
      <a class="btn" href="/" data-link>Ke beranda</a>
    </main>`;
  root.querySelector('p')!.textContent = text;
  return () => {};
}
```

`apps/web/src/main.ts`:

```ts
import './styles/tokens.css';
import './styles/base.css';
import './styles/screens.css';
import { mountHome } from './pages/home';
import { mountSoon } from './pages/soon';
import { startRouter, type Route } from './router';

function mount(root: HTMLElement, route: Route): () => void {
  switch (route.name) {
    case 'home':
      return mountHome(root);
    case 'practice':
      return mountSoon(root, 'Latihan sedang disiapkan.');
    case 'lobby':
    case 'room':
      return mountSoon(root, 'Main online segera hadir.');
    case 'notFound':
      return mountSoon(root, 'Halaman tidak ditemukan.');
  }
}

startRouter(document.getElementById('app')!, mount);
```

`apps/web/index.html`:

```html
<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Jotos</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;600&display=swap" rel="stylesheet" />
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

`.claude/launch.json`:

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "web",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "dev", "-w", "@jotos/web"],
      "port": 5200
    }
  ]
}
```

- [ ] **Langkah 7: Periksa**

Jalankan: `npm test`, `npm run typecheck`, lalu `npm run build -w @jotos/web`
Hasil yang diharapkan: tes dan typecheck lulus, build selesai tanpa galat, `apps/web/public/mediapipe/wasm` berisi file `.wasm` dan tidak muncul di `git status`.

- [ ] **Langkah 8: Commit dan push**

```bash
git add apps/web package.json package-lock.json .gitignore .claude/launch.json
git status   # pastikan public/mediapipe dan dist tidak ikut
git commit -m "F2: kerangka apps/web dengan Vite, router, beranda, dan gaya dasar"
git push origin main
```

---

### Tugas 4: Konversi MediaPipe ke `PoseFrame`

**File:**
- Buat: `apps/web/src/camera/landmarks.ts`
- Buat: `apps/web/test/landmarks.test.ts`

Aturan (mekanik bagian 1): indeks MediaPipe hidung 0, bahu 11/12, siku 13/14, pergelangan 15/16, pinggul 23/24. Indeks ganjil adalah sisi **kiri orang itu**. Gambar dari kamera depan belum dicerminkan, jadi kanan orang tampil di kiri gambar: `ix = 1 − x`. Dunia MediaPipe: `x` searah gambar, `y` ke bawah, `z` negatif ke arah kamera, jadi `wx = −x`, `wy = −y`, `wz = −z`. `v` = `visibility` (0 kalau tidak ada).

- [ ] **Langkah 1: Tulis tes yang gagal**

`apps/web/test/landmarks.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { MP_INDEX, toPoseFrame, type Landmark } from '../src/camera/landmarks';

function blank(): Landmark[] {
  return Array.from({ length: 33 }, () => ({ x: 0.3, y: 0.3, z: 0.3, visibility: 0.9 }));
}

describe('toPoseFrame', () => {
  it('memetakan indeks MediaPipe ke sendi Jotos', () => {
    expect(MP_INDEX).toEqual({
      nose: 0, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14,
      lWrist: 15, rWrist: 16, lHip: 23, rHip: 24,
    });
  });

  it('membalik x gambar dan sumbu dunia', () => {
    const img = blank();
    const world = blank();
    img[11] = { x: 0.6, y: 0.4, z: 0.1, visibility: 0.8 };
    world[11] = { x: 0.2, y: -0.5, z: -0.1, visibility: 0.8 };
    const f = toPoseFrame(1234, img, world)!;
    expect(f.t).toBe(1234);
    expect(f.j.lShoulder.ix).toBeCloseTo(0.4, 9);
    expect(f.j.lShoulder.iy).toBeCloseTo(0.4, 9);
    expect(f.j.lShoulder.wx).toBeCloseTo(-0.2, 9);
    expect(f.j.lShoulder.wy).toBeCloseTo(0.5, 9);
    expect(f.j.lShoulder.wz).toBeCloseTo(0.1, 9);
    expect(f.j.lShoulder.v).toBe(0.8);
  });

  it('visibility kosong dianggap 0', () => {
    const img = blank();
    img[0] = { x: 0.5, y: 0.3, z: 0.2 };
    expect(toPoseFrame(0, img, blank())!.j.nose.v).toBe(0);
  });

  it('null kalau tidak ada orang atau data kurang', () => {
    expect(toPoseFrame(0, undefined, blank())).toBeNull();
    expect(toPoseFrame(0, blank(), undefined)).toBeNull();
    expect(toPoseFrame(0, blank().slice(0, 20), blank())).toBeNull();
  });
});
```

Jalankan: `npm test -- landmarks`
Hasil yang diharapkan: GAGAL, modul tidak ditemukan.

- [ ] **Langkah 2: Implementasi**

`apps/web/src/camera/landmarks.ts`:

```ts
import { JOINTS, type Joint, type JointSample, type PoseFrame } from '@jotos/shared';

// Bentuk titik MediaPipe (NormalizedLandmark / Landmark), ditulis ulang supaya modul ini
// tidak meng-import MediaPipe dan bisa diuji di Node.
export interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export const MP_INDEX: Record<Joint, number> = {
  nose: 0,
  lShoulder: 11,
  rShoulder: 12,
  lElbow: 13,
  rElbow: 14,
  lWrist: 15,
  rWrist: 16,
  lHip: 23,
  rHip: 24,
};

const NEEDED = Math.max(...Object.values(MP_INDEX)) + 1;

export function toPoseFrame(
  t: number,
  img: readonly Landmark[] | undefined,
  world: readonly Landmark[] | undefined,
): PoseFrame | null {
  if (!img || !world || img.length < NEEDED || world.length < NEEDED) return null;
  const j = {} as Record<Joint, JointSample>;
  for (const k of JOINTS) {
    const i = img[MP_INDEX[k]]!;
    const w = world[MP_INDEX[k]]!;
    j[k] = { ix: 1 - i.x, iy: i.y, wx: -w.x, wy: -w.y, wz: -w.z, v: i.visibility ?? 0 };
  }
  return { t, j };
}
```

- [ ] **Langkah 3: Periksa, commit, push**

Jalankan: `npm test` lalu `npm run typecheck` (keduanya lulus).

```bash
git add apps/web/src/camera/landmarks.ts apps/web/test/landmarks.test.ts
git commit -m "F2: konversi titik MediaPipe ke PoseFrame"
git push origin main
```

---

### Tugas 5: Sumber pose (kamera, MediaPipe, demo)

**File:**
- Buat: `apps/web/src/camera/source.ts`, `camera.ts`, `pose-tracker.ts`, `camera-source.ts`, `demo-source.ts`
- Buat: `apps/web/test/camera.test.ts`, `apps/web/test/demo-source.test.ts`

Sumber demo memutar gerakan buatan: 4 detik pertama posisi siap (cukup untuk kalibrasi 3 detik), lalu berulang setiap 2 detik: jab kanan di 0,6–1,0 detik siklus dan slip ke kanan (hidung bergeser 0,7 S) di 1,2–1,8 detik siklus. Panjang lengan atas dan bawah tetap 0,3 m di setiap frame supaya lolos `isPlausible`.

- [ ] **Langkah 1: Tulis tes yang gagal**

`apps/web/test/camera.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { cameraErrorMessage } from '../src/camera/camera';

describe('cameraErrorMessage', () => {
  it('memberi pesan sesuai jenis galat', () => {
    expect(cameraErrorMessage({ name: 'NotAllowedError' })).toBe('Izin kamera ditolak. Buka pengaturan situs lalu izinkan kamera.');
    expect(cameraErrorMessage({ name: 'SecurityError' })).toBe('Izin kamera ditolak. Buka pengaturan situs lalu izinkan kamera.');
    expect(cameraErrorMessage({ name: 'NotFoundError' })).toBe('Kamera tidak ditemukan.');
    expect(cameraErrorMessage({ name: 'OverconstrainedError' })).toBe('Kamera tidak ditemukan.');
    expect(cameraErrorMessage({ name: 'NotReadableError' })).toBe('Kamera sedang dipakai aplikasi lain.');
    expect(cameraErrorMessage(new Error('TRACKER_FAILED'))).toBe('Pendeteksi gerak gagal dimuat. Periksa koneksi internet lalu muat ulang.');
    expect(cameraErrorMessage('aneh')).toBe('Kamera gagal dibuka. Muat ulang halaman lalu coba lagi.');
  });
});
```

`apps/web/test/demo-source.test.ts`:

```ts
import { calibrate, createPlayerFeed, isValidCalibration, type PunchEvent } from '@jotos/shared';
import { describe, expect, it } from 'vitest';
import { createDemoSource, demoFrame } from '../src/camera/demo-source';

describe('sumber demo', () => {
  const c = calibrate([demoFrame(0)]);

  it('frame awal bisa dipakai kalibrasi', () => {
    expect(isValidCalibration(c)).toBe(true);
    expect(c.shoulderImg).toBeCloseTo(0.2, 6);
  });

  it('menghasilkan tepat satu jab kanan per siklus setelah 4 detik', () => {
    const feed = createPlayerFeed(c);
    const punches: PunchEvent[] = [];
    let dropped = 0;
    for (let t = 0; t <= 10_000; t += 33) {
      const r = feed.accept(demoFrame(t));
      punches.push(...r.punches);
      if (r.dropped) dropped++;
    }
    expect(dropped).toBe(0);
    expect(punches.map((p) => [p.hand, p.kind])).toEqual([
      ['right', 'straight'],
      ['right', 'straight'],
      ['right', 'straight'],
    ]);
    expect(punches.map((p) => Math.floor((p.t - 4000) / 2000))).toEqual([0, 1, 2]);
  });

  it('slip ke kanan 0,7 S di tengah siklus', () => {
    const feed = createPlayerFeed(c);
    const view = feed.accept(demoFrame(5500)).view!;
    expect(view.head.x).toBeCloseTo(0.7, 6);
  });

  it('createDemoSource memakai waktu panggilan pertama sebagai nol', () => {
    const s = createDemoSource();
    expect(s.next(1000)!.t).toBe(1000);
    const f = s.next(6500)!;
    expect(f.t).toBe(6500);
    expect(f.j.nose.ix).toBeCloseTo(demoFrame(5500).j.nose.ix, 9);
  });
});
```

Jalankan: `npm test -- camera demo-source`
Hasil yang diharapkan: GAGAL, modul tidak ditemukan.

- [ ] **Langkah 2: Tipe sumber dan kamera**

`apps/web/src/camera/source.ts`:

```ts
import type { PoseFrame } from '@jotos/shared';

export interface PoseSource {
  // Frame baru untuk waktu t (ms, performance.now), atau null kalau belum ada gambar baru.
  next(t: number): PoseFrame | null;
  close(): void;
}
```

`apps/web/src/camera/camera.ts`:

```ts
export async function openCamera(video: HTMLVideoElement): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
    audio: false,
  });
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();
  return stream;
}

export function stopCamera(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}

export function cameraErrorMessage(e: unknown): string {
  const name = typeof e === 'object' && e !== null && 'name' in e ? String(e.name) : '';
  const message = e instanceof Error ? e.message : '';
  if (message === 'TRACKER_FAILED') return 'Pendeteksi gerak gagal dimuat. Periksa koneksi internet lalu muat ulang.';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Izin kamera ditolak. Buka pengaturan situs lalu izinkan kamera.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Kamera tidak ditemukan.';
  if (name === 'NotReadableError') return 'Kamera sedang dipakai aplikasi lain.';
  return 'Kamera gagal dibuka. Muat ulang halaman lalu coba lagi.';
}
```

Catatan: `new Error('TRACKER_FAILED')` punya `name` `'Error'`, jadi pengecekan pesan ditaruh paling atas.

- [ ] **Langkah 3: Tracker MediaPipe dan sumber kamera**

`apps/web/src/camera/pose-tracker.ts`:

```ts
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { PoseFrame } from '@jotos/shared';
import { toPoseFrame } from './landmarks';

const WASM_DIR = '/mediapipe/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export interface PoseTracker {
  detect(video: HTMLVideoElement, t: number): PoseFrame | null;
  close(): void;
}

export async function createPoseTracker(): Promise<PoseTracker> {
  const fileset = await FilesetResolver.forVisionTasks(WASM_DIR);
  const landmarker = await PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
  return {
    detect(video, t) {
      const r = landmarker.detectForVideo(video, t);
      return toPoseFrame(t, r.landmarks[0], r.worldLandmarks[0]);
    },
    close() {
      landmarker.close();
    },
  };
}
```

`apps/web/src/camera/camera-source.ts`:

```ts
import { openCamera, stopCamera } from './camera';
import { createPoseTracker, type PoseTracker } from './pose-tracker';
import type { PoseSource } from './source';

export async function createCameraSource(video: HTMLVideoElement): Promise<PoseSource> {
  const stream = await openCamera(video);
  let tracker: PoseTracker;
  try {
    tracker = await createPoseTracker();
  } catch (e) {
    stopCamera(stream);
    throw new Error('TRACKER_FAILED', { cause: e });
  }

  let lastVideoTime = -1;
  return {
    next(t) {
      // MediaPipe mode VIDEO butuh waktu yang selalu naik dan gambar yang benar-benar baru.
      if (video.readyState < 2 || video.currentTime === lastVideoTime) return null;
      lastVideoTime = video.currentTime;
      return tracker.detect(video, t);
    },
    close() {
      tracker.close();
      stopCamera(stream);
    },
  };
}
```

- [ ] **Langkah 4: Sumber demo**

`apps/web/src/camera/demo-source.ts`:

```ts
import { JOINTS, type Joint, type JointSample, type PoseFrame } from '@jotos/shared';
import type { PoseSource } from './source';

// Posisi siap yang sama dengan pose netral di tes packages/shared.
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

export const DEMO_WARMUP_MS = 4000;
const CYCLE_MS = 2000;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

// 0 = guard, 1 = lengan kanan lurus ke kamera.
function jabAmount(c: number): number {
  if (c < 600 || c >= 1000) return 0;
  if (c < 700) return (c - 600) / 100;
  if (c < 900) return 1;
  return 1 - (c - 900) / 100;
}

export function demoFrame(ms: number): PoseFrame {
  const j = {} as Record<Joint, JointSample>;
  for (const k of JOINTS) j[k] = { ...BASE[k] };

  if (ms >= DEMO_WARMUP_MS) {
    const c = (ms - DEMO_WARMUP_MS) % CYCLE_MS;
    const k = jabAmount(c);
    if (k > 0) {
      j.rElbow = { ...j.rElbow, wy: lerp(0.2, 0.5, k), wz: lerp(0, 0.3, k) };
      j.rWrist = {
        ...j.rWrist,
        ix: lerp(0.55, 0.6, k),
        iy: lerp(0.32, 0.38, k),
        wy: lerp(0.44, 0.5, k),
        wz: lerp(0.18, 0.6, k),
      };
    }
    if (c >= 1200 && c < 1800) j.nose = { ...j.nose, ix: j.nose.ix + 0.14 };
  }
  return { t: ms, j };
}

export function createDemoSource(): PoseSource {
  let t0: number | null = null;
  return {
    next(t) {
      t0 ??= t;
      return { ...demoFrame(t - t0), t };
    },
    close() {},
  };
}
```

- [ ] **Langkah 5: Periksa, commit, push**

Jalankan: `npm test` lalu `npm run typecheck` (keduanya lulus).

```bash
git add apps/web/src/camera apps/web/test/camera.test.ts apps/web/test/demo-source.test.ts
git commit -m "F2: sumber pose dari kamera dan MediaPipe, plus sumber demo"
git push origin main
```

---

### Tugas 6: Alur kalibrasi

**File:**
- Buat: `apps/web/src/game/calibration-flow.ts`
- Buat: `apps/web/test/calibration-flow.test.ts`

Aturan (mekanik bagian 2): semua 9 sendi `v` ≥ 0,5, lebar bahu di gambar ≥ 0,05, kedua pergelangan di atas garis bahu dan paling jauh 0,9 lebar bahu dari hidung (guard diukur dengan lebar bahu frame itu sendiri, karena kalibrasi belum ada). Kalau syarat terpenuhi terus-menerus selama `RULES.calib.holdMs`, frame-frame itu dikalibrasi. Kalau satu frame gagal syarat, hitungan mulai dari nol. Kalau hasil kalibrasi tidak sah, hitungan mulai dari nol dan pesan "Belum pas…" tampil selama 2 detik.

- [ ] **Langkah 1: Tulis tes yang gagal**

`apps/web/test/calibration-flow.test.ts`:

```ts
import type { PoseFrame } from '@jotos/shared';
import { describe, expect, it } from 'vitest';
import { demoFrame } from '../src/camera/demo-source';
import { CALIB_TEXT, createCalibrationFlow, guardPose } from '../src/game/calibration-flow';

function ready(t: number): PoseFrame {
  return { ...demoFrame(0), t };
}

function edit(f: PoseFrame, fn: (f: PoseFrame) => void): PoseFrame {
  const g: PoseFrame = { t: f.t, j: structuredClone(f.j) };
  fn(g);
  return g;
}

const handsDown = (t: number) => edit(ready(t), (f) => { f.j.lWrist.iy = 0.6; f.j.rWrist.iy = 0.6; });
const badArms = (t: number) => edit(ready(t), (f) => { f.j.lElbow.wy = -0.1; f.j.rElbow.wy = -0.1; });

describe('guardPose', () => {
  it('posisi siap = guard, tangan turun = bukan', () => {
    expect(guardPose(ready(0))).toBe(true);
    expect(guardPose(handsDown(0))).toBe(false);
  });
});

describe('createCalibrationFlow', () => {
  it('tanpa orang atau sendi kurang: minta mundur', () => {
    const flow = createCalibrationFlow();
    expect(flow.update(null)).toEqual({ step: 'need-body', progress: 0, message: CALIB_TEXT['need-body'], calib: null });
    const s = flow.update(edit(ready(0), (f) => { f.j.lHip.v = 0.3; }));
    expect(s.step).toBe('need-body');
  });

  it('badan terlalu kecil: minta maju', () => {
    const flow = createCalibrationFlow();
    const s = flow.update(edit(ready(0), (f) => { f.j.lShoulder.ix = 0.49; f.j.rShoulder.ix = 0.51; }));
    expect(s.step).toBe('too-far');
    expect(s.message).toBe(CALIB_TEXT['too-far']);
  });

  it('tangan belum di depan dagu: minta guard', () => {
    expect(createCalibrationFlow().update(handsDown(0)).step).toBe('need-guard');
  });

  it('tahan 3 detik lalu selesai dengan hasil kalibrasi', () => {
    const flow = createCalibrationFlow();
    let last = flow.update(ready(0));
    expect(last).toMatchObject({ step: 'holding', progress: 0, message: CALIB_TEXT.holding });
    for (let t = 100; t < 3000; t += 100) {
      last = flow.update(ready(t));
      if (t === 1500) expect(last.progress).toBeCloseTo(0.5, 9);
    }
    expect(last.step).toBe('holding');
    last = flow.update(ready(3000));
    expect(last.step).toBe('done');
    expect(last.progress).toBe(1);
    expect(last.calib?.shoulderImg).toBeCloseTo(0.2, 6);
    expect(flow.update(null).step).toBe('done');
  });

  it('guard lepas di tengah: hitungan mulai dari nol', () => {
    const flow = createCalibrationFlow();
    for (let t = 0; t <= 1500; t += 100) flow.update(ready(t));
    expect(flow.update(handsDown(1600)).step).toBe('need-guard');
    expect(flow.update(ready(1700))).toMatchObject({ step: 'holding', progress: 0 });
    expect(flow.update(ready(4600)).step).toBe('holding');
    expect(flow.update(ready(4700)).step).toBe('done');
  });

  it('hasil kalibrasi tidak sah: ulang dan tampilkan pesan 2 detik', () => {
    const flow = createCalibrationFlow();
    for (let t = 0; t < 3000; t += 100) flow.update(badArms(t));
    expect(flow.update(badArms(3000))).toEqual({ step: 'need-guard', progress: 0, message: CALIB_TEXT.retry, calib: null });
    expect(flow.update(badArms(3100))).toMatchObject({ step: 'holding', progress: 0, message: CALIB_TEXT.retry });
    expect(flow.update(badArms(5200))).toMatchObject({ step: 'holding', message: CALIB_TEXT.holding });
  });
});
```

Jalankan: `npm test -- calibration-flow`
Hasil yang diharapkan: GAGAL, modul tidak ditemukan.

- [ ] **Langkah 2: Implementasi**

`apps/web/src/game/calibration-flow.ts`:

```ts
import {
  JOINTS, RULES, calibrate, dist2, isValidCalibration,
  type Calibration, type PoseFrame,
} from '@jotos/shared';

export type CalibStep = 'need-body' | 'too-far' | 'need-guard' | 'holding' | 'done';

export interface CalibStatus {
  step: CalibStep;
  progress: number; // 0 sampai 1
  message: string;
  calib: Calibration | null;
}

export const CALIB_TEXT = {
  'need-body': 'Mundur sedikit, kepala sampai pinggang harus kelihatan.',
  'too-far': 'Maju sedikit, badanmu terlalu kecil di kamera.',
  'need-guard': 'Angkat kedua tangan ke depan dagu, tahan 3 detik.',
  holding: 'Tahan…',
  done: 'Siap!',
  retry: 'Belum pas. Berdiri tegak menghadap kamera, lalu coba lagi.',
} as const;

const RETRY_SHOW_MS = 2000;

// Guard diukur dengan lebar bahu frame itu sendiri karena kalibrasi belum ada.
export function guardPose(f: PoseFrame): boolean {
  const s = dist2(f.j.lShoulder, f.j.rShoulder);
  const shoulderY = (f.j.lShoulder.iy + f.j.rShoulder.iy) / 2;
  return [f.j.lWrist, f.j.rWrist].every(
    (w) => w.iy < shoulderY && dist2(w, f.j.nose) / s <= RULES.defense.guardMaxNoseDist,
  );
}

export interface CalibrationFlow {
  update(f: PoseFrame | null): CalibStatus;
}

export function createCalibrationFlow(): CalibrationFlow {
  let holdStart: number | null = null;
  let frames: PoseFrame[] = [];
  let result: Calibration | null = null;
  let retryUntil = -Infinity;

  const reset = () => {
    holdStart = null;
    frames = [];
  };

  return {
    update(f) {
      if (result) return { step: 'done', progress: 1, message: CALIB_TEXT.done, calib: result };

      const status = (step: CalibStep, progress = 0): CalibStatus => ({
        step,
        progress,
        message: f && f.t < retryUntil && step !== 'done' ? CALIB_TEXT.retry : CALIB_TEXT[step],
        calib: result,
      });

      if (!f || !JOINTS.every((k) => f.j[k].v >= RULES.calib.minVisibility)) {
        reset();
        return status('need-body');
      }
      if (dist2(f.j.lShoulder, f.j.rShoulder) < RULES.calib.minShoulderImg) {
        reset();
        return status('too-far');
      }
      if (!guardPose(f)) {
        reset();
        return status('need-guard');
      }

      holdStart ??= f.t;
      frames.push(f);
      const progress = Math.min(1, (f.t - holdStart) / RULES.calib.holdMs);
      if (progress < 1) return status('holding', progress);

      let c: Calibration | null;
      try {
        c = calibrate(frames);
      } catch {
        c = null;
      }
      reset();
      if (!c || !isValidCalibration(c)) {
        retryUntil = f.t + RETRY_SHOW_MS;
        return status('need-guard');
      }
      result = c;
      return { step: 'done', progress: 1, message: CALIB_TEXT.done, calib: result };
    },
  };
}
```

- [ ] **Langkah 3: Periksa, commit, push**

Jalankan: `npm test` lalu `npm run typecheck` (keduanya lulus).

```bash
git add apps/web/src/game/calibration-flow.ts apps/web/test/calibration-flow.test.ts
git commit -m "F2: alur kalibrasi tahan 3 detik dengan pesan panduan"
git push origin main
```

---

### Tugas 7: Mesin latihan

**File:**
- Buat: `apps/web/src/game/practice-engine.ts`
- Buat: `apps/web/test/practice-engine.test.ts`

Aturan lengkap ada di `docs/mekanik.md` bagian 11. Urutan kerja `update(t, punches, view)` di setiap frame:
1. Setiap pukulan menambah `thrown`. Kalau ada target, `p.t` di antara `shownAt` dan `endsAt`, dan `targetHit` benar: poin masuk, target hilang, target berikutnya di `p.t + targetGapMs`.
2. Target yang sudah lewat `endsAt` hilang (`expired`), target berikutnya di `endsAt + targetGapMs`.
3. Tanda "Hindari!" yang sudah lewat `judgeAt` dinilai dengan `view` frame ini. Tanda berikutnya di `cue.at` + jeda acak 8–12 detik.
4. Kalau `t` ≥ akhir sesi: status `done`, keluarkan statistik, berhenti.
5. Munculkan target baru kalau waktunya sudah tiba.
6. Munculkan tanda baru kalau waktunya sudah tiba dan penilaiannya masih di dalam sesi.

Acak memakai `rng()` yang dimasukkan dari luar (halaman memakai `Math.random`, tes memakai fungsi tetap).

- [ ] **Langkah 1: Tulis tes yang gagal**

`apps/web/test/practice-engine.test.ts`:

```ts
import type { BodyView, PunchEvent } from '@jotos/shared';
import { describe, expect, it } from 'vitest';
import {
  Practice, dodged, pick, speedBonus, targetHit, type PracticeEvent,
} from '../src/game/practice-engine';

const rng0 = () => 0;
const view = (x: number, y = 0): BodyView => ({ head: { x, y }, guard: false });
const punch = (o: Partial<PunchEvent> = {}): PunchEvent => ({
  hand: 'right', kind: 'straight', t: 0, power: 1, aimX: -0.5, aimY: 0.1, ...o,
});
const only = <T extends PracticeEvent['type']>(ev: PracticeEvent[], type: T) =>
  ev.filter((e): e is Extract<PracticeEvent, { type: T }> => e.type === type);

describe('fungsi bantu', () => {
  it('pick memilih sesuai rng dan tidak keluar daftar', () => {
    expect(pick(['a', 'b', 'c'], () => 0)).toBe('a');
    expect(pick(['a', 'b', 'c'], () => 0.5)).toBe('b');
    expect(pick(['a', 'b', 'c'], () => 1)).toBe('c');
  });

  it('bonus kecepatan', () => {
    expect(speedBonus(0)).toBe(5);
    expect(speedBonus(300)).toBe(4);
    expect(speedBonus(600)).toBe(3);
    expect(speedBonus(1200)).toBe(0);
    expect(speedBonus(1500)).toBe(0);
  });

  it('target lurus butuh jenis, zona, dan lajur', () => {
    const tg = { kind: 'straight', zone: 'head', x: -0.6 } as const;
    expect(targetHit(tg, punch({ aimX: -0.5 }))).toBe(true);
    expect(targetHit(tg, punch({ aimX: -1.0 }))).toBe(true);
    expect(targetHit(tg, punch({ aimX: 0.2 }))).toBe(false);
    expect(targetHit(tg, punch({ aimY: -0.5 }))).toBe(false);
    expect(targetHit(tg, punch({ kind: 'hook' }))).toBe(false);
  });

  it('hook dan uppercut cukup jenis dan zona', () => {
    expect(targetHit({ kind: 'hook', zone: 'head', x: 0 }, punch({ kind: 'hook', aimX: 1.0, aimY: 0 }))).toBe(true);
    expect(targetHit({ kind: 'hook', zone: 'body', x: 0 }, punch({ kind: 'hook', aimX: -1.0, aimY: -0.5 }))).toBe(true);
    expect(targetHit({ kind: 'hook', zone: 'head', x: 0 }, punch({ kind: 'hook', aimY: -0.5 }))).toBe(false);
    expect(targetHit({ kind: 'uppercut', zone: 'head', x: 0 }, punch({ kind: 'uppercut', aimX: 0.9, aimY: 0.2 }))).toBe(true);
  });

  it('menghindar per arah', () => {
    expect(dodged('kiri', view(0.6))).toBe(true);
    expect(dodged('kiri', view(-0.7))).toBe(false);
    expect(dodged('kanan', view(-0.6))).toBe(true);
    expect(dodged('kanan', view(0.7))).toBe(false);
    expect(dodged('atas', view(0.6))).toBe(true);
    expect(dodged('atas', view(-0.6))).toBe(true);
    expect(dodged('atas', view(0.3))).toBe(false);
    expect(dodged('kiri', view(0, -0.6))).toBe(true);
    expect(dodged('atas', view(0, -0.59))).toBe(false);
    expect(dodged('kanan', null)).toBe(false);
  });
});

describe('Practice: target', () => {
  it('target pertama muncul 300 ms setelah mulai', () => {
    const p = new Practice(0, rng0);
    expect(p.update(0, [], null)).toEqual([]);
    expect(p.update(300, [], null)).toEqual([
      {
        type: 'target',
        target: { id: 1, kind: 'straight', zone: 'head', lane: 'kiri', x: -0.6, y: 0.3, shownAt: 300, endsAt: 1500 },
      },
    ]);
  });

  it('kena 300 ms setelah muncul: 14 poin, target berikutnya 300 ms kemudian', () => {
    const p = new Practice(0, rng0);
    p.update(300, [], null);
    const ev = p.update(600, [punch({ t: 600 })], null);
    expect(only(ev, 'hit')).toHaveLength(1);
    expect(only(ev, 'hit')[0]).toMatchObject({ points: 14, reactionMs: 300 });
    expect(p.score).toBe(14);
    expect(p.target).toBeNull();
    expect(p.update(899, [], null)).toEqual([]);
    expect(only(p.update(900, [], null), 'target')[0]!.target).toMatchObject({ id: 2, shownAt: 900 });
  });

  it('pukulan yang salah tidak mengenai target', () => {
    const p = new Practice(0, rng0);
    p.update(300, [], null);
    const ev = p.update(600, [punch({ t: 600, kind: 'hook' }), punch({ t: 600, aimX: 0.2 })], null);
    expect(only(ev, 'hit')).toEqual([]);
    expect(p.score).toBe(0);
    expect(p.target?.id).toBe(1);
  });

  it('target hilang setelah 1,2 detik, berikutnya 300 ms kemudian', () => {
    const p = new Practice(0, rng0);
    p.update(300, [], null);
    expect(p.update(1499, [], null)).toEqual([]);
    expect(only(p.update(1500, [], null), 'expired')).toHaveLength(1);
    expect(p.update(1799, [], null)).toEqual([]);
    expect(only(p.update(1800, [], null), 'target')[0]!.target.id).toBe(2);
  });
});

describe('Practice: Hindari!', () => {
  function cueAt8000(v: BodyView | null) {
    const p = new Practice(0, rng0);
    const cue = only(p.update(8000, [], null), 'cue');
    expect(cue).toEqual([{ type: 'cue', cue: { from: 'kiri', at: 8000, judgeAt: 8600 } }]);
    expect(only(p.update(8599, [], v), 'dodge')).toEqual([]);
    return { p, dodge: only(p.update(8600, [], v), 'dodge') };
  }

  it('slip ke kanan saat pukulan dari kiri: +15', () => {
    const { p, dodge } = cueAt8000(view(0.7));
    expect(dodge).toEqual([{ type: 'dodge', cue: { from: 'kiri', at: 8000, judgeAt: 8600 }, ok: true, points: 15 }]);
    expect(p.score).toBe(15);
  });

  it('diam di tengah: −10', () => {
    const { p, dodge } = cueAt8000(view(0));
    expect(dodge[0]).toMatchObject({ ok: false, points: -10 });
    expect(p.score).toBe(-10);
  });

  it('tidak terlacak saat dinilai: gagal', () => {
    expect(cueAt8000(null).dodge[0]).toMatchObject({ ok: false });
  });

  it('jeda 11,96 detik: hanya 4 tanda dalam 60 detik', () => {
    const p = new Practice(0, () => 0.99);
    const all: PracticeEvent[] = [];
    for (let t = 0; t <= 60_000; t += 100) all.push(...p.update(t, [], null));
    expect(only(all, 'cue').map((e) => e.cue.at)).toEqual([12_000, 24_000, 36_000, 48_000]);
  });
});

describe('Practice: akhir sesi', () => {
  it('selesai di 60 detik, setelah itu diam', () => {
    const p = new Practice(1000, rng0);
    expect(only(p.update(60_999, [], null), 'done')).toEqual([]);
    const ev = p.update(61_000, [], null);
    expect(ev.at(-1)?.type).toBe('done');
    expect(p.phase).toBe('done');
    expect(p.target).toBeNull();
    expect(p.update(62_000, [punch({ t: 62_000 })], null)).toEqual([]);
  });

  it('statistik', () => {
    const p = new Practice(0, rng0);
    p.update(300, [], null);
    p.update(600, [punch({ t: 600 })], null);
    p.update(1000, [punch({ t: 1000, kind: 'hook' })], null);
    expect(p.stats()).toEqual({
      score: 14,
      targets: 2,
      hits: 1,
      thrown: 2,
      accuracy: 0.5,
      avgReactionMs: 300,
      punchesPerMin: 2,
      dodges: 0,
      dodgesOk: 0,
    });
  });
});
```

Jalankan: `npm test -- practice-engine`
Hasil yang diharapkan: GAGAL, modul tidak ditemukan.

- [ ] **Langkah 2: Implementasi**

`apps/web/src/game/practice-engine.ts`:

```ts
import { RULES, type BodyView, type PunchEvent, type PunchKind, type Zone } from '@jotos/shared';

const P = RULES.practice;

export type Lane = 'kiri' | 'tengah' | 'kanan';
export type CueFrom = 'kiri' | 'kanan' | 'atas';

export interface Slot {
  zone: Zone;
  lane: Lane;
}

export interface Target {
  id: number;
  kind: PunchKind;
  zone: Zone;
  lane: Lane;
  x: number; // S, ruang badan penyerang
  y: number; // S, di atas garis bahu
  shownAt: number;
  endsAt: number;
}

export interface Cue {
  from: CueFrom;
  at: number;
  judgeAt: number;
}

export interface PracticeStats {
  score: number;
  targets: number;
  hits: number;
  thrown: number;
  accuracy: number; // 0 sampai 1
  avgReactionMs: number;
  punchesPerMin: number;
  dodges: number;
  dodgesOk: number;
}

export type PracticeEvent =
  | { type: 'target'; target: Target }
  | { type: 'hit'; target: Target; points: number; reactionMs: number }
  | { type: 'expired'; target: Target }
  | { type: 'cue'; cue: Cue }
  | { type: 'dodge'; cue: Cue; ok: boolean; points: number }
  | { type: 'done'; stats: PracticeStats };

export const KINDS: readonly PunchKind[] = ['straight', 'hook', 'uppercut'];

export const SLOTS: Record<PunchKind, readonly Slot[]> = {
  straight: [
    { zone: 'head', lane: 'kiri' },
    { zone: 'head', lane: 'tengah' },
    { zone: 'head', lane: 'kanan' },
    { zone: 'body', lane: 'kiri' },
    { zone: 'body', lane: 'tengah' },
    { zone: 'body', lane: 'kanan' },
  ],
  hook: [
    { zone: 'head', lane: 'tengah' },
    { zone: 'body', lane: 'tengah' },
  ],
  uppercut: [{ zone: 'head', lane: 'tengah' }],
};

const CUES: readonly CueFrom[] = ['kiri', 'kanan', 'atas'];
const LANE_X: Record<Lane, number> = { kiri: -P.laneX, tengah: 0, kanan: P.laneX };
const ZONE_Y: Record<Zone, number> = { head: P.headY, body: P.bodyY };

export function pick<T>(list: readonly T[], rng: () => number): T {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;
}

export function punchZone(aimY: number): Zone {
  return aimY >= RULES.hit.headZoneMinAimY ? 'head' : 'body';
}

export function targetHit(
  t: Pick<Target, 'kind' | 'zone' | 'x'>,
  p: Pick<PunchEvent, 'kind' | 'aimX' | 'aimY'>,
): boolean {
  if (p.kind !== t.kind || punchZone(p.aimY) !== t.zone) return false;
  return t.kind !== 'straight' || Math.abs(p.aimX - t.x) <= P.targetRadius;
}

export function speedBonus(reactionMs: number): number {
  return Math.max(0, Math.round(P.speedBonusMax * (1 - reactionMs / P.targetLifeMs)));
}

export function dodged(from: CueFrom, v: BodyView | null): boolean {
  if (!v) return false;
  if (v.head.y <= RULES.defense.duckY) return true;
  if (from === 'kiri') return v.head.x >= P.slipX;
  if (from === 'kanan') return v.head.x <= -P.slipX;
  return Math.abs(v.head.x) >= P.slipX;
}

export class Practice {
  phase: 'running' | 'done' = 'running';
  score = 0;
  target: Target | null = null;
  cue: Cue | null = null;
  readonly endsAt: number;

  private readonly rng: () => number;
  private nextTargetAt: number;
  private nextCueAt: number;
  private nextId = 1;
  private n = { targets: 0, hits: 0, thrown: 0, reactionSum: 0, dodges: 0, dodgesOk: 0 };

  constructor(start: number, rng: () => number) {
    this.rng = rng;
    this.endsAt = start + P.sessionMs;
    this.nextTargetAt = start + P.targetGapMs;
    this.nextCueAt = start + this.cueGap();
  }

  update(t: number, punches: readonly PunchEvent[], view: BodyView | null): PracticeEvent[] {
    if (this.phase === 'done') return [];
    const ev: PracticeEvent[] = [];

    for (const p of punches) {
      this.n.thrown++;
      const tg = this.target;
      if (tg && p.t >= tg.shownAt && p.t <= tg.endsAt && targetHit(tg, p)) {
        const reactionMs = p.t - tg.shownAt;
        const points = P.hitPoints + speedBonus(reactionMs);
        this.score += points;
        this.n.hits++;
        this.n.reactionSum += reactionMs;
        this.target = null;
        this.nextTargetAt = p.t + P.targetGapMs;
        ev.push({ type: 'hit', target: tg, points, reactionMs });
      }
    }

    if (this.target && t >= this.target.endsAt) {
      ev.push({ type: 'expired', target: this.target });
      this.nextTargetAt = this.target.endsAt + P.targetGapMs;
      this.target = null;
    }

    if (this.cue && t >= this.cue.judgeAt) {
      const ok = dodged(this.cue.from, view);
      const points = ok ? P.dodgeOk : P.dodgeFail;
      this.score += points;
      this.n.dodges++;
      if (ok) this.n.dodgesOk++;
      ev.push({ type: 'dodge', cue: this.cue, ok, points });
      this.nextCueAt = this.cue.at + this.cueGap();
      this.cue = null;
    }

    if (t >= this.endsAt) {
      this.phase = 'done';
      this.target = null;
      this.cue = null;
      ev.push({ type: 'done', stats: this.stats() });
      return ev;
    }

    if (!this.target && t >= this.nextTargetAt) {
      const kind = pick(KINDS, this.rng);
      const slot = pick(SLOTS[kind], this.rng);
      const target: Target = {
        id: this.nextId++,
        kind,
        zone: slot.zone,
        lane: slot.lane,
        x: LANE_X[slot.lane],
        y: ZONE_Y[slot.zone],
        shownAt: t,
        endsAt: t + P.targetLifeMs,
      };
      this.target = target;
      this.n.targets++;
      ev.push({ type: 'target', target });
    }

    if (!this.cue && t >= this.nextCueAt && t + P.dodgeWindowMs <= this.endsAt) {
      const cue: Cue = { from: pick(CUES, this.rng), at: t, judgeAt: t + P.dodgeWindowMs };
      this.cue = cue;
      ev.push({ type: 'cue', cue });
    }

    return ev;
  }

  stats(): PracticeStats {
    const n = this.n;
    return {
      score: this.score,
      targets: n.targets,
      hits: n.hits,
      thrown: n.thrown,
      accuracy: n.thrown ? n.hits / n.thrown : 0,
      avgReactionMs: n.hits ? Math.round(n.reactionSum / n.hits) : 0,
      punchesPerMin: (n.thrown * 60_000) / P.sessionMs,
      dodges: n.dodges,
      dodgesOk: n.dodgesOk,
    };
  }

  private cueGap(): number {
    return P.dodgeMinMs + this.rng() * (P.dodgeMaxMs - P.dodgeMinMs);
  }
}
```

- [ ] **Langkah 3: Periksa, commit, push**

Jalankan: `npm test` lalu `npm run typecheck` (keduanya lulus).

```bash
git add apps/web/src/game/practice-engine.ts apps/web/test/practice-engine.test.ts
git commit -m "F2: mesin latihan dengan target, Hindari!, dan statistik"
git push origin main
```

---

### Tugas 8: Halaman latihan, gambar, dan panel debug

**File:**
- Buat: `apps/web/src/game/draw.ts`, `debug-metrics.ts`, `recorder.ts`, `debug-panel.ts`
- Buat: `apps/web/src/pages/practice.ts`
- Ubah: `apps/web/src/main.ts`, `apps/web/src/styles/screens.css`
- Buat: `apps/web/test/draw.test.ts`, `apps/web/test/debug-metrics.test.ts`, `apps/web/test/recorder.test.ts`

Alur halaman: **memuat kamera → kalibrasi → hitung mundur 3 detik → sesi 60 detik → hasil**. Tombol "Ulangi" di layar hasil kembali ke hitung mundur memakai kalibrasi yang sama. `?demo=1` memakai `createDemoSource` dan menyembunyikan video. `?debug=1` menampilkan panel angka dan tombol rekam. Kerangka pose digambar kalau `demo` atau `debug` aktif.

- [ ] **Langkah 1: Tulis tes yang gagal**

`apps/web/test/draw.test.ts`:

```ts
import { calibrate } from '@jotos/shared';
import { describe, expect, it } from 'vitest';
import { demoFrame } from '../src/camera/demo-source';
import { targetPoint } from '../src/game/draw';

describe('targetPoint', () => {
  const f = demoFrame(0);
  const c = calibrate([f]);

  it('lajur kanan kepala: 0,6 S ke kanan, 0,3 S di atas garis bahu', () => {
    const p = targetPoint(f, c, 0.6, 0.3);
    expect(p.ix).toBeCloseTo(0.62, 6);
    expect(p.iy).toBeCloseTo(0.34, 6);
  });

  it('badan tengah: 0,8 S di bawah garis bahu', () => {
    const p = targetPoint(f, c, 0, -0.8);
    expect(p.ix).toBeCloseTo(0.5, 6);
    expect(p.iy).toBeCloseTo(0.56, 6);
  });
});
```

`apps/web/test/debug-metrics.test.ts`:

```ts
import { calibrate } from '@jotos/shared';
import { describe, expect, it } from 'vitest';
import { demoFrame } from '../src/camera/demo-source';
import { debugMetrics, formatMetrics } from '../src/game/debug-metrics';

describe('debugMetrics', () => {
  const c = calibrate([demoFrame(0)]);

  it('posisi siap', () => {
    const m = debugMetrics(demoFrame(0), c);
    expect(m.extL).toBeCloseTo(0.316, 3);
    expect(m.extR).toBeCloseTo(0.316, 3);
    expect(m.angleL).toBeCloseTo(36.87, 1);
    expect(m.angleR).toBeCloseTo(36.87, 1);
    expect(m.guard).toBe(true);
    expect(m.headX).toBeCloseTo(0, 6);
    expect(m.headY).toBeCloseTo(0, 6);
  });

  it('jab penuh dan slip', () => {
    expect(debugMetrics(demoFrame(4800), c).extR).toBeCloseTo(1, 6);
    expect(debugMetrics(demoFrame(5500), c).headX).toBeCloseTo(0.7, 6);
  });

  it('teks panel', () => {
    const text = formatMetrics(debugMetrics(demoFrame(0), c), 30);
    expect(text).toBe(
      ['fps      30', 'ext      L 0,32  R 0,32', 'siku     L 37°  R 37°', 'guard    ya', 'kepala   x 0,00  y 0,00'].join('\n'),
    );
  });
});
```

`apps/web/test/recorder.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { demoFrame } from '../src/camera/demo-source';
import { createRecorder } from '../src/game/recorder';

describe('createRecorder', () => {
  it('diam sebelum dimulai', () => {
    const r = createRecorder(1000);
    expect(r.active).toBe(false);
    expect(r.push(demoFrame(0))).toBe(false);
  });

  it('merekam sampai batas waktu lalu memberi hasil', () => {
    const r = createRecorder(1000);
    r.start(500);
    expect(r.active).toBe(true);
    expect(r.push(demoFrame(400))).toBe(false); // sebelum mulai, diabaikan
    let full = false;
    for (let t = 500; t <= 1500 && !full; t += 100) full = r.push(demoFrame(t));
    expect(full).toBe(true);
    const rec = r.finish(null);
    expect(rec.version).toBe(1);
    expect(rec.calib).toBeNull();
    expect(rec.frames.map((f) => f.t)).toEqual([500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500]);
    expect(r.active).toBe(false);
  });
});
```

Jalankan: `npm test -- draw debug-metrics recorder`
Hasil yang diharapkan: GAGAL, modul tidak ditemukan.

- [ ] **Langkah 2: Modul murni**

`apps/web/src/game/debug-metrics.ts`:

```ts
import {
  ARM, dist3, elbowAngle, headOffset, isGuard,
  type Calibration, type PoseFrame, type Side,
} from '@jotos/shared';

export interface DebugMetrics {
  extL: number;
  extR: number;
  angleL: number;
  angleR: number;
  guard: boolean;
  headX: number;
  headY: number;
}

export function debugMetrics(f: PoseFrame, c: Calibration): DebugMetrics {
  const ext = (side: Side) => dist3(f.j[ARM[side].wrist], f.j[ARM[side].shoulder]) / c.armLength;
  const head = headOffset(f, c);
  return {
    extL: ext('left'),
    extR: ext('right'),
    angleL: elbowAngle(f, 'left'),
    angleR: elbowAngle(f, 'right'),
    guard: isGuard(f, c),
    headX: head.x,
    headY: head.y,
  };
}

const num = (x: number) => x.toFixed(2).replace('.', ',').replace(/^-0,00$/, '0,00');

export function formatMetrics(m: DebugMetrics, fps: number): string {
  return [
    `fps      ${fps}`,
    `ext      L ${num(m.extL)}  R ${num(m.extR)}`,
    `siku     L ${Math.round(m.angleL)}°  R ${Math.round(m.angleR)}°`,
    `guard    ${m.guard ? 'ya' : 'tidak'}`,
    `kepala   x ${num(m.headX)}  y ${num(m.headY)}`,
  ].join('\n');
}
```

`apps/web/src/game/recorder.ts`:

```ts
import type { Calibration, PoseFrame } from '@jotos/shared';

export interface Recording {
  version: 1;
  calib: Calibration | null;
  frames: PoseFrame[];
}

export interface Recorder {
  readonly active: boolean;
  start(t: number): void;
  // true kalau rekaman sudah mencapai batas waktu dan siap diambil dengan finish().
  push(f: PoseFrame): boolean;
  finish(calib: Calibration | null): Recording;
}

export function createRecorder(maxMs: number): Recorder {
  let startT: number | null = null;
  let frames: PoseFrame[] = [];
  return {
    get active() {
      return startT !== null;
    },
    start(t) {
      startT = t;
      frames = [];
    },
    push(f) {
      if (startT === null || f.t < startT) return false;
      frames.push(f);
      return f.t - startT >= maxMs;
    },
    finish(calib) {
      const rec: Recording = { version: 1, calib, frames };
      startT = null;
      frames = [];
      return rec;
    },
  };
}
```

`apps/web/src/game/draw.ts`:

```ts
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
  const { width: W, height: H } = ctx.canvas;
  ctx.save();
  ctx.strokeStyle = 'rgba(237, 230, 214, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [a, b] of BONES) {
    ctx.moveTo(f.j[a].ix * W, f.j[a].iy * H);
    ctx.lineTo(f.j[b].ix * W, f.j[b].iy * H);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(f.j.nose.ix * W, f.j.nose.iy * H, 10, 0, Math.PI * 2);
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
  const { width: W, height: H } = ctx.canvas;
  const p = targetPoint(f, c, t.x, t.y);
  const r = RULES.practice.targetRadius * c.shoulderImg * W;
  const left = Math.max(0, (t.endsAt - now) / (t.endsAt - t.shownAt));
  ctx.save();
  ctx.lineWidth = 6;
  ctx.strokeStyle = KIND_COLOR[t.kind];
  ctx.fillStyle = 'rgba(14, 15, 18, 0.35)';
  ctx.beginPath();
  ctx.arc(p.ix * W, p.iy * H, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.ix * W, p.iy * H, r, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = KIND_COLOR[t.kind];
  ctx.font = `${Math.max(16, Math.round(r * 0.45))}px Anton, Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(KIND_LABEL[t.kind], p.ix * W, p.iy * H);
  ctx.restore();
}
```

Jalankan: `npm test -- draw debug-metrics recorder`
Hasil yang diharapkan: lulus.

- [ ] **Langkah 3: Panel debug**

`apps/web/src/game/debug-panel.ts`:

```ts
import type { Calibration, PoseFrame } from '@jotos/shared';
import { debugMetrics, formatMetrics } from './debug-metrics';
import { createRecorder, type Recording } from './recorder';

const RECORD_MS = 10_000;

function download(name: string, data: Recording): void {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface DebugPanel {
  frame(f: PoseFrame, calib: Calibration | null, t: number): void;
}

export function createDebugPanel(el: HTMLElement): DebugPanel {
  const pre = el.querySelector('pre')!;
  const btn = el.querySelector<HTMLButtonElement>('button')!;
  const rec = createRecorder(RECORD_MS);
  const times: number[] = [];
  let pendingStart = false;

  btn.addEventListener('click', () => {
    pendingStart = true;
    btn.disabled = true;
    btn.textContent = 'Merekam…';
  });

  return {
    frame(f, calib, t) {
      times.push(t);
      while (times.length > 0 && t - times[0]! > 1000) times.shift();
      pre.textContent = calib ? formatMetrics(debugMetrics(f, calib), times.length) : `fps      ${times.length}\nbelum kalibrasi`;

      if (pendingStart) {
        rec.start(f.t);
        pendingStart = false;
      }
      if (rec.active && rec.push(f)) {
        download(`jotos-rekaman-${Math.round(f.t)}.json`, rec.finish(calib));
        btn.disabled = false;
        btn.textContent = 'Rekam 10 detik';
      }
    },
  };
}
```

- [ ] **Langkah 4: Halaman latihan**

`apps/web/src/pages/practice.ts`:

```ts
import { createPlayerFeed, type BodyView, type Calibration, type PlayerFeed, type PoseFrame, type PunchEvent } from '@jotos/shared';
import { cameraErrorMessage } from '../camera/camera';
import { createCameraSource } from '../camera/camera-source';
import { createDemoSource } from '../camera/demo-source';
import type { PoseSource } from '../camera/source';
import { createCalibrationFlow } from '../game/calibration-flow';
import { createDebugPanel } from '../game/debug-panel';
import { KIND_LABEL, drawGuide, drawSkeleton, drawTarget, fitCanvas } from '../game/draw';
import { Practice, type CueFrom, type PracticeEvent, type PracticeStats } from '../game/practice-engine';

type Phase = 'loading' | 'calib' | 'countdown' | 'session' | 'result' | 'error';

const COUNTDOWN_MS = 3000;
const CUE_TEXT: Record<CueFrom, string> = {
  kiri: 'HINDARI! Pukulan dari kiri',
  kanan: 'HINDARI! Pukulan dari kanan',
  atas: 'HINDARI! Pukulan dari atas',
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
        <div class="hud-item"><span>Waktu</span><strong class="num" id="timer">60</strong></div>
        <div class="hud-item"><span>Skor</span><strong class="num" id="score">0</strong></div>
      </header>
      <div class="stage" id="stage">
        <video id="video" playsinline muted></video>
        <canvas id="overlay"></canvas>
        <p class="stage-msg" id="msg" aria-live="polite">Menyiapkan kamera…</p>
        <p class="flash" id="flash" aria-hidden="true"></p>
        <div class="calib-bar" id="calib-bar"><span></span></div>
      </div>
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
  const calibFlow = createCalibrationFlow();
  let calib: Calibration | null = null;
  let feed: PlayerFeed | null = null;
  let practice: Practice | null = null;
  let countdownEnds = 0;
  let lastFrame: PoseFrame | null = null;
  let lastView: BodyView | null = null;

  function say(text: string, cls = ''): void {
    msg.textContent = text;
    msg.className = `stage-msg ${cls}`.trim();
    msg.hidden = text === '';
  }

  function showFlash(text: string, cls = ''): void {
    flash.textContent = text;
    flash.className = `flash show ${cls}`.trim();
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => flash.classList.remove('show'), 400);
  }

  video.addEventListener('loadedmetadata', () => {
    if (video.videoWidth > 0) stage.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
  });

  async function start(): Promise<void> {
    try {
      const s = demo ? createDemoSource() : await createCameraSource(video);
      if (closed) {
        s.close();
        return;
      }
      source = s;
      video.hidden = demo;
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
    const t = performance.now();
    const f = source!.next(t);
    if (f) {
      lastFrame = f;
      panel?.frame(f, calib, t);
    }

    fitCanvas(canvas, stage);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (lastFrame && (demo || debug)) drawSkeleton(ctx, lastFrame);

    if (phase === 'calib') stepCalib(t, f);
    else if (phase === 'countdown') stepCountdown(t, f);
    else if (phase === 'session') stepSession(t, f);
  }

  function stepCalib(t: number, f: PoseFrame | null): void {
    if (!f) return;
    const s = calibFlow.update(f);
    say(s.message);
    calibFill.style.transform = `scaleX(${s.progress})`;
    drawGuide(ctx, s.step !== 'need-body' && s.step !== 'too-far');
    if (s.step === 'done' && s.calib) {
      calib = s.calib;
      feed = createPlayerFeed(calib);
      beginCountdown(t);
    }
  }

  function beginCountdown(t: number): void {
    phase = 'countdown';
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
    return r.punches;
  }

  function stepCountdown(t: number, f: PoseFrame | null): void {
    accept(f);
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
    for (const punch of punches) showFlash(KIND_LABEL[punch.kind]);
    for (const e of p.update(t, punches, lastView)) handle(e);

    timer.textContent = String(Math.ceil(Math.max(0, p.endsAt - t) / 1000));
    scoreEl.textContent = String(p.score);
    if (p.target && lastFrame && calib) drawTarget(ctx, lastFrame, calib, p.target, t);
  }

  function handle(e: PracticeEvent): void {
    switch (e.type) {
      case 'hit':
        showFlash(`+${e.points}`, 'gold');
        break;
      case 'cue':
        say(CUE_TEXT[e.cue.from], `cue cue-${e.cue.from}`);
        break;
      case 'dodge':
        say('');
        showFlash(e.ok ? `+${e.points} LOLOS` : `${e.points} KENA`, e.ok ? 'ok' : 'warn');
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
    say('');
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
      </table>
      <div class="result-actions">
        <button class="btn btn-primary" type="button" id="again">Ulangi</button>
        <a class="btn" href="/" data-link>Beranda</a>
      </div>`;
    result.querySelector('#again')!.addEventListener('click', () => beginCountdown(performance.now()));
  }

  void start();

  return () => {
    closed = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(flashTimer);
    source?.close();
  };
}
```

Di `apps/web/src/main.ts`, tambahkan import dan ganti cabang `practice`:

```ts
import { mountPractice } from './pages/practice';
```

```ts
    case 'practice':
      return mountPractice(root);
```

- [ ] **Langkah 5: Gaya halaman latihan**

Tambahkan di akhir `apps/web/src/styles/screens.css`:

```css
.practice {
  min-height: 100vh;
  display: grid;
  grid-template-rows: auto 1fr;
  gap: 12px;
  padding: 12px;
}

.practice-hud {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.hud-item {
  display: grid;
  justify-items: center;
  color: var(--muted);
  font-size: var(--fs-14);
}

.hud-item strong {
  font-family: var(--font-display);
  font-weight: 400;
  font-size: var(--fs-40);
  color: var(--canvas);
}

.stage {
  position: relative;
  width: min(100%, calc((100vh - 120px) * 16 / 9));
  aspect-ratio: 16 / 9;
  margin: 0 auto;
  background: #000;
  border-radius: 4px;
  overflow: hidden;
}

.stage video,
.stage canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.stage video {
  object-fit: fill;
  transform: scaleX(-1);
}

.stage-msg {
  position: absolute;
  left: 50%;
  bottom: 12%;
  transform: translateX(-50%);
  margin: 0;
  padding: 8px 16px;
  max-width: 90%;
  text-align: center;
  font-size: var(--fs-28);
  font-weight: 600;
  background: rgba(14, 15, 18, 0.75);
  border-radius: 4px;
}

.stage-msg.big {
  bottom: 40%;
  font-family: var(--font-display);
  font-weight: 400;
  font-size: var(--fs-120);
  background: none;
}

.stage-msg.cue {
  font-family: var(--font-display);
  font-weight: 400;
  font-size: var(--fs-40);
  color: var(--bg);
  background: var(--warn);
}

.stage-msg.cue-kiri {
  left: 3%;
  transform: none;
  bottom: 45%;
}

.stage-msg.cue-kanan {
  left: auto;
  right: 3%;
  transform: none;
  bottom: 45%;
}

.stage-msg.cue-atas {
  top: 4%;
  bottom: auto;
}

.flash {
  position: absolute;
  left: 50%;
  bottom: 24%;
  transform: translateX(-50%);
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--fs-64);
  opacity: 0;
  transition: opacity 400ms ease-out;
  pointer-events: none;
}

.flash.show {
  opacity: 1;
  transition: none;
}

.flash.gold {
  color: var(--gold);
}

.flash.ok {
  color: var(--ok);
}

.flash.warn {
  color: var(--warn);
}

.calib-bar {
  position: absolute;
  left: 10%;
  right: 10%;
  bottom: 4%;
  height: 8px;
  background: var(--line);
  border-radius: 4px;
  overflow: hidden;
}

.calib-bar span {
  display: block;
  height: 100%;
  background: var(--ok);
  transform: scaleX(0);
  transform-origin: left;
}

.result {
  position: fixed;
  inset: 0;
  display: grid;
  place-content: center;
  gap: 20px;
  padding: 24px;
  background: rgba(14, 15, 18, 0.92);
  text-align: center;
}

.result h2 {
  font-size: var(--fs-40);
}

.result-score {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--fs-120);
  line-height: 1;
  color: var(--gold);
}

.result table {
  border-collapse: collapse;
  font-size: var(--fs-20);
}

.result th,
.result td {
  padding: 6px 12px;
  border-bottom: 1px solid var(--line);
}

.result th {
  text-align: left;
  font-weight: 400;
  color: var(--muted);
}

.result td {
  text-align: right;
}

.result-actions {
  display: flex;
  gap: 12px;
  justify-content: center;
}

.debug {
  position: fixed;
  right: 12px;
  bottom: 12px;
  display: grid;
  gap: 8px;
  padding: 12px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 4px;
}

.debug pre {
  margin: 0;
  font: var(--fs-14) / 1.4 ui-monospace, 'Cascadia Mono', monospace;
}

@media (prefers-reduced-motion: reduce) {
  .flash {
    transition: none;
  }
}
```

- [ ] **Langkah 6: Periksa, commit, push**

Jalankan: `npm test`, `npm run typecheck`, `npm run build -w @jotos/web` (semua lulus).

```bash
git add apps/web/src apps/web/test
git commit -m "F2: halaman latihan dengan kalibrasi, target, Hindari!, hasil, dan panel debug"
git push origin main
```

---

### Tugas 9: Uji di browser dan tutup F2

**File:**
- Ubah: `docs/roadmap.md`, `docs/arsitektur.md`

- [ ] **Langkah 1: Jalankan pratinjau mode demo**

Pakai alat pratinjau dengan konfigurasi `web` dari `.claude/launch.json`, lalu buka `http://localhost:5200/latihan?demo=1&debug=1`.

Periksa berurutan:
1. Tidak ada galat di konsol.
2. Dalam ±3 detik pesan berubah dari "Tahan…" ke hitung mundur 3, 2, 1. Panel debug menunjukkan `guard ya` dan fps sekitar 60.
3. Sesi berjalan: waktu turun dari 60, target muncul di atas kerangka, teks "JAB" muncul setiap jab demo, skor naik saat jab mengenai target lajur kanan/tengah.
4. Dalam 8–12 detik muncul "HINDARI!" dan dinilai (+15 kalau bertepatan dengan slip demo, −10 kalau tidak).
5. Setelah 60 detik layar hasil tampil dengan tabel statistik. Tombol "Ulangi" memulai hitung mundur lagi.
6. Tombol "Rekam 10 detik" mengunduh `jotos-rekaman-*.json` berisi `version`, `calib`, `frames`.
7. Beranda `/` tampil dengan tiga tombol. Klik "Latihan" pindah ke `/latihan` tanpa memuat ulang. `/main` dan `/r/ABC123` menampilkan "Main online segera hadir."

Ambil tangkapan layar sesi berjalan dan layar hasil sebagai bukti.

- [ ] **Langkah 2: Catat bagian yang perlu kamera asli**

Mode kamera asli (`/latihan` tanpa `?demo`) tidak bisa diuji otomatis. Tulis di catatan F2 roadmap bahwa tiga syarat ini diuji oleh pengguna dengan kamera: PoseLandmarker minimal 24 fps (lihat panel debug), kalibrasi menolak posisi tidak lengkap, dan pukulan asli terdeteksi.

- [ ] **Langkah 3: Perbarui dokumen**

Di `docs/roadmap.md`:
- baris tabel F2 jadi `| F2 ✅ | Kamera, pose, latihan | ... | [plans/2026-12-08-f2-kamera-pose-latihan.md](plans/2026-12-08-f2-kamera-pose-latihan.md) |`;
- ganti blok "Bekal dari review akhir F1" di bagian F2 dengan catatan singkat: apa yang selesai, apa yang perlu diuji pengguna dengan kamera asli (Langkah 2), dan temuan review F2 yang ditunda ke fase berikutnya (kalau ada).

Di `docs/arsitektur.md` bagian 3, ganti daftar `apps/web/src/` dengan susunan yang sebenarnya (lihat Peta file di atas), dan tambahkan `feed.ts  createPlayerFeed(calib)` di daftar `packages/shared/src/`.

- [ ] **Langkah 4: Commit dan push**

```bash
git add docs/roadmap.md docs/arsitektur.md
git commit -m "Docs: F2 selesai, roadmap dan susunan kode diperbarui"
git push origin main
```
