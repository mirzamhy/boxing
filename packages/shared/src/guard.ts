import type { BodyView } from './body';
import type { PunchKind } from './punch';
import { RULES } from './rules';

const G = RULES.guard;

// Daya tahan guard (mekanik bagian 3.3). Dipakai latihan di browser dan Match di server.
export interface GuardState {
  value: number;
  lastBlockAt: number;
  brokenUntil: number | null; // null = guard masih berfungsi
}

export function freshGuard(): GuardState {
  return { value: G.max, lastBlockAt: -Infinity, brokenUntil: null };
}

// View yang dipakai untuk menilai pukulan: tangan terangkat tidak menahan apa-apa selama guard pecah.
export function guardedView(v: BodyView | null, g: GuardState): BodyView | null {
  return v && v.guard && g.brokenUntil !== null ? { ...v, guard: false } : v;
}

export function guardCost(kind: PunchKind, power: number): number {
  return G.cost[kind] * power;
}

// Mencatat satu pukulan yang tertahan. Mengembalikan true kalau pukulan ini memecahkan guard.
export function blockPunch(g: GuardState, kind: PunchKind, power: number, t: number): boolean {
  g.value = Math.max(0, g.value - guardCost(kind, power));
  g.lastBlockAt = t;
  if (g.value > 0) return false;
  g.brokenUntil = t + G.breakMs;
  return true;
}

// dt = lama sejak tick sebelumnya. Mengembalikan true kalau guard baru saja pulih dari pecah.
export function tickGuard(g: GuardState, now: number, dt: number): boolean {
  if (g.brokenUntil !== null) {
    if (now < g.brokenUntil) return false;
    g.value = G.recoverTo;
    g.lastBlockAt = g.brokenUntil - G.regenDelayMs;
    g.brokenUntil = null;
    return true;
  }
  const effective = Math.min(dt, now - g.lastBlockAt - G.regenDelayMs);
  if (effective > 0) g.value = Math.min(G.max, g.value + (G.regenPerSec * effective) / 1000);
  return false;
}

// Berapa pukulan sejenis (power penuh) lagi sampai guard pecah.
export function blocksLeft(g: GuardState, kind: PunchKind): number {
  return g.brokenUntil !== null ? 0 : Math.ceil(g.value / G.cost[kind] - 1e-9);
}
