# packages/shared

Kode TypeScript murni tanpa akses DOM atau jaringan, dipakai server dan browser:

- `pose.ts` tipe frame pose dan sendi;
- `calibration.ts` kalibrasi ukuran badan pemain;
- `body.ts` posisi kepala dan deteksi guard;
- `punch.ts` detektor pukulan (lurus, hook, uppercut);
- `rules.ts` angka aturan main;
- `resolve.ts` penilaian kena/meleset dan damage;
- `match.ts` wasit pertandingan (HP, stamina, ronde, KO);
- `protocol.ts` bentuk pesan antara klien dan server.

Semua waktu dimasukkan sebagai argumen (tidak memanggil `Date.now()`), jadi setiap aturan bisa diuji dengan Vitest.

Aturan lengkap: [docs/mekanik.md](../../docs/mekanik.md).
