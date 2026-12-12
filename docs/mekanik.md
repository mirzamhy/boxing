# Mekanik permainan

Dokumen ini adalah sumber kebenaran untuk aturan main. Setiap angka di sini punya padanan di `packages/shared/src/rules.ts`. Kalau angka diubah, ubah keduanya.

## 1. Data yang dibaca dari kamera

Browser menjalankan MediaPipe Pose Landmarker. Dari 33 titik yang dihasilkan, Jotos memakai 9 sendi:

`nose`, `lShoulder`, `rShoulder`, `lElbow`, `rElbow`, `lWrist`, `rWrist`, `lHip`, `rHip`

Setiap sendi punya dua jenis koordinat:

| Jenis | Satuan | Arah | Dipakai untuk |
| --- | --- | --- | --- |
| Gambar (`ix`, `iy`) | `ix` 0 sampai 1 (lebar gambar), `iy` 0 sampai tinggi/lebar gambar; keduanya dalam satuan lebar gambar | `ix` naik ke arah **kanan pemain sendiri**, `iy` naik ke **bawah** | Posisi kepala, guard, arah pukulan, hook, uppercut |
| Dunia (`wx`, `wy`, `wz`) | meter, titik nol di tengah pinggul | `wx` ke kanan pemain, `wy` ke atas, `wz` ke depan (ke arah kamera) | Panjang lengan, pukulan lurus ke kamera |

Satu satuan gambar sama panjangnya di sumbu mendatar dan menurun, jadi `iy` tidak diukur dari tinggi gambar. Kalau tidak, jarak vertikal yang sama berubah-ubah tergantung rasio kamera (misalnya 16:9 vs 4:3), dan semua ambang dalam S ikut bergeser.

Untuk digambar di layar, browser juga membaca mata, telinga, lutut, dan pergelangan kaki (18 titik bernomor, `apps/web/src/game/skeleton.ts`). Titik tambahan itu tidak dipakai aturan dan tidak dikirim ke server.

Ditambah `v`: tingkat keyakinan bahwa sendi itu terlihat (0 sampai 1).

Kenapa perlu koordinat dunia: pukulan lurus ke arah kamera hampir tidak menggeser tangan di gambar 2D, karena tangan bergerak menjauh dari badan ke arah lensa. Koordinat dunia memberi kedalaman, jadi lengan yang lurus ke depan tetap terukur.

Browser mengubah koordinat mentah MediaPipe ke arah di atas sebelum dikirim (gambar kamera depan terbalik kiri-kanan, sumbu `y` dunia MediaPipe mengarah ke bawah). Setelah itu semua kode aturan memakai arah yang sama.

## 2. Kalibrasi

Sebelum main, pemain berdiri dalam posisi siap (kedua tangan di depan dagu) selama 3 detik. Kepala sampai pinggang harus terlihat, dan semua 9 sendi harus punya `v` minimal 0,5.

Dari frame-frame itu dihitung rata-rata:

| Nilai | Cara hitung | Contoh |
| --- | --- | --- |
| `shoulderImg` | jarak bahu kiri ke bahu kanan di gambar | 0,20 (bahu memenuhi 20% lebar gambar) |
| `noseX`, `noseY` | posisi hidung di gambar saat netral | 0,50 dan 0,30 |
| `upperArm`, `foreArm` | panjang lengan atas dan lengan bawah (dunia), rata-rata kiri dan kanan | 0,30 m dan 0,30 m |
| `armLength` | `upperArm` + `foreArm` | 0,60 m |

Kalibrasi ditolak kalau lebar bahu di gambar kurang dari 0,05 lebar gambar, atau salah satu segmen lengan di luar 0,15–0,5 m.

Mulai sini, satuan jarak di gambar adalah **S** = satu lebar bahu pemain itu sendiri. Pemain yang berdiri jauh dari kamera (badan kecil di gambar) dan yang dekat (badan besar) dinilai dengan ukuran yang sama.

Contoh: hidung bergeser 0,12 ke kanan di gambar, `shoulderImg` = 0,20. Pergeseran itu = 0,12 / 0,20 = **0,6 S**.

### 2.1 Posisi netral mengikuti pemain

Pemain selalu maju, mundur, dan bergeser selama main, jadi `noseX`, `noseY`, dan `shoulderImg` pelan-pelan mengikuti posisinya (`RULES.neutral`, dijalankan `createPlayerFeed`):

