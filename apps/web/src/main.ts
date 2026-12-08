import './styles/tokens.css';
import './styles/base.css';
import './styles/screens.css';
import { mountHome } from './pages/home';
import { mountPractice } from './pages/practice';
import { mountSoon } from './pages/soon';
import { startRouter, type Route } from './router';

function mount(root: HTMLElement, route: Route): () => void {
  switch (route.name) {
    case 'home':
      return mountHome(root);
    case 'practice':
      return mountPractice(root);
    case 'lobby':
    case 'room':
      return mountSoon(root, 'Main online segera hadir.');
    case 'notFound':
      return mountSoon(root, 'Halaman tidak ditemukan.');
  }
}

startRouter(document.getElementById('app')!, mount);
