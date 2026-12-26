import * as THREE from 'three';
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
    usual = usual ? usual + (width - usual) * WIDTH_FOLLOW : width;
    const k = worldWidth / Math.max(width, usual * WIDTH_MIN, 1e-3);
    const cx = (img[l]!.x + img[r]!.x) / 2;
    const cy = ((img[l]!.y + img[r]!.y) / 2) * aspect;
    return img.map((p, i) => new THREE.Vector3((p.x - cx) * k, -(p.y * aspect - cy) * k, -world[i]!.z));
  };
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
