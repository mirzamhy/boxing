export function mountSoon(root: HTMLElement, text: string): () => void {
  root.innerHTML = `
    <main class="soon">
      <h1>Jotos</h1>
      <p></p>
      <a class="btn" href="/" data-link>Ke beranda</a>
    </main>`;
  root.querySelector('p')!.textContent = text;
  return () => {};
}
