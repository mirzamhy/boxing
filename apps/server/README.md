# apps/server

Server Node 24 + `ws` (TypeScript).

Tugasnya:
- membuat room dengan kode 6 huruf dan link undangan;
- antrean lawan acak, daftar blokir, dan laporan pemain;
- meneruskan pesan signaling WebRTC (offer, answer, ICE) antar-pemain;
- menjadi wasit resmi: menerima frame pose, mendeteksi pukulan, menilai kena/meleset, mengatur HP, stamina, ronde, dan KO;
- di produksi, menyajikan hasil build `apps/web`.

Detail: [docs/arsitektur.md](../../docs/arsitektur.md).
