import type { PunchKind } from './punch';
import type { Side } from './pose';
import { RULES } from './rules';
import { botShoulder, pathHits, punchPath, zoneOf, type PunchPath, type V3 } from './ring';

// Lawan bot untuk mencoba layar tanding sendirian. Setiap pukulan diawali tell 350 ms
// (kepalan ditarik, siku membuka, atau badan merendah), lalu sarung berjalan 150 ms.
const B = RULES.bot;
const G = RULES.ring;

export type BotPhase = 'idle' | 'tell' | 'throw' | 'hold' | 'back';

export type BotEvent =
  | { type: 'tell'; kind: PunchKind; hand: Side }
  | { type: 'throw'; kind: PunchKind; hand: Side; path: PunchPath }
  | { type: 'land'; kind: PunchKind; hand: Side; hit: boolean; path: PunchPath };

export interface BotView {
  phase: BotPhase;
  kind: PunchKind | null;
  hand: Side | null;
  z: number; // posisi bot di ring
  phaseT: number; // 0..1 di fase sekarang
}

export interface Bot {
  // playerHead: posisi kepala pemain di ring sekarang. botHeadY: tinggi kepala bot.
  update(t: number, playerHead: V3, botHeadY: number): BotEvent[];
  view(): BotView;
  // Pemain memukul bot. Mengembalikan apakah ditahan guard dan apakah memotong pukulan bot.
  receive(): { blocked: boolean; counter: boolean };
}

const PHASE_MS: Record<Exclude<BotPhase, 'idle'>, number> = {
  tell: B.tellMs,
  throw: B.travelMs,
  hold: B.holdMs,
  back: B.backMs,
};

export function createBot(rng: () => number = Math.random, startT = 0): Bot {
  let phase: BotPhase = 'idle';
  let since = startT;
  let idleFor = B.idleMinMs + rng() * (B.idleMaxMs - B.idleMinMs);
  let kind: PunchKind | null = null;
  let hand: Side | null = null;
  let path: PunchPath | null = null;
  let z = 0;
  let lastT = startT;
  let now = startT;

  function choose(gap: number): PunchKind {
    if (zoneOf(gap) !== 'dekat') return 'straight';
    const r = rng();
    return r < 0.4 ? 'straight' : r < 0.75 ? 'hook' : 'uppercut';
  }

  return {
    update(t, playerHead, botHeadY) {
      now = t;
      const out: BotEvent[] = [];
      const dt = Math.min(0.1, Math.max(0, (t - lastT) / 1000));
      lastT = t;
      const gap = playerHead.z - z;
      if (phase === 'idle') {
        // Bot menjaga jarak kesukaannya: maju kalau pemain kabur, mundur kalau terlalu dekat.
        if (gap > B.prefGapM + 0.05) z += Math.min(gap - B.prefGapM, B.stepMPerS * dt);
        else if (gap < G.minGapM + 0.1) z -= B.stepMPerS * dt;
        if (t - since >= idleFor && gap <= G.jabMaxM) {
          kind = choose(gap);
          hand = rng() < 0.5 ? 'left' : 'right';
          phase = 'tell';
          since = t;
          out.push({ type: 'tell', kind, hand });
        }
        return out;
      }
      const ms = PHASE_MS[phase];
      if (t - since < ms) return out;
      since += ms;
      if (phase === 'tell') {
        const head = { x: 0, y: botHeadY, z };
        path = punchPath(kind!, hand!, botShoulder(head, hand!), playerHead);
        phase = 'throw';
        out.push({ type: 'throw', kind: kind!, hand: hand!, path });
      } else if (phase === 'throw') {
        phase = 'hold';
        out.push({ type: 'land', kind: kind!, hand: hand!, hit: pathHits(path!, playerHead), path: path! });
      } else if (phase === 'hold') {
        phase = 'back';
      } else {
        phase = 'idle';
        idleFor = B.idleMinMs + rng() * (B.idleMaxMs - B.idleMinMs);
        kind = null;
        hand = null;
      }
      return out;
    },
    view() {
      const ms = phase === 'idle' ? idleFor : PHASE_MS[phase];
      return { phase, kind, hand, z, phaseT: Math.min(1, (now - since) / ms) };
    },
    receive() {
      const counter = phase === 'tell' || phase === 'throw';
      if (counter) {
        // Pukulan bot terpotong.
        phase = 'idle';
        since = now;
        idleFor = B.idleMaxMs;
        kind = null;
        hand = null;
        return { blocked: false, counter: true };
      }
      return { blocked: phase === 'idle' && rng() < B.blockChance, counter: false };
    },
  };
}
