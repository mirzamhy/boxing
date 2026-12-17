# Konsep virtual match: baca tell, mendarat duluan

Status: konsep, belum dibuat. Menggantikan usulan lama "peringatan 0,6 detik dari kiri/kanan".

## Masalah yang mau diselesaikan

| | Waktu |
| --- | --- |
| Pukulan berjalan sampai kena (`RULES.hit.travelMs`) | 150 ms |
| Waktu reaksi manusia (lihat, putuskan, bergerak) | sekitar 200 ms |
| Jeda internet ke lawan | 50 sampai 150 ms |

Artinya kalau pemain menunggu sarung lawan bergerak lalu menghindar, dia **selalu terlambat**, walaupun internetnya bagus. Game terasa tidak adil: "aku sudah menghindar tapi tetap kena".

Petinju sungguhan juga mengalami ini, dan solusinya bukan reaksi lebih cepat, melainkan **membaca tanda sebelum pukulan** (tell). Contoh tell:
- kepalan ditarik ke belakang sedikit sebelum memukul,
- siku terbuka ke samping (hook mau datang),
- bahu turun atau badan merendah (uppercut mau datang),
- kaki depan melangkah maju / badan mendekat.

Setiap orang punya tell sendiri dan biasanya mengulanginya. Yang membacanya bisa menghindar atau **memukul duluan**.

Kamera kita sudah membaca semua titik ini. Jadi game bisa dibangun di sekitar tell: menang bukan karena refleks paling cepat, tapi karena paling jeli.

## Tiga aturan untuk pemain

1. **Lihat dada lawan, bukan sarungnya.** Dari dada, kedua bahu dan kedua siku terlihat sekaligus.
2. **Cari tell-nya.** Gerakan kecil yang selalu muncul sebelum dia memukul.
3. **Mendarat duluan.** Begitu tell terlihat, lempar jab. Tangan belakang tetap di dagu.

Tiga aturan ini jadi isi mode belajar, dan semua fitur di bawah mengajarkan atau memberi hadiah untuknya.

## 1. Tampilan pertandingan

- Lawan tampil sebagai **avatar petinju 3D** (`docs/avatar.md`), bukan video. Yang dikirim lewat internet hanya titik pose, sekitar 30 kali per detik.
- Kamera 3D di belakang bahu kita, sedikit rendah: lawan menghadap kita, dan sarung kita sendiri tampak samar di depan layar (seperti melihat dari mata sendiri, tapi masih kelihatan badan lawan utuh).
- Video kamera sendiri kecil di pojok, untuk cek posisi dan batas arena.
- Tayangan ulang (replay) memakai kamera samping, karena jarak pukulan paling jelas dari samping.

Karena avatar lawan digerakkan pose aslinya, **tell lawan ikut terlihat** di avatar: tarikan kepalan, siku membuka, dan bahu turun muncul 100 sampai 300 ms sebelum pukulan tercatat. Itu waktu yang cukup untuk bereaksi.

## 2. Deteksi tell

Setiap frame, untuk setiap tangan, dihitung empat tanda (semua dalam S, dibanding posisi guard pemain itu sendiri):

| Tanda | Cara ukur | Biasanya sebelum |
| --- | --- | --- |
| Kepalan ditarik | pergelangan mundur atau turun lebih dari 0,3 S dari posisi guard | jab, straight |
| Siku membuka | siku bergeser keluar lebih dari 0,3 S | hook |
| Bahu turun | garis bahu miring atau hidung turun lebih dari 0,25 S | uppercut |
| Maju | lebar bahu bertambah lebih dari 8% (badan mendekat ke kamera) | semua |

**Profil tell** dibuat selama pertandingan: setiap kali pukulan tercatat, simpan tanda apa yang muncul dalam 400 ms sebelumnya. Tanda yang paling sering muncul sebelum satu jenis pukulan adalah tell pemain itu.

Contoh: dari 12 hook kanan, 9 di antaranya didahului siku kanan membuka sekitar 220 ms sebelumnya. Tell-nya: "siku kanan membuka → hook kanan", 9 dari 12 kali (75%).

## 3. Bantuan sesuai level

