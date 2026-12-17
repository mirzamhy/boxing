export type Route =
  | { name: 'home' }
  | { name: 'practice' }
  | { name: 'avatar' }
  | { name: 'setup' }
  | { name: 'match' }
  | { name: 'lobby' }
  | { name: 'room'; code: string }
  | { name: 'notFound' };

export function matchRoute(path: string): Route {
  const p = path.replace(/\/+$/, '') || '/';
  if (p === '/') return { name: 'home' };
  if (p === '/latihan') return { name: 'practice' };
  if (p === '/avatar') return { name: 'avatar' };
  if (p === '/siap') return { name: 'setup' };
  if (p === '/tanding') return { name: 'match' };
  if (p === '/main') return { name: 'lobby' };
  const m = /^\/r\/([A-Za-z0-9]{6})$/.exec(p);
  if (m) return { name: 'room', code: m[1]!.toUpperCase() };
  return { name: 'notFound' };
}

// Setiap halaman mengembalikan fungsi bersih-bersih (hentikan kamera, animasi, listener).
export type Mount = (root: HTMLElement, route: Route) => () => void;

export function startRouter(root: HTMLElement, mount: Mount): void {
  let cleanup: (() => void) | null = null;

  const render = () => {
    cleanup?.();
    root.replaceChildren();
    cleanup = mount(root, matchRoute(location.pathname));
  };

  document.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[data-link]') : null;
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const next = a.pathname + a.search;
    if (next !== location.pathname + location.search) history.pushState(null, '', next);
    render();
  });
  window.addEventListener('popstate', render);
  render();
}
