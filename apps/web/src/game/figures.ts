import type { LessonId } from './lesson';

// Orang-orangan contoh gerakan, kotak gambar 120 x 110. Dilihat seperti cermin: kanan gambar =
// kanan pemain. Jab digambar dari samping karena dari depan gerakannya tidak kelihatan.
export type P = readonly [number, number];
export type Arm = readonly [P, P, P]; // bahu, siku, pergelangan

export interface Body {
  head: P;
  neck: P;
  hips: P;
  right: Arm;
  left: Arm;
}

export interface Figure extends Body {
  arrow?: readonly [P, P, P]; // lengkung: awal, kendali, akhir
}

const GUARD: Figure = {
  head: [60, 26], neck: [60, 44], hips: [60, 96],
  right: [[78, 48], [84, 72], [69, 38]],
  left: [[42, 48], [36, 72], [51, 38]],
};

const SLIP: Figure = {
  head: [84, 32], neck: [78, 48], hips: [60, 96],
  right: [[95, 54], [100, 76], [92, 44]], left: [[60, 50], [60, 74], [75, 44]],
  arrow: [[44, 16], [60, 6], [78, 14]],
};

const SIDE_LEFT: Arm = [[38, 48], [46, 70], [52, 42]];

export const FIGURES: Record<'jab' | 'hook' | 'uppercut' | 'guard' | 'slip' | 'duck', Figure> = {
  jab: {
    head: [38, 26], neck: [40, 44], hips: [36, 96],
    right: [[42, 48], [70, 47], [98, 46]], left: SIDE_LEFT,
    arrow: [[62, 34], [80, 30], [104, 34]],
  },
  hook: { ...GUARD, right: [[78, 48], [98, 46], [72, 24]], arrow: [[108, 34], [94, 8], [74, 12]] },
  uppercut: { ...GUARD, right: [[78, 48], [92, 70], [70, 46]], arrow: [[104, 96], [108, 60], [86, 40]] },
  guard: GUARD,
  slip: SLIP,
  duck: {
    head: [60, 50], neck: [60, 66], hips: [60, 102],
    right: [[78, 70], [84, 92], [69, 60]], left: [[42, 70], [36, 92], [51, 60]],
    arrow: [[96, 18], [98, 30], [96, 46]],
  },
};

const flip = ([x, y]: P): P => [120 - x, y];
const flipArm = (a: Arm): Arm => [flip(a[0]), flip(a[1]), flip(a[2])];
const mirror = (b: Body): Body => ({
  head: flip(b.head), neck: flip(b.neck), hips: flip(b.hips), right: flipArm(b.left), left: flipArm(b.right),
});

const SIDE_GUARD: Body = { ...FIGURES.jab, right: [[42, 48], [54, 70], [60, 40]] };
const HANDS_LOW: Body = {
  ...GUARD, right: [[78, 48], [86, 72], [84, 94]], left: [[42, 48], [34, 72], [36, 94]],
};

// Gerakan berulang: [ms, sikap]. Sikap terakhir sama dengan yang pertama supaya menyambung.
type Keys = ReadonlyArray<readonly [number, Body]>;
const MOVES: Record<LessonId, Keys> = {
  guard: [[0, HANDS_LOW], [500, HANDS_LOW], [900, GUARD], [2600, GUARD], [3000, HANDS_LOW]],
  jab: [[0, SIDE_GUARD], [700, SIDE_GUARD], [900, FIGURES.jab], [1200, FIGURES.jab], [1500, SIDE_GUARD], [1900, SIDE_GUARD]],
  hook: [
    [0, GUARD], [500, GUARD],
    [850, { ...GUARD, right: [[78, 48], [100, 54], [110, 38]] }],
    [1050, { ...GUARD, right: [[78, 48], [94, 34], [58, 30]] }],
    [1300, { ...GUARD, right: [[78, 48], [94, 34], [58, 30]] }],
    [1700, GUARD], [2100, GUARD],
  ],
  uppercut: [
    [0, GUARD], [500, GUARD],
    [850, { ...GUARD, right: [[78, 48], [92, 74], [78, 86]] }],
    [1050, { ...GUARD, right: [[78, 48], [90, 64], [66, 24]] }],
    [1300, { ...GUARD, right: [[78, 48], [90, 64], [66, 24]] }],
    [1700, GUARD], [2100, GUARD],
  ],
  slipLeft: [[0, GUARD], [600, GUARD], [900, mirror(SLIP)], [1500, mirror(SLIP)], [1900, GUARD], [2200, GUARD]],
  slipRight: [[0, GUARD], [600, GUARD], [900, SLIP], [1500, SLIP], [1900, GUARD], [2200, GUARD]],
  duck: [[0, GUARD], [600, GUARD], [950, FIGURES.duck], [1500, FIGURES.duck], [1900, GUARD], [2200, GUARD]],
  block: [[0, HANDS_LOW], [500, HANDS_LOW], [800, GUARD], [2200, GUARD], [2600, HANDS_LOW]],
};

// Waktu pukulan musuh mengenai di animasi "Tahan pukulan".
const BLOCK_HIT_MS = 1500;

const mix = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const mixArm = (a: Arm, b: Arm, k: number): Arm => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

export function moveAt(id: LessonId, ms: number): Body {
  const keys = MOVES[id];
  const t = ms % keys.at(-1)![0];
  const i = keys.findIndex(([at], n) => t >= at && t < (keys[n + 1]?.[0] ?? Infinity));
  const [t0, a] = keys[i]!;
  const [t1, b] = keys[i + 1]!;
  const k = (t - t0) / (t1 - t0);
  return {
    head: mix(a.head, b.head, k),
    neck: mix(a.neck, b.neck, k),
    hips: mix(a.hips, b.hips, k),
    right: mixArm(a.right, b.right, k),
    left: mixArm(a.left, b.left, k),
  };
}

const pt = (p: P) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;

export function bodySvg(b: Body): string {
  const arm = (a: Arm) => `<polyline points="${pt(b.neck)} ${a.map(pt).join(' ')}" stroke="#27D3E0"/>`;
  return `<g fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
      <line x1="${b.neck[0]}" y1="${b.neck[1]}" x2="${b.hips[0] + 9}" y2="${b.hips[1]}" stroke="#F28C28"/>
      <line x1="${b.neck[0]}" y1="${b.neck[1]}" x2="${b.hips[0] - 9}" y2="${b.hips[1]}" stroke="#F5E02B"/>
      <circle cx="${b.head[0]}" cy="${b.head[1]}" r="11" stroke="#E5343D"/>
      ${arm(b.left)}${arm(b.right)}
    </g>
    ${[b.left[2], b.right[2]].map((w) => `<circle cx="${w[0]}" cy="${w[1]}" r="5" fill="#fff"/>`).join('')}`;
}

// Isi SVG untuk satu saat animasi contoh, dengan keterangan kamera atau pukulan musuh bila perlu.
export function exampleSvg(id: LessonId, ms: number): string {
  let extra = '';
  if (id === 'jab') {
    extra = `<rect x="108" y="38" width="9" height="13" rx="1" fill="#9A958A"/>
      <text x="116" y="62" text-anchor="end" font-size="7" fill="#9A958A">kamera</text>`;
  } else if (id === 'block') {
    const k = (ms % MOVES.block.at(-1)![0]) / BLOCK_HIT_MS;
    if (k <= 1) extra = `<circle cx="60" cy="26" r="${(4 + 22 * k).toFixed(1)}" fill="none" stroke="#D7263D" stroke-width="3"/>`;
  }
  return bodySvg(moveAt(id, ms)) + extra;
}
