import { describe, expect, it } from 'vitest';
import { cameraErrorMessage } from '../src/camera/camera';

describe('cameraErrorMessage', () => {
  it('memberi pesan sesuai jenis galat', () => {
    expect(cameraErrorMessage({ name: 'NotAllowedError' })).toBe('Izin kamera ditolak. Buka pengaturan situs lalu izinkan kamera.');
    expect(cameraErrorMessage({ name: 'SecurityError' })).toBe('Izin kamera ditolak. Buka pengaturan situs lalu izinkan kamera.');
    expect(cameraErrorMessage({ name: 'NotFoundError' })).toBe('Kamera tidak ditemukan.');
    expect(cameraErrorMessage({ name: 'OverconstrainedError' })).toBe('Kamera tidak ditemukan.');
    expect(cameraErrorMessage({ name: 'NotReadableError' })).toBe('Kamera sedang dipakai aplikasi lain.');
    expect(cameraErrorMessage(new Error('TRACKER_FAILED'))).toBe('Pendeteksi gerak gagal dimuat. Periksa koneksi internet lalu muat ulang.');
    expect(cameraErrorMessage('aneh')).toBe('Kamera gagal dibuka. Muat ulang halaman lalu coba lagi.');
  });
});
