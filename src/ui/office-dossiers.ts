import { nationalLeader } from '../engine/national-leader';
import { germanFocusPanel } from './german-focus';
import { germanFocusProgress } from './focus-progress';
import { colonialPanel } from './colonial';
import { warSupport } from '../engine/bot-technology';
import { refreshDiplomacy } from './diplomacy';
import { armyPanel } from './army';
import { currentModel, equipmentCategoryLabel, inventoryByModel, modelLabel } from './production-models';
import { refreshResearchMap, researchDossier } from './research-dossier';
import { nationEffects } from './nation-effects';
import { characterDossier } from './characters-dossier';
import { legitimacyGrowth } from '../engine/regional-politics';
import { historyPanel } from './political-events';
import { updateMarkup } from './update-markup';
import { feeCost, fees, lineMaintenancePerDay, maintenancePerDay } from '../engine/treasury';
import { politicalSupport } from './political-support';
import { governmentPanel } from './government-dossier';
import type { UiContext } from './context';
import { emptyProduction, productionPlan, equipment } from '../engine/production';
import { currencyIncome, effectiveTradeDeals } from '../engine/resources';
import { RESOURCE_VISUALS } from '../data/resources';
import type { EquipmentType } from '../types/production';
import { EQUIPMENT } from '../types/production';
import { escape, icon } from './icons';
export function cashFlow(ctx: UiContext, id: string) {
  const game = ctx.construction.resourceGame;
  const lines = [`민간 세입 +${currencyIncome(id, game).toFixed(1)}/일`];
  for (const deal of effectiveTradeDeals(game)) {
    if (deal.importerId !== id && deal.exporterId !== id) continue;
    const outgoing = deal.importerId === id;
    const partner = ctx.index.countries.get(outgoing ? deal.exporterId : deal.importerId)?.name ?? '';
    lines.push(
      `${partner} · ${RESOURCE_VISUALS[deal.resourceType].name} ${outgoing ? '−' : '+'}${(deal.efficiency * deal.paidCurrencyPerDay).toFixed(1)}/일`,
    );
  }
  const upkeep = maintenancePerDay(game.construction, id);
  if (upkeep) lines.push(`생산라인 유지 −${upkeep.toFixed(2)}/일`);
  const totals = game.resources.nations[id]?.feeTotals;
  const labels = {
    construction: '건설 예약',
    constructionUpkeep: '공사 운영비',
    trade: '계약 수수료',
    line: '생산라인 개설·전환',
    assignment: '공장 추가 배정',
    maintenance: '생산라인 유지',
    lobby: '무소속 로비',
    legislation: '법안 통과',
    politicalAction: '정치 협상',
    fiscalPolicy: '재정 정책',
    crisisRelief: '위기 대응',
  };
  for (const kind of Object.keys(fees) as (keyof typeof fees)[]) {
    const paid = totals?.[kind] ?? 0;
    if (paid) lines.push(`${labels[kind]} 누계 −${paid.toFixed(1)}`);
  }
  return lines;
}
export function refreshOffice(ctx: UiContext) {
  refreshResearchMap(ctx);
  const root = document.querySelector<HTMLElement>('#office-dossier');
  const id = ctx.construction.nationId;
  if (!root || !id) return;
  const game = ctx.construction.resourceGame;
  const nation = game.resources.nations[id];
  const tab = ctx.ui.tab;
  if (tab === 'focus') updateMarkup(root, germanFocusPanel(ctx, id));
  else if (tab === 'diplomacy' || tab === 'factions') refreshDiplomacy(ctx, root, id);
  else if (tab === 'occupation')
    updateMarkup(root, colonialPanel(ctx, id) || '<h2>점령지</h2><p>점령 중인 지역이 없습니다.</p>');
  else if (tab === 'army') updateMarkup(root, armyPanel(ctx, id));
  else if (tab === 'research') {
    updateMarkup(root, researchDossier(ctx, id));
  } else if (tab === 'characters') {
    updateMarkup(root, characterDossier(ctx, id));
  } else if (tab === 'events') {
    updateMarkup(root, historyPanel(ctx, id));
  } else if (tab === 'politics') {
    updateMarkup(root, governmentPanel(ctx, id, true));
  } else if (tab === 'warehouse') {
    updateMarkup(root, `<h2>${icon('warehouse')} 비축물</h2>` + warehouseCards(ctx, id));
  } else if (tab === 'economy') {
    updateMarkup(
      root,
      `<h2>${icon('currency')} 경제</h2><p>국고 ${nation.treasury.toFixed(1)}</p><ul>${cashFlow(ctx, id)
        .map((x) => `<li>${escape(x)}</li>`)
        .join('')}</ul>` + governmentPanel(ctx, id, false),
    );
  } else if (tab === 'nation') {
    const politics = game.construction.politics?.[id];
    const legitimacy = politics?.legitimacy ?? 75;
    const growth = Math.round((legitimacyGrowth(legitimacy) - 1) * 100);
    const effects = nationEffects(ctx, id);
    const key = JSON.stringify([
      effects,
      game.construction.germanFocus?.active,
      game.construction.germanFocus?.active ? Math.floor(game.construction.tick / 4) : 0,
      politics?.popularity,
      legitimacy,
      nationalLeader(game.construction, id),
      warSupport(game.construction, id),
      politics?.appointments,
      game.construction.economy?.[id]?.inflation,
      game.construction.nations[id]?.unemployment,
    ]);
    if (root.dataset.law === key) return;
    root.dataset.law = key;
    updateMarkup(
      root,
      `<h2>${icon('flag')} 국가</h2>${id === 'GER' ? `<section class="nation-focus"><h3>국가중점</h3>${germanFocusProgress(ctx)}<button data-open-focus>${icon('target')} 중점 선택</button></section>` : ''}<p>전쟁 지지도 ${warSupport(game.construction, id)}%</p>${politicalSupport(ctx, id)}<p>지도자 · ${nationalLeader(game.construction, id)}</p>${effects}<p>${icon('flag')} 정당성 ${legitimacy.toFixed(1)}/100 · 집권당 지지율 증가 ${growth >= 0 ? '+' : ''}${growth}%</p>`,
    );
  } else if (tab === 'production') {
    const state = game.construction.production ?? emptyProduction();
    const plan = productionPlan(id, game, state);
    const unfunded = nation.treasury + 1e-9 < maintenancePerDay(game.construction, id) / 4;
    if (!root.querySelector('#equipment-options'))
      root.innerHTML = `<h2>${icon('lever')} 생산</h2><button data-production-map>자원 지도</button><section class="equipment-picker"><h3>장비</h3><p id="production-fees"></p><div class="equipment-catalog-tabs" role="group" aria-label="장비 세대"><button data-production-catalog="current">신형 장비</button><button data-production-catalog="legacy">구식 장비</button></div><div id="equipment-options"></div></section><div id="production-lines"></div>`;
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-production-catalog]'))
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.productionCatalog === (ctx.ui.productionCatalog ?? 'current')),
      );
    root.querySelector('#production-fees')!.textContent =
      `개설·전환 ¤${feeCost(game.construction, id, 'line').toFixed(1)} · 공장 추가 ¤${feeCost(game.construction, id, 'assignment').toFixed(1)} · 유지 ¤${feeCost(game.construction, id, 'maintenance').toFixed(2)}/일(배정 공장당)`;
    const options = root.querySelector('#equipment-options')!;
    const cards = equipmentCards(ctx, id);
    if ((options as HTMLElement).dataset.rendered !== cards) {
      updateMarkup(options, cards);
      (options as HTMLElement).dataset.rendered = cards;
    }
    const body = root.querySelector<HTMLElement>('#production-lines')!;
    const markup = `${unfunded ? '<p class="negative">화폐 부족 · 생산 중지</p>' : ''}<p>가용 병기창 ${plan.factories.length - plan.used}/${plan.factories.length} · 가용 조선소 ${plan.yards.length - plan.usedYards}/${plan.yards.length} · 발전소 +20% 적용 ${plan.factories.filter((x) => x > 1).length}개</p>
      <p>${(['STEEL', 'OIL', 'RARE_METALS'] as const)
        .map((r) => {
          const n = plan.ledger[r].net - plan.demand[r];
          return `<span class="${n < 0 ? 'negative' : 'positive'}">${RESOURCE_VISUALS[r].name} ${n >= 0 ? '+' : ''}${n.toFixed(1)}/일</span>`;
        })
        .join(' · ')} · 병력 ${(nation.militaryManpower ?? 0).toLocaleString('ko-KR')}명</p>
      ${plan.lines
        .map(
          (
            { line, daily, coverage, efficiency },
            i,
          ) => `<article class="trade-row"><b>${icon('resources')} <select data-retool="${line.id}" aria-label="생산 병기">${EQUIPMENT.map((k) => `<option value="${k}" ${k === line.equipmentType ? 'selected' : ''}>${equipmentCategoryLabel(k)}</option>`).join('')}</select></b><p class="production-model"><output class="daily-production" aria-label="하루 생산량">${(unfunded ? 0 : daily).toFixed(1)} ${line.equipmentType === 'CONVOY' ? '척' : ['ARMOR', 'FIGHTER', 'BOMBER'].includes(line.equipmentType) ? '대' : '개'}/일</output>${escape(modelLabel(id, line.equipmentType, line.modelLevel ?? 1))}
      ${
        (line.modelLevel ?? 1) < currentModel(game.construction, id, line.equipmentType)
          ? `<span class="negative">구형 장비</span> <button data-line="${line.id}" data-op="upgrade">신형 전환 · ¤${feeCost(game.construction, id, 'line').toFixed(1)}</button>`
          : ''
      }</p><div class="trade-quantity"><button data-line="${line.id}" data-op="minus" data-hint="공장 1개를 반환하고 규모 페널티를 줄임" aria-label="공장 빼기" ${line.assignedFactories ? '' : 'disabled'}>−</button><output>${line.assignedFactories}</output><button data-line="${line.id}" data-op="plus" data-hint="가용 공장과 화폐 ${feeCost(game.construction, id, 'assignment').toFixed(1)} 필요 · 생산량은 늘고 공장당 효율은 감소" aria-label="공장 추가" ${(line.equipmentType === 'CONVOY' ? plan.usedYards < plan.yards.length : plan.used < plan.factories.length) ? '' : 'disabled'}>+</button><button data-line="${line.id}" data-op="down" data-hint="자원과 공장 배정 순위를 한 칸 내림" aria-label="우선순위 내리기" ${i + 1 < plan.lines.length ? '' : 'disabled'}>↓</button><button data-line="${line.id}" data-op="remove" data-hint="라인 폐쇄 · 배정 공장 반환 · 누적 생산력 소멸" aria-label="라인 폐쇄">×</button></div><div class="striped-progress" data-hint="숙련도 ${Math.round(line.efficiency * 100)}% · 공장 2개째부터 규모 페널티 · 적용 효율 ${Math.round(efficiency * 100)}%"><i style="width:${efficiency * 100}%"></i><b>${Math.round(efficiency * 100)}%</b></div><p class="line-maintenance">유지비 ¤${lineMaintenancePerDay(game.construction, line).toFixed(2)}/일${unfunded && line.assignedFactories ? ' · 화폐 부족 · 생산 중지' : ''}</p><p>${(['STEEL', 'OIL', 'RARE_METALS'] as const).map((r, j) => (equipment[line.equipmentType].needs[j] ? `<span title="${RESOURCE_VISUALS[r].name} · 실제 소비 / 필요량">${icon(r.toLowerCase())} ${(unfunded ? 0 : equipment[line.equipmentType].needs[j] * line.assignedFactories * coverage).toFixed(1)}/${equipment[line.equipmentType].needs[j] * line.assignedFactories}</span>` : '')).join(' · ')} </p>${!unfunded && coverage < 1 ? '<p class="negative">자원 부족</p>' : ''}</article>`,
        )
        .join('')}
      <h3>병기 비축고</h3>${warehouseCards(ctx, id)}`;
    if (body.dataset.rendered !== markup) {
      updateMarkup(body, markup);
      body.dataset.rendered = markup;
    }
  }
}

