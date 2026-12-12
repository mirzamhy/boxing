# Arsitektur teknis

## 1. Gambaran besar

```
 Browser pemain A                          Server Node                         Browser pemain B
┌────────────────────┐                 ┌──────────────────────┐              ┌────────────────────┐
│ Kamera             │                 │ Room & antrean       │              │ Kamera             │
│  └─ MediaPipe Pose │  pose 20/detik  │ Signaling WebRTC     │ pose 20/det  │  └─ MediaPipe Pose │
│      └─ detektor   │ ──────────────► │ Wasit per match:     │ ◄─────────── │      └─ detektor   │
│         lokal      │                 │  detektor pukulan    │              │         lokal      │
│ HUD, efek, suara   │ ◄────────────── │  Match (HP, ronde)   │ ───────────► │ HUD, efek, suara   │
│                    │  state + events │ Lapor & blokir       │ state+events │                    │
└─────────┬──────────┘                 └──────────────────────┘              └─────────┬──────────┘
          │                         video WebRTC peer-to-peer                          │
          └────────────────────────────────────────────────────────────────────────────┘
                                 (lewat server TURN kalau tidak tembus)
```

- **Video** hanya lewat jalur peer-to-peer (atau relay TURN yang tidak menyimpan apa pun). Server aplikasi tidak pernah menerima video.
- **Pose** dikirim lewat WebSocket ke server. Server menjalankan detektor pukulan yang sama dengan browser, jadi keputusannya resmi dan tidak bergantung pada laporan klien.
- **Detektor lokal** di browser hanya untuk umpan balik instan (teks "JAB" muncul langsung). Hasil kena/meleset selalu dari server.

## 2. Teknologi

| Bagian | Pilihan | Alasan |
| --- | --- | --- |
| Bahasa | TypeScript 5 di semua bagian | Aturan main ditulis sekali, dipakai di server dan browser |
| Monorepo | npm workspaces | Sudah bawaan npm, tanpa alat tambahan |
| Klien | Vite 6, tanpa framework UI | Halaman sedikit, performa kamera lebih penting |
| Pose | `@mediapipe/tasks-vision` PoseLandmarker (model `pose_landmarker_lite`, mode VIDEO, delegate GPU) | Jalan di browser, gratis, memberi koordinat gambar dan dunia |
| Server | Node 24 LTS, `ws` 8 | Ringan, cukup untuk WebSocket dan signaling |
| Tes | Vitest | Satu alat tes untuk semua workspace |
| TURN | coturn di VPS yang sama | Murah, bisa dikendalikan sendiri |
| HTTPS | Caddy sebagai reverse proxy | Sertifikat otomatis. Kamera di browser wajib HTTPS |

## 3. Struktur kode

```
packages/shared/src/
  pose.ts          tipe Joint, JointSample, PoseFrame
  rules.ts         semua angka aturan dari docs/mekanik.md
  calibration.ts   calibrate(frames) -> Calibration
  body.ts          headOffset(), isGuard(), bodyView()
  punch.ts         createPunchDetector(calib)
  resolve.ts       resolvePunch(), computeDamage()
  match.ts         class Match (wasit)
  feed.ts          createPlayerFeed(calib): saring frame -> detektor + bodyView
  protocol.ts      tipe pesan klien <-> server
  wire.ts          encode/decode frame pose ringkas
  index.ts         ekspor semua

apps/server/src/
  main.ts          HTTP + WebSocket, sajikan build web di produksi
  connection.ts    satu koneksi pemain: parsing pesan, ping
  rooms.ts         buat/gabung room, kode 6 huruf
  queue.ts         antrean lawan acak, cek blokir
  referee.ts       hubungkan frame pose -> detektor -> Match, kirim state & events
  moderation.ts    simpan laporan & blokir ke server-data/
  clock.ts         waktu server

apps/web/src/
  main.ts          titik masuk, pilih halaman per rute
  router.ts        matchRoute (murni) + startRouter
  pages/           home.ts, practice.ts, soon.ts (sementara untuk lobi/room); lobby.ts, room.ts di F3
  camera/          landmarks.ts (MediaPipe -> PoseFrame, murni), camera.ts (getUserMedia),
                   pose-tracker.ts (PoseLandmarker, GPU lalu CPU), camera-source.ts,
                   demo-source.ts (gerakan buatan ?demo=1), source.ts (tipe PoseSource)
  game/            calibration-flow.ts, practice-engine.ts, draw.ts, skeleton.ts
                   (kerangka 18 titik), readout.ts (nama sikap dan alasan pukulan), guide.ts, debug-metrics.ts,
                   recorder.ts, debug-panel.ts; hud.ts, effects.ts, sound.ts di F4/F6
  net/             socket.ts, rtc.ts (WebRTC), clock-sync.ts (F3)
  styles/          tokens.css, base.css, screens.css
```

