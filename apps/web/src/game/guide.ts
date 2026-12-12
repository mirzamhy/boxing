import { RULES, type PunchKind } from '@jotos/shared';
import { FIGURES, bodySvg } from './figures';

function figure(name: keyof typeof FIGURES): string {
  const f = FIGURES[name];
  const a = f.arrow;
  return `<svg viewBox="0 0 120 110" aria-hidden="true">
    <defs><marker id="tip-${name}" markerWidth="5" markerHeight="5" refX="2" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 Z" fill="#F2B705"/></marker></defs>
    ${bodySvg(f)}
    ${a ? `<path d="M${a[0].join(',')} Q${a[1].join(',')} ${a[2].join(',')}" fill="none" stroke="#F2B705" stroke-width="3" marker-end="url(#tip-${name})"/>` : ''}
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
    how: 'Dorong kepalan lurus ke kamera sampai siku setinggi bahu, lalu tarik lagi ke dagu. Boleh tangan kiri atau kanan.',
    detect: `Terbaca kalau siku naik minimal ${dec(C.frontMinElbowRise)} lebar bahu sampai dekat bahu dan kepalan tidak menyeberang, atau lengan lurus ${pct(C.straightExt)}.`,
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

// Siapa yang memukul, dilihat dari warna lingkaran di layar.
export const LEGEND = `<ul class="legend">
  <li><span class="dot mine"></span><p><strong>Lingkaran putih, kuning, atau biru:</strong> kamu yang memukul.</p></li>
  <li><span class="dot enemy"></span><p><strong>Lingkaran merah di wajahmu:</strong> musuh yang memukul. Angkat guard.</p></li>
  <li><span class="dot cue"></span><p><strong>Tulisan oranye HINDARI!:</strong> musuh memukul. Geser kepala atau merunduk.</p></li>
</ul>`;

export function guideHtml(): string {
  const cards = CARDS.map(
    (c) => `<li>${figure(c.fig)}
      <div><h3>${c.title}</h3><p>${c.how}</p><p class="guide-detect">${c.detect}</p><p class="guide-effect">${c.effect}</p></div></li>`,
  ).join('');
  return `
    <header class="guide-head">
      <h2 id="guide-title" tabindex="-1" autofocus>Gerakan</h2>
      <button class="btn btn-primary" type="button" id="guide-close">Tutup</button>
    </header>
    ${LEGEND}
    <ul class="guide-grid">${cards}</ul>
    <section class="guide-break">
      <h3>Guard pecah</h3>
      <p>Bar guard mulai dari ${G.max}. Pukulan bertenaga penuh memecahkannya setelah ${toBreak('straight')} jab, ${toBreak('hook')} hook, atau ${toBreak('uppercut')} uppercut.</p>
      <p>Kalau bar habis, guard pecah selama ${dec(G.breakMs / 1000)} detik dan tangan di depan wajah tidak menahan apa-apa. Pakai slip atau duck sampai bar kembali ke ${G.recoverTo}.</p>
      <p>Bar naik ${G.regenPerSec} per detik setelah ${dec(G.regenDelayMs / 1000)} detik tanpa menahan pukulan.</p>
    </section>`;
}
