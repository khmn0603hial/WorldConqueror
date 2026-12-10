import { peaceInvolves } from '../engine/peace';
import { subjectTrade } from '../data/subjects';
import { eliminated } from '../engine/diplomacy';
import { startFront } from '../engine/manchurian-front';
import { advanceWorldTick } from './world-tick';
import { GAME_HOURS_PER_SECOND } from '../data/time-rates';
import { enqueuePaidBuild } from '../engine/construction/paid-queue';
import { chargeFee, productionFee, spentByAction } from '../engine/treasury';
import { proposeBill } from '../engine/politics';
import { clampProductionFactories, emptyProduction } from '../engine/production';
import type { ProductionState } from '../types/production';
import { ResourceCache } from './resource-cache';
import { initializeResources } from '../engine/resource-setup';
import { adjustTradeDeal } from '../engine/resources';
import type { TradeLaw, ResourceType } from '../types/resources';
import { ensureScenarioIndustry } from '../engine/construction/initial-industry';
import { enqueueDemolition } from '../engine/construction/demolition-queue';
import type {
  BuildingType,
  ConstructionContext,
  ConstructionResult,
  ConstructionState,
} from '../types/construction';

import { createConstructionState } from '../engine/construction/state';
import { cancelBuild, moveQueueItem } from '../engine/construction/queue';
import { damageProvinceInfrastructure } from '../engine/construction/damage';
import { readConstructionSave } from './construction-save';
export class ConstructionStore {
  state: ConstructionState = createConstructionState();
  nationId: string | null = null;
  placement: BuildingType | null = null;
  running = false;
  readonly allocation = 100;
  session = 0;
  private factoryTargets: Record<string, number>;
  speed = 3;
  elapsedHours = 0;
  private timer = 0;
  private clockAnchor = 0;
  private resourceCache = new ResourceCache();
  private saveTimer = 0;
  private listeners = new Set<() => void>();
  private readonly key: string;

