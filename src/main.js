import './style.css';
import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { Chess3DGame } from './Chess3DGame.js';

inject();
injectSpeedInsights();

const game = new Chess3DGame(document.getElementById('canvas'), {
  statusEl: document.getElementById('status'),
  promotionEl: document.getElementById('promotion'),
  hintEl: document.getElementById('hint'),
  menuEl: document.getElementById('menu'),
  newGameBtn: document.getElementById('new-game'),
});

const menuMain = document.getElementById('menu-main');
const menuBot = document.getElementById('menu-bot');
let botColor = 'w';
let botDifficulty = 'easy';

function showMenuPanel(panel) {
  menuMain.classList.toggle('hidden', panel !== 'main');
  menuBot.classList.toggle('hidden', panel !== 'bot');
}

function wireChipGroup(container, attr, onSelect) {
  container.querySelectorAll('.menu-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      container.querySelectorAll('.menu-chip').forEach((c) => {
        c.classList.toggle('selected', c === chip);
      });
      onSelect(chip.dataset[attr]);
    });
  });
}

wireChipGroup(
  menuBot.querySelector('.menu-row'),
  'color',
  (v) => {
    botColor = v;
  },
);

wireChipGroup(
  menuBot.querySelectorAll('.menu-row')[1],
  'difficulty',
  (v) => {
    botDifficulty = v;
  },
);

document.querySelectorAll('[data-goto]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.goto;
    if (target === 'friend') {
      game.startGame({ mode: 'friend' });
      return;
    }
    if (target === 'bot-setup') {
      showMenuPanel('bot');
      return;
    }
    if (target === 'main') {
      showMenuPanel('main');
    }
  });
});

document.getElementById('start-bot').addEventListener('click', () => {
  game.startGame({
    mode: 'bot',
    humanColor: botColor,
    difficulty: botDifficulty,
  });
});

game.newGameBtn.addEventListener('click', () => game.openMenu());
