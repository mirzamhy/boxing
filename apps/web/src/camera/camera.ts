export async function openCamera(video: HTMLVideoElement): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
    audio: false,
  });
  try {
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();
  } catch (e) {
    stopCamera(stream);
    video.srcObject = null;
    throw e;
  }
  return stream;
}

export function stopCamera(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}

export function cameraErrorMessage(e: unknown): string {
  const name = typeof e === 'object' && e !== null && 'name' in e ? String(e.name) : '';
  const message = e instanceof Error ? e.message : '';
  if (message === 'TRACKER_FAILED') return 'Pendeteksi gerak gagal dimuat. Periksa koneksi internet lalu muat ulang.';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Izin kamera ditolak. Buka pengaturan situs lalu izinkan kamera.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Kamera tidak ditemukan.';
  if (name === 'NotReadableError') return 'Kamera sedang dipakai aplikasi lain.';
  return 'Kamera gagal dibuka. Muat ulang halaman lalu coba lagi.';
}
