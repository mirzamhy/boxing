import type { PunchKind } from './punch';
import type { Side } from './pose';
import { RULES } from './rules';

// Ring bersama dalam meter (docs/konsep-1v1.md bagian 2 dan 3).
// Sumbu: x = kanan pemain (kiri bot), y = atas, z = dari bot ke pemain. Bot di z = botZ, pemain di z = botZ + gap.
const G = RULES.ring;

export interface V3 {
  x: number;
  y: number;
  z: number;
}

export type RingZone = 'jauh' | 'jab' | 'dekat';

export function zoneOf(gapM: number): RingZone {
  if (gapM > G.jabMaxM) return 'jauh';
  if (gapM >= G.closeMaxM) return 'jab';
  return 'dekat';
}

// Pukulan pemain sampai ke lawan kalau jaraknya cukup: lurus dari zona jab, hook dan uppercut hanya dari dekat.
export function inReach(kind: PunchKind, gapM: number): boolean {
  const z = zoneOf(gapM);
  return kind === 'straight' ? z !== 'jauh' : z === 'dekat';
}

const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a: V3, b: V3, k = 1): V3 => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const len = (a: V3) => Math.hypot(a.x, a.y, a.z);

function segDist(p: V3, a: V3, b: V3): number {
  const ab = sub(b, a);
  const l2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y + (p.z - a.z) * ab.z) / l2));
  return len(sub(p, add(a, ab, t)));
}

// Bahu bot yang memukul. Bot menghadap +z, jadi tangan kirinya di +x.
export function botShoulder(botHead: V3, hand: Side): V3 {
  return { x: botHead.x + (hand === 'left' ? G.shoulderHalfM : -G.shoulderHalfM), y: botHead.y - G.shoulderBelowHeadM, z: botHead.z };
}

export interface PunchPath {
  from: V3; // titik sarung mulai dihitung bisa kena
  end: V3; // titik paling jauh sarung
}

// Jalur sarung: sasaran dikunci saat pukulan dimulai, dan sarung tidak bisa melewati jangkauan.
// Hook datang dari samping tangan yang memukul, uppercut dari bawah, pukulan lurus dari depan.
export function punchPath(kind: PunchKind, hand: Side, shoulder: V3, target: V3): PunchPath {
  const d = sub(target, shoulder);
  const l = len(d) || 1;
  const end = add(shoulder, d, Math.min(l, G.reachM[kind]) / l);
  const sweep = G.sweepM[kind];
  if (kind === 'hook') return { from: add(end, { x: hand === 'left' ? 1 : -1, y: 0, z: 0 }, sweep), end };
  if (kind === 'uppercut') return { from: add(end, { x: 0, y: -1, z: 0 }, sweep), end };
  return { from: add(end, d, -sweep / l), end };
}

// Kena kalau kepala (bola) menyentuh jalur sarung (bola yang bergerak).
export function pathHits(path: PunchPath, head: V3): boolean {
  return segDist(head, path.from, path.end) < G.headR + G.gloveR;
}
