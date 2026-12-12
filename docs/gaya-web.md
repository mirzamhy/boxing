# Gaya web dan tampilan

## 1. Arah visual

Suasana sasana tinju malam hari dan poster pertandingan lama: latar gelap pekat, cahaya lampu ring yang keras, huruf tebal sempit seperti poster, dua warna sudut ring (merah dan biru). Layar pertandingan didominasi video, jadi semua hiasan harus tipis dan tidak menutupi wajah atau tangan pemain.

Prinsip:
1. **Video nomor satu.** Tidak ada elemen HUD di sepertiga tengah layar video lawan, tempat kepala dan tangan biasanya berada.
2. **Terbaca dari jauh.** Pemain berdiri 1,5 sampai 2,5 m dari layar. Angka penting minimal 32 px, teks minimal 20 px di layar pertandingan.
3. **Umpan balik instan.** Setiap pukulan yang terdeteksi langsung memberi tanda di layar sendiri dalam satu frame, sebelum keputusan server datang.
4. **Warna bukan satu-satunya penanda.** Merah/biru selalu disertai nama dan posisi (kiri/kanan).

## 2. Warna

| Token | Nilai | Dipakai untuk |
| --- | --- | --- |
| `--bg` | `#0E0F12` | Latar utama |
| `--surface` | `#181A1F` | Kartu, panel |
| `--line` | `#2A2D34` | Garis pemisah |
| `--canvas` | `#EDE6D6` | Teks utama (warna kanvas ring) |
| `--muted` | `#9A958A` | Teks sekunder |
| `--red` | `#D7263D` | Sudut merah (pemain sendiri) |
| `--blue` | `#2F6FDB` | Sudut biru (lawan) |
| `--gold` | `#F2B705` | KO, kemenangan, rekor |
| `--hit` | `#FFFFFF` | Kilatan saat kena |
| `--ok` | `#3BB273` | Kalibrasi berhasil, koneksi baik |
| `--warn` | `#F28C28` | Koneksi lambat, stamina rendah |

Kontras teks `--canvas` di atas `--bg` sekitar 15:1, `--muted` di atas `--bg` sekitar 6,5:1. Keduanya lolos WCAG AA.

## 3. Huruf

- Judul dan angka besar: **Anton** (Google Fonts), huruf kapital, jarak huruf 0,02em.
- Teks biasa dan tombol: **Inter**, 400 dan 600.
- Angka HP, waktu, skor: Inter dengan `font-variant-numeric: tabular-nums` supaya tidak bergoyang saat berubah.

Skala: 14 / 16 / 20 / 28 / 40 / 64 / 120 px. Angka 120 px hanya untuk hitung mundur dan "KO".

## 4. Halaman

| Rute | Halaman | Isi utama |
| --- | --- | --- |
| `/` | Beranda | Judul JOTOS, satu kalimat penjelasan, tombol "Main dengan teman", "Cari lawan", "Belajar dasar", "Latihan 60 detik". Kolom nama panggilan |
| `/latihan` | Latihan | Kalibrasi lalu sesi 60 detik. Pemain baru diarahkan ke pelajaran dasar dulu |
| `/latihan?dasar` | Belajar dasar | Kalibrasi lalu delapan langkah: guard, jab, hook, uppercut, slip kiri, slip kanan, duck, tahan pukulan |
| `/main` | Lobi | Buat room, gabung dengan kode, atau masuk antrean acak |
| `/r/:kode` | Room | Ruang tunggu, kalibrasi, pertandingan, hasil, dalam satu halaman dengan beberapa tahap |

Tahap di dalam room: **Izin kamera → Keselamatan (pertama kali saja) → Kalibrasi → Menunggu lawan → Siap → Bertanding → Istirahat → Hasil**.

Router dibuat sendiri (sekitar 40 baris memakai `history.pushState`), tanpa framework.

## 5. Tata letak layar pertandingan

### Desktop / laptop (lebar ≥ 900 px)

```
┌──────────────────────────────────────────────────────────────┐
│ MIRZA ███████████░░  R2  1:12  ░░███████████ BUDI           │  HUD atas
│ stamina ▆▆▆▆▆░░               ░░▆▆▆▆▆▆ stamina               │
│                                                              │
│                                                              │
│                VIDEO LAWAN (memenuhi layar)                  │
│                                                              │
│                                                              │
│ ┌──────────┐                                       [Lapor]   │
│ │ VIDEO    │       teks pukulan muncul di sini      [Keluar]  │
│ │ SENDIRI  │                                                 │
│ └──────────┘                                    ● 48 ms      │
└──────────────────────────────────────────────────────────────┘
```

- Video lawan memenuhi layar, `object-fit: cover`.
- Video sendiri di pojok kiri bawah, lebar 22% layar, dicerminkan, dengan kerangka pose tergambar tipis di atasnya.
- HP kamu di kiri (merah), HP lawan di kanan (biru), bar mengecil ke arah tengah.
- Indikator koneksi di kanan bawah: titik hijau di bawah 100 ms, oranye 100 sampai 200 ms, merah di atas 200 ms.

### HP (lebar < 900 px)

Mode lanskap wajib. Kalau HP dipegang tegak, tampil pesan "Putar HP ke posisi mendatar dan sandarkan di tempat yang stabil". Tata letak sama, video sendiri mengecil ke 28% tinggi layar.

## 6. Efek dan animasi

