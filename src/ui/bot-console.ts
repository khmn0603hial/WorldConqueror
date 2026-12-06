import type { AtlasApp } from '../app';
import { chooseCountry } from '../game';

export function bindBotConsole(app: AtlasApp) {
  const console = document.querySelector<HTMLFormElement>('#bot-console')!;
  const input = console.querySelector('input')!;
  const output = console.querySelector('output')!;
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.code !== 'Backquote' && !(event.code === 'Escape' && !console.hidden)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      console.hidden = !console.hidden;
      if (!console.hidden) input.focus();
    },
    true,
  );
  console.addEventListener('submit', (event) => {
    event.preventDefault();
    const match = /^tag(?:\s+([\w-]+)|\(([\w-]+)\))$/i.exec(input.value.trim());
    if (!match || !app.ctx.construction.nationId) {
      output.textContent = '게임 중 tag GER 또는 tag(GER) 형식으로 입력하세요.';
      return;
    }
    const id = (match[1] ?? match[2]).toUpperCase();
    try {
      app.ctx.ui.saved = chooseCountry(app.ctx.ui.game, app.ctx.world, id);
      app.start(true);
      input.value = '';
      console.hidden = true;
    } catch {
      output.textContent = `플레이할 수 없는 국가 코드 · ${id}`;
    }
  });
}
