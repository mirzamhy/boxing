import * as THREE from 'three';
import type { Side } from '@jotos/shared';
import type { RawPose } from '../camera/pose-tracker';

// Menjaga avatar tetap tegak menghadap lawan saat kamera salah membaca.
// Angka batas diukur dari rekaman latihan (987 frame): putaran bahu yang asli hampir semuanya di bawah 40°,
// dan 7% frame terbaca terbalik (90° sampai 180°) karena bahu kiri dan kanan tertukar.

const L_SHOULDER = 11;
const R_SHOULDER = 12;

export const YAW_MAX = THREE.MathUtils.degToRad(45);
const ROLL_MAX = THREE.MathUtils.degToRad(25);
const YAW_MISREAD = THREE.MathUtils.degToRad(70);
// Bahu di gambar yang lebih sempit dari ini (dibanding biasanya) tidak dipakai sebagai skala.
const WIDTH_MIN = 0.6;
const WIDTH_FOLLOW = 0.05;
// Kerangka yang menyangkut di muka: bahunya mendadak jauh lebih sempit, atau hidungnya setinggi bahu.
// Hidung biasanya 0,37 lebar bahu di atas garis bahu (tengah dari 552 frame rekaman latihan).
const WIDTH_MISREAD = 0.5;
const NOSE_ABOVE = 0.15;
const MOVE_MAX = 2; // meter per detik

const yawOf = (v: THREE.Vector3) => Math.atan2(-v.z, v.x);

// Titik dunia MediaPipe salah membaca tangan di depan wajah (guard tinggi terbaca di dada),
// jadi atas-bawah dan kiri-kanan diambil dari gambar, dan hanya maju-mundur dari titik dunia.
// Skala gambar ke meter memakai lebar bahu: lebar bahu di gambar = lebar bahu di dunia.
// null = frame salah baca, pose sebelumnya dipertahankan.
export function createPoseReader(): (pose: RawPose) => THREE.Vector3[] | null {
  let usual = 0; // lebar bahu di gambar yang biasa untuk pemain ini
  return ({ img, world, aspect }) => {
    const l = L_SHOULDER;
    const r = R_SHOULDER;
    const line = new THREE.Vector3(img[l]!.x - img[r]!.x, -(img[l]!.y - img[r]!.y) * aspect, 0);
    const width = line.length();
    const worldWidth = Math.hypot(world[l]!.x - world[r]!.x, world[l]!.y - world[r]!.y, world[l]!.z - world[r]!.z);
    const depth = -(world[l]!.z - world[r]!.z);
    const turn = Math.atan2(-depth, line.x * (worldWidth / Math.max(width, 1e-3)));
    if (!Number.isFinite(turn) || Math.abs(turn) > YAW_MISREAD) return null;
    const before = usual || width;
    // Tetap diikuti walau frame-nya dibuang, supaya pemain yang mundur menjauh lama-lama diterima lagi.
    usual = before + (width - before) * WIDTH_FOLLOW;
    const nose = ((img[l]!.y + img[r]!.y) / 2 - img[0]!.y) * aspect;
    if (width < before * WIDTH_MISREAD || nose < width * NOSE_ABOVE) return null;
    const k = worldWidth / Math.max(width, usual * WIDTH_MIN, 1e-3);
    const cx = (img[l]!.x + img[r]!.x) / 2;
    const cy = ((img[l]!.y + img[r]!.y) / 2) * aspect;
    return img.map((p, i) => new THREE.Vector3((p.x - cx) * k, -(p.y * aspect - cy) * k, -world[i]!.z));
  };
}

const WRIST: Record<Side, number> = { left: 15, right: 16 };
// Seberapa yakin letak tangan ini: 0 = tidak terlihat, 1 = terlihat.
// Tangan yang turun keluar bingkai bawah memang sedang turun, jadi tetap diikuti.
export function handSeen({ img }: RawPose, side: Side): number {
  const w = img[WRIST[side]]!;
  return w.y > 1 ? 1 : THREE.MathUtils.smoothstep(w.visibility ?? 0, 0.3, 0.6);
}

// Batas gerak bahu orang (derajat): ke belakang saat lengan di bawah, ke belakang saat terangkat ke samping,
// putar luar, putar dalam. Sumbernya di docs/avatar.md.
export const SHOULDER = { back: 60, side: 45, out: 90, in: 70 };

// Lengan atas (u) dan lengan bawah (f) dalam ruang badan, untuk tangan kiri (sisi +X), dibawa ke batas itu.
export function limitArm(u: THREE.Vector3, f: THREE.Vector3): void {
  const rad = THREE.MathUtils.degToRad;
  u.normalize();
  f.normalize();
  const lifted = Math.hypot(u.x, u.z) > 1e-6 ? Math.min(1, Math.acos(THREE.MathUtils.clamp(-u.y, -1, 1)) / (Math.PI / 2)) : 0;
  const behind = Math.sin(rad(SHOULDER.back + (SHOULDER.side - SHOULDER.back) * lifted));
  if (u.z < -behind) {
    const k = Math.sqrt((1 - behind * behind) / Math.max(1e-9, u.x * u.x + u.y * u.y));
    u.set(u.x * k, u.y * k, -behind);
  }
  // Nol = lengan bawah ke depan saat lengan atas tergantung; plus = putar ke luar.
  const swing = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), u);
  const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(swing);
  const outward = new THREE.Vector3(1, 0, 0).applyQuaternion(swing);
  const [a, o] = [f.dot(ahead), f.dot(outward)];
  const side = Math.hypot(a, o);
  if (side < 1e-6) return;
  const turn = Math.atan2(o, a);
  const ok = THREE.MathUtils.clamp(turn, rad(-SHOULDER.in), rad(SHOULDER.out));
  if (ok !== turn) f.copy(u.clone().multiplyScalar(f.dot(u)).addScaledVector(ahead, side * Math.cos(ok)).addScaledVector(outward, side * Math.sin(ok)));
}

// Garis bahu (kanan ke kiri petinju) dengan putaran dan kemiringan yang masih wajar untuk tinju.
export function shoulderLine(v: THREE.Vector3): THREE.Vector3 {
  const yaw = THREE.MathUtils.clamp(yawOf(v), -YAW_MAX, YAW_MAX);
  const roll = THREE.MathUtils.clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)), -ROLL_MAX, ROLL_MAX);
  return new THREE.Vector3(Math.cos(roll) * Math.cos(yaw), Math.sin(roll), -Math.cos(roll) * Math.sin(yaw));
}

// Menggeser posisi ke tujuan dengan kecepatan orang bergerak, jadi salah baca sesaat tidak melempar badan.
export function stepToward(position: THREE.Vector3, goal: THREE.Vector3, seconds: number): void {
  const d = goal.clone().sub(position);
  const max = MOVE_MAX * Math.max(0, seconds);
  if (d.length() > max) d.setLength(max);
  position.add(d);
}
