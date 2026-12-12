import { RULES, type PunchKind } from '@jotos/shared';

type P = readonly [number, number];
interface Figure {
  head: P;
  neck: P;
  hips: P;
  right: readonly [P, P, P]; // bahu, siku, pergelangan
  left: readonly [P, P, P];
  arrow?: readonly [P, P, P]; // lengkung: awal, kendali, akhir
}

const GUARD: Figure = {
  head: [60, 26], neck: [60, 44], hips: [60, 96],
  right: [[78, 48], [84, 72], [69, 38]],
  left: [[42, 48], [36, 72], [51, 38]],
};

// Dilihat seperti cermin: kanan gambar = kanan pemain. Jab digambar dari samping.
const FIGURES: Record<'jab' | 'hook' | 'uppercut' | 'guard' | 'slip' | 'duck', Figure> = {
  jab: {
    head: [38, 26], neck: [40, 44], hips: [36, 96],
    right: [[42, 48], [70, 47], [98, 46]], left: [[38, 48], [46, 70], [52, 42]],
    arrow: [[62, 34], [80, 30], [104, 34]],
  },
  hook: { ...GUARD, right: [[78, 48], [98, 46], [72, 24]], arrow: [[108, 34], [94, 8], [74, 12]] },
  uppercut: { ...GUARD, right: [[78, 48], [92, 70], [70, 46]], arrow: [[104, 96], [108, 60], [86, 40]] },
  guard: GUARD,
  slip: {
    head: [84, 32], neck: [78, 48], hips: [60, 96],
    right: [[95, 54], [100, 76], [92, 44]], left: [[60, 50], [60, 74], [75, 44]],
    arrow: [[44, 16], [60, 6], [78, 14]],
  },
  duck: {
    head: [60, 50], neck: [60, 66], hips: [60, 102],
    right: [[78, 70], [84, 92], [69, 60]], left: [[42, 70], [36, 92], [51, 60]],
    arrow: [[96, 18], [98, 30], [96, 46]],
  },
};

const pt = (p: P) => p.join(',');

function figure(name: keyof typeof FIGURES): string {
  const f = FIGURES[name];
  const arm = (a: readonly P[]) => `<polyline points="${pt(f.neck)} ${a.map(pt).join(' ')}" stroke="#27D3E0"/>`;
  const a = f.arrow;
  return `<svg viewBox="0 0 120 110" aria-hidden="true">
    <defs><marker id="tip-${name}" markerWidth="5" markerHeight="5" refX="2" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 Z" fill="#F2B705"/></marker></defs>
    <g fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
      <line x1="${f.neck[0]}" y1="${f.neck[1]}" x2="${f.hips[0] + 9}" y2="${f.hips[1]}" stroke="#F28C28"/>
      <line x1="${f.neck[0]}" y1="${f.neck[1]}" x2="${f.hips[0] - 9}" y2="${f.hips[1]}" stroke="#F5E02B"/>
      <circle cx="${f.head[0]}" cy="${f.head[1]}" r="11" stroke="#E5343D"/>
      ${arm(f.left)}${arm(f.right)}
      ${a ? `<path d="M${pt(a[0])} Q${pt(a[1])} ${pt(a[2])}" stroke="#F2B705" stroke-width="3" stroke-linecap="butt" marker-end="url(#tip-${name})"/>` : ''}
    </g>
    ${[f.left[2], f.right[2]].map((w) => `<circle cx="${w[0]}" cy="${w[1]}" r="5" fill="#fff"/>`).join('')}
  </svg>`;
}

const G = RULES.guard;
const D = RULES.damage;
const C = RULES.punch;
const dec = (x: number) => String(x).replace('.', ',');
const pct = (x: number) => `${Math.round(x * 100)}%`;
const toBreak = (kind: PunchKind) => Math.ceil(G.max / G.cost[kind]);
const punchEffect = (kind: PunchKind) =>
  `Damage ${D.base[kind]}, stamina ${RULES.stamina.cost[kind]}, mengikis guard lawan ${G.cost[kind]}.`;

