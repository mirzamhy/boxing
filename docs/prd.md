# PRD: Jotos, game tinju online pakai kamera

Versi dokumen: 1.0 (8 Desember 2026)
Pemilik: Mirza Muhyidin

## 1. Ringkasan

Jotos adalah game tinju satu lawan satu yang dimainkan di browser. Tidak ada stik atau tombol untuk bertarung. Kamera laptop atau HP membaca gerak badan pemain: memukul, menutup wajah (guard), menunduk, dan menggeser kepala. Dua pemain saling melihat lewat video kamera asli, dan server bertindak sebagai wasit yang menentukan pukulan kena atau meleset.

## 2. Masalah dan tujuan

Game tinju dengan gerak badan biasanya butuh konsol dan alat khusus (Kinect, VR), dan jarang yang bisa dimainkan online melawan teman. Jotos ingin:

1. Membuat orang benar-benar bergerak seperti bertinju, hanya dengan kamera yang sudah ada di perangkatnya.
2. Membuat pertandingan online terasa adil walaupun kedua pemain ada di ruangan berbeda.
3. Bisa dimainkan tanpa instalasi dan tanpa akun: buka link, kalibrasi, bertanding.

## 3. Pengguna

| Persona | Kebutuhan |
| --- | --- |
| Teman nongkrong online | Kirim link ke teman, langsung adu jotos sambil video call |
| Pemain kompetitif santai | Cari lawan acak, ingin hasil yang adil dan susah dicurangi |
| Orang yang ingin olahraga | Mode latihan sendiri: memukul target, melatih refleks dan stamina |

## 4. Ruang lingkup versi 1

### Termasuk

| ID | Fitur | Keterangan |
| --- | --- | --- |
| F-01 | Kalibrasi kamera | Pemain berdiri di posisi siap selama 3 detik. Game mengukur lebar bahu, panjang lengan, dan posisi kepala netral |
| F-02 | Deteksi pukulan | Tiga jenis: lurus (jab/straight), hook, uppercut, untuk tangan kiri dan kanan |
| F-03 | Deteksi bertahan | Guard (kedua tangan menutup wajah), slip (geser kepala ke samping), duck (menunduk) |
| F-04 | Mode latihan | Main sendiri tanpa internet: target muncul di layar, pukul sebelum hilang, skor dan statistik |
| F-05 | Room pribadi | Buat room, dapat kode 6 huruf dan link `/r/KODE`, kirim ke teman |
| F-06 | Lawan acak | Tombol "Cari lawan", antrean di server, dipasangkan dengan pemain lain yang sedang menunggu |
| F-07 | Video dua arah | Video kamera kedua pemain lewat WebRTC peer-to-peer |
| F-08 | Wasit server | Server menilai setiap pukulan dari data pose kedua pemain, mengatur HP, stamina, ronde, knockdown, KO |
| F-09 | HUD pertandingan | Bar HP, bar stamina, waktu ronde, nomor ronde, teks jenis pukulan, efek kena |
| F-10 | Layar hasil | Pemenang, cara menang (KO, TKO, angka), statistik: pukulan dilempar, kena, diblok, akurasi |
| F-11 | Keamanan mode acak | Video lawan acak dikaburkan sampai kedua pemain menekan "Tampilkan video". Tombol lapor dan blokir. Konfirmasi usia 18+ |
| F-12 | Peringatan keselamatan | Sebelum main: kosongkan area sekitar 1,5 m, jangan memukul ke arah layar dari jarak dekat, pemanasan |

### Tidak termasuk di versi 1

- Akun, login, peringkat (ranking), riwayat pertandingan di server.
- Avatar 3D, kostum, toko.
- Pertandingan lebih dari dua orang, penonton.
- Aplikasi HP native. Versi 1 berjalan di browser desktop dan HP yang mendukung WebGL dan kamera.
- Rekaman ulang (replay) pertandingan.

## 5. Alur pengguna

### 5.1 Room pribadi

1. Pemain A membuka situs, mengisi nama panggilan (2 sampai 16 karakter).
2. A menekan "Buat room". Server memberi kode, misalnya `KJ4R9X`, dan link `https://<domain>/r/KJ4R9X`.
3. A mengirim link ke B. B membuka link, mengisi nama.
4. Keduanya mengizinkan kamera, lalu menjalani kalibrasi.
5. Video tersambung. Keduanya menekan "Siap". Hitung mundur 3, 2, 1, lalu ronde 1 mulai.
6. Setelah pertandingan selesai, layar hasil muncul dengan tombol "Tanding ulang" dan "Keluar".

### 5.2 Lawan acak