  constructor(
    readonly context: ConstructionContext,
    fingerprint: string,
    previousFingerprint?: string | string[],
    factoryTargets: Record<string, number> = {},
  ) {
    this.factoryTargets = factoryTargets;
    this.key = `iron-and-ink:construction:v1:${fingerprint}`;
    const saved = readConstructionSave(context, this.key, previousFingerprint);
    if (saved) {
      this.state = saved.state;
      this.elapsedHours = saved.elapsedHours;
      this.speed = saved.speed;
    }
    this.state = initializeResources(
      ensureScenarioIndustry(this.state, context, factoryTargets),
      context,
    );
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
    });
    window.addEventListener('pagehide', () => this.persist());
  }
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private emit() {
    this.listeners.forEach((listener) => listener());
  }
  setNation(id: string | null) {
    this.pause();
    this.nationId = id;
    this.placement = null;
    this.emit();
  }
  beginSession(resume: boolean, player: string | null = null) {
    this.pause();
    clearTimeout(this.saveTimer);
    if (!resume) {
      this.state = initializeResources(
        ensureScenarioIndustry(createConstructionState(), this.context, this.factoryTargets),
        this.context,
      );
      this.state = startFront(this.state, this.context, player);
      this.elapsedHours = 0;
      this.speed = 3;
    }
    this.placement = null;
    this.session++;
    this.changed();
  }
  setPlacement(type: BuildingType | null) {
    this.placement = type;
    this.emit();
  }
  onSpending: (amount: number) => void = () => {};
  confirmSpending?: (amount: number, apply: () => void) => void;
  private commitAction(next: ConstructionState, confirm = true) {
    const before = this.state;
    const cost = spentByAction(before, next, this.nationId);
    const spending = cost > 1e-6;
    const apply = () => {
      if (this.state !== before) return;
      this.state = next;
      this.changed();
      if (spending) this.onSpending(cost);
    };
    if (confirm && spending && this.confirmSpending) {
      this.confirmSpending(cost, apply);
      return false;
    }
    apply();
    return true;
  }
  private apply(result: ConstructionResult) {
    return result.ok && !this.commitAction(result.state) ? { ...result, pending: true } : result;
  }
  enqueue(provinceId: string, type: BuildingType, maximum = false): ConstructionResult {
    if (!this.nationId) return { state: this.state, ok: false, reason: '먼저 국가를 선택하세요.' };
    return this.apply(
      enqueuePaidBuild(this.state, this.context, this.nationId, provinceId, type, maximum),
    );
  }
  demolish(provinceId: string, target: string) {
    return this.apply(
      enqueueDemolition(this.state, this.context, this.nationId ?? '', provinceId, target),
    );
  }
  cancel(id: string) {
    return this.apply(cancelBuild(this.state, this.nationId ?? '', id));
  }
  move(id: string, direction: -1 | 1) {
    return this.apply(moveQueueItem(this.state, this.nationId ?? '', id, direction));
  }
  damage(id: string) {
    if (this.context.profiles.get(id)?.ownerId !== this.nationId)
      return { ok: false, reason: '자국 프로빈스에서만 테스트할 수 있습니다.' };
    return this.apply(damageProvinceInfrastructure(this.state, this.context, id, 1));
  }
  get resourceGame() {
    return this.resourceCache.read(this.state, this.context);
  }
  setTradeLaw(law: TradeLaw) {
    if (!this.nationId) return;
    const id = this.nationId;
    this.editGovernment((state) => proposeBill(state, id, { category: 'trade', law }));
  }
  adjustTrade(exporterId: string, type: ResourceType, units: number) {
    if (!this.nationId) return { ok: false, reason: '국가 선택 필요' };
    const result = adjustTradeDeal(this.nationId, exporterId, type, units, this.resourceGame);
    if (result.ok) {
      const old =
        this.state.resources?.deals.find(
          (d) =>
            d.importerId === this.nationId && d.exporterId === exporterId && d.resourceType === type,
        )?.units ?? 0;
      const next = chargeFee(
        { ...this.state, resources: result.state },
        this.nationId,
        'trade',
        subjectTrade(this.nationId, exporterId, this.state.army) ? 0 : Math.max(0, units - old) / 8,
      );
      if (!next) return { ok: false, reason: '무역 계약 수수료가 부족합니다.' };
      this.commitAction(next);
    }
    return result;
  }
  refresh() {
    this.emit();
  }
  editGovernment(
    edit: (state: ConstructionState) => ConstructionState,
    mode: 'manual' | 'automatic' | 'event' = 'manual',
  ) {
    const next = edit(this.state);
    if (next === this.state) return;
    if (mode !== 'automatic') this.commitAction(next, mode !== 'event');
    else {
      this.state = next;
      this.changed();
    }
  }
  editProduction(edit: (state: ProductionState) => ProductionState) {
    const id = this.nationId;
    if (!id) return false;
    const before = this.state.production ?? emptyProduction(),
      production = edit(before);
    const cost = productionFee(before, production, id);
    const opened = chargeFee({ ...this.state, production }, id, 'line', cost.opened);
    const next = opened && chargeFee(opened, id, 'assignment', cost.added);
    if (!next) return false;
    this.commitAction(next);
    return true;
  }
  private advanceTick() {
    this.state = advanceWorldTick(
      this.state,
      this.context,
      this.allocation / 100,
      this.nationId,
      (state) => this.resourceCache.read(state, this.context),
    );
  }
  tick() {
    if (!this.nationId || this.peacePaused) return;
    this.advanceTick();
    this.changed();
  }
  setSpeed(speed: number) {
    if (this.running) this.updateClock();
    if (Number.isInteger(speed) && speed >= 1 && speed <= 5) {
      this.speed = speed;
      this.emit();
    }
  }
  get peacePaused() {
    return !!this.nationId && peaceInvolves(this.state, this.nationId);
  }
  toggle() {
    if (this.running) {
      this.pause();
      return;
    }
    if (!this.nationId || this.peacePaused || eliminated(this.state, this.context, this.nationId))
      return;
    this.running = true;
    this.clockAnchor = performance.now();
    this.timer = window.setInterval(() => {
      if (document.hidden) {
        this.pause();
        return;
      }
      const previous = this.state;
      this.updateClock(1);
      if (this.state !== previous && (this.speed < 5 || this.state.tick % 2 === 0)) this.changed();
    }, 80);
    this.emit();
  }
  get displayHours() {
    const fraction = this.running
      ? ((performance.now() - this.clockAnchor) / 1000) * GAME_HOURS_PER_SECOND[this.speed]
      : 0;
    return this.state.tick * 6 + this.elapsedHours + fraction;
  }
  private updateClock(maxTicks = 8) {
    const now = performance.now();
    this.elapsedHours +=
      (Math.max(0, now - this.clockAnchor) / 1000) * GAME_HOURS_PER_SECOND[this.speed];
    this.clockAnchor = now;
    let remaining = maxTicks;
    while (remaining-- > 0 && this.elapsedHours >= 6 && !this.peacePaused) {
      this.advanceTick();
      this.elapsedHours -= 6;
    }
    if (this.peacePaused) {
      this.elapsedHours = 0;
      this.pause(false);
    }
  }
  pause(settleClock = true) {
    const wasRunning = this.running;
    if (this.running && settleClock) this.updateClock();
    clearInterval(this.timer);
    this.running = false;
    if (wasRunning) this.changed();
    else this.emit();
  }
  private changed() {
    if (this.state.production && this.state.resources) {
      const production = clampProductionFactories(this.resourceGame, this.state.production);
      if (production !== this.state.production) this.state = { ...this.state, production };
    }
    this.emit();
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.persist(), 400);
  }
  private persist() {
    try {
      localStorage.setItem(
        this.key,
        JSON.stringify({
          ...this.state,
          elapsedHours: this.elapsedHours,
          speed: this.speed,
          allocation: this.allocation,
        }),
      );
    } catch {
      /* Storage can be disabled. */
    }
  }
}
