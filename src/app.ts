import { ensureConsoleNation } from './engine/console-cheats';
import { bindSupply, disableSupplyOverlay } from './ui/supply';
import { bindDiplomacy } from './ui/diplomacy';
import { bindPeace } from './ui/peace';
import { bindArmy, armyPick } from './ui/army';
import { bindPieHints } from './ui/support-hints';
import { ResourceOverlay } from './render/resource-overlay';
import { bindClockDisplay } from './ui/clock-display';
import { STARTING_INDUSTRY } from './data/nation-industry';
import { bindScrollRails } from './ui/scroll-rails';
import { bindResearchPan } from './ui/research-pan';
import { bindEconomyChartInput } from './ui/economy-chart-input';
import { showActionSpending } from './ui/cash-feedback';
import { bindResourceLens, syncResourceLens } from './ui/resource-lens';
import { bindAutoNews } from './ui/newspaper-auto';
import { bindBotConsole } from './ui/bot-console';
import { bindButtonFeedback } from './ui/button-feedback';
import { bindIconHints } from './ui/icon-hints';
import { renderFinder } from './ui/finder';
import { constructionClick } from './ui/sound';
import {
  animateFeatureTab,
  bindConstructionCatalog,
  setConstructionCatalog,
} from './ui/construction-catalog';
import { bindPanelScroll } from './ui/panel-scroll';
import { ConstructionOverlay } from './render/construction-overlay';
import type { Lens, World } from './types';
import { chooseCountry, createGame, restoreGame } from './game';
import { worldIndex } from './engine/world-index';
import { createConstructionContext, type ConstructionProfiles } from './engine/construction/context';
import { ConstructionStore } from './store/construction-store';
import { WorldMap } from './map';
import type { UiContext, UiState } from './ui/context';
import { playing } from './ui/context';
import { mountShell } from './ui/shell';
import { renderSidebar, renderList, renderLaunch } from './ui/sidebar';
import { renderDossier } from './ui/dossier';
import { refreshConstructionHud } from './ui/construction-hud';
import { isCashShortage, showCashShortage } from './ui/cash-feedback';
import { placeSelectedPerson } from './ui/characters-dossier';
import { bindActions } from './ui/actions';
import { bindMapControls } from './ui/map-controls';
import { bindTooltip } from './ui/tooltip';
import { $ } from './ui/dom';
const SCENARIO_KEY = 'iron-and-ink:scenario:v1';
export class AtlasApp {
  readonly ctx: UiContext;
  readonly map: WorldMap;
  readonly constructionOverlay: ConstructionOverlay;
  readonly resourceOverlay: ResourceOverlay;
  private toastTimer = 0;
  constructor(world: World, profiles: ConstructionProfiles) {
    const index = worldIndex(world);
    const ui: UiState = {
      game: createGame(),
      saved: null,
      candidate: 'GER',
      stateId: null,
      provinceId: null,
      lens: 'political',
      constructionMap: false,
      resourceMap: false,
      resourceType: 'STEEL',
      cities: true,
      labels: true,
      terrain: true,
      search: '',
      region: '전체',
      tab: 'states',
    };
    try {
      const raw = localStorage.getItem(SCENARIO_KEY);
      if (raw) ui.saved = restoreGame(raw, world);
    } catch {}
    const construction = new ConstructionStore(
      createConstructionContext(world, profiles),
      profiles.worldSha256,
      profiles.previousWorldSha256s ?? profiles.previousWorldSha256,
      Object.fromEntries(
        world.countries
          .filter((c) => c.playable)
          .map((c) => [
            c.id,
            STARTING_INDUSTRY[c.id]?.civilian ??
              (c.category === 'nordic' ? 8 : c.category === 'china' ? 12 : 5),
          ]),
      ),
    );
    this.ctx = { world, index, ui, construction };
    mountShell();
    this.map = new WorldMap($('#world-map'), world);
    this.constructionOverlay = new ConstructionOverlay(this.ctx, this.map);
    this.resourceOverlay = new ResourceOverlay(this.ctx, this.map);
    bindArmy(this);
    bindSupply(this);
    bindPeace(this);
    bindDiplomacy(this);
    bindClockDisplay(construction, (message) => this.toast(message));
    document.addEventListener('contextmenu', (event) => {
      if ((event.target as Element).closest('#app')) {
        event.preventDefault();
        this.basicMap();
      }
    });
    this.map.onPick = (state, province, _city, maximum) => {
      if (!playing(this.ctx)) {
        this.selectCountry(state.ownerId, false);
        return;
      }
      if (province && ui.railPick?.(province.id, maximum)) return;
      if (ui.peacePick?.(state.id)) return;
      if (armyPick(this, province?.id)) return;
      if (province && ui.armyMissionPick?.(province.id)) return;
      if (placeSelectedPerson(this, state)) return;
      if (this.ctx.ui.constructionMap && construction.placement && province) {
        const result = construction.enqueue(province.id, construction.placement, maximum);
        if (result.ok && !result.pending) constructionClick();
        if (!result.pending)
          this.toast(result.ok ? `${province.name}에 건설을 예약했습니다.` : result.reason!);
      }
      this.inspect(state.id, province?.id ?? null);
    };
    bindTooltip(this);
    bindBotConsole(this);
    bindAutoNews(this.ctx);
    bindResourceLens(this);
    bindActions(this);
    $('#open-help').addEventListener('click', () => $<HTMLDialogElement>('#info-dialog').showModal());
    bindPanelScroll();
    bindConstructionCatalog();
    bindScrollRails();
    construction.onSpending = showActionSpending;
    bindButtonFeedback();
    bindResearchPan($('#research-tree'));
    bindIconHints();
    bindEconomyChartInput(this.ctx);
    bindPieHints();
    bindMapControls(this);
    construction.subscribe(() => refreshConstructionHud(this.ctx));
    this.render();
  }
  render() {
    renderSidebar(this.ctx);
    renderDossier(this.ctx);
    refreshConstructionHud(this.ctx);
    this.updateMap();
  }
  updateMap() {
    const ui = this.ctx.ui;
    syncResourceLens(this);
    $('#open-construction').setAttribute(
      'aria-pressed',
      String(ui.tab === 'construction' && playing(this.ctx)),
    );
    $<HTMLButtonElement>('#open-resources').disabled = !playing(this.ctx);
    $('#open-resources').setAttribute('aria-pressed', String(ui.tab === 'resources'));
    $<HTMLButtonElement>('#open-construction').disabled = !playing(this.ctx);
    renderFinder(this.ctx);
    this.map.update({
      countryId: ui.candidate,
      playerId: ui.game.playerCountryId,
      stateId: ui.stateId,
      provinceId: ui.provinceId,
      lens: ui.lens,
      cities: ui.cities,
      labels: ui.labels,
      terrain: ui.terrain,
    });
  }
  selectCountry(id: string, focus = true) {
    const ui = this.ctx.ui;
    ui.candidate = id;
    ui.stateId = null;
    ui.provinceId = null;
    renderList(this.ctx);
    renderDossier(this.ctx);
    renderLaunch(this.ctx);
    this.updateMap();
    if (focus) this.map.focusCountry(id);
  }
  start(resume = false, snapshot?: Parameters<ConstructionStore['beginSession']>[2]) {
    const { ui, world, construction } = this.ctx;
    ui.game = resume && ui.saved ? ui.saved : chooseCountry(ui.game, world, ui.candidate);
    ui.saved = ui.game;
    ui.candidate = ui.game.playerCountryId!;
    ui.search = '';
    ui.stateId = null;
    ui.provinceId = null;
    ui.readEvents = undefined;
    ui.tab = 'states';
    setConstructionCatalog(false);
    Object.assign(ui, { constructionMap: false, resourceMap: false, civicMap: false });
    disableSupplyOverlay(this);
    $<HTMLInputElement>('#territory-search').value = '';
    $<HTMLDetailsElement>('#territory-finder').open = false;
    clearTimeout(this.toastTimer);
    $('#toast').hidden = true;
    $('#tooltip').hidden = true;
    construction.beginSession(resume && !!ui.saved, ui.candidate, snapshot);
    if (resume && !construction.state.resources?.nations[ui.candidate])
      construction.editGovernment((s) => ensureConsoleNation(s, ui.candidate), 'automatic');
    construction.setNation(ui.candidate);
    try {
      localStorage.setItem(SCENARIO_KEY, JSON.stringify(ui.game));
    } catch {
      this.toast('이 브라우저에서는 국가 선택을 저장할 수 없습니다.');
    }
    this.render();
    this.map.focusCountry(ui.candidate);
  }
  setTab(tab: UiState['tab']) {
    const changed = this.ctx.ui.tab !== tab;
    if (changed) disableSupplyOverlay(this);
    if (tab !== 'construction') setConstructionCatalog(false);
    $('#tooltip').hidden = true;
    this.ctx.ui.tab = tab;
    if (tab !== 'army') this.ctx.ui.armyPlacement = false;
    if (tab !== 'research') this.ctx.ui.researchMap = false;
    if (tab !== 'characters') this.ctx.ui.personPlacement = undefined;
    this.ctx.ui.constructionMap = tab === 'construction';
    this.ctx.ui.resourceMap = tab === 'resources';
    this.ctx.ui.civicMap = tab === 'economy' || tab === 'politics';
    if (tab !== 'construction') this.ctx.construction.setPlacement(null);
    this.constructionOverlay.invalidate();
    this.resourceOverlay.invalidate();
    this.ctx.ui.search = '';
    renderSidebar(this.ctx);
    renderDossier(this.ctx);
    if (changed) animateFeatureTab();
    this.updateMap();
  }
  closeConstruction() {
    this.basicMap();
    this.ctx.ui.stateId = null;
    this.ctx.ui.provinceId = null;
    this.setTab('states');
  }
  basicMap() {
    this.ctx.ui.constructionMap = false;
    this.ctx.ui.resourceMap = false;
    this.ctx.ui.armyPlacement = false;
    this.ctx.ui.civicMap = false;
    this.ctx.construction.setPlacement(null);
    this.constructionOverlay.hover(null);
    this.constructionOverlay.invalidate();
    this.resourceOverlay.invalidate();
    $('#tooltip').hidden = true;
    this.setLens('political');
  }
  inspect(stateId: string, provinceId: string | null) {
    const { ui, index } = this.ctx;
    const state = index.states.get(stateId)!;
    ui.stateId = stateId;
    ui.provinceId = provinceId;
    if (!playing(this.ctx)) ui.candidate = state.ownerId;
    renderDossier(this.ctx);
    renderList(this.ctx);
    this.updateMap();
    $('#selection-announcement').textContent =
      `${index.countries.get(state.ownerId)!.name}, ${state.name}`;
  }
  clearState() {
    this.ctx.ui.stateId = null;
    this.ctx.ui.provinceId = null;
    renderDossier(this.ctx);
    renderList(this.ctx);
    this.updateMap();
  }
  focusCity(id: string) {
    const city = this.ctx.index.cities.get(id)!;
    this.inspect(city.stateId, city.provinceId);
    this.map.focusPoint(city.mapCoordinate, 18);
  }
  focusProvince(id: string) {
    const province = this.ctx.index.provinces.get(id)!;
    this.inspect(province.stateId, id);
    this.map.focusPoint(province.center, 18);
  }
  setLens(lens: Lens) {
    disableSupplyOverlay(this);
    this.ctx.ui.lens = lens;
    document.querySelectorAll<HTMLElement>('[data-lens]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.lens === lens));
    });
    this.updateMap();
  }
  toast(message: string) {
    if (isCashShortage(message)) {
      showCashShortage();
      return;
    }
    $('#toast').textContent = message;
    $('#toast').hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      $('#toast').hidden = true;
    }, 3500);
  }
}