- kepala dalam jarak 0,3 S dari netral: titik netral mengejar dengan konstanta waktu 2 detik;
- lebih jauh dari itu: 8 detik, supaya slip atau duck sebentar tetap terbaca;
- `shoulderImg` selalu 8 detik.

Contoh: slip 0,8 S yang ditahan 1 detik masih terbaca di atas 0,6 S. Pindah berdiri 1 S ke samping dianggap slip dulu, lalu jadi netral baru dalam waktu kurang dari 15 detik. Panjang lengan tidak ikut berubah.

### 2.2 Batas arena

Setiap pemain punya arena sendiri di depan kameranya (`RULES.arena`). Tengahnya posisi hidung saat kalibrasi dan tidak ikut bergeser, jadi pemain tidak bisa pelan-pelan berjalan keluar.

| Batas | Aturan |
| --- | --- |
| Kiri dan kanan | Hidung paling jauh 2,0 S dari tengah, dan tidak lebih dekat dari 4% ke tepi gambar |
| Terlalu dekat | Lebar bahu lebih dari 1,6 kali kalibrasi, atau hidung kurang dari 0,4 S dari tepi atas (kepala terpotong) |
| Terlalu jauh | Lebar bahu kurang dari 0,55 kali kalibrasi |

- Begitu lewat batas, layar langsung memberi peringatan. Setelah 0,7 detik pemain dihitung **keluar arena**.
- Selama keluar arena: pukulannya tidak dihitung, guard dan menghindar tidak berlaku, jadi pukulan lawan selalu kena. Aturan berakhir begitu pemain kembali masuk.
- Titik netral (2.1) paling jauh 1,0 S dari tengah arena, supaya slip 0,6 S ke kedua sisi selalu muat.
- Kalibrasi hanya diterima kalau hidung paling jauh 0,15 lebar gambar dari tengah dan lebar bahu paling besar 0,25 lebar gambar.

Jadi ruang menghindar ke samping jelas: kurang dari 0,6 S belum menghindar, 0,6 S sampai tali arena berhasil, lewat tali keluar arena.

## 3. Bertahan

### 3.1 Posisi kepala

`headOffset.x` = (hidung sekarang − hidung netral) di sumbu x, dalam S. Positif berarti kepala bergeser ke kanan pemain.
`headOffset.y` = sama di sumbu y, tapi dibalik supaya positif berarti naik. Menunduk menghasilkan nilai negatif.

| Gerakan | Syarat |
| --- | --- |
| Slip kiri / kanan | `headOffset.x` lebih dari 0,6 S ke salah satu sisi (efeknya dinilai per pukulan, lihat bagian 5) |
| Duck | `headOffset.y` ≤ −0,6 S. Semua pukulan ke kepala meleset |

### 3.2 Guard

Guard aktif kalau **kedua** pergelangan tangan memenuhi dua syarat sekaligus:
1. berada di atas garis bahu (di gambar, `iy` pergelangan lebih kecil dari rata-rata `iy` kedua bahu);
2. jaraknya ke hidung paling jauh 0,9 S.

Guard tidak membuat pukulan meleset, tapi mengurangi damage (bagian 6) dan menghabiskan stamina pemain yang bertahan.

### 3.3 Daya tahan guard dan guard pecah

Setiap pemain punya bar guard 0 sampai 100 (`RULES.guard`). Pukulan yang tertahan guard mengurangi bar sebesar biaya × power:

| Pukulan | Biaya | Pukulan penuh sampai pecah (dari 100) |
| --- | --- | --- |
| Lurus | 12 | 9 |
| Hook | 16 | 7 |
| Uppercut | 20 | 5 |

- Pukulan lemah (stamina habis, bagian 7) mengikis 0,4 kali biaya biasa. Zona kepala dan badan sama.
- Bar mencapai 0 → guard **pecah** selama 3 detik. Pukulan yang memecahkan masih dihitung tertahan; pukulan berikutnya kena penuh walaupun tangan di depan wajah. Slip dan duck tetap berfungsi.
- Setelah 3 detik bar kembali ke 50 dan guard berfungsi lagi.
- Bar pulih 5 per detik, mulai 1,5 detik setelah pukulan terakhir yang tertahan.
- Bar penuh lagi di awal ronde dan setelah bangun dari knockdown. Guard untuk bangun (bagian 9) hanya melihat posisi tangan.