1. Pemain mencentang konfirmasi usia 18+ (sekali, disimpan di perangkat).
2. Menekan "Cari lawan". Layar menunggu menampilkan lama menunggu dan tombol batal.
3. Server memasangkan dua pemain yang tidak saling memblokir.
4. Video lawan tampil kabur. Pose lawan tetap tergambar sebagai kerangka garis supaya pertandingan bisa berjalan.
5. Kalau kedua pemain menekan "Tampilkan video", kabur dihilangkan.
6. Tombol "Lapor" dan "Blokir" selalu ada di pojok layar.

### 5.3 Latihan

1. Pemain memilih "Latihan", kalibrasi, lalu sesi 60 detik dimulai.
2. Lingkaran target muncul di posisi kepala atau badan dengan warna yang menunjukkan jenis pukulan yang diminta.
3. Sesekali muncul tanda "Hindari!": pemain harus slip atau duck dalam 0,6 detik.
4. Akhir sesi: skor, akurasi, waktu reaksi rata-rata, pukulan per menit.

## 6. Kebutuhan non-fungsional

| ID | Kebutuhan | Target |
| --- | --- | --- |
| N-01 | Kecepatan deteksi pose | Minimal 24 frame per detik di laptop kelas menengah (misalnya Intel i5 generasi 10 dengan GPU terintegrasi) |
| N-02 | Jeda pukulan sampai efek tampil | Di bawah 300 ms untuk koneksi dengan ping di bawah 100 ms |
| N-03 | Ketepatan deteksi pukulan | Minimal 90% pukulan sungguhan terdeteksi, maksimal 5% deteksi palsu, diuji dengan rekaman pose dari 5 orang |
| N-04 | Lalu lintas data pose | Di bawah 40 KB per detik per pemain ke server |
| N-05 | Privasi | Video tidak pernah lewat atau disimpan di server. Server hanya menerima titik pose |
| N-06 | Browser | Chrome, Edge, dan Firefox versi terbaru di Windows, macOS, dan Android. Safari iOS menyusul setelah diuji |
| N-07 | Ketersediaan | Satu server kecil (2 vCPU, 2 GB RAM) mampu menangani minimal 100 pertandingan bersamaan |

## 7. Ukuran keberhasilan

- 70% pemain yang memulai kalibrasi berhasil menyelesaikannya dalam 30 detik.
- 60% pertandingan room pribadi selesai sampai layar hasil (tidak ada yang keluar di tengah).
- Rata-rata durasi sesi lebih dari 8 menit.
- Laporan "pukulan saya tidak terhitung" di bawah 10% dari pemain yang mengisi survei singkat setelah main.

## 8. Risiko dan cara menanganinya

| Risiko | Dampak | Penanganan |
| --- | --- | --- |
| Pukulan lurus ke arah kamera susah terlihat dalam gambar 2D | Jab tidak terdeteksi | Pakai koordinat 3D (world landmarks) MediaPipe untuk mengukur lengan lurus ke depan |
| Kamera terlalu dekat, badan tidak masuk | Kalibrasi gagal | Panduan posisi dengan garis bantu, tidak bisa lanjut sampai kepala sampai pinggang terlihat |
| Koneksi lambat | Pukulan terasa telat dan tidak adil | Waktu tempuh pukulan 150 ms yang sama untuk kedua pemain, indikator kualitas koneksi, peringatan kalau ping di atas 200 ms |
| Kecurangan (kode klien diubah) | Hasil tidak adil | Server yang mendeteksi pukulan dari frame pose, batas 5 pukulan per detik, pengecekan panjang tulang yang tidak masuk akal |
| Perilaku tidak pantas di mode acak | Pemain dirugikan | Video kabur sampai kedua pihak setuju, lapor, blokir, konfirmasi usia |
| Cedera (memukul benda sekitar) | Pemain terluka | Layar keselamatan wajib sebelum main pertama, peringatan kalau pemain terlalu dekat dengan kamera |
| Video tidak tembus jaringan tertentu | Pemain tidak saling melihat | Server TURN. Kalau tetap gagal, pertandingan tetap jalan dengan kerangka pose lawan saja |

## 9. Keputusan yang sudah diambil

- Layar menampilkan video kamera asli, bukan avatar.
- Pukulan kena ditentukan dari posisi kepala lawan dan guard-nya.
- Pertemuan lewat room pribadi dan lawan acak.
- Arsitektur: pose dibaca di browser, server menjadi wasit (pendekatan A). Lihat [arsitektur.md](arsitektur.md).

## 10. Pertanyaan terbuka

- Hosting produksi: VPS mana dan domain apa. Diputuskan sebelum fase F7.
- Server TURN: pasang coturn sendiri di VPS atau pakai layanan berbayar.
