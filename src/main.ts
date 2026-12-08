import './style.css';
import { PixelParadoxGame } from './engine/game';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas');
  const uiRoot = document.getElementById('ui-root');

  if (!(canvas instanceof HTMLCanvasElement) || !(uiRoot instanceof HTMLElement)) {
    throw new Error('Missing #game-canvas or #ui-root element in index.html');
  }

  const game = new PixelParadoxGame(canvas, uiRoot);
  game.start();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
