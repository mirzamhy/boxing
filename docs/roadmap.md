# Roadmap

Setiap fase menghasilkan sesuatu yang bisa dicoba sendiri. Setiap fase di-commit per bagian dan di-push setelah tesnya lulus. Rencana langkah-demi-langkah ditulis di `docs/plans/` sebelum fase dikerjakan.

| Fase | Nama | Hasil yang bisa dicoba | Rencana |
| --- | --- | --- | --- |
| F0 ✅ | Fondasi monorepo | `npm test` dan `npm run typecheck` jalan di root | [plans/2026-12-08-f0-f1-mesin-mekanik.md](plans/2026-12-08-f0-f1-mesin-mekanik.md) |
| F1 ✅ | Mesin mekanik | Semua aturan di `docs/mekanik.md` teruji di `packages/shared` | [plans/2026-12-08-f0-f1-mesin-mekanik.md](plans/2026-12-08-f0-f1-mesin-mekanik.md) |
| F2 ✅ | Kamera, pose, latihan | Buka `/latihan`, kalibrasi, pukul target, panel debug | [plans/2026-12-08-f2-kamera-pose-latihan.md](plans/2026-12-08-f2-kamera-pose-latihan.md) |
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
Hasil F2:
- Selesai dan teruji: `createPlayerFeed`, kerangka web (router, beranda, gaya), konversi MediaPipe, sumber kamera dan demo, alur kalibrasi, mesin latihan, halaman `/latihan` dengan panel `?debug=1` dan rekaman JSON. 147 tes lulus.
- Diperiksa di browser dengan `/latihan?demo=1&debug=1`: kalibrasi, hitung mundur, sesi 60 detik, "Hindari!", layar hasil, Ulangi, rekaman, halaman sementara.
- Keputusan dari review akhir: `iy` memakai satuan lebar gambar (mekanik bagian 1), dan saat tidak ada orang di kamera dikirim frame kosong (`v` = 0) supaya jeda 5 detik bisa jalan.
- Perlu diuji pengguna dengan kamera asli (mode demo tidak bisa membuktikannya): PoseLandmarker minimal 24 fps (lihat `fps` di panel debug), kalibrasi menolak posisi tidak lengkap, pukulan asli terdeteksi. Di bawah sekitar 24 fps pukulan cepat bisa terlewat.
- Simpan 2–3 rekaman dari panel debug sebagai fixture tes di F3/F4, lalu cek ulang ambang bagian 3, 5, dan 11 dengan data asli.

Tambahan setelah F2 (12 Desember 2026): kerangka berwarna bernomor, panel "Terdeteksi", panduan "Gerakan", bar guard dengan guard pecah (mekanik 3.3, juga berlaku di `Match`), dan serangan "Tahan!" di latihan. Angka guard perlu dicoba dengan kamera asli.

Tes kamera pertama (12 Desember 2026): sekitar 50 fps, kadang turun ke 12. Jab sering terbaca uppercut atau hook dan "Hindari!" 0 dari 5. Detektor disetel ulang dari rekaman itu (mekanik 2.1, 4, 11); perlu diuji lagi langsung.

Belajar dasar (12 Desember 2026): pelajaran delapan langkah untuk pemula dan bilah yang menyebut siapa yang sedang memukul.

Tes kamera kedua (12 Desember 2026): semua langkah Belajar dasar selesai kecuali jab, yang macet sekitar 35 detik. Ditambah aturan jab ke arah lensa (mekanik 4.1) dan model pose `full`. Pada rekaman yang sama, jab terbaca sekitar 20 kali, sebelumnya 1 sampai 4.

Ditunda dari review F2:
- F3: nama panggilan juga disimpan saat mengetik; jumlah frame minimal untuk kalibrasi; logika loop halaman dipindah ke pengendali murni yang bisa dites.
- F4: server memvalidasi nilai sendi dan membatasi `t` terhadap waktu terima; batas laju frame per pemain; penilaian "Hindari!" memakai waktu frame, bukan view terakhir.
- F6: fokus dan scroll saat pindah halaman, pengumuman poin untuk pembaca layar, kanvas tajam di layar HiDPI, warna target diambil dari token CSS.

- PoseLandmarker jalan minimal 24 fps di laptop pengembang.
- Kalibrasi memakai panduan siluet dan menolak posisi yang tidak lengkap.
- Panel `?debug=1` menampilkan `ext`, sudut siku, guard, headOffset secara langsung.
- Sesi latihan 60 detik lengkap dengan target, "Hindari!", dan skor.
- Rekaman pose bisa disimpan dari panel debug ke file JSON untuk fixture tes.

### F3 Room dan video
Catatan: sedang dicoba avatar 3D sebagai pengganti video lawan (`docs/avatar.md`, halaman `/avatar`). Konsep pertandingan berbasis tell ada di `docs/konsep-match.md`. Layar 1 lawan 1, jarak berdiri, dan ruang gerak ada di `docs/konsep-1v1.md`. Kalau hasilnya bagus, F3 menjadi room + avatar dan video kamera hanya pilihan tambahan.

- Server: `hello`, `createRoom`, `joinRoom`, `roomState`, `signal`, `ping`/`pong`.
- Klien: lobi, halaman room, WebRTC dengan STUN publik.
- Dua tab di satu komputer dan dua perangkat di satu Wi-Fi saling melihat video.

### F4 Pertandingan online
Catatan dari review F1: server menghitung kalibrasi sendiri dari frame selama 3 detik kalibrasi (nilai `calib` dari klien hanya dicek dengan `isValidCalibration`), tolak frame yang jam kliennya berjalan jauh lebih cepat dari waktu terima server, dan kirim `state` lewat snapshot eksplisit, bukan objek `players` mentah.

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