// Semua angka diambil dari RULES supaya panduan tidak pernah beda dengan aturan yang jalan.
const CARDS: ReadonlyArray<{ fig: keyof typeof FIGURES; title: string; how: string; detect: string; effect: string }> = [
  {
    fig: 'jab',
    title: 'Jab',
    how: 'Luruskan tangan ke arah kamera, lalu tarik lagi ke dagu. Boleh tangan kiri atau kanan.',
    detect: `Terbaca kalau lengan lurus minimal ${pct(C.straightExt)} dan siku minimal ${C.straightMinAngle}°.`,
    effect: punchEffect('straight'),
  },
  {
    fig: 'hook',
    title: 'Hook',
    how: 'Siku tetap menekuk, ayun tangan dari samping ke tengah.',
    detect: `Terbaca kalau tangan bergeser ke tengah minimal ${dec(C.curveMinTravel)} lebar bahu dalam ${dec(C.curveWindowMs / 1000)} detik.`,
    effect: punchEffect('hook'),
  },
  {
    fig: 'uppercut',
    title: 'Uppercut',
    how: 'Mulai dari guard, turunkan tangan sedikit, lalu ayun ke atas dengan siku menekuk.',
    detect: 'Syarat jaraknya sama dengan hook, tetapi tangan lebih banyak naik daripada ke samping. Mengangkat tangan kembali ke guard tidak dihitung.',
    effect: punchEffect('uppercut'),
  },
  {
    fig: 'guard',
    title: 'Guard',
    how: 'Kedua tangan di depan dagu, lebih tinggi dari bahu. Titik tangan jadi hijau kalau sudah pas.',
    detect: `Terbaca kalau kedua tangan paling jauh ${dec(RULES.defense.guardMaxNoseDist)} lebar bahu dari hidung.`,
    effect: `Damage ke kepala tinggal ${pct(D.guardHead)}, ke badan ${pct(D.guardBody)}. Bar guard berkurang.`,
  },
  {
    fig: 'slip',
    title: 'Slip',
    how: 'Geser kepala dan bahu ke kiri atau kanan, menjauh dari pukulan.',
    detect: `Terbaca kalau kepala bergeser minimal ${dec(RULES.practice.slipX)} lebar bahu.`,
    effect: 'Pukulan ke kepala meleset. Bar guard tidak berkurang.',
  },
  {
    fig: 'duck',
    title: 'Duck',
    how: 'Tekuk lutut sampai kepala turun.',
    detect: `Terbaca kalau kepala turun minimal ${dec(-RULES.defense.duckY)} lebar bahu.`,
    effect: 'Semua pukulan ke kepala meleset. Bar guard tidak berkurang.',
  },
];

export function guideHtml(): string {
  const cards = CARDS.map(
    (c) => `<li>${figure(c.fig)}
      <div><h3>${c.title}</h3><p>${c.how}</p><p class="guide-detect">${c.detect}</p><p class="guide-effect">${c.effect}</p></div></li>`,
  ).join('');
  return `
    <header class="guide-head">
      <h2 id="guide-title" tabindex="-1" autofocus>Gerakan</h2>
      <button class="btn btn-primary" type="button" id="guide-close">Mulai</button>
    </header>
    <ul class="guide-grid">${cards}</ul>
    <section class="guide-break">
      <h3>Guard pecah</h3>
      <p>Bar guard mulai dari ${G.max}. Pukulan bertenaga penuh memecahkannya setelah ${toBreak('straight')} jab, ${toBreak('hook')} hook, atau ${toBreak('uppercut')} uppercut.</p>
      <p>Kalau bar habis, guard pecah selama ${dec(G.breakMs / 1000)} detik dan tangan di depan wajah tidak menahan apa-apa. Pakai slip atau duck sampai bar kembali ke ${G.recoverTo}.</p>
      <p>Bar naik ${G.regenPerSec} per detik setelah ${dec(G.regenDelayMs / 1000)} detik tanpa menahan pukulan.</p>
    </section>`;
}
