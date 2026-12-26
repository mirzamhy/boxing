import * as THREE from 'three';
import type { BotView, PunchKind, PunchPath, Side, V3 } from '@jotos/shared';
import { createBoxer, type Boxer, type Corner } from '../avatar/boxer';
import { createGlove } from '../avatar/glove';
import { contact, createBotMoves } from './bot-pose';
import type { GlovePose } from './player-glove';
import { createReaction, type Hit } from './react';

// Adegan tanding dari mata sendiri (docs/konsep-1v1.md bagian 4).
// Sumbu ring = sumbu Three.js: x = kanan pemain, y = atas, z = dari bot ke pemain.
const EYE_ABOVE_NOSE = 0.03;
const NOSE_AHEAD = 0.1; // meter dari tengah kepala ke hidung
const CAMERA_SMOOTH = 0.3; // 70% diperhalus supaya tidak pusing
const PITCH = THREE.MathUtils.degToRad(-7);
const HANDS_DOWN = 0.9; // meter
const PITCH_DOWN = THREE.MathUtils.degToRad(-38); // melihat lawan yang telentang

export interface MatchScene {
  bot: Boxer;
  // Kepala pemain di ring dan posisi kedua sarungnya (dunia).
  setPlayer(head: V3, gloves: Record<Side, GlovePose>): void;
  setBot(view: BotView, t: number): void;
  // Bot melepas pukulan ke jalur dari aturan ring; head = kepala pemain saat itu.
  botPunch(hand: Side, kind: PunchKind, path: PunchPath, head: V3): void;
  // Bot terkena: kepala tersentak, dan terdorong mundur kalau pukulannya keras.
  botHit(hit: Hit): void;
  // Bot KO: jatuh telentang, dan pandangan pemain ikut turun.
  botFall(): void;
  // Kepala bot yang terlihat: ikut bergerak saat memukul, terdorong, dan jatuh (hanya tampilan).
  botHead(): V3;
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
  const reaction = createReaction();
  const moves = createBotMoves(bot.noseY);
  const nose = bot.root.getObjectByName('Hidung')!;

  return {
    bot,
    setPlayer(head, g) {
      eye.lerp(new THREE.Vector3(head.x, head.y + EYE_ABOVE_NOSE, head.z), CAMERA_SMOOTH);
      for (const s of ['left', 'right'] as const) {
        // Tangan turun saat melihat lawan di lantai, supaya tidak menutupinya.
        gloves[s].position.copy(g[s].at);
        gloves[s].position.y -= HANDS_DOWN * reaction.down();
        gloves[s].quaternion.copy(g[s].turn);
      }
    },
    setBot(view, t) {
      bot.root.position.z = view.z;
      bot.applyBody(reaction.update(t, view.z, moves.pose(view, t), Math.sin(t / 900) * 0.03));
    },
    botPunch: (hand, kind, path, head) => moves.aim(contact(kind, hand, path, head)),
    botHit: (hit) => reaction.hit(hit),
    botFall: () => reaction.fall(),
    botHead() {
      const p = nose.getWorldPosition(new THREE.Vector3());
      return { x: p.x, y: p.y, z: p.z - NOSE_AHEAD };
    },
    shake() {
      shakeUntil = performance.now() + 220;
    },
    render() {
      camera.position.copy(eye);
      const left = shakeUntil - performance.now();
      if (left > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.04, 0));
      camera.rotation.set(PITCH + (PITCH_DOWN - PITCH) * reaction.down(), 0, 0);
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
