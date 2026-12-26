# Konsep match 1 lawan 1: layar, jarak berdiri, dan ruang gerak

Status: bagian 1 (layar persiapan) sudah ada di `/siap`. Versi pertama bagian 2 sampai 4 (ring, kena secara bentuk, layar mata sendiri) sudah ada di `/tanding` melawan bot. Main online belum. Melengkapi `docs/konsep-match.md` (baca tell).

Tujuan: gerakan badan sungguhan punya arti sungguhan. Slip 23 cm benar-benar membuat sarung lawan lewat di samping kepala, maju selangkah benar-benar membuatmu masuk jarak pukul.

Semua angka di bawah memakai lebar bahu orang dewasa (jarak dua sendi bahu) **S ≈ 0,38 m** dan webcam laptop biasa (sudut pandang mendatar sekitar 70°, gambar 16:9).

## 1. Jarak berdiri dari kamera

| Ukuran | Nilai |
| --- | --- |
| Kamera | setinggi dada sampai dagu (sekitar 1,3 sampai 1,5 m dari lantai), menghadap lurus |
| Garis start | **2,0 m** dari kamera |
| Boleh maju sampai | 1,6 m (maju 40 cm) |
| Boleh mundur sampai | 2,4 m (mundur 40 cm) |
| Batas kiri dan kanan | 0,8 m dari tengah (sama dengan batas arena 2 S yang sudah ada) |
| Ruangan minimal | panjang 2,8 m dari kamera, lebar 1,8 m |

Kenapa 2,0 m: pada jarak itu kamera melihat selebar **2,8 m** dan setinggi **1,6 m**. Kepala sampai pinggul selalu masuk, tangan yang merentang ke samping masuk, dan masih ada sisa untuk slip, merunduk, maju, dan mundur.

Di gambar, lebar bahu pada jarak 2,0 m sekitar 0,14 lebar gambar. Dari angka ini game menebak jarakmu:

> jarak ≈ 0,38 ÷ (lebar bahu di gambar × 1,4)

Contoh: lebar bahu di gambar 0,127 → 0,38 ÷ 0,178 = **2,1 m**, pas.

### Penanda lantai (opsional tapi disarankan)

Tempel lakban di lantai: satu garis start di 2,0 m, dua garis pendek di 1,6 m dan 2,4 m, dan dua tanda samping di ±0,8 m. Hasilnya kotak 0,8 × 1,6 m: **ring pribadimu**. Lawan di rumahnya punya kotak yang sama.

### Layar persiapan (sebelum match)

1. "Taruh laptop setinggi dada." Tampil garis horizon; kepala harus di sepertiga atas gambar.
2. "Mundur sampai garis hijau." Angka jarak tampil langsung: 1,4 m merah, 1,8 sampai 2,2 m hijau.
3. "Rentangkan kedua tangan." Kedua pergelangan harus terbaca.
4. "Slip penuh ke kiri, lalu ke kanan. Merunduk." Kepala harus tetap di dalam gambar. Sekalian mengajarkan seberapa jauh slip yang dihitung.
5. "Maju satu langkah, mundur satu langkah." Memastikan maju-mundur terbaca.

Ruangan sempit (tidak bisa mundur 2,4 m): pilih **mode ruang sempit**, maju-mundur dimatikan dan jarak tetap di jarak jab.

### Yang sudah dibuat (`/siap`)

- Logika di `packages/shared/src/room.ts`, angka di `RULES.room`, tes di `packages/shared/test/room.test.ts`.
- Halaman `apps/web/src/pages/setup.ts`. Coba dengan rekaman: `/siap?video=/local/latihan-12des.mp4`.
- Setiap langkah harus ditahan: tinggi kamera 1 detik, jarak 1,5 detik, rentang tangan 0,5 detik, gerakan lain 0,2 detik.
- Syarat tinggi kamera: hidung di antara 12% dan 40% tinggi gambar, dan kedua pinggul terlihat.
- Rentang tangan: jarak kedua pergelangan minimal 3 S, dan keduanya masih di dalam gambar.
- Slip dan merunduk: kepala bergeser 0,6 S dari posisi saat jarak tercatat. Maju dan mundur: jarak berubah 0,25 m.
- Jarak memakai lebar bahu **terlebar dalam 0,5 detik terakhir**, lalu diperhalus. Badan yang sesaat menyamping (memukul, menoleh) membuat bahu terlihat sempit, dan tanpa ini jarak meloncat 1,4 sampai 4,6 m pada rekaman.
- Hasil disimpan di `localStorage` kunci `jotos.ruang`: `{distanceM, sempit, waktu}`.
- Perkiraan jarak menganggap sudut pandang kamera 70°. Kamera dengan sudut lebih lebar (misalnya 90°) akan membaca jarak lebih dekat dari aslinya. Belum ada pengaturan sudut kamera.
- Belum dicoba dengan kamera langsung di jarak 2 m.

## 2. Ring bersama di dalam game

