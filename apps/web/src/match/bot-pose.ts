import * as THREE from 'three';
import type { BotView, Side } from '@jotos/shared';

// Pose buatan untuk petinju bot, dalam ruang badan model (meter, pusat di tengah bahu,
// +X = kiri petinju, +Y atas, +Z depan). Urutan titik seperti 33 titik MediaPipe.
const I = { nose: 0, lEar: 7, rEar: 8, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14, lWrist: 15, rWrist: 16, lPinky: 17, rPinky: 18, lIndex: 19, rIndex: 20 };

// Kuda-kuda orthodox: tangan kiri di depan, tangan kanan dekat dagu.
const GUARD = {
  left: { elbow: new THREE.Vector3(0.15, -0.08, 0.22), wrist: new THREE.Vector3(0.1, 0.24, 0.34) },
  right: { elbow: new THREE.Vector3(-0.15, -0.1, 0.12), wrist: new THREE.Vector3(-0.09, 0.26, 0.22) },
};

// Tell: gerakan kecil sebelum memukul (docs/konsep-match.md bagian 2).
function tell(view: BotView, side: Side, elbow: THREE.Vector3, wrist: THREE.Vector3): void {
  if (view.hand !== side || !view.kind) return;
  const k = view.phase === 'tell' ? view.phaseT : view.phase === 'throw' ? 1 : 0;
  if (k === 0) return;
  const out = side === 'left' ? 1 : -1;
  if (view.kind === 'straight') {
    wrist.z -= 0.12 * k; // kepalan ditarik
    wrist.y -= 0.04 * k;
  } else if (view.kind === 'hook') {
    elbow.x += 0.2 * out * k; // siku membuka
    elbow.y += 0.14 * k;
    wrist.x += 0.06 * out * k;
  } else {
    wrist.y -= 0.2 * k; // tangan turun sebelum uppercut
    elbow.y -= 0.08 * k;
  }
}

// Seberapa dalam bot merendah (meter), untuk tell uppercut.
export function botDip(view: BotView): number {
  if (view.kind !== 'uppercut') return 0;
  return view.phase === 'tell' ? 0.06 * view.phaseT : view.phase === 'throw' ? 0.06 : 0;
}

export function botPoints(view: BotView, t: number): THREE.Vector3[] {
  const p = Array.from({ length: 33 }, () => new THREE.Vector3());
  const bob = Math.sin(t / 380) * 0.015;
  p[I.lShoulder]!.set(0.185, 0, 0);
  p[I.rShoulder]!.set(-0.185, 0, 0);
  p[I.nose]!.set(0, 0.19, 0.11);
  p[I.lEar]!.set(0.075, 0.2, 0.01);
  p[I.rEar]!.set(-0.075, 0.2, 0.01);
  for (const side of ['left', 'right'] as const) {
    const g = GUARD[side];
    const elbow = g.elbow.clone();
    const wrist = g.wrist.clone();
    wrist.y += bob;
    tell(view, side, elbow, wrist);
    const L = side === 'left';
    p[L ? I.lElbow : I.rElbow]!.copy(elbow);
    p[L ? I.lWrist : I.rWrist]!.copy(wrist);
    // Kepalan menghadap ke depan dan sedikit ke atas.
    const fist = wrist.clone().add(new THREE.Vector3(0, 0.04, 0.07));
    const across = new THREE.Vector3(L ? -0.02 : 0.02, 0, 0);
    p[L ? I.lIndex : I.rIndex]!.copy(fist).add(across);
    p[L ? I.lPinky : I.rPinky]!.copy(fist).sub(across);
  }
  return p;
}
