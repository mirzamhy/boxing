import * as THREE from 'three';
import { RULES, type PunchKind, type Side, type V3 } from '@jotos/shared';

// Jalan sarung pemain saat memukul, dilihat dari mata sendiri (hanya tampilan).
// Sumbu: +X = kanan pemain, +Y atas, -Z = ke lawan.
const TOUCH = RULES.ring.headR + RULES.ring.gloveR; // pusat sarung ke pusat kepala saat menempel
const REACH = 0.7; // meter dari kepala pemain

export interface GlovePose {
  at: THREE.Vector3;
  turn: THREE.Quaternion;
}

const out = (side: Side) => (side === 'left' ? -1 : 1);

// Arah sarung dari arah kepalan dan ibu jari. Sarung diam: kepalan ke -Z, ibu jari ke tengah badan.
function facing(side: Side, tip: THREE.Vector3, thumb: THREE.Vector3): THREE.Quaternion {
  const z = tip.clone().normalize().negate();
  const x = thumb.clone().multiplyScalar(-out(side));
  x.addScaledVector(z, -x.dot(z)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
}

// w: 0 = di tempat jaga, 1 = kena. back: sedang ditarik pulang (lurus, tidak lewat lengkungan lagi).
export function playerGlove(side: Side, rest: V3, head: V3, target: V3, kind: PunchKind | null, w: number, back: boolean): GlovePose {
  const o = out(side);
  const from = new THREE.Vector3(rest.x, rest.y, rest.z);
  const goal = new THREE.Vector3(target.x, target.y, target.z);
  const inward = new THREE.Vector3(-o, 0, 0);
  const idle = facing(side, new THREE.Vector3(-rest.x * 0.5, 0.05, -1), inward);
  if (!kind || w <= 0) return { at: from, turn: idle };

  // Sisi kepala lawan yang kena: depan, samping, atau bawah dagu.
  const face = { straight: [0, -0.3, 1], hook: [o, -0.35, 0.8], uppercut: [0, -1, 0.8] }[kind] as [number, number, number];
  const end = goal.addScaledVector(new THREE.Vector3(...face).normalize(), TOUCH);
  end.z = Math.max(end.z, head.z - REACH);
  const via = from.clone().add(end).multiplyScalar(0.5);
  if (kind === 'hook') via.set(end.x + o * 0.38, end.y, (from.z + end.z) / 2);
  if (kind === 'uppercut') via.set((from.x + end.x) / 2, Math.min(from.y, end.y) - 0.2, end.z + 0.05);
  const at = back
    ? from.clone().lerp(end, w)
    : from.clone().multiplyScalar((1 - w) ** 2).addScaledVector(via, 2 * w * (1 - w)).addScaledVector(end, w * w);

  // Lurus dan hook: telapak ke bawah. Uppercut: telapak ke badan sendiri, ibu jari ke luar.
  const hit =
    kind === 'straight' ? facing(side, end.clone().sub(from), inward)
    : kind === 'hook' ? facing(side, new THREE.Vector3(-o, 0.05, -0.55), new THREE.Vector3(-o * 0.4, 0.2, 1))
    : facing(side, new THREE.Vector3(-o * 0.1, 1, -0.45), new THREE.Vector3(o, 0, 0));
  return { at, turn: idle.slerp(hit, Math.min(1, w * 1.3)) };
}