Kedua pemain berdiri di rumah masing-masing, tapi di game mereka berdiri di satu ring dan saling berhadapan. Posisimu di ring diambil dari posisimu di kotak lantai, dalam **meter sungguhan**:

- geser ke samping 30 cm di rumah = geser 30 cm di ring;
- maju 30 cm di rumah = maju 30 cm ke arah lawan;
- merunduk 25 cm = kepala avatar turun 25 cm.

### Jarak dan jangkauan

Jarak awal antar kepala di ring: **1,1 m**. Jarak sekarang = 1,1 m − langkah majumu − langkah maju lawan (mundur dihitung negatif).

| Jarak antar kepala | Zona | Yang bisa kena |
| --- | --- | --- |
| lebih dari 1,2 m | **Jauh** | Tidak ada (aman, tapi tidak bisa menyerang) |
| 0,8 sampai 1,2 m | **Jarak jab** | Jab dan straight |
| kurang dari 0,8 m | **Dekat** | Semua, termasuk hook dan uppercut |

Contoh: kalian berdua di garis start → 1,1 m, jarak jab. Kamu maju 35 cm untuk hook → 0,75 m, zona dekat; hook-mu bisa kena, tapi kamu juga masuk jangkauan hook lawan. Lawan mundur 20 cm saat kamu maju → 0,95 m, hook-mu kependekan.

Ini membuat ada kerja kaki: masuk untuk menyerang, keluar untuk aman, seperti tinju sungguhan.

## 3. Pukulan dan menghindar secara fisik

Aturan kena dihitung dengan bentuk sungguhan di ring 3D, bukan hanya angka:

- Kepala = bola jari-jari 10 cm. Sarung = bola jari-jari 8,5 cm.
- Saat lawan **mulai** memukul (tarikan atau dorongan pertama), sasaran dikunci di posisi kepalamu saat itu. Pukulan **tidak mengejar** kepala.
- Jab dan straight: sarung bergerak lurus dari bahu ke sasaran.
- Hook: melengkung dari samping (sisi tangan yang memukul).
- Uppercut: naik dari bawah ke dagu.
- Kena kalau saat sarung sampai, jarak pusat sarung ke pusat kepala kurang dari 18,5 cm (10 + 8,5).

Akibatnya:

| Gerakan | Ukuran nyata | Hasil |
| --- | --- | --- |
| Slip | kepala geser 23 cm (0,6 S) | Jab lewat di samping kepala (23 > 18,5) |
| Slip setengah | 12 cm | Tetap kena, sarung menyerempet |
| Slip ke arah hook | | Masuk ke lengkungan, kena |
| Merunduk | kepala turun 23 cm | Jab dan hook lewat di atas |
| Merunduk saat uppercut | | Masuk ke jalur uppercut, kena |
| Mundur | jarak jadi lebih dari jangkauan | Pukulan kependekan, meleset |

Angka slip 0,6 S dan merunduk 0,6 S sama dengan aturan sekarang (`docs/mekanik.md` bagian 3.1), jadi deteksi yang sudah ada tetap dipakai. Yang baru hanya cara menilai kena: dari bentuk di ring, bukan dari jalur `aimX`.

**Jeda internet:** posisi kepalamu dinilai seperti yang kamu lihat di layarmu sendiri (dikurangi jeda internetmu, maksimal 120 ms). Kalau di layarmu sarung lawan lewat, hasilnya meleset.

## 4. Layar pertandingan

Sudut pandang **mata sendiri (FPS)**: kamera game ada di kepala avatarmu, menghadap lawan.

```
┌───────────────────────────────────────────────────────┐
│ [HP KAMU ██████████]   RONDE 2  1:12   [HP LAWAN █████] │
│ guard ███ stamina ███                  baca 42%         │
│                                                         │
│                    (avatar lawan,                        │
│                     badan sampai pinggul,                │
│                     label TELL kalau level pemula)       │
│                                                         │
│   (sarung kirimu)                     (sarung kananmu)   │
│ ┌──────────┐      ┌───────────────────┐                 │
│ │kamera    │      │   peta ring kecil │                 │
│ │kamu +    │      │   (dilihat atas)  │                 │
│ │rangka    │      └───────────────────┘                 │
│ └──────────┘                                            │
└───────────────────────────────────────────────────────┘
```

- **Avatar lawan** di tengah, ukurannya berubah sesuai jarak: makin dekat makin besar.
- **Sarungmu sendiri** di bawah kiri dan kanan, bergerak mengikuti tanganmu. Kalau guard turun, sarung hilang dari bawah layar, jadi kamu langsung sadar.
- **Kamera ikut kepalamu**: slip ke kanan = pandangan bergeser ke kanan, dan sarung lawan terlihat lewat di samping. Gerakan kamera diperhalus 70% supaya tidak pusing; ada pilihan "kamera tetap".
- **Peta ring kecil** di bawah tengah (dilihat dari atas):
  - dua titik (kamu dan lawan) dengan arah hadap;
  - pita jarak berwarna: abu = jauh, kuning = jarak jab, merah = dekat;
  - garis kotak lantaimu (±0,8 m) dan garis slip (±23 cm) di sekitar titikmu;
  - titikmu berkedip merah kalau mendekati batas kotak.
