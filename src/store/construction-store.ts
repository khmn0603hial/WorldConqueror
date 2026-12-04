import type {
  BuildingType,
  ConstructionContext,
  ConstructionResult,
  ConstructionState,
} from '../types/construction';
import { CONSTRUCTION_BALANCE } from '../data/buildings';
import { createConstructionState } from '../engine/construction/state';
import { enqueueBuild, cancelBuild, moveQueueItem } from '../engine/construction/queue';
import { processConstructionTick } from '../engine/construction/tick';
import { damageProvinceInfrastructure } from '../engine/construction/damage';
import { restoreConstruction } from '../engine/construction/persistence';

export class ConstructionStore {
  state: ConstructionState = createConstructionState();
  nationId: string | null = null;
  placement: BuildingType | null = null;
  running = false;
  private timer = 0;
  private saveTimer = 0;
  private listeners = new Set<() => void>();
  private readonly key: string;

  constructor(
    readonly context: ConstructionContext,
    fingerprint: string,
  ) {
    this.key = `iron-and-ink:construction:v1:${fingerprint}`;
    try {
      const raw = localStorage.getItem(this.key);
      if (raw) this.state = restoreConstruction(raw, context);
    } catch {
      /* The atlas and a new construction session remain usable if a save is corrupt. */
    }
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
  setPlacement(type: BuildingType | null) {
    this.placement = type;
    this.emit();
  }
  private apply(result: ConstructionResult) {
    if (result.ok) {
      this.state = result.state;
      this.changed();
    }
    return result;
  }
  enqueue(provinceId: string, type: BuildingType) {
    if (!this.nationId) return { ok: false, reason: '먼저 국가를 선택하세요.' };
    return this.apply(enqueueBuild(this.state, this.context, this.nationId, provinceId, type));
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
  tick() {
    if (!this.nationId) return;
    this.state = processConstructionTick(this.state, this.context);
    this.changed();
  }
  toggle() {
    if (this.running) {
      this.pause();
      return;
    }
    if (!this.nationId) return;
    this.running = true;
    this.timer = window.setInterval(() => {
      if (document.hidden) {
        this.pause();
        return;
      }
      this.tick();
    }, CONSTRUCTION_BALANCE.realtimeTickMs);
    this.emit();
  }
  pause() {
    clearInterval(this.timer);
    this.running = false;
    this.emit();
  }
  private changed() {
    this.emit();
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.persist(), 400);
  }
  private persist() {
    try {
      localStorage.setItem(this.key, JSON.stringify(this.state));
    } catch {
      /* Storage can be disabled. */
    }
  }
}
