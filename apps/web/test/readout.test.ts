import { freshGuard } from '@jotos/shared';
import { describe, expect, it } from 'vitest';
import { punchReason, punchTitle, stance } from '../src/game/readout';

const v = (x: number, y: number, guard: boolean) => ({ head: { x, y }, guard });
const both = { left: true, right: true };

describe('stance', () => {
  it('membaca sikap bertahan', () => {
    const g = freshGuard();
    expect(stance(null, null, g).label).toBe('BADAN TIDAK TERBACA');
    expect(stance(v(0, 0, true), both, g).label).toBe('GUARD');
    expect(stance(v(0, -0.6, true), both, g).label).toBe('DUCK');
    expect(stance(v(0.6, 0, true), both, g).label).toBe('SLIP KANAN');
    expect(stance(v(-0.6, 0, false), both, g).label).toBe('SLIP KIRI');
    expect(stance(v(0, 0, false), { left: true, right: false }, g).label).toBe('TANGAN KANAN TURUN');
    expect(stance(v(0, 0, false), { left: false, right: false }, g).label).toBe('TERBUKA');
    expect(stance(v(0, 0, true), both, { ...g, brokenUntil: 5 }).label).toBe('GUARD PECAH');
  });
});

describe('penjelasan pukulan', () => {
  it('memakai ukuran tangan yang memukul', () => {
    const m = { extL: 0.3, extR: 0.943, angleL: 60, angleR: 171.6, guard: false, headX: 0, headY: 0 };
    const p = { kind: 'straight', hand: 'right', power: 0.8 } as const;
    expect(punchTitle(p)).toBe('JAB KANAN');
    expect(punchReason(p, m)).toBe('Kepalan maju ke kamera, lengan lurus 94%. Tenaga 80%.');
  });
});
