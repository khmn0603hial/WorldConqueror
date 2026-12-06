import { processResearchTick } from '../engine/research';
import { processNationalCivics } from '../engine/national-civics';
import { constructionCashBlocked } from '../engine/economic-crises';
import { GAME_HOURS_PER_SECOND } from '../data/time-rates';
import { advanceResourceIndustry } from '../engine/industry-tick';
import { enqueuePaidBuild } from '../engine/construction/paid-queue';
import { chargeFee, productionFee } from '../engine/treasury';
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
import { processConstructionTick } from '../engine/construction/tick';
import { damageProvinceInfrastructure } from '../engine/construction/damage';
import { restoreConstruction } from '../engine/construction/persistence';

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
    try {
      const previous = Array.isArray(previousFingerprint)
        ? previousFingerprint
        : previousFingerprint
          ? [previousFingerprint]
          : [];
      const raw = [this.key, ...previous.map((hash) => `iron-and-ink:construction:v1:${hash}`)]
        .map((key) => localStorage.getItem(key))
        .find((value) => value !== null);
      if (raw) {
        this.state = restoreConstruction(raw, context);
        const saved = JSON.parse(raw);
        if (Number.isFinite(saved.elapsedHours) && saved.elapsedHours >= 0 && saved.elapsedHours < 6)
          this.elapsedHours = saved.elapsedHours;
        if ([1, 2, 3, 4, 5].includes(saved.speed)) this.speed = saved.speed;
      }
    } catch {
      /* The atlas and a new construction session remain usable if a save is corrupt. */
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
  beginSession(resume: boolean) {
    this.pause();
    clearTimeout(this.saveTimer);
    if (!resume) {
      this.state = initializeResources(
        ensureScenarioIndustry(createConstructionState(), this.context, this.factoryTargets),
        this.context,
      );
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
  private commitAction(next: ConstructionState) {
    const id = this.nationId;
    const fees = (state: ConstructionState) =>
      Object.values(id ? (state.resources?.nations[id]?.feeTotals ?? {}) : {}).reduce(
        (sum, cost) => sum + cost,
        0,
      );
    const cost = fees(next) - fees(this.state);
    this.state = next;
    this.changed();
    if (cost > 1e-6) this.onSpending(cost);
  }
  private apply(result: ConstructionResult) {
    if (result.ok) {
      this.commitAction(result.state);
    }
    return result;
  }
  enqueue(provinceId: string, type: BuildingType, maximum = false) {
    if (!this.nationId) return { ok: false, reason: '먼저 국가를 선택하세요.' };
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
        Math.max(0, units - old) / 8,
      );
      if (!next) return { ok: false, reason: '무역 계약 수수료가 부족합니다.' };
      this.commitAction(next);
    }
    return result;
  }
  editGovernment(edit: (state: ConstructionState) => ConstructionState) {
    const next = edit(this.state);
    if (next !== this.state) {
      this.commitAction(next);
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
    const arrears = this.nationId ? constructionCashBlocked(this.state, this.nationId) : false;
    this.state = processResearchTick(
      processConstructionTick(this.state, this.context, this.allocation / 100),
    );
    if (this.state.resources) this.state = advanceResourceIndustry(this.resourceGame);
    if (this.nationId && this.state.resources)
      this.state = processNationalCivics(
        this.resourceGame,
        this.nationId,
        this.context.politicalStates ?? [],
        arrears,
      );
  }
  tick() {
    if (!this.nationId) return;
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
  toggle() {
    if (this.running) {
      this.pause();
      return;
    }
    if (!this.nationId) return;
    this.running = true;
    this.clockAnchor = performance.now();
    this.timer = window.setInterval(() => {
      if (document.hidden) {
        this.pause();
        return;
      }
      this.updateClock();
      this.changed();
    }, 250);
    this.emit();
  }
  get displayHours() {
    const fraction = this.running
      ? ((performance.now() - this.clockAnchor) / 1000) * GAME_HOURS_PER_SECOND[this.speed]
      : 0;
    return this.state.tick * 6 + this.elapsedHours + fraction;
  }
  private updateClock() {
    const now = performance.now();
    this.elapsedHours +=
      (Math.max(0, now - this.clockAnchor) / 1000) * GAME_HOURS_PER_SECOND[this.speed];
    this.clockAnchor = now;
    while (this.elapsedHours >= 6) {
      this.advanceTick();
      this.elapsedHours -= 6;
    }
  }
  pause() {
    const wasRunning = this.running;
    if (this.running) this.updateClock();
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