| Level | Yang tampil di avatar lawan |
| --- | --- |
| Pemula | Begitu tanda muncul: label kuning **TELL** di bagian badan itu, dan tulisan "Tangan kanan datang" |
| Menengah | Hanya bagian badan itu yang menyala sebentar, tanpa tulisan |
| Pro | Tidak ada bantuan; avatar saja |

Level bisa dipilih per pertandingan. Main dengan teman: kedua pemain memakai level yang sama.

## 4. Aturan baru yang memberi hadiah untuk membaca

- **Counter (mendarat duluan).** Kalau pukulanmu tercatat dalam 400 ms setelah tell lawan muncul dan **sebelum** pukulan lawan tercatat, pukulanmu dapat damage ×1,5, dan pukulan lawan yang sedang disiapkan dibatalkan (dia "terpotong").
- **Hindar tepat waktu.** Slip atau duck yang dimulai setelah tell dan sebelum pukulan lawan kena: tidak kena, dan lawan kehilangan 10 stamina karena pukulannya meleset.
- **Hindar asal-asalan tidak dapat bonus.** Slip yang dimulai sebelum ada tell tetap bisa menghindar, tapi tanpa bonus, supaya pemain tidak goyang terus.
- **Adil untuk jeda internet.** Server memutuskan kena atau tidak memakai posisi kepala penerima saat pukulan sampai, **dikurangi jeda internetnya** (maksimal 120 ms). Jadi kalau di layarmu kamu sudah menghindar, hasilnya dihitung menghindar.

## 5. Umpan balik setelah setiap kena

Setelah pukulan kena, muncul dua bar kecil (seperti stopwatch):

```
PUKULAN LAWAN  ███████        0,15 dtk
REAKSIMU       ██████████     0,24 dtk   TERLAMBAT
TELL-NYA       siku kanan membuka, 0,22 dtk sebelum pukulan
```

Pemain langsung paham kenapa kena: bukan karena lambat, tapi karena menunggu sarung. Bacaan untuk pertandingan:

- **Baca %** di pojok layar = berapa pukulan lawan yang kamu hindari, tahan, atau potong sebelum kena. Contoh: 7 dari 20 pukulan = 35%. Naik terus selama kamu menemukan tell-nya.

## 6. Istirahat antar ronde (20 detik)

Ronde tetap 3 × 90 detik (`RULES.match`). Saat istirahat:
1. **Tell lawan** yang paling sering muncul ronde ini, dengan replay 2 detik dari kamera samping. Contoh: "Hook kanan selalu diawali siku membuka (9 dari 12)."
2. **Tell kamu sendiri**, supaya kamu bisa menghilangkannya. Contoh: "Sebelum jab, tanganmu turun dulu (×6)."
3. Garis waktu ronde dengan tanda setiap pukulan, kena, dan counter.

Ini yang membuat pemain mau main lagi: ada sesuatu yang bisa diperbaiki, bukan cuma menang atau kalah.

## 7. Mode belajar baru: "Cari tell"

Lawan bot dengan satu tell yang sengaja jelas, lalu makin samar:

| Tahap | Bot | Tugas pemain |
| --- | --- | --- |
| 1 | Tell besar, label TELL tampil | Slip begitu label muncul, 5 kali |
| 2 | Tell besar, tanpa label | Slip sebelum pukulan, 5 kali |
| 3 | Tell kecil, dua jenis pukulan | Counter jab setelah tell, 5 kali |
| 4 | Tell acak dari 3 jenis | Baca % minimal 60% dalam 60 detik |

Bot cukup memutar animasi tulang yang sudah ada di avatar (tell → pukulan), jadi tidak perlu pemain kedua.

## Urutan pembuatan yang disarankan

1. Deteksi tell dan profil tell di `packages/shared` (murni, bisa dites dengan rekaman pose).
2. Bot lawan avatar dan mode "Cari tell" di latihan. Bisa dicoba sendirian.
3. Bar reaksi setelah kena dan Baca %.
4. Aturan counter dan hindar tepat waktu di mesin mekanik, lalu `docs/mekanik.md`.
5. Ruang online (F3/F4) dengan avatar dan kompensasi jeda internet.