Contoh: bar 100 menahan dua uppercut power 1,0 → 60. Diam 3,5 detik memulihkan 5 × (3,5 − 1,5) = 10, jadi 70.

## 4. Deteksi pukulan

Setiap tangan punya detektor sendiri. Detektor membaca frame satu per satu dan menyimpan riwayat 300 ms terakhir.

### 4.1 Pukulan lurus (jab / straight)

Ekstensi lengan `ext` = jarak pergelangan ke bahu (koordinat dunia) ÷ `armLength`. Saat guard nilainya sekitar 0,3. Lengan lurus penuh nilainya sekitar 1,0.

Pukulan lurus terhitung kalau:
1. `ext` sekarang ≥ 0,90, dan
2. dalam 300 ms terakhir pernah ada frame dengan `ext` ≤ 0,75 dan paling sedikit 0,20 di bawah `ext` sekarang, dan
3. sudut siku sekarang ≥ 140° (lengan hampir lurus), dan
4. lengan tidak menggantung: selisih turun bahu ke pergelangan paling banyak 0,7 kali jarak keduanya.

Pada kamera asli `ext` saat guard sering terbaca 0,55 sampai 0,75, bukan 0,3, karena lengan yang menekuk ke arah kamera terukur lebih pendek.

Contoh: frame t=0 ms `ext` 0,33 (guard), t=50 `ext` 0,62, t=100 `ext` 0,94 dengan siku 172°. Semua syarat terpenuhi di t=100, jadi pukulan lurus tercatat di t=100.

**Jab ke arah lensa.** Kamera depan tidak bisa mengukur lengan yang menjulur lurus ke arahnya: pada rekaman asli `ext` mentok di 0,76 sampai 0,89. Karena itu pukulan lurus juga terhitung kalau, dalam S dan diukur terhadap bahu tangan itu:

1. siku naik minimal 0,35 dalam 300 ms terakhir dan sekarang paling rendah 0,5 di bawah bahu;
2. pergelangan sekarang paling rendah 0,1 di bawah bahu, dan saat siku paling rendah tadi paling rendah 0,7 di bawah bahu (mulai dari guard, bukan dari perut seperti uppercut);
3. pergelangan tidak menyeberang: posisinya paling jauh 0,6 ke arah dalam, dan gesernya ke samping paling banyak 0,6;
4. pergelangan sudah berhenti bergeser (paling banyak 0,25 dalam 70 ms), supaya hook yang lewat tidak terbaca jab;
5. `ext` minimal 0,5.

Power-nya = kecepatan siku naik (S per detik) ÷ 5, dibatasi 0,5 sampai 1.

Pergelangan yang lebih dari 0,1 m di belakang bahu tidak pernah dihitung pukulan lurus.

### 4.2 Hook dan uppercut

Hook dan uppercut dilempar dengan siku menekuk, jadi `ext` tidak pernah sampai 0,9. Keduanya dideteksi dari gerakan pergelangan **terhadap titik tengah bahu** di gambar, supaya maju, merunduk, atau bergeser tidak terbaca sebagai pukulan. Kalau bahu sedang terlihat lebih lebar dari S (pemain mendekat), lebar yang sekarang yang dipakai:

1. pergelangan berpindah minimal 1,2 S dalam 250 ms terakhir, dan
2. sudut siku sekarang antara 60° dan 140°.

Jenisnya ditentukan dari arah perpindahan `dx`, `dy` (dalam S, `dy` positif = naik):

| Jenis | Syarat arah |
| --- | --- |
| Uppercut | `dy` > 1,3 × `|dx|` (jelas lebih banyak naik), dan tangan berada di dekat dagu dalam 900 ms terakhir |
| Hook | bukan arah uppercut, tidak lebih banyak turun daripada ke samping, dan arah `dx` menuju tengah badan: tangan kanan bergerak ke kiri pemain (`dx` < 0), tangan kiri ke kanan (`dx` > 0) |

"Dekat dagu" berarti pergelangan paling rendah 0,3 S di bawah garis bahu dan paling jauh 1,3 S dari hidung. Uppercut harus dimulai dari guard, jadi tangan yang menggantung lalu diangkat ke guard tidak terhitung, dan gerakan naik yang membawa tangan kembali ke dagu juga tidak.

