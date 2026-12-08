# apps/web

Klien browser (Vite + TypeScript, tanpa framework UI).

Tugasnya:
- membuka kamera dan menjalankan MediaPipe Pose Landmarker di perangkat pemain;
- mengirim frame pose ke server sekitar 20 kali per detik;
- menyambung video ke lawan lewat WebRTC (peer-to-peer);
- menampilkan halaman, HUD, efek pukulan, dan suara;
- mode latihan offline memakai aturan dari `packages/shared`.

Detail: [docs/arsitektur.md](../../docs/arsitektur.md) dan [docs/gaya-web.md](../../docs/gaya-web.md).
