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
