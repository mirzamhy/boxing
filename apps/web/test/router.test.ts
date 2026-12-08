import { describe, expect, it } from 'vitest';
import { matchRoute } from '../src/router';

describe('matchRoute', () => {
  it('rute utama', () => {
    expect(matchRoute('/')).toEqual({ name: 'home' });
    expect(matchRoute('/latihan')).toEqual({ name: 'practice' });
    expect(matchRoute('/latihan/')).toEqual({ name: 'practice' });
    expect(matchRoute('/main')).toEqual({ name: 'lobby' });
  });

  it('room dengan kode 6 karakter, dijadikan huruf kapital', () => {
    expect(matchRoute('/r/ab12cd')).toEqual({ name: 'room', code: 'AB12CD' });
  });

  it('kode room yang salah dan rute lain jadi notFound', () => {
    expect(matchRoute('/r/abc')).toEqual({ name: 'notFound' });
    expect(matchRoute('/r/abcdefg')).toEqual({ name: 'notFound' });
    expect(matchRoute('/r/ab-12c')).toEqual({ name: 'notFound' });
    expect(matchRoute('/apa')).toEqual({ name: 'notFound' });
  });
});
