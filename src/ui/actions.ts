import { refreshOffice } from './office-dossiers';
import { bindGermanFocus } from './german-focus';
import { currentModel } from './production-models';
import { disableSupplyOverlay } from './supply';
import { getScienceModifiers } from '../engine/science-tech';
import { closeResearchMap, handleResearchAction } from './research-dossier';
import { handleCharacterButton } from './characters-dossier';
import { bindCashFeedback } from './cash-feedback';
import { feeCost } from '../engine/treasury';
import { handleBillAction } from './bill-actions';
import { bindTopAlerts } from './top-alerts';
import { handleNewspaperAction } from './political-events';
import { applyRegionalAction } from '../engine/regional-politics';
import { bindActionConfirmation } from './confirm-action';
import { parliamentAction } from '../engine/politics';
import { toggleFiscalPolicy } from '../engine/economy';
import type { FiscalPolicy } from '../types/economy';
import {
  addProductionLine,
  adjustLineFactories,
  moveLineDown,
  productionPlan,
  removeProductionLine,
  retoolLine,
} from '../engine/production';
import type { EquipmentType } from '../types/production';
import { refreshResourcesDossier } from './resources-dossier';
import { bindTimeTelegraph } from './time-telegraph';
import { renderFinder } from './finder';
import type { AtlasApp } from '../app';
import type { BuildingType } from '../types/construction';
import { isFeatureTab } from './context';
import type { UiState } from './context';
import { renderList } from './sidebar';
import { chooseScenario, startScenario } from './scenario-launch';
export function bindActions(app: AtlasApp) {
  bindGermanFocus(app);
  const { ctx } = app,
    store = ctx.construction;
  bindTimeTelegraph(store);
  bindTopAlerts(app);
  bindCashFeedback(() =>
    store.nationId ? store.state.resources?.nations[store.nationId]?.treasury : undefined,
  );
  const confirm = bindActionConfirmation(store);
  store.confirmSpending = (amount, apply) =>
    confirm('지출을 확인하시겠습니까?', `국고에서 ¤${amount.toFixed(2)}가 차감됩니다.`, true, apply);
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && ctx.ui.researchMap) {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeResearchMap(ctx);
        return;
      }
      if ((event.target as Element | null)?.closest?.('#bot-console')) return;
      if (event.code !== 'Space' && event.key !== ' ') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) store.toggle();
    },
    true,
  );
  document.addEventListener('input', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.id === 'time-speed') store.setSpeed(Number(target.value));
    if (target.id === 'territory-search') renderFinder(ctx);
    if (target.id === 'search') {
      ctx.ui.search = target.value;
      renderList(ctx);
    }
  });
  document.addEventListener('change', (event) => {
    const target = event.target as HTMLSelectElement;
    if (target.id === 'time-speed') store.setSpeed(Number(target.value));
    if (target.dataset.retool && store.nationId) {
      const nation = store.nationId;
      const previous = store.state.production?.lines.find(
        (line) => line.id === Number(target.dataset.retool),
      );
      const equipment = target.value as EquipmentType;
      if (previous) target.value = previous.equipmentType;
      if (
        !store.editProduction((state) =>
          retoolLine(
            state,
            nation,
            Number(target.dataset.retool),
            equipment,
            currentModel(store.state, nation, equipment),
            0.3 + (getScienceModifiers(store.state, nation).efficiencyRetentionBonus ?? 0),
          ),
        )
      ) {
        app.toast('화폐 부족');
      }
    }
    if (target.id === 'region') {
      ctx.ui.region = target.value;
      renderList(ctx);
    }
  });
  document.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    const data = button.dataset;
    if (data.productionCatalog === 'current' || data.productionCatalog === 'legacy') {
      ctx.ui.productionCatalog = data.productionCatalog;
      refreshOffice(ctx);
      return;
    }
    if (
      handleNewspaperAction(ctx, button) ||
      handleCharacterButton(app, data) ||
      handleResearchAction(app, data)
    )
      return;
    if ('toggleOrigins' in data) {
      ctx.ui.originPanel = !ctx.ui.originPanel;
      renderList(ctx);
    }
    if (store.nationId) {
      const id = store.nationId;
      if (handleBillAction(store, id, data, confirm)) return;
      if (data.fiscalPolicy)
        store.editGovernment((s) => toggleFiscalPolicy(s, id, data.fiscalPolicy as FiscalPolicy));
      if (data.regionalAction === 'march' || data.regionalAction === 'uprising') {
        const region = ctx.index.states.get(ctx.ui.stateId ?? '');
        const action = data.regionalAction;
        if (region)
          store.editGovernment((s) => applyRegionalAction(s, id, region, action, ctx.world.states));
      }
      if (data.parliament) store.editGovernment((s) => parliamentAction(s, id, data.parliament!));
      if (data.pickEquipment) {
        const type = data.pickEquipment as EquipmentType;
        const level = Number(data.modelLevel);
        if (!Number.isInteger(level) || level < 1 || level > currentModel(store.state, id, type)) return;
        if (!store.editProduction((s) => addProductionLine(s, id, type, level))) {
          app.toast(`라인 개설에 화폐 ${feeCost(store.state, id, 'line').toFixed(1)}이 필요합니다.`);
          return;
        }
        button.closest('details')?.removeAttribute('open');
      }
    }
    if ('productionMap' in data) {
      disableSupplyOverlay(app);
      ctx.ui.resourceMap = !ctx.ui.resourceMap;
      app.resourceOverlay.invalidate();
    }
    if (data.line && store.nationId) {
      const nation = store.nationId,
        id = Number(data.line);
      const updated = store.editProduction((state) => {
        if (data.op === 'remove') return removeProductionLine(state, nation, id);
        if (data.op === 'down') return moveLineDown(state, nation, id);
        if (data.op === 'upgrade') {
          const line = state.lines.find((entry) => entry.id === id && entry.nationId === nation);
          return line
            ? retoolLine(
                state,
                nation,
                id,
                line.equipmentType,
                currentModel(store.state, nation, line.equipmentType),
                0.3 + (getScienceModifiers(store.state, nation).efficiencyRetentionBonus ?? 0),
              )
            : state;
        }
        const plan = productionPlan(nation, store.resourceGame, state);
        return adjustLineFactories(
          state,
          nation,
          id,
          data.op === 'plus' ? 1 : -1,
          state.lines.find((l) => l.id === id)?.equipmentType === 'CONVOY'
            ? plan.yards.length - plan.usedYards
            : plan.factories.length - plan.used,
        );
      });
      if (!updated && data.op === 'upgrade') app.toast('화폐 부족');
      else if (!updated)
        app.toast(
          `공장 추가 배정에 화폐 ${feeCost(store.state, nation, 'assignment').toFixed(1)}이 필요합니다.`,
        );
    }
    if (data.resourcePick) {
      ctx.ui.resourceType = data.resourcePick as typeof ctx.ui.resourceType;
      refreshResourcesDossier(ctx);
      app.resourceOverlay.invalidate();
    }
    if (data.tradeExporter && data.tradeUnits !== undefined) {
      const result = store.adjustTrade(
        data.tradeExporter,
        (data.tradeResource ?? ctx.ui.resourceType) as typeof ctx.ui.resourceType,
        Number(data.tradeUnits),
      );
      if (!result.ok) app.toast(result.reason!);
    }
    if (data.demolish && data.targetProvince) {
      const { targetProvince, demolish } = data;
      confirm('건물을 철거하시겠습니까?', button.getAttribute('aria-label') ?? '', false, () => {
        const result = store.demolish(targetProvince, demolish);
        if (!result.ok) app.toast(result.reason!);
      });
      return;
    }
    if (data.timeSpeed) store.setSpeed(Number(data.timeSpeed));
    if (button.id === 'nation-medallion')
      if (store.nationId) app.setTab(ctx.ui.tab === 'nation' ? 'states' : 'nation');
    if (data.country) app.selectCountry(data.country);
    if (data.scenarioYear) chooseScenario(app, data.scenarioYear);
    if (data.state) {
      app.inspect(data.state, null);
      app.map.focusState(data.state);
    }
    if (data.province) app.inspect(ctx.index.provinces.get(data.province)!.stateId, data.province);
    if (data.city) app.focusCity(data.city);
    const menu = (event.target as Element).closest<HTMLDetailsElement>('.left-feature-rail');
    if (menu && (event.target as Element).closest('.feature-menu button')) menu.open = false;
    if (data.tab && store.nationId) app.setTab(data.tab as UiState['tab']);
    if (data.provinceFocus) app.focusProvince(data.provinceFocus);
    if (data.build) {
      ctx.ui.constructionMap = true;
    }
    if (data.build)
      store.setPlacement(
        !event.shiftKey && store.placement === data.build ? null : (data.build as BuildingType),
      );
    if (data.build && event.shiftKey && ctx.ui.provinceId) {
      const result = store.enqueue(ctx.ui.provinceId, data.build as BuildingType, true);
      if (!result.ok) app.toast(result.reason!);
    }
    if ('cancelPlacement' in data) store.setPlacement(null);
    if ('openConstruction' in data) app.setTab('construction');
    if (data.quickBuild && data.targetProvince) {
      const result = store.enqueue(data.targetProvince, data.quickBuild as BuildingType, event.shiftKey);
      if (!result.ok) app.toast(result.reason!);
    }
    if (data.placeHere && store.placement) {
      const result = store.enqueue(data.placeHere, store.placement, event.shiftKey);
      if (!result.pending)
        app.toast(
          result.ok ? '건설을 예약했습니다. 다른 프로빈스에도 계속 배치할 수 있습니다.' : result.reason!,
        );
    }
    if (data.upgrade) {
      const result = store.enqueue(data.upgrade, 'INFRASTRUCTURE');
      if (!result.pending) app.toast(result.ok ? '기반시설 증설을 예약했습니다.' : result.reason!);
    }
    if (data.damage) store.damage(data.damage);
    if (data.queueUp) store.move(data.queueUp, -1);
    if (data.queueDown) store.move(data.queueDown, 1);
    if (data.queueCancel) store.cancel(data.queueCancel);
    switch (button.id) {
      case 'close-left-panel':
        if (isFeatureTab(ctx.ui.tab)) app.closeConstruction();
        else app.clearState();
        break;
      case 'close-construction':
        app.closeConstruction();
        break;
      case 'open-resources':
        app.setTab('resources');
        break;
      case 'open-construction':
        app.setTab('construction');
        break;
      case 'close-finder':
        document.querySelector<HTMLDetailsElement>('#territory-finder')!.open = false;
        document.querySelector<HTMLElement>('#territory-finder summary')!.focus();
        break;
      case 'open-territories':
        document.querySelector<HTMLDetailsElement>('#territory-finder')!.open = true;
        document.querySelector<HTMLInputElement>('#territory-search')!.focus();
        break;
      case 'start-country':
        void startScenario(app);
        break;
      case 'resume':
        app.start(true);
        break;
      case 'clear-state':
        app.clearState();
        break;
      case 'focus-state':
        if (ctx.ui.stateId) app.map.focusState(ctx.ui.stateId);
        break;
      case 'focus-nation':
        app.map.focusCountry(ctx.ui.candidate);
        break;
      case 'toggle-clock':
        store.toggle();
        break;
      case 'tick-once':
        store.tick();
        break;
    }
  });
}
