import { describe, expect, it } from 'vitest';
import { computeDamage, resolvePunch } from '../src/resolve';

const view = (x: number, y = 0, guard = false) => ({ head: { x, y }, guard });
const rightStraight = { aimX: 0.5, aimY: 0.1 };

describe('resolvePunch ke kepala', () => {
  it('lawan diam di tengah: kena', () => {
    expect(resolvePunch(rightStraight, view(0))).toEqual({ result: 'hit', zone: 'head' });
  });
  it('lawan slip ke kanan dirinya 0,7: meleset', () => {
    expect(resolvePunch(rightStraight, view(0.7)).result).toBe('miss');
  });
  it('lawan slip ke kiri dirinya 0,7: kena (masuk jalur)', () => {
    expect(resolvePunch(rightStraight, view(-0.7)).result).toBe('hit');
  });
  it('lawan duck: meleset', () => {
    expect(resolvePunch(rightStraight, view(0, -0.8)).result).toBe('miss');
  });
  it('lawan guard: diblok', () => {
    expect(resolvePunch(rightStraight, view(0, 0, true))).toEqual({ result: 'blocked', zone: 'head' });
  });
  it('lawan tidak terbaca: dianggap di tengah tanpa guard', () => {
    expect(resolvePunch(rightStraight, null)).toEqual({ result: 'hit', zone: 'head' });
  });
});

describe('resolvePunch ke badan', () => {
  const bodyShot = { aimX: 0.5, aimY: -0.6 };
  it('slip dan duck tidak menyelamatkan badan', () => {
    expect(resolvePunch(bodyShot, view(0.9, -0.8))).toEqual({ result: 'hit', zone: 'body' });
  });
  it('bidikan terlalu lebar meleset', () => {
    expect(resolvePunch({ aimX: 1.5, aimY: -0.6 }, view(0)).result).toBe('miss');
  });
  it('guard memblok badan', () => {
    expect(resolvePunch(bodyShot, view(0, 0, true)).result).toBe('blocked');
  });
});

describe('computeDamage', () => {
  const base = { power: 1, zone: 'head' as const, blocked: false, counter: false, weak: false };
  it('hook power 0,8 ke kepala yang guard = 1,4', () => {
    expect(computeDamage({ ...base, kind: 'hook', power: 0.8, blocked: true })).toBe(1.4);
  });
  it('uppercut counter tanpa guard = 14,3', () => {
    expect(computeDamage({ ...base, kind: 'uppercut', counter: true })).toBe(14.3);
  });
  it('hook ke badan = 6,3', () => {
    expect(computeDamage({ ...base, kind: 'hook', zone: 'body' })).toBe(6.3);
  });
  it('lurus lemah = 2,8', () => {
    expect(computeDamage({ ...base, kind: 'straight', weak: true })).toBe(2.8);
  });
  it('lurus counter = 9,1', () => {
    expect(computeDamage({ ...base, kind: 'straight', counter: true })).toBe(9.1);
  });
  it('pembulatan setengah naik: lurus power 0,5 ke badan = 2,5', () => {
    expect(computeDamage({ ...base, kind: 'straight', power: 0.5, zone: 'body' })).toBe(2.5);
  });
  it('pembulatan setengah naik: hook power 0,95 = 8,6', () => {
    expect(computeDamage({ ...base, kind: 'hook', power: 0.95 })).toBe(8.6);
  });
});