function equipmentCards(ctx: UiContext, id: string) {
  const { state } = ctx.construction;
  const legacy = ctx.ui.productionCatalog === 'legacy';
  const fee = feeCost(state, id, 'line').toFixed(1);
  const cards = EQUIPMENT.flatMap((type) => {
    const latest = currentModel(state, id, type);
    const models = legacy ? Array.from({ length: latest - 1 }, (_, i) => latest - i - 1) : [latest];
    const inventory = inventoryByModel(state.production, id, type);
    return models.map((level) => {
      const count =
        type === 'CONVOY'
          ? (state.resources?.nations[id]?.convoys ?? 0)
          : (inventory.find((model) => model.level === level)?.count ?? 0);
      const name = modelLabel(id, type, level);
      return `<button data-pick-equipment="${type}" data-model-level="${level}" data-hint="화폐 ${fee} · ${escape(name)} 생산라인 개설">${icon('resources')} <span>${escape(name)}</span><strong>${count.toLocaleString('ko-KR')}</strong></button>`;
    });
  });
  return cards.length
    ? `<div class="equipment-cards">${cards.join('')}</div>`
    : '<p>생산할 수 있는 구식 장비가 없습니다.</p>';
}

function warehouseCards(ctx: UiContext, id: string) {
  const { state } = ctx.construction;
  const cards = EQUIPMENT.flatMap<{ type: EquipmentType; level: number; count: number }>((type) => {
    const level = currentModel(state, id, type);
    if (type === 'CONVOY') return [{ type, level, count: state.resources?.nations[id]?.convoys ?? 0 }];
    const rows = inventoryByModel(state.production, id, type).map((row) => ({ type, ...row }));
    if (!rows.some((row) => row.level === level)) rows.push({ type, level, count: 0 });
    return rows;
  });
  return `<div class="equipment-cards">${cards.map(({ type, level, count }) => `<article>${icon('resources')} <span>${escape(modelLabel(id, type, level))}</span><strong>${count.toLocaleString('ko-KR')}</strong></article>`).join('')}</div>`;
}
