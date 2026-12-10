import { releaseAiDeployment } from '../engine/deployment-control';
import { seedBorderDefense } from '../engine/scenario-defense';
import { ensureConsoleNation, grantLatestEquipment, unlockAllResearch } from '../engine/console-cheats';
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
    const match = /^(tag|gun|tec)(?:\s+([\w-]+)|\s*\(([\w-]+)\))$/i.exec(input.value.trim());
    if (!match || !app.ctx.construction.nationId) {
      output.textContent = '게임 중 tag GER · gun GER · tec GER 형식으로 입력하세요.';
      return;
    }
    const requested = (match[2] ?? match[3]).toUpperCase();
    const id = app.ctx.world.countries.find((country) => country.id.toUpperCase() === requested)?.id;
    const command = match[1].toLowerCase();
    if (!id) {
      output.textContent = `존재하지 않는 국가 코드 · ${requested}`;
      return;
    }
    const store = app.ctx.construction;
    if (command !== 'tag') {
      store.editGovernment(
        (s) => (command === 'gun' ? grantLatestEquipment(s, id) : unlockAllResearch(s, id)),
        'automatic',
      );
      output.textContent = command === 'gun' ? `${id} 최신 장비 지급` : `${id} 전체 기술 완료`;
      input.select();
      return;
    }

    const previous = store.nationId;
    try {
      store.editGovernment((s) => ensureConsoleNation(s, id, true), 'automatic');
      app.ctx.ui.saved = chooseCountry(app.ctx.ui.game, app.ctx.world, id, true);
      app.start(true);
      if (previous && previous !== id && store.nationId === id)
        store.editGovernment(
          (s) => seedBorderDefense(releaseAiDeployment(s, id), store.context, id, previous),
          'automatic',
        );
      input.value = '';
      console.hidden = true;
    } catch {
      output.textContent = `플레이할 수 없는 국가 코드 · ${id}`;
    }
  });
}
