import * as THREE from 'three';
import type { BotView, PunchKind, Side, V3 } from '@jotos/shared';
import { createBoxer, type Boxer, type Corner } from '../avatar/boxer';
import { createGlove } from '../avatar/glove';
import { botDip, botPoints } from './bot-pose';

// Adegan tanding dari mata sendiri (docs/konsep-1v1.md bagian 4).
// Sumbu ring = sumbu Three.js: x = kanan pemain, y = atas, z = dari bot ke pemain.
const EYE_ABOVE_NOSE = 0.03;
const CAMERA_SMOOTH = 0.3; // 70% diperhalus supaya tidak pusing
const PITCH = THREE.MathUtils.degToRad(-7);

export interface MatchScene {
  bot: Boxer;
  // Kepala pemain di ring dan posisi kedua sarungnya (dunia).
  setPlayer(head: V3, gloves: Record<Side, V3>): void;
  setBot(view: BotView, t: number): void;
  botPunch(hand: Side, kind: PunchKind): void;
  // Bot terkena: kepala tersentak sebentar.
  botHit(): void;
  shake(): void;
  render(): void;
  resize(w: number, h: number): void;
  dispose(): void;
}

export async function createMatchScene(canvas: HTMLCanvasElement, botCorner: Corner): Promise<MatchScene> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0E0F12');
  scene.fog = new THREE.Fog('#0E0F12', 4, 9);
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.05, 30);

  // Sarung pemain punya adegan sendiri yang digambar terakhir, jadi selalu di depan lawan dan tali ring.
  const front = new THREE.Scene();
  for (const s of [scene, front]) {
    const sun = new THREE.DirectionalLight('#ffffff', 2.2);
    sun.position.set(1.5, 4, 3);
    s.add(new THREE.HemisphereLight('#EDE6D6', '#2A2C33', 1.5), sun);
  }

  // Ring 5 × 5 m: kanvas, tiang sudut, tiga tali di setiap sisi.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(5, 0.1, 5), new THREE.MeshStandardMaterial({ color: '#3A3D46' }));
  floor.position.set(0, -0.05, 0.5);
  scene.add(floor);
  const corners = [[-2.5, -2], [2.5, -2], [2.5, 3], [-2.5, 3]] as const;
  corners.forEach(([x, z], i) => {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8),
      new THREE.MeshStandardMaterial({ color: i === 0 ? '#2F6FDB' : i === 2 ? '#D7263D' : '#EDE6D6' }),
    );
    post.position.set(x, 0.7, z);
    scene.add(post);
  });
  corners.forEach(([x1, z1], i) => {
    const [x2, z2] = corners[(i + 1) % 4]!;
    const length = Math.hypot(x2 - x1, z2 - z1);
    for (const [k, y] of [0.5, 0.85, 1.2].entries()) {
      const rope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, length, 6),
        new THREE.MeshStandardMaterial({ color: k === 1 ? '#EDE6D6' : '#D7263D' }),
      );
      rope.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
      // Silinder tegak: diputar ke arah sisi ring.
      if (z1 === z2) rope.rotation.set(0, 0, Math.PI / 2);
      else rope.rotation.set(Math.PI / 2, 0, 0);
      scene.add(rope);
    }
  });

  const bot = await createBoxer(scene, botCorner);
  const gloves = { left: createGlove(bot.root, 'left', 'merah'), right: createGlove(bot.root, 'right', 'merah') };
  front.add(gloves.left, gloves.right);

  const eye = new THREE.Vector3(0, bot.noseY + EYE_ABOVE_NOSE, 1.1);
  let shakeUntil = 0;
  let jolt = 0;

  return {
    bot,
    setPlayer(head, g) {
      eye.lerp(new THREE.Vector3(head.x, head.y + EYE_ABOVE_NOSE, head.z), CAMERA_SMOOTH);
      for (const s of ['left', 'right'] as const) {
        gloves[s].position.set(g[s].x, g[s].y, g[s].z);
        // Sarung menghadap ke arah lawan.
        gloves[s].lookAt(g[s].x * 0.5, g[s].y + 0.05, g[s].z - 1);
        gloves[s].rotateY(Math.PI);
      }
    },
    setBot(view, t) {
      bot.applyPoints(botPoints(view, t), null);
      jolt *= 0.85;
      bot.root.position.set(Math.sin(t / 900) * 0.03, -botDip(view), view.z);
      bot.root.rotation.set(-jolt * 0.06, 0, jolt * 0.03);
    },
    botPunch(hand, kind) {
      bot.punch(hand, kind);
    },
    botHit() {
      jolt = 1;
    },
    shake() {
      shakeUntil = performance.now() + 220;
    },
    render() {
      camera.position.copy(eye);
      const left = shakeUntil - performance.now();
      if (left > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.04, 0));
      camera.rotation.set(PITCH, 0, 0);
      renderer.autoClear = true;
      renderer.render(scene, camera);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(front, camera);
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
