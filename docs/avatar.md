# Percobaan avatar 3D

Tujuan: mengganti video kamera lawan dengan karakter 3D yang meniru gerakan pemain. Yang dikirim ke lawan cukup titik-titik pose, bukan video, jadi lebih ringan dan wajah serta kamar pemain tidak terlihat.

Status: percobaan dengan model petinju sendiri.

## Model petinju

- File: `apps/web/public/models/petinju.glb` (11,4 MB, 382 ribu segitiga, tinggi 1,78 m). Satu file untuk dua sudut ring; warna merah atau biru dipasang di `createBoxer`.
- Badan dan kepala: manekin pria semi realistis dari repo `3d-studio-lab`, dengan rambut French crop (P7). Matanya terpejam, tanpa bola mata.
- Otot: dibentuk dari rata-rata lingkar badan tiga petinju (Mayweather, Hatton, Braddock) yang diskalakan ke 1,78 m. Lengan atas 34 cm, leher 39 cm. Rinciannya di `3d-studio-lab/models/manekin/petinju/otot.py`. Kekencangan otot dada dan punggung disetel dengan mata.
- Perlengkapan: sarung tinju, singlet, celana pendek, dan sepatu tinju. Ukuran dan warna sarung mengikuti model lama.
- Dibuat di `3d-studio-lab/models/manekin/petinju` dengan `python buat_petinju.py`. Gaya rambut lain: `python buat_petinju.py <keluaran.glb> P3` (pilihan: P3, P7, P8, P11, P12, P14).
- Model lama (`petinju-merah.glb`, `petinju-biru.glb`) masih ada di folder yang sama tetapi tidak dipakai lagi.

## Cara mencoba

1. Buka `/avatar` untuk kamera, atau `/avatar?video=/local/<file>.mp4` untuk rekaman. Rekaman harus berupa gambar kamera asli (tidak dicerminkan).
2. Tambahkan `&warna=biru` (atau tombol **Ganti ke biru**) untuk petinju sudut biru.
3. Tombol **Tampilan** mengganti antara cermin (searah video) dan seperti yang dilihat lawan.
4. Tombol **Sudut** mengganti kamera 3D antara depan dan samping (60°). Jab lurus ke arah kamera paling jelas dilihat dari samping.
5. Bilah atas menampilkan pukulan yang dideteksi, misalnya "JAB KANAN".

## Cara kerja (`apps/web/src/avatar/boxer.ts`)

- Nama tulang mengikuti Mixamo (`mixamorig:LeftArm` dan seterusnya), menghadap depan. Sumbu Y tulang lengan searah tulangnya, sumbu X lengan adalah poros siku, dan sumbu X tangan ke arah ibu jari.
- Tulang bantu di bahu, siku, dan pergelangan ikut dihitung supaya kulit tidak terjepit saat lengan menekuk atau berputar.
- Setiap frame, setiap tulang diputar supaya arahnya sama dengan arah antar titik pose: lengan atas (bahu ke siku), lengan bawah (siku ke pergelangan), tangan (pergelangan ke tengah jari).
- Atas-bawah dan kiri-kanan diambil dari posisi di gambar, karena titik 3D MediaPipe salah membaca guard tinggi (kepalan di depan wajah terbaca di dada). Hanya maju-mundur yang diambil dari titik 3D, lalu diperbesar 1,6 kali karena kamera kurang membaca lengan yang mengarah ke depan.
- Badan hanya diputar dari garis bahu (menoleh dan miring). Pinggul sering di luar bingkai webcam dan tebakannya meleset, jadi badan tidak dibuat membungkuk.
- Badan tetap menghadap lawan (`steady.ts`). Di rekaman latihan, 7% frame garis bahunya terbaca terbalik karena bahu kiri dan kanan tertukar. Frame dengan putaran bahu di atas 70° dilewati dan pose sebelumnya dipertahankan. Putaran dibatasi 45°, kemiringan 25°.
- Badan bergeser paling cepat 2 meter per detik, jadi salah baca sesaat tidak melempar petinju.
- Batas supaya pose tetap masuk akal untuk tinju: kepalan selalu di depan bahu, kepala paling jauh 35° dari arah badan.
- Seluruh avatar bergeser saat pemain slip atau merunduk. Titik tengahnya pelan-pelan mengikuti pemain (sekitar 3 detik) dan pergeserannya dibatasi selebar arena (2 S).
- Kepalan menekuk paling jauh 22° dari lengan bawah, dan kaki diam di tempat.
- Saat bot memukul, tangan satunya dirapatkan ke pipi supaya dua sarung tidak saling menembus. Tangan pemain tetap mengikuti kamera.