Tangan yang pergelangan atau sikunya punya `v` di bawah 0,3 (kabur atau tertutup) dilewati di frame itu.

Gerakan yang tidak cocok dengan salah satunya diabaikan (misalnya menarik tangan ke luar, atau menurunkan tangan dari guard).

Hook dan uppercut hanya membaca frame sejak tangan siap lagi (bagian 4.3). Gerakan menarik tangan setelah pukulan sebelumnya tidak ikut dihitung, supaya tangan yang naik kembali ke guard tidak terbaca sebagai uppercut.

### 4.3 Jeda antar pukulan (re-arm)

Setelah satu pukulan tercatat, tangan yang sama baru bisa mencatat pukulan berikutnya kalau:
- sudah lewat 250 ms, **dan**
- `ext` sudah turun lagi ke ≤ 0,80, atau siku sudah turun lagi ke 0,55 S di bawah bahu (tangan ditarik kembali).

Dua tangan yang terbaca memukul dalam jarak kurang dari 120 ms dihitung satu, karena badan yang memutar ikut menggerakkan tangan satunya. Yang diambil yang lebih dulu, atau yang lebih kuat kalau di frame yang sama.

Riwayat tangan itu dikosongkan setelah pukulan tercatat, supaya satu gerakan tidak terhitung dua kali. Selama jeda, frame tetap dicatat ke riwayat, sehingga awal tarikan tangan bisa menjadi titik awal pukulan lurus berikutnya (jab beruntun yang cepat tetap terhitung).

### 4.4 Tenaga pukulan (power)

Nilai 0,5 sampai 1,0 dari kecepatan:
- lurus: kecepatan naiknya `ext` per detik, dibagi 4,0, dibatasi ke 0,5 sampai 1,0;
- hook dan uppercut: kecepatan pergelangan di gambar (S per detik), dibagi 8,0, dibatasi ke 0,5 sampai 1,0.

Contoh: `ext` naik dari 0,62 ke 0,94 dalam 50 ms = 0,32 / 0,05 = 6,4 per detik. 6,4 / 4,0 = 1,6, dibatasi jadi **1,0**.

### 4.5 Arah bidik (aim)

Saat pukulan tercatat, posisi pergelangan diukur dari titik tengah kedua bahu (saat itu), dalam S:
- `aimX` positif = di sisi kanan pemain yang memukul;
- `aimY` positif = di atas garis bahu.

Pukulan lurus tangan kanan biasanya punya `aimX` sekitar +0,5 (tepat di depan bahu kanan).

## 5. Kena atau meleset

Waktu tempuh pukulan adalah **150 ms**. Server menilai pukulan 150 ms setelah pukulan tercatat, memakai pose terbaru pemain yang bertahan pada saat itu. Dalam 150 ms itu pemain yang bertahan bisa melihat pukulan di video dan menghindar.

### 5.1 Zona

- `aimY` ≥ −0,3 → pukulan ke **kepala**.
- `aimY` < −0,3 → pukulan ke **badan**.

### 5.2 Pukulan ke kepala

Kedua pemain saling berhadapan. Sisi kanan penyerang berhadapan dengan sisi kiri lawan. Karena itu posisi kepala lawan dibalik tandanya dulu sebelum dibandingkan:

> Kena kalau `|aimX + headOffset.x lawan|` ≤ 0,6 **dan** lawan tidak duck (`headOffset.y` > −0,6).

Contoh dengan straight kanan, `aimX` = +0,5:

| Lawan | `headOffset.x` | Hitungan | Hasil |
| --- | --- | --- | --- |
| Diam di tengah | 0 | `|0,5 + 0|` = 0,5 | Kena |
| Slip ke kanan dirinya | +0,7 | `|0,5 + 0,7|` = 1,2 | Meleset |
| Slip ke kiri dirinya | −0,7 | `|0,5 − 0,7|` = 0,2 | Kena (masuk ke jalur pukulan) |
| Duck | 0, `y` = −0,8 | | Meleset |

Jadi menghindar harus ke arah yang benar, seperti tinju sungguhan.

### 5.3 Pukulan ke badan

Kena kalau `|aimX|` ≤ 1,2. Slip dan duck tidak menyelamatkan badan. Damage-nya lebih kecil (bagian 6).

### 5.4 Pemain keluar dari frame

Kalau sendi pemain yang bertahan tidak terbaca saat pukulan dinilai, dia dianggap berdiri di tengah tanpa guard. Keluar dari frame tidak bisa dipakai untuk kabur.

