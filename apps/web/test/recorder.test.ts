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