- **Kamera kamu** kecil di bawah kiri, dengan rangka, untuk cek apakah badanmu masih terbaca.
- Saat kena: layar sedikit terguncang ke arah pukulan, tepi layar merah sebentar. Saat menghindar: tulisan kecil "LEWAT" di sisi sarung lawan lewat.

## 5. Versi pertama: `/tanding` melawan bot

Coba dengan rekaman: `/tanding?video=/local/latihan-12des.mp4`. Tombol di beranda: **Tanding lawan bot**.

- **Mulai:** berdiri di garis start dengan badan sampai pinggul terlihat, tahan 30 frame. Lalu hitung mundur 3 detik dan satu ronde 90 detik.
- **Posisimu di ring** (`apps/web/src/pages/match.ts`):
  - geser kepala = (hidung − hidung saat mulai) ÷ S × 0,38 m, dibatasi ±0,8 m;
  - merunduk sama, dibatasi 0,6 m;
  - maju-mundur = perubahan jarak dari lebar bahu, dibatasi ±0,4 m;
  - jarak minimum ke bot 0,6 m (badan tidak bisa menembus lawan).
- **Aturan ring** (`packages/shared/src/ring.ts`, angka di `RULES.ring`):
  - zona jauh / jab / dekat;
  - pukulanmu: lurus sampai dari jarak jab, hook dan uppercut hanya dari dekat. Kalau tidak sampai, muncul "KEJAUHAN" atau "HOOK: MAJU DULU";
  - pukulan bot: jalur sarung dihitung secara bentuk seperti tabel di bagian 3.
- **Bot** (`packages/shared/src/bot.ts`, angka di `RULES.bot`):
  - diam 1,2 sampai 2,6 detik, lalu tell 350 ms dan pukulan 150 ms;
  - menjaga jarak 1,0 m: maju kalau kamu kabur, mundur kalau terlalu dekat;
  - dari jarak jab hanya memukul lurus; dari dekat 40% lurus, 35% hook, 25% uppercut;
  - menahan 35% pukulanmu saat dia sedang diam (damage × 0,2).
- **Tell bot** (`apps/web/src/match/bot-pose.ts`): kepalan ditarik (lurus), siku membuka (hook), tangan dan badan turun (uppercut).
- **Damage:** pukulanmu = damage dasar × power, × 1,5 kalau mendarat saat bot sedang tell atau memukul ("MENDARAT DULUAN!"), dan pukulan bot itu batal. Pukulan bot = damage dasar × 0,8, × 0,2 kalau guard-mu naik.
- **Layar** (`apps/web/src/match/scene.ts`):
  - kamera di mata dengan 70% penghalusan;
  - sarung merahmu selalu digambar di depan, dengan animasi bantuan pukulan;
  - layar bergetar dan tepinya merah saat kena;
  - bar HP, jam, "baca %" (pukulan bot yang kamu hindari);
  - peta ring dengan pita merah dan kuning, garis kotak lantai, titikmu berkedip putih di dekat batas;
  - kamera kecil di pojok kiri bawah.
- **Model petinju** dipisah ke `apps/web/src/avatar/boxer.ts`, dipakai oleh `/avatar` dan `/tanding`. Bot digerakkan dengan titik buatan (`applyPoints`), bukan kamera.
- **Bot terdorong dan jatuh** (`apps/web/src/match/react.ts`): pukulan dengan damage 7 ke atas mendorong bot mundur paling jauh 0,4 m, dan bot jatuh telentang saat KO. Hanya tampilan, nyawa dan jarak tidak berubah. Rinciannya di `docs/avatar.md`.
- **Kuda-kuda dan pukulan bot** (`apps/web/src/match/bot-pose.ts`): orthodox, dengan bentuk jab, straight, hook, dan uppercut dari studi tinju. Sarung pemain ikut melengkung saat hook dan naik saat uppercut (`player-glove.ts`). Rinciannya di `docs/avatar.md`.
- **Belum:** pilihan "kamera tetap", stamina dan guard pecah di tanding, beberapa ronde, knockdown (jatuh lalu bangun lagi), bot yang menghindar, dan main online.

## 6. Yang perlu dibuat (urutan)

1. **Layar persiapan jarak** (bagian 1): perkiraan jarak dari lebar bahu, cek rentang tangan, slip, dan langkah. Bisa dicoba sendiri.
2. **Langkah maju-mundur** dari perubahan lebar bahu, dalam meter. Uji dengan rekaman.
3. **Ring 3D dan penilaian kena secara bentuk** (bagian 3) di `packages/shared`, dites dengan angka.
4. **Layar FPS + peta ring** dengan lawan bot (avatar yang memutar pukulan dan tell), supaya bisa dimainkan sendirian.
5. Ruang online dengan dua pemain.