## 4. Alur data satu pukulan

1. Kamera A memberi frame video. `pose-tracker` menjalankan PoseLandmarker dan menghasilkan `PoseFrame` (9 sendi, sudah diubah ke arah standar, lihat mekanik bagian 1).
2. Detektor lokal A mencatat pukulan → HUD A langsung menampilkan "JAB".
3. Setiap 50 ms, frame terbaru dikirim ke server dalam format ringkas (bagian 6).
4. Server menerima frame A, memeriksa kualitasnya (mekanik bagian 10), lalu memasukkannya ke detektor milik A di server.
5. Detektor server mencatat pukulan → `Match.punch('a', ...)`: cek batas kecepatan, potong stamina, pukulan masuk antrean dengan waktu nilai = sekarang + 150 ms.
6. Loop wasit berjalan setiap 50 ms. Saat waktu nilai tiba, `Match.tick()` membaca pose terbaru B (`bodyView`) dan memutuskan kena, diblok, atau meleset, lalu menghitung damage.
7. Server mengirim `events` ke kedua pemain dan `state` (HP, stamina, waktu) 10 kali per detik.
8. HUD kedua pemain menampilkan efek sesuai event.

Jeda total contoh: deteksi lokal 33 ms + kirim ke server 40 ms + waktu tempuh 150 ms + kirim balik 40 ms ≈ 263 ms, sesuai target N-02 (di bawah 300 ms).

## 5. Waktu dan sinkronisasi

- Semua keputusan memakai **waktu server**.
- Klien mengukur selisih jam dengan pesan `ping`/`pong` setiap 2 detik dan memakai median dari 5 pengukuran terakhir. Selisih ini dipakai untuk menampilkan sisa waktu ronde dengan tepat.
- Waktu di dalam `PoseFrame` (`t`) adalah waktu klien. Server hanya memakainya untuk mengecek urutan frame dan menghitung kecepatan pukulan. Untuk antrean pukulan, server memakai waktu frame itu diterima.

## 6. Protokol pesan

Semua pesan JSON lewat satu WebSocket di `/ws`. Setiap pesan punya field `type`.

### Frame pose ringkas

```json
{ "type": "pose", "t": 18234.5, "j": [0.512, 0.301, 0.01, 0.62, 0.05, 0.99, ...] }
```

`j` berisi 54 angka: 9 sendi × (`ix`, `iy`, `wx`, `wy`, `wz`, `v`), urutan sendi sesuai `JOINTS` di `pose.ts`, dibulatkan 3 angka di belakang koma. Ukurannya sekitar 330 byte, 20 kali per detik ≈ 6,6 KB/detik per pemain.

### Klien → server

| `type` | Field | Arti |
| --- | --- | --- |
| `hello` | `deviceId`, `name`, `version` | Pesan pertama setelah tersambung. `deviceId` adalah UUID acak yang disimpan di `localStorage` |
| `createRoom` | | Minta room baru |
| `joinRoom` | `code` | Gabung room |
| `queueJoin` / `queueLeave` | | Masuk/keluar antrean acak |
| `calib` | `calib` | Hasil kalibrasi |
| `ready` | | Siap bertanding |
| `pose` | `t`, `j` | Frame pose |
| `signal` | `data` | Offer/answer/ICE WebRTC, diteruskan apa adanya ke lawan |
| `reveal` | | Setuju menampilkan video (mode acak) |
| `report` | `reason` | Laporkan lawan |
| `block` | | Blokir lawan |
| `rematch` | | Minta tanding ulang |
| `ping` | `t` | Ukur jeda dan selisih jam |

### Server → klien