### Sarung pemain di halaman tanding

Sarung di layar (`glove.ts`) diambil dari model petinju yang sama, dengan warna sudut merah, jadi tidak ada file tambahan. Sarung digambar terakhir supaya selalu di depan lawan dan tali ring.

### Bot terdorong dan jatuh (`apps/web/src/match/react.ts`)

Hanya tampilan. Nyawa, jarak, dan jangkauan tetap dihitung dari posisi bot di aturan ring, jadi pukulan berikutnya dinilai sama seperti sebelumnya.

- Pukulan dianggap keras kalau damage-nya paling sedikit 7, yaitu straight bertenaga penuh. Yang lebih ringan hanya menyentak kepala.
- Jauh dorongan = 0,4 m (`RULES.ring.maxStepM`) × damage ÷ 16,5. Angka 16,5 adalah uppercut penuh yang mendarat duluan. Pukulan beruntun tidak menumpuk melebihi satu langkah.
- Puncak dorongan 0,17 detik setelah pukulan, lalu bot kembali sendiri dalam sekitar 1 detik. Hook juga mendorong sedikit ke samping.
- Kaki menapak di lantai dan melangkah bergantian menyusul badan. Lutut menekuk mengikuti panjang paha dan betis model.
- Saat nyawa bot habis: lutut lemas, terduduk (0,62 detik), punggung sampai ke lantai (1 detik), lalu kaki terjulur (1,6 detik). Pandangan pemain ikut turun, dan hasil muncul 2,3 detik setelah KO.

### Kuda-kuda dan pukulan bot

Kodenya di `apps/web/src/match/bot-pose.ts` (bentuk dan waktu) dan `applyBody` di `apps/web/src/avatar/boxer.ts` (tulang). Hanya tampilan, waktu dan jangkauan tetap dari `RULES`.

- Kuda-kuda orthodox: kaki kiri di depan, badan menyamping, tumit belakang terangkat, dagu turun, sarung belakang di samping dagu.
- Urutan tenaga: pinggul, badan, lalu lengan. Kaki belakang berputar di ujung telapak saat straight, hook, dan uppercut kanan. Kaki depan berputar saat hook kiri.
- Saat tangan belakang memukul, sarung depan ditarik ke dagu.
- Badan maju atau mundur paling jauh 11,9 cm supaya siku pas saat kena.
- Tangan penutup menyingkir sendiri kalau lengan yang memukul terlalu dekat.

| Saat kena | Studi (sisi belakang) | Bot |
|---|---|---|
| Straight kanan: lutut, pinggul, bahu | 168,5° / 157° / 105,5° | 149° / 160° / 116° |
| Uppercut kanan: lutut, pinggul, bahu | 152,3° / 158,3° / 64,2° | 152° / 164° / 68° |
| Straight kanan: kecepatan tangan | 7,3 m/s | 6,1 m/s |
| Uppercut kanan: kecepatan tangan | 9,9 m/s | 7,3 m/s |
| Hook: lengan atas terhadap badan | rata-rata 72 sampai 77° | sekitar 90° |
| Siku straight, hook, uppercut | 180°, sekitar 90°, 90° | 172°, 100°, 90° |

Hook: siku setinggi bahu saat kena, tidak di atasnya dan tidak di belakang garis dada. Studinya memukul samsak dan tidak menjelaskan cara mengukur sudut bahu; bot dibuat lebih tinggi karena sasarannya kepala.

