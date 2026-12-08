# Jotos

Game tinju online di browser. Kamera membaca gerak badan pemain (pukulan, guard, menghindar), lalu dua pemain beradu lewat video kamera asli. Pukulan dinilai oleh server: kena kalau kepala lawan ada di jalur pukulan dan tidak tertutup guard.

Status: tahap perencanaan. Belum ada kode yang bisa dijalankan.

## Dokumen

| Dokumen | Isi |
| --- | --- |
| [docs/prd.md](docs/prd.md) | Kebutuhan produk: tujuan, pengguna, fitur, batasan, ukuran keberhasilan |
| [docs/mekanik.md](docs/mekanik.md) | Aturan main lengkap: kalibrasi, deteksi pukulan, guard, menghindar, damage, stamina, ronde, KO |
| [docs/gaya-web.md](docs/gaya-web.md) | Gaya visual, halaman, HUD, efek, suara, tata letak layar |
| [docs/arsitektur.md](docs/arsitektur.md) | Desain teknis: komponen, alur data, protokol pesan, keamanan |
| [docs/roadmap.md](docs/roadmap.md) | Fase pengerjaan F0 sampai F7 beserta syarat selesai |
| [docs/plans/](docs/plans/) | Rencana langkah-demi-langkah per fase |

## Struktur folder

```
boxing/
├── apps/
│   ├── web/          Klien browser: kamera, pose, video, HUD (Vite + TypeScript)
│   └── server/       Server Node: room, antrean, signaling WebRTC, wasit pertandingan
├── packages/
│   └── shared/       Kode bersama: tipe pose, kalibrasi, detektor pukulan, aturan wasit
└── docs/             PRD, mekanik, gaya web, arsitektur, roadmap, rencana
```

Aturan mekanik ada di `packages/shared` supaya server (wasit resmi) dan browser (umpan balik instan, mode latihan) memakai kode yang sama persis.