| `type` | Field | Arti |
| --- | --- | --- |
| `welcome` | `serverTime` | Balasan `hello` |
| `roomState` | `code`, `you` (`a`/`b`), `players[]` (`name`, `calibrated`, `ready`), `random` | Keadaan ruang tunggu |
| `matched` | `code` | Antrean acak berhasil, lanjut seperti room biasa |
| `signal` | `data` | Dari lawan |
| `start` | `startsAt` | Pertandingan mulai pada waktu server ini (hitung mundur 3 detik) |
| `state` | `phase`, `round`, `phaseEndsAt`, `players` (`hp`, `stamina`, `guard`, `down`, `knockdowns`) | 10 kali per detik |
| `events` | `events[]` | Hasil `Match`: hit, blocked, guardBreak, miss, knockdown, getup, roundEnd, roundStart, matchEnd |
| `opponentPose` | `t`, `j` | Pose lawan 10 kali per detik, untuk kerangka di atas video kabur |
| `reveal` | `both` | `true` kalau kedua pemain setuju |
| `paused` | `reason`, `until` | Pemain keluar frame atau terputus |
| `opponentLeft` | | Lawan keluar |
| `pong` | `t`, `serverTime` | Balasan `ping` |
| `error` | `code`, `message` | Misalnya `ROOM_NOT_FOUND`, `ROOM_FULL`, `BAD_MESSAGE` |

Pesan yang tidak sesuai bentuknya dibalas `error` `BAD_MESSAGE` dan diabaikan. Lebih dari 20 pesan rusak dalam satu menit → koneksi ditutup.

## 7. Room dan antrean

- Kode room: 6 karakter dari `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (tanpa huruf/angka yang mirip seperti O/0, I/1).
- Room kosong dihapus setelah 10 menit.
- Antrean acak: urutan masuk (FIFO). Dua pemain dipasangkan kalau tidak ada yang memblokir yang lain (berdasarkan `deviceId`).
- Laporan ditulis ke `server-data/reports.jsonl` (satu baris JSON: waktu, kode room, `deviceId` pelapor dan terlapor, alasan). Tidak ada video atau gambar yang disimpan.
- Daftar blokir di `server-data/blocks.json`.

## 8. Keamanan dan privasi

- Video tidak lewat server aplikasi.
- Batas ukuran pesan WebSocket 4 KB.
- Batas 30 pesan pose per detik per koneksi. Lebih dari itu dibuang.
- Nama panggilan dibersihkan: hanya huruf, angka, spasi, `_`, `-`, 2 sampai 16 karakter.
- Semua teks dari pengguna ditampilkan dengan `textContent`, tidak pernah `innerHTML`.
- `deviceId` tidak terkait identitas asli dan bisa direset dari menu.

## 9. Penanganan gangguan

| Gangguan | Perilaku |
| --- | --- |
| Kamera ditolak | Halaman menjelaskan cara mengizinkan kamera per browser, tombol "Coba lagi" |
| WebGL/GPU tidak ada | MediaPipe pindah ke delegate CPU. Kalau di bawah 15 fps, tampil peringatan |
| WebSocket terputus | Klien mencoba sambung ulang 5 kali (jeda 0,5, 1, 2, 4, 8 detik). Pertandingan dijeda sampai 30 detik. Lewat dari itu, kalah |
| Video WebRTC gagal | Pertandingan tetap jalan dengan kerangka pose lawan. Tampil keterangan "Video tidak tersambung" |
| Pemain keluar frame 5 detik | Pertandingan dijeda (mekanik bagian 10) |

## 10. Pengujian

| Lapisan | Cara |
| --- | --- |
| Aturan (`packages/shared`) | Vitest dengan frame buatan dan rekaman pose sungguhan (`packages/shared/test/fixtures/*.json`) |
| Server | Vitest: dua klien WebSocket palsu memainkan skenario room, antrean, pukulan, KO |
| Klien | Halaman `/latihan` dengan panel debug (`?debug=1`): kerangka, nilai `ext`, sudut siku, guard, headOffset |
| Ketepatan deteksi | Skrip yang memutar rekaman pose dari 5 orang dan menghitung pukulan terdeteksi vs label manual (target N-03) |
| Ujung ke ujung | Dua browser di dua perangkat lewat jaringan berbeda, daftar cek manual di `docs/plans/` fase F4 |

## 11. Deploy

Satu VPS Linux:
- Caddy (HTTPS, reverse proxy ke Node di port 8080),
- layanan systemd `jotos` menjalankan `node apps/server/dist/main.js`,
- coturn di port 3478 (UDP/TCP) dan 5349 (TLS), kredensial sementara dibuat server per pertandingan.

Variabel lingkungan ada di `.env.example`: `PORT`, `PUBLIC_URL`, `TURN_URL`, `TURN_SECRET`, `DATA_DIR`.
