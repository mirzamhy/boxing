import * as THREE from 'three';
import type { PunchKind, Side } from '@jotos/shared';
import { createBoxer, type Corner } from './boxer';
import type { RawPose } from '../camera/pose-tracker';

// Avatar percobaan: tulang Mixamo digerakkan langsung dari titik dunia MediaPipe.
// Sumbu: avatar menghadap +Z (ke kamera), kiri avatar = +X, atas = +Y.

export interface Avatar {
  // shift: geser badan dalam lebar bahu (x ke kanan pemain, y ke bawah).
  update(pose: RawPose | null, shift: { x: number; y: number } | null): void;
  // Pukulan yang dideteksi game: lengan itu dibantu animasi sampai lurus.
  punch(hand: Side, kind: PunchKind): void;
  // Sudut kamera dalam derajat: 0 = dari depan (seperti lawan), 60 = dari samping.
  setView(deg: number): void;
  render(): void;
  resize(w: number, h: number): void;
  dispose(): void;
}

export async function createAvatar(canvas: HTMLCanvasElement, corner: Corner): Promise<Avatar> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0E0F12');
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  const place = (deg: number) => {
    const a = THREE.MathUtils.degToRad(deg);
    camera.position.set(Math.sin(a) * 2.3, 1.4, Math.cos(a) * 2.3);
    camera.lookAt(0, 1.25, 0);
  };
  place(0);
  scene.add(new THREE.HemisphereLight('#EDE6D6', '#2A2C33', 1.6));
  const sun = new THREE.DirectionalLight('#ffffff', 2.2);
  sun.position.set(1.5, 3, 2.5);
  scene.add(sun);

  // Lantai ring sederhana: kanvas abu dengan tiga tali di belakang.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 3), new THREE.MeshStandardMaterial({ color: '#3A3D46' }));
  floor.position.set(0, -0.05, -0.4);
  scene.add(floor);
  for (const [i, y] of [0.5, 0.85, 1.2].entries()) {
    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 4, 8),
      new THREE.MeshStandardMaterial({ color: i === 1 ? '#EDE6D6' : '#D7263D' }),
    );
    rope.rotation.z = Math.PI / 2;
    rope.position.set(0, y, -1.8);
    scene.add(rope);
  }

  const boxer = await createBoxer(scene, corner);

  return {
    update(pose, shift) {
      boxer.update(pose, shift);
    },
    punch(hand, kind) {
      boxer.punch(hand, kind);
    },
    setView(deg) {
      place(deg);
    },
    render() {
      renderer.render(scene, camera);
    },
    resize(w, h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    dispose() {
      renderer.dispose();
    },
  };
}