Selangka ikut bergerak bersama lengan (`poseCollar`), jadi bahu tetap berbentuk saat lengan terangkat. Angkanya sama dengan rangka manekin: naik paling banyak 20°, maju 12°, mundur 8°.

Lutut straight kanan lebih tertekuk dari studi karena tumitnya dibiarkan terangkat.

Acuan: [Xu, Mao, Xi 2024](https://www.frontiersin.org/articles/10.3389/fspor.2024.1441470) (20 petinju, angka sendi), [kuda-kuda](https://expertboxing.com/the-perfect-boxing-stance), [jab](https://expertboxing.com/how-to-throw-a-jab), dan [uppercut](https://expertboxing.com/how-to-throw-an-uppercut). Siku straight dan hook dari cuplikan tesis dan halaman latihan, bukan dari studi itu. Lengan atas hook dari cuplikan [studi teknik hook](https://core.ac.uk/download/228083302.pdf) (8 petinju).

Sarung pemain di tanding ada di `apps/web/src/match/player-glove.ts`: straight lurus, hook melengkung dari samping, uppercut turun lalu naik ke bawah dagu.

### Bantuan pukulan

Kamera kurang membaca lengan yang lurus ke arah kamera, jadi jab dari kamera saja terlihat pendek. Halaman ini memakai detektor pukulan yang sama dengan game (kalibrasi otomatis dari 30 frame pertama yang badannya utuh). Begitu pukulan terdeteksi:

| Waktu | Lengan avatar |
| --- | --- |
| 0 sampai 90 ms | Bergerak dari posisi kamera ke pose pukulan penuh |
| 90 sampai 200 ms | Tahan di pose pukulan |
| 200 sampai 400 ms | Kembali mengikuti kamera |

Pose pukulan (arah dalam ruang badan): jab lurus ke depan setinggi bahu sedikit ke tengah; hook siku ke samping setinggi bahu dengan lengan bawah melintang ke tengah; uppercut siku di bawah dengan lengan bawah naik ke depan. Badan ikut berputar 18° ke arah tangan yang memukul.

### Batas gerak lengan

Kamera sering salah baca saat tangan menutup muka atau badan keluar gambar. Supaya avatar tidak ikut salah (`steady.ts`, `boxer.ts`):

- Kerangka yang menyangkut di muka dibuang: lebar bahu mendadak kurang dari separuh biasanya, atau hidung kurang dari 0,15 lebar bahu di atas garis bahu. Pose terakhir ditahan, lalu kedua tangan kembali ke guard dalam sekitar setengah detik.
- Tangan yang tidak terlihat (keyakinan kamera di bawah 0,3 sampai 0,6) kembali ke guard. Tangan yang turun keluar gambar tetap diikuti.
- Bahu dibatasi seperti orang: ke belakang 60° saat lengan di bawah dan 45° saat terangkat ke samping, putar luar 90°, putar dalam 70°.
- Sarung, siku, dan lengan bawah tidak masuk badan, kepala, atau lengan satunya. Di luar pukulan kedua lengan tidak menyilang.

Dicek pada rekaman latihan (665 potongan): tidak ada sendi yang lewat batas. Sentuhan paling dalam 11 mm tanpa pukulan dan 19 mm saat pukulan, dari tiap potongan keempat.

Acuan: [rentang gerak bahu](https://pmc.ncbi.nlm.nih.gov/articles/PMC7549223), [Healthline](https://www.healthline.com/health/shoulder-range-of-motion), dan [Physiopedia, ke belakang saat terangkat](https://www.physio-pedia.com/Goniometry:_Shoulder_Horizontal_Abduction).

## Yang belum

- Saat kamera salah baca, avatar menahan pose atau guard, jadi sebentar tidak meniru gerakan asli.
- Bantuan baru muncul setelah pukulan terdeteksi, jadi animasinya sedikit terlambat dari gerakan asli.
- Kuda-kuda hanya dipakai bot di tanding. Di halaman avatar kaki model masih berdiri sejajar.
- Pemain yang KO: belum ada gerakan jatuh dari sudut pandang mata.
- Dipakai di pertandingan online: titik pose lawan dari server menggerakkan avatar lawan.