## 6. Damage

```
damage = dasar × power × zona × guard × counter × lemah
```

| Faktor | Nilai |
| --- | --- |
| Dasar | lurus 7, hook 9, uppercut 11 |
| Zona | kepala 1,0, badan 0,7 |
| Guard lawan | kepala 0,2, badan 0,5, tanpa guard 1,0 |
| Counter | 1,3 kalau pukulan lawan meleset dalam 500 ms sebelum pukulan ini dinilai, selain itu 1,0 |
| Lemah | 0,4 kalau stamina penyerang tidak cukup saat memukul, selain itu 1,0 |

Hasil dibulatkan ke 1 angka di belakang koma.

Contoh: hook kanan, power 0,8, ke kepala, lawan guard, bukan counter, stamina cukup: 9 × 0,8 × 1,0 × 0,2 × 1,0 × 1,0 = **1,4**.
Contoh: uppercut, power 1,0, ke kepala, lawan tanpa guard, counter: 11 × 1,0 × 1,0 × 1,0 × 1,3 = **14,3**.

## 7. Stamina

- Maksimal 100, kembali penuh di awal setiap ronde.
- Biaya: lurus 6, hook 8, uppercut 10.
- Kalau stamina kurang dari biaya, pukulan tetap dilempar tapi dihitung **lemah** (damage × 0,4) dan stamina jadi 0.
- Bertahan dengan guard saat terkena pukulan mengurangi stamina pemain yang bertahan sebanyak 3.
- Pulih 8 per detik, tapi baru mulai pulih 600 ms setelah pukulan terakhir pemain itu.

Contoh: 12 pukulan lurus beruntun menghabiskan 72 stamina. Diam 5 detik memulihkan 8 × (5 − 0,6) = 35,2.

## 8. Batas kecepatan memukul

Server menolak pukulan keenam dan seterusnya dalam 1 detik (`windowMs` = 1000 ms) dari pemain yang sama. Ini menahan gerakan asal-asalan dan klien yang dicurangi.

## 9. Ronde, knockdown, KO

| Aturan | Nilai |
| --- | --- |
| Jumlah ronde | 3 |
| Lama ronde | 90 detik |
| Istirahat | 30 detik |
| HP awal | 100, tidak pulih antar ronde |

### Knockdown

- HP mencapai 0 → pemain **jatuh** (knockdown). Waktu ronde berhenti selama ada pemain yang jatuh.
- Selama jatuh, pukulan dari dan ke pemain itu tidak dihitung.
- Untuk bangun: angkat guard dan tahan **1,5 detik** tanpa putus, dalam 10 detik sejak jatuh. Setelah bangun HP menjadi 35.
- Tidak bangun dalam 10 detik → **KO**, lawan menang.
- Jatuh 3 kali dalam satu pertandingan → **TKO**, lawan menang.

- Pukulan yang masih melayang saat pemain jatuh atau ronde berakhir dibuang, dan stamina-nya tidak dikembalikan.

### Menang angka

Kalau ronde 3 selesai tanpa KO, pemenang adalah yang mengumpulkan total damage lebih besar ke lawan. Kalau sama persis, hasilnya seri.

## 10. Kejujuran dan kualitas data

Server membuang frame pose yang:
- waktunya sama dengan atau mundur dibanding frame sebelumnya dari pemain yang sama;
- punya panjang lengan atas atau bawah lebih dari 1,5 kali hasil kalibrasi dan lebih dari 0,4 m (tanda deteksi pose kacau).

Frame yang hidung atau salah satu bahunya punya `v` di bawah 0,5 dianggap tidak terlacak: tidak masuk detektor pukulan, dan posisi kepala pemain dianggap kosong (`null`). Browser memakai penyaring yang sama (`createPlayerFeed`) untuk latihan.

Kalau sendi utama (hidung dan kedua bahu) tidak terbaca selama 5 detik berturut-turut, pertandingan dijeda untuk kedua pemain sampai 30 detik. Lewat dari itu, pemain yang hilang dinyatakan kalah.

## 11. Mode latihan

Sesi 60 detik, dimulai setelah kalibrasi dan hitung mundur 3 detik. Semua angka di bagian ini ada di `RULES.practice`.

### Target

