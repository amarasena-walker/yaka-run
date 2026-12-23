import './styles/main.css';
import { GameManager } from './core/GameManager';
import { UIManager } from './ui/UIManager';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const uiRoot = document.getElementById('ui-root') as HTMLElement | null;

if (!canvas || !uiRoot) {
  throw new Error('Required DOM containers #game-canvas or #ui-root are missing.');
}

const gameManager = new GameManager(canvas);
new UIManager(uiRoot, gameManager);

// Expose read-only debug/QA handle on window for diagnostics
(window as unknown as { __SUGATHADASA_GAME__?: GameManager }).__SUGATHADASA_GAME__ = gameManager;