| Kejadian | Efek | Durasi |
| --- | --- | --- |
| Pukulan sendiri terdeteksi (lokal) | Teks jenis pukulan ("JAB", "HOOK", "UPPERCUT") muncul di bawah tengah, memudar | 400 ms |
| Pukulanmu kena | Kilatan putih 30% di atas video lawan, angka damage melayang dari titik bidik, layar bergetar 4 px | 120 ms kilatan, 600 ms angka |
| Pukulanmu diblok | Ikon perisai kecil di titik bidik, angka damage abu-abu | 500 ms |
| Pukulanmu meleset | Teks "MELESET" abu-abu kecil | 400 ms |
| Kamu terkena | Tepi layar memerah (vignette), bar HP berkedip | 300 ms |
| Counter | Teks "COUNTER!" emas | 600 ms |
| Knockdown | Layar meredup, hitungan 1 sampai 10 angka besar, petunjuk "Angkat guard untuk bangun" dan bar progres 1,5 detik | Sampai bangun atau KO |
| KO / TKO | Teks "KO" emas 120 px, video membeku 1 detik | 2 detik lalu layar hasil |

Semua animasi memakai `transform` dan `opacity` saja. Kalau `prefers-reduced-motion` aktif, getaran layar dimatikan dan kilatan diganti garis tepi tipis.

### Tampilan deteksi (latihan)

- **Kerangka** di atas video: lengan biru muda, leher merah, sisi kanan oranye, sisi kiri kuning, dan 18 sendi bernomor. Titik pergelangan jadi hijau dan membesar kalau tangan itu di posisi guard. Lengan yang baru memukul menebal 350 ms dengan warna jenis pukulannya. Tombol tampilan berganti antara "Kamera + rangka" dan "Rangka saja"; kerangka selalu tampil. Tiap tangan punya lingkaran dan tulisan KIRI/KANAN.
- **Bar guard** di kiri atas: angka, bar, dan berapa pukulan lagi sampai pecah. Oranye di bawah atau sama dengan 30, "PECAH" dengan hitungan pulih saat guard pecah.
- **Sikap** di kanan atas: GUARD, SLIP KIRI/KANAN, DUCK, TANGAN KIRI/KANAN TURUN, TERBUKA, GUARD PECAH.
- **Bilah giliran** di atas video: krem = giliranmu memukul, merah = musuh memukul, abu-abu = siap. Isinya satu kalimat tentang yang harus dilakukan.
- **Arena**: garis krem di kiri dan kanan, bagian luarnya digelapkan. Sisi yang dilewati jadi merah dan bilah giliran menyebut arah kembali.
- **Daerah aman**: saat harus menghindar, tempat yang boleh dituju kepala (titik 0) diwarnai hijau.
- **Warna lingkaran**: putih (jab), kuning (hook), biru (uppercut) dengan tulisan "Pukul!" = pukulanmu. Merah di wajah dengan tulisan "MUSUH" = pukulan musuh.
- **Panel "Pukulanmu"**: tiga pukulan terakhir dengan alasannya, lalu ukuran kedua lengan.
- **Panduan "Gerakan"**: dibuka lewat tombol saat kalibrasi atau setelah selesai. Angkanya diambil dari `RULES`.
- **Belajar dasar**: satu gerakan per langkah tanpa batas waktu, dengan contoh bergerak di panel kanan. Pukulan yang salah dijelaskan ("Itu terbaca uppercut. ..."). Setelah 10 detik tanpa hasil muncul bantuan, dan setiap langkah bisa dilewati.

## 7. Suara

Dibuat dengan Web Audio dari file pendek (format `.ogg`, total di bawah 300 KB):
- bel ronde (awal dan akhir),
- pukulan kena (dua variasi, berbeda untuk kepala dan badan),
- pukulan diblok,
- whoosh pukulan meleset,
- sorakan saat KO,
- detak hitungan knockdown.

Ada tombol bisu di pojok kanan atas, pilihannya disimpan di `localStorage`.

## 8. Komponen

| Komponen | Keterangan |
| --- | --- |
| Tombol utama | Latar `--red`, teks `--canvas`, Anton 20 px, tinggi 56 px, sudut 4 px. Fokus: garis 3 px `--gold` |
| Tombol kedua | Garis 2 px `--canvas`, latar transparan |
| Input nama/kode | Tinggi 56 px, latar `--surface`, kode room otomatis huruf kapital, 6 karakter |
| Bar HP | Tinggi 20 px, sisa HP berwarna sudut, bagian yang baru hilang memudar dari putih dalam 400 ms |
| Bar stamina | Tinggi 8 px, berubah `--warn` di bawah 25 |
| Kartu hasil | Nama pemenang Anton 64 px, tabel statistik dua kolom |
| Panduan kalibrasi | Siluet garis putus-putus di atas video sendiri. Siluet berubah hijau per bagian badan yang sudah pas, lalu bar progres 3 detik |

## 9. Teks antarmuka

Bahasa Indonesia santai dan pendek. Contoh:
- "Mundur sedikit, kepala sampai pinggang harus kelihatan."
- "Angkat kedua tangan ke depan dagu, tahan 3 detik."
- "Lawan keluar dari kamera. Pertandingan dijeda."
- "Koneksi lambat, pukulan bisa terasa telat."

Tidak memakai istilah teknis seperti "pose", "landmark", atau "latency" di layar.

## 10. Aksesibilitas

- Semua tombol bisa dipakai dengan keyboard, urutan fokus sesuai urutan visual.
- Perubahan penting (ronde mulai, knockdown, hasil) diumumkan lewat `aria-live="polite"`.
- Kilatan tidak lebih dari 3 kali per detik.