Satu target tampil pada satu waktu, digambar di atas video sendiri seperti sarung pad pelatih. Posisinya memakai ruang badan penyerang, sama dengan `aimX` dan `aimY` di bagian 4:

- lajur: kiri `x` = −0,6 S, tengah `x` = 0, kanan `x` = +0,6 S;
- tinggi: kepala `y` = 0,3 S di atas garis bahu, badan `y` = −0,8 S.

Kiri dan kanan adalah kiri dan kanan pemain sendiri. Video sendiri ditampilkan seperti cermin, jadi kiri pemain juga tampil di kiri layar.

| Jenis | Warna | Posisi yang mungkin |
| --- | --- | --- |
| Lurus | putih | kepala, tiga lajur |
| Hook | kuning | kepala tengah, badan tengah |
| Uppercut | biru | kepala tengah |

Jenis dipilih acak dengan peluang sama, lalu posisi dipilih acak dari kolom kanan.

Target kena kalau ketiga syarat ini terpenuhi:
1. jenis pukulan sama dengan jenis target;
2. zona sama, dengan zona pukulan ditentukan seperti bagian 5 (`aimY` ≥ −0,3 berarti kepala);
3. khusus pukulan lurus: lajur kiri harus tangan kiri, lajur kanan harus tangan kanan, lajur tengah boleh keduanya.

Hook dan uppercut cukup memenuhi syarat 1 dan 2, karena saat pukulan melengkung terdeteksi tangan sudah berpindah 1,2 S dan titik akhirnya tidak menggambarkan arah bidikan.

Target hilang setelah 1,2 detik. Target berikutnya muncul 0,3 detik setelah target sebelumnya kena atau hilang.

Poin target = 10 + bonus kecepatan, dengan bonus = round(5 × (1 − waktu reaksi / 1200 ms)), minimal 0.

Contoh: target muncul di detik 0,3 dan kena di detik 0,6. Waktu reaksi 300 ms, bonus = round(5 × 0,75) = round(3,75) = 4, jadi poinnya 14.

Pukulan yang tidak mengenai target tetap dihitung sebagai pukulan dilempar, untuk akurasi.

### Hindari!

Tanda pertama muncul 8 sampai 12 detik (acak) setelah sesi mulai. Tanda berikutnya muncul 8 sampai 12 detik setelah tanda sebelumnya. Arahnya acak: kiri, kanan, atau atas.

Pemain punya waktu 1 detik. Begitu satu frame memenuhi syarat di bawah, tanda langsung dinilai berhasil; kepala boleh langsung kembali ke tengah:

| Pukulan datang dari | Berhasil kalau |
| --- | --- |
| kiri | `x` ≥ 0,6 (slip ke kanan) atau duck (`y` ≤ −0,6) |
| kanan | `x` ≤ −0,6 (slip ke kiri) atau duck |
| atas | \|`x`\| ≥ 0,6 (slip ke mana saja) atau duck |

Kalau sampai 1 detik tidak ada frame yang memenuhi syarat, dianggap gagal. Berhasil +15, gagal −10. Tanda yang penilaiannya akan jatuh setelah sesi selesai tidak dimunculkan. Skor boleh negatif.

### Tahan!

Serangan beruntun mulai 2,5 detik setelah tanda "Hindari!" dinilai. Isinya 4 sampai 6 pukulan (acak) dengan jenis acak dan power 0,75. Pukulan pertama datang 1 detik setelah tanda muncul, berikutnya tiap 0,45 detik. Serangan yang tidak selesai sebelum sesi habis tidak dimunculkan. Target yang masih tampil ditarik tanpa dihitung terlewat, dan target baru tidak muncul selama serangan.

Setiap pukulan mengarah ke tengah kepala (`aimX` = 0) dan dinilai dengan aturan bagian 5:

| Hasil | Poin | Bar guard |
| --- | --- | --- |
| Tertahan guard | +3 | berkurang (bagian 3.3) |
| Meleset karena slip atau duck | +5 | tetap |
| Kena (tangan turun atau guard pecah) | −5 | tetap |

### Hasil

Layar hasil menampilkan skor, jumlah target muncul, target kena, pukulan dilempar, akurasi (target kena dibagi pukulan dilempar), rata-rata waktu reaksi, pukulan per menit, dan jumlah "Hindari!" berhasil dari total, serangan yang ditahan, dihindari, dan masuk, serta berapa kali guard pecah.
