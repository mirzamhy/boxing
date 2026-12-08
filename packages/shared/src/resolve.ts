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

// Toleransi galat floating point supaya 2,45 dibulatkan ke 2,5, bukan 2,4.
const ROUND_EPS = 1e-9;

export function roundScore(x: number): number {
  const f = 10 ** RULES.damage.decimals;
  return Math.round(x * f + ROUND_EPS) / f;
}

export function computeDamage(i: DamageInput): number {
  const D = RULES.damage;
  const zone = i.zone === 'body' ? D.body : 1;
  const guard = i.blocked ? (i.zone === 'head' ? D.guardHead : D.guardBody) : 1;
  const raw =
    D.base[i.kind] * i.power * zone * guard * (i.counter ? D.counter : 1) * (i.weak ? D.weak : 1);
  return roundScore(raw);
}
