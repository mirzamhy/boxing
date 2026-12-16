# Percobaan avatar 3D

Tujuan: mengganti video kamera lawan dengan karakter 3D yang meniru gerakan pemain. Yang dikirim ke lawan cukup titik-titik pose, bukan video, jadi lebih ringan dan wajah serta kamar pemain tidak terlihat.

Status: percobaan. Modelnya masih karakter survivor dari repo `survivor` (tanpa senjata). Model petinju dibuat terpisah nanti.

## Cara mencoba

1. Salin model ke `apps/web/public/local/avatar.glb` (folder ini tidak masuk git). Contoh: `output/survivors/unarmed/jake_male_unarmed.glb` dari repo `survivor`.
2. Buka `/avatar` untuk kamera, atau `/avatar?video=/local/<file>.mp4` untuk rekaman. Rekaman harus berupa gambar kamera asli (tidak dicerminkan).
3. Tombol **Tampilan** mengganti antara cermin (searah video) dan seperti yang dilihat lawan.
4. Tombol **Sudut** mengganti kamera 3D antara depan dan samping (60°). Jab lurus ke arah kamera paling jelas dilihat dari samping.
5. Bilah atas menampilkan pukulan yang dideteksi, misalnya "JAB KANAN".

## Cara kerja (`apps/web/src/avatar/avatar.ts`)

- Model harus memakai nama tulang Mixamo (`mixamorig:LeftArm` dan seterusnya) dalam T-pose, menghadap depan.
- Setiap frame, setiap tulang diputar supaya arahnya sama dengan arah antar titik pose: lengan atas (bahu ke siku), lengan bawah (siku ke pergelangan), tangan (pergelangan ke tengah jari).
- Atas-bawah dan kiri-kanan diambil dari posisi di gambar, karena titik 3D MediaPipe salah membaca guard tinggi (kepalan di depan wajah terbaca di dada). Hanya maju-mundur yang diambil dari titik 3D, lalu diperbesar 1,6 kali karena kamera kurang membaca lengan yang mengarah ke depan.
- Badan hanya diputar dari garis bahu (menoleh dan miring). Pinggul sering di luar bingkai webcam dan tebakannya meleset, jadi badan tidak dibuat membungkuk.
- Batas supaya pose tetap masuk akal untuk tinju: kepalan selalu di depan bahu, kepala paling jauh 35° dari arah badan.
- Seluruh avatar bergeser saat pemain slip atau merunduk. Titik tengahnya pelan-pelan mengikuti pemain (sekitar 3 detik) dan pergeserannya dibatasi selebar arena (2 S).
- Jari selalu mengepal, kaki diam di tempat.

### Bantuan pukulan

Kamera kurang membaca lengan yang lurus ke arah kamera, jadi jab dari kamera saja terlihat pendek. Halaman ini memakai detektor pukulan yang sama dengan game (kalibrasi otomatis dari 30 frame pertama yang badannya utuh). Begitu pukulan terdeteksi:

| Waktu | Lengan avatar |
| --- | --- |
| 0 sampai 90 ms | Bergerak dari posisi kamera ke pose pukulan penuh |
| 90 sampai 200 ms | Tahan di pose pukulan |
| 200 sampai 400 ms | Kembali mengikuti kamera |

Pose pukulan (arah dalam ruang badan): jab lurus ke depan setinggi bahu sedikit ke tengah; hook siku ke samping setinggi bahu dengan lengan bawah melintang ke tengah; uppercut siku di bawah dengan lengan bawah naik ke depan. Badan ikut berputar 18° ke arah tangan yang memukul.

## Yang belum

- Bantuan baru muncul setelah pukulan terdeteksi, jadi animasinya sedikit terlambat dari gerakan asli.
- Model petinju sendiri (sarung tinju, celana pendek, kuda-kuda).
- Dipakai di pertandingan online: titik pose lawan dari server menggerakkan avatar lawan.
