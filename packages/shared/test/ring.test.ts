import { describe, expect, it } from 'vitest';
import { createBot } from '../src/bot';
import { botShoulder, inReach, pathHits, punchPath, zoneOf, type V3 } from '../src/ring';

// Bot di z 0, kepala setinggi 1,6 m. Pemain di garis start: 1,1 m di depannya.
const bot: V3 = { x: 0, y: 1.6, z: 0 };
const player = (x = 0, y = 1.6, z = 1.1): V3 => ({ x, y, z });
const hits = (kind: 'straight' | 'hook' | 'uppercut', hand: 'left' | 'right', start: V3, now: V3) =>
  pathHits(punchPath(kind, hand, botShoulder(bot, hand), start), now);

describe('zona jarak', () => {
  it('jauh, jab, dekat', () => {
    expect(zoneOf(1.3)).toBe('jauh');
    expect(zoneOf(1.1)).toBe('jab');
    expect(zoneOf(0.7)).toBe('dekat');
  });
  it('hook hanya sampai dari dekat', () => {
    expect(inReach('straight', 1.1)).toBe(true);
    expect(inReach('hook', 1.1)).toBe(false);
    expect(inReach('hook', 0.7)).toBe(true);
    expect(inReach('straight', 1.3)).toBe(false);
  });
});

describe('kena atau lewat', () => {
  const close = 0.7;
  it('jab kena kepala yang diam', () => {
    expect(hits('straight', 'left', player(0, 1.6, close), player(0, 1.6, close))).toBe(true);
  });
  it('slip penuh 23 cm: jab lewat', () => {
    expect(hits('straight', 'left', player(0, 1.6, close), player(0.23, 1.6, close))).toBe(false);
  });
  it('slip setengah 12 cm: tetap kena', () => {
    expect(hits('straight', 'left', player(0, 1.6, close), player(0.12, 1.6, close))).toBe(true);
  });
  it('merunduk 23 cm: jab lewat di atas', () => {
    expect(hits('straight', 'left', player(0, 1.6, close), player(0, 1.37, close))).toBe(false);
  });
  it('mundur keluar jangkauan: jab kependekan', () => {
    expect(hits('straight', 'left', player(0, 1.6, 1.1), player(0, 1.6, 1.35))).toBe(false);
  });
  it('slip ke arah datangnya hook: kena', () => {
    // Hook kiri bot datang dari +x (kanan pemain).
    expect(hits('hook', 'left', player(0, 1.6, close), player(0.23, 1.6, close))).toBe(true);
  });
  it('slip menjauhi hook: lewat', () => {
    expect(hits('hook', 'left', player(0, 1.6, close), player(-0.23, 1.6, close))).toBe(false);
  });
  it('merunduk di bawah hook: lewat', () => {
    expect(hits('hook', 'left', player(0, 1.6, close), player(0, 1.37, close))).toBe(false);
  });
  it('merunduk saat uppercut: kena', () => {
    expect(hits('uppercut', 'right', player(0, 1.6, 0.6), player(0, 1.37, 0.6))).toBe(true);
  });
});

describe('bot', () => {
  const rng = () => 0; // diam paling singkat, pukulan lurus, tangan kiri
  it('tell 350 ms lalu sarung sampai 150 ms kemudian', () => {
    const b = createBot(rng);
    const head = player();
    const types: [number, string][] = [];
    for (let t = 0; t <= 2000; t += 10) for (const e of b.update(t, head, 1.6)) types.push([t, e.type]);
    expect(types.slice(0, 3)).toEqual([
      [1200, 'tell'],
      [1550, 'throw'],
      [1700, 'land'],
    ]);
  });
  it('slip saat sarung berjalan membuat pukulan lewat', () => {
    const b = createBot(rng);
    let land: boolean | null = null;
    for (let t = 0; t <= 2000; t += 10) {
      const head = t >= 1560 ? player(0.25) : player();
      for (const e of b.update(t, head, 1.6)) if (e.type === 'land') land = e.hit;
    }
    expect(land).toBe(false);
  });
  it('dipukul saat tell: pukulan bot terpotong (counter)', () => {
    const b = createBot(rng);
    for (let t = 0; t <= 1300; t += 10) b.update(t, player(), 1.6);
    expect(b.view().phase).toBe('tell');
    expect(b.receive()).toEqual({ blocked: false, counter: true });
    expect(b.view().phase).toBe('idle');
  });
  it('bot maju kalau pemain mundur jauh', () => {
    const b = createBot(() => 0.99);
    for (let t = 0; t <= 1000; t += 33) b.update(t, player(0, 1.6, 1.6), 1.6);
    expect(b.view().z).toBeGreaterThan(0.3);
  });
});
