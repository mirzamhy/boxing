import * as THREE from 'three';
import type { Side } from '@jotos/shared';
import { CORNERS, type Corner } from './boxer';

// Sarung lepas untuk tangan pemain, diambil dari model petinju supaya sama persis dengan sarung lawan.
// Arah sarung: ujung kepalan ke -Z, punggung tangan ke atas, ibu jari ke tengah badan pemain.

const CENTER = 0.11; // meter dari sendi pergelangan ke bagian sarung yang paling lebar

export function createGlove(model: THREE.Object3D, side: Side, corner: Corner): THREE.Group {
  const S = side === 'left' ? 'Left' : 'Right';
  const parts = new Set(['Hand', 'Wrist', 'ForeArmTwist'].map((n) => `mixamorig${S}${n}`));
  const inward = side === 'left' ? 1 : -1;
  // Tulang tangan: X = ibu jari, Y = arah kepalan.
  const X = new THREE.Vector3(inward, 0, 0);
  const Y = new THREE.Vector3(0, 0, -1);
  const turn = new THREE.Matrix4().makeBasis(X, Y, new THREE.Vector3().crossVectors(X, Y));
  turn.multiply(new THREE.Matrix4().makeTranslation(0, -CENTER, 0));

  const glove = new THREE.Group();
  model.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const from = mesh.material as THREE.MeshStandardMaterial;
    if (from.name !== 'Sarung' && from.name !== 'Putih') return;
    const { bones, boneInverses } = mesh.skeleton;
    const hand = bones.findIndex((b) => b.name === `mixamorig${S}Hand`);
    const place = turn.clone().multiply(boneInverses[hand]!).multiply(mesh.bindMatrix);
    const { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes;
    const index = mesh.geometry.index!;

    const mine = (i: number) => {
      let top = 0;
      for (let k = 1; k < 4; k++) if (skinWeight!.getComponent(i, k) > skinWeight!.getComponent(i, top)) top = k;
      return parts.has(bones[skinIndex!.getComponent(i, top)]!.name);
    };
    const renamed = new Map<number, number>();
    const P: number[] = [];
    const N: number[] = [];
    const F: number[] = [];
    const v = new THREE.Vector3();
    const add = (i: number) => {
      let n = renamed.get(i);
      if (n === undefined) {
        n = renamed.size;
        renamed.set(i, n);
        P.push(...v.fromBufferAttribute(position!, i).applyMatrix4(place).toArray());
        N.push(...v.fromBufferAttribute(normal!, i).transformDirection(place).toArray());
      }
      F.push(n);
    };
    for (let f = 0; f < index.count; f += 3) {
      const t = [index.getX(f), index.getX(f + 1), index.getX(f + 2)];
      if (t.every(mine)) t.forEach(add);
    }
    if (!F.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setIndex(F);
    const mat = from.clone();
    const color = CORNERS[corner][from.name];
    if (color) mat.color.set(color);
    glove.add(new THREE.Mesh(g, mat));
  });
  if (!glove.children.length) throw new Error('Sarung tidak ada di petinju.glb');
  return glove;
}
