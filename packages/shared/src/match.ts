import type { BodyView } from './body';
import type { PunchEvent, PunchKind } from './punch';
import { computeDamage, resolvePunch, type Zone } from './resolve';
import { RULES } from './rules';

export type PlayerId = 'a' | 'b';
export const other = (p: PlayerId): PlayerId => (p === 'a' ? 'b' : 'a');

export interface Down { since: number; guardSince: number | null }

export interface PlayerState {
  hp: number;
  stamina: number;
  knockdowns: number;
  score: number;
  down: Down | null;
  lastPunchAt: number;
  lastMissAt: number;
  recentPunches: number[];
  stats: { thrown: number; landed: number; blocked: number };
}

export type Phase = 'round' | 'rest' | 'over';
export type Winner = PlayerId | 'draw';
export type Views = Record<PlayerId, BodyView | null>;

export type MatchEvent =
  | { type: 'hit'; attacker: PlayerId; zone: Zone; kind: PunchKind; damage: number; counter: boolean; weak: boolean; t: number }
  | { type: 'blocked'; attacker: PlayerId; zone: Zone; kind: PunchKind; damage: number; t: number }
  | { type: 'miss'; attacker: PlayerId; kind: PunchKind; t: number }
  | { type: 'knockdown'; player: PlayerId; count: number; t: number }
  | { type: 'getup'; player: PlayerId; t: number }
  | { type: 'roundEnd'; round: number; t: number }
  | { type: 'roundStart'; round: number; t: number }
  | { type: 'matchEnd'; winner: Winner; method: 'ko' | 'tko' | 'points'; t: number };

interface Pending { attacker: PlayerId; punch: PunchEvent; weak: boolean; resolveAt: number }

const M = RULES.match;
const S = RULES.stamina;

function freshPlayer(): PlayerState {
  return {
    hp: M.hp,
    stamina: S.max,
    knockdowns: 0,
    score: 0,
    down: null,
    lastPunchAt: -Infinity,
    lastMissAt: -Infinity,
    recentPunches: [],
    stats: { thrown: 0, landed: 0, blocked: 0 },
  };
}

export class Match {
  phase: Phase = 'round';
  round = 1;
  phaseEndsAt: number;
  players: Record<PlayerId, PlayerState> = { a: freshPlayer(), b: freshPlayer() };
  winner: Winner | null = null;
  private pending: Pending[] = [];
  private lastTick: number;

  constructor(now: number) {
    this.phaseEndsAt = now + M.roundMs;
    this.lastTick = now;
  }

  punch(attacker: PlayerId, p: PunchEvent, now: number): boolean {
    if (this.phase !== 'round') return false;
    const me = this.players[attacker];
    if (me.down || this.players[other(attacker)].down) return false;

    me.recentPunches = me.recentPunches.filter((t) => now - t < 1000);
    if (me.recentPunches.length >= RULES.rate.maxPunchesPerSec) return false;
    me.recentPunches.push(now);

    const cost = S.cost[p.kind];
    const weak = me.stamina < cost;
    me.stamina = Math.max(0, me.stamina - cost);
    me.lastPunchAt = now;
    me.stats.thrown++;
    this.pending.push({ attacker, punch: p, weak, resolveAt: now + RULES.hit.travelMs });
    return true;
  }

  tick(now: number, views: Views): MatchEvent[] {
    if (this.phase === 'over') return [];
    const events: MatchEvent[] = [];
    const dt = now - this.lastTick;
    this.lastTick = now;

    this.regen(now, dt);

    if (this.phase === 'round') {
      const due = this.pending.filter((p) => p.resolveAt <= now).sort((x, y) => x.resolveAt - y.resolveAt);
      this.pending = this.pending.filter((p) => p.resolveAt > now);
      for (const d of due) {
        this.resolve(d, views, events);
        if (this.winner) return events;
      }
    }

    return events;
  }

  private regen(now: number, dt: number): void {
    for (const p of Object.values(this.players)) {
      const effective = Math.min(dt, now - p.lastPunchAt - S.regenDelayMs);
      if (effective > 0) p.stamina = Math.min(S.max, p.stamina + (S.regenPerSec * effective) / 1000);
    }
  }

  private resolve(d: Pending, views: Views, events: MatchEvent[]): void {
    const defId = other(d.attacker);
    const A = this.players[d.attacker];
    const D = this.players[defId];
    const t = d.resolveAt;
    if (A.down || D.down) return;

    const out = resolvePunch(d.punch, views[defId]);
    if (out.result === 'miss') {
      A.lastMissAt = t;
      events.push({ type: 'miss', attacker: d.attacker, kind: d.punch.kind, t });
      return;
    }

    const blocked = out.result === 'blocked';
    const counter = t - D.lastMissAt <= RULES.damage.counterWindowMs;
    const damage = computeDamage({
      kind: d.punch.kind, power: d.punch.power, zone: out.zone, blocked, counter, weak: d.weak,
    });
    D.hp = Math.max(0, D.hp - damage);
    A.score += damage;

    if (blocked) {
      D.stamina = Math.max(0, D.stamina - S.blockCost);
      A.stats.blocked++;
      events.push({ type: 'blocked', attacker: d.attacker, zone: out.zone, kind: d.punch.kind, damage, t });
    } else {
      A.stats.landed++;
      events.push({ type: 'hit', attacker: d.attacker, zone: out.zone, kind: d.punch.kind, damage, counter, weak: d.weak, t });
    }
  }
}
