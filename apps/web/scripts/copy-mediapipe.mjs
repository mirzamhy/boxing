import { cpSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = resolve(here, '../public/mediapipe/wasm');

let dir = resolve(here, '..');
let source = null;
for (;;) {
  const candidate = join(dir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
  if (existsSync(candidate)) {
    source = candidate;
    break;
  }
  const up = dirname(dir);
  if (up === dir) break;
  dir = up;
}

if (!source) {
  console.error('Folder wasm @mediapipe/tasks-vision tidak ditemukan. Jalankan npm install dulu.');
  process.exit(1);
}
cpSync(source, target, { recursive: true });
console.log(`wasm MediaPipe disalin ke ${target}`);
