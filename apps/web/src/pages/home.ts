const NICK_KEY = 'jotos.nama';

export function mountHome(root: HTMLElement): () => void {
  root.innerHTML = `
    <main class="home">
      <h1 class="title">Jotos</h1>
      <p class="lead">Adu jotos lewat kamera. Pukulanmu sungguhan, lawanmu juga.</p>
      <label class="field">
        <span>Nama panggilan</span>
        <input id="nick" maxlength="16" autocomplete="nickname" />
      </label>
      <nav class="actions" aria-label="Menu utama">
        <a class="btn btn-primary" href="/main" data-link>Main dengan teman</a>
        <a class="btn" href="/main" data-link>Cari lawan</a>
        <a class="btn" href="/tanding" data-link>Tanding lawan bot</a>
        <a class="btn" href="/siap" data-link>Siapkan ruang main</a>
        <a class="btn" href="/latihan?dasar" data-link>Belajar dasar</a>
        <a class="btn" href="/latihan" data-link>Latihan 60 detik</a>
      </nav>
    </main>`;

  const nick = root.querySelector<HTMLInputElement>('#nick')!;
  nick.value = localStorage.getItem(NICK_KEY) ?? '';
  const save = () => localStorage.setItem(NICK_KEY, nick.value.trim());
  nick.addEventListener('change', save);
  return () => nick.removeEventListener('change', save);
}
