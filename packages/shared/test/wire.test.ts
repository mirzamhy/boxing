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
