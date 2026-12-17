import './styles/tokens.css';
import './styles/base.css';
import './styles/screens.css';
import { mountHome } from './pages/home';
import { mountPractice } from './pages/practice';
import { mountSetup } from './pages/setup';
import { mountSoon } from './pages/soon';
import { startRouter, type Route } from './router';

function mount(root: HTMLElement, route: Route): () => void {
  switch (route.name) {
    case 'home':
      return mountHome(root);
    case 'practice':
      return mountPractice(root);
    case 'setup':
      return mountSetup(root);
    case 'match':
      return mountLazy(root, () => import('./pages/match').then((m) => m.mountMatch));
    case 'avatar':
      return mountLazy(root, () => import('./pages/avatar').then((m) => m.mountAvatar));
    case 'lobby':
    case 'room':
      return mountSoon(root, 'Main online segera hadir.');
    case 'notFound':
      return mountSoon(root, 'Halaman tidak ditemukan.');
  }
}

// Three.js besar, jadi halaman avatar baru diunduh saat dibuka.
function mountLazy(root: HTMLElement, load: () => Promise<(root: HTMLElement) => () => void>): () => void {
  let cleanup: (() => void) | null = null;
  let gone = false;
  void load().then((mount) => {
    if (!gone) cleanup = mount(root);
  });
  return () => {
    gone = true;
    cleanup?.();
  };
}

startRouter(document.getElementById('app')!, mount);
