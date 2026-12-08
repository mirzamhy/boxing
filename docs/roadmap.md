# Roadmap

Setiap fase menghasilkan sesuatu yang bisa dicoba sendiri. Setiap fase di-commit per bagian dan di-push setelah tesnya lulus. Rencana langkah-demi-langkah ditulis di `docs/plans/` sebelum fase dikerjakan.

| Fase | Nama | Hasil yang bisa dicoba | Rencana |
| --- | --- | --- | --- |
| F0 | Fondasi monorepo | `npm test` dan `npm run typecheck` jalan di root | [plans/2026-12-08-f0-f1-mesin-mekanik.md](plans/2026-12-08-f0-f1-mesin-mekanik.md) |
| F1 | Mesin mekanik | Semua aturan di `docs/mekanik.md` teruji di `packages/shared` | [plans/2026-12-08-f0-f1-mesin-mekanik.md](plans/2026-12-08-f0-f1-mesin-mekanik.md) |
| F2 | Kamera, pose, latihan | Buka `/latihan`, kalibrasi, pukul target, panel debug | ditulis setelah F1 |
| F3 | Room dan video | Dua browser masuk room lewat kode/link dan saling melihat video | ditulis setelah F2 |
| F4 | Pertandingan online | Wasit server: HP, stamina, ronde, KO, HUD dan efek di kedua layar | ditulis setelah F3 |
| F5 | Lawan acak dan keamanan | Antrean, video kabur, tampilkan video, lapor, blokir, 18+ | ditulis setelah F4 |
| F6 | Polesan | Suara, layar hasil dan statistik, tanding ulang, aksesibilitas, mode HP | ditulis setelah F5 |
| F7 | Deploy | Situs HTTPS di VPS dengan TURN, bisa dimainkan dari dua jaringan berbeda | ditulis setelah hosting dipilih |

## Syarat selesai per fase

### F0 Fondasi
- `npm install` di root memasang tiga workspace.
- `npm test` menjalankan Vitest di `packages/shared` dan lulus.
- `npm run typecheck` lulus tanpa error.

### F1 Mesin mekanik
- `calibrate`, `headOffset`, `isGuard`, `createPunchDetector`, `resolvePunch`, `computeDamage`, `Match` tersedia dari `@jotos/shared`.
- Setiap contoh angka di `docs/mekanik.md` punya tes yang membuktikannya.

### F2 Kamera, pose, latihan
- PoseLandmarker jalan minimal 24 fps di laptop pengembang.
- Kalibrasi memakai panduan siluet dan menolak posisi yang tidak lengkap.
- Panel `?debug=1` menampilkan `ext`, sudut siku, guard, headOffset secara langsung.
- Sesi latihan 60 detik lengkap dengan target, "Hindari!", dan skor.
- Rekaman pose bisa disimpan dari panel debug ke file JSON untuk fixture tes.

### F3 Room dan video
- Server: `hello`, `createRoom`, `joinRoom`, `roomState`, `signal`, `ping`/`pong`.
- Klien: lobi, halaman room, WebRTC dengan STUN publik.
- Dua tab di satu komputer dan dua perangkat di satu Wi-Fi saling melihat video.

### F4 Pertandingan online
- Server menjalankan detektor dan `Match` per room, mengirim `state` dan `events`.
- HUD, efek kena/blok/meleset, knockdown dan bangun, layar KO.
- Jeda karena keluar frame atau terputus bekerja.
- Tes server: skenario dua klien palsu sampai KO.

### F5 Lawan acak dan keamanan
- Antrean FIFO dengan cek blokir.
- Video lawan kabur dengan kerangka pose sampai kedua pemain menekan "Tampilkan video".
- Lapor dan blokir tersimpan di `server-data/`.

### F6 Polesan
- Semua efek dan suara di `docs/gaya-web.md`.
- Layar hasil dengan statistik dan tanding ulang.
- Mode HP lanskap.
- Uji ketepatan deteksi dengan rekaman 5 orang mencapai target N-03.

### F7 Deploy
- Caddy, systemd, coturn terpasang.
- Pertandingan berhasil antara jaringan rumah dan data seluler.
