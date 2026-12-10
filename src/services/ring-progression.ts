/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Global Ring Collection & Permanent Milestone Progression System (0 - 60 Rings)
 * Persists every unique ring ID, permanently unlocked milestones, and Final Boss Crown reward in localStorage.
 */

import { useState, useEffect, useCallback } from 'react';
import type * as THREE from 'three';

export function checkRingCollisions(
  playerPos: { x: number; y: number; z: number },
  rings: THREE.Object3D[],
  collectRadiusSq: number,
  onRingCollected: (id: string, position: THREE.Vector3) => void
): void {
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    if (!ring || !ring.visible || ring.userData.collected) continue;

    const dx = playerPos.x - ring.position.x;
    const dy = playerPos.y - ring.position.y;
    const dz = playerPos.z - ring.position.z;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (distSq <= collectRadiusSq) {
      ring.userData.collected = true;
      ring.visible = false;
      onRingCollected(ring.userData.id as string, ring.position);
    }
  }
}

export const MAX_GLOBAL_RINGS = 60;

export const OBSERVATORY_TRAVEL_RINGS = [
  'observatory_ring_01',
  'observatory_ring_02',
  'observatory_ring_03',
  'observatory_ring_04',
  'observatory_ring_05'
] as const;

export const SPARK_TRAVEL_RINGS = [
  'spark_travel_ring_01',
  'spark_travel_ring_02',
  'spark_travel_ring_03',
  'spark_travel_ring_04',
  'spark_travel_ring_05'
] as const;

export const SHOWCASE_TRAVEL_RINGS = [
  'showcase_travel_ring_01',
  'showcase_travel_ring_02',
  'showcase_travel_ring_03',
  'showcase_travel_ring_04',
  'showcase_travel_ring_05'
] as const;

export const BIO_TRAVEL_RINGS = [
  'bio_travel_ring_01',
  'bio_travel_ring_02',
  'bio_travel_ring_03',
  'bio_travel_ring_04',
  'bio_travel_ring_05'
] as const;

export const SPARK_ZONE_RINGS = [
  'spark_zone_ring_01',
  'spark_zone_ring_02',
  'spark_zone_ring_03',
  'spark_zone_ring_04',
  'spark_zone_ring_05'
] as const;

export const SHOWCASE_PLANET_RINGS = [
  'showcase_planet_ring_01',
  'showcase_planet_ring_02',
  'showcase_planet_ring_03',
  'showcase_planet_ring_04',
  'showcase_planet_ring_05',
  'showcase_planet_ring_06',
  'showcase_planet_ring_07',
  'showcase_planet_ring_08',
  'showcase_planet_ring_09',
  'showcase_planet_ring_10'
] as const;

export const YELLOW_MINIGAME_RINGS = Array.from(
  { length: 25 },
  (_, idx) => `yellow_minigame_ring_${String(idx + 1).padStart(2, '0')}`
);

export const ALL_VALID_RING_IDS: Set<string> = new Set([
  ...OBSERVATORY_TRAVEL_RINGS,
  ...SPARK_TRAVEL_RINGS,
  ...SHOWCASE_TRAVEL_RINGS,
  ...BIO_TRAVEL_RINGS,
  ...SPARK_ZONE_RINGS,
  ...SHOWCASE_PLANET_RINGS,
  ...YELLOW_MINIGAME_RINGS
]);

export type MilestoneThreshold = 10 | 15 | 20 | 25 | 30 | 40 | 50 | 60;

export const MILESTONE_THRESHOLDS: MilestoneThreshold[] = [
  10, 15, 20, 25, 30, 40, 50, 60
];

export const MILESTONE_DESCRIPTIONS: Record<MilestoneThreshold, string> = {
  10: 'Archivo Biográfico (Aion) estabilizado y desbloqueado.',
  15: '1er juego de SGX.Spark desbloqueado en el Nexus de Galaxias.',
  20: '1er modelo 3D de SGX.Showcase desbloqueado en el planeta.',
  25: 'Viaje Rápido entre zonas y el Vórtice Amarillo desbloqueados.',
  30: '2do juego de SGX.Spark desbloqueado en el Nexus.',
  40: '3 modelos adicionales de SGX.Showcase desbloqueados (4 en total).',
  50: 'Todos los juegos de SGX.Spark y modelos de SGX.Showcase desbloqueados.',
  60: 'Has conseguido todos los anillos! Pero este no es el fin....o si?'
};

export interface MilestoneChecklistItem {
  threshold: MilestoneThreshold;
  unlocked: boolean;
  isNext: boolean;
  remaining: number;
}

export interface MilestoneChecklistSummary {
  totalRings: number;
  maxRings: number;
  percentComplete: number;
  completedCount: number;
  totalMilestones: number;
  nextMilestone: MilestoneThreshold | null;
  ringsNeededForNext: number;
  items: MilestoneChecklistItem[];
}

export function buildMilestoneChecklistSummary(
  totalRings: number,
  isUnlocked: (threshold: MilestoneThreshold) => boolean = (threshold) => totalRings >= threshold
): MilestoneChecklistSummary {
  const clampedRings = Math.max(0, Math.min(MAX_GLOBAL_RINGS, totalRings));
  const nextMilestone =
    MILESTONE_THRESHOLDS.find((m) => clampedRings < m && !isUnlocked(m)) ??
    MILESTONE_THRESHOLDS.find((m) => clampedRings < m) ??
    null;

  const ringsNeededForNext = nextMilestone ? Math.max(0, nextMilestone - clampedRings) : 0;
  let completedCount = 0;

  const items: MilestoneChecklistItem[] = MILESTONE_THRESHOLDS.map((threshold) => {
    const unlocked = isUnlocked(threshold);
    if (unlocked) completedCount += 1;
    return {
      threshold,
      unlocked,
      isNext: nextMilestone === threshold,
      remaining: Math.max(0, threshold - clampedRings)
    };
  });

  return {
    totalRings: clampedRings,
    maxRings: MAX_GLOBAL_RINGS,
    percentComplete: Math.min(100, Math.round((clampedRings / MAX_GLOBAL_RINGS) * 100)),
    completedCount,
    totalMilestones: MILESTONE_THRESHOLDS.length,
    nextMilestone,
    ringsNeededForNext,
    items
  };
}

export interface ProgressionNotification {
  id: string;
  kind: 'ring' | 'milestone' | 'achievement_60' | 'crown';
  title: string;
  message: string;
  createdAt: number;
}

const STORAGE_KEYS = {
  RINGS: 'sgx_global_collected_rings_v1',
  MILESTONES: 'sgx_unlocked_milestones_v1',
  CROWN: 'sgx_boss_crown_unlocked_v1'
};

type StateListener = () => void;
type NotificationListener = (notif: ProgressionNotification) => void;

class SGXRingProgressionManager {
  private collectedIds: string[] = [];
  private unlockedMilestones: MilestoneThreshold[] = [];
  private bossCrownUnlocked: boolean = false;

  private listeners: Set<StateListener> = new Set();
  private notifListeners: Set<NotificationListener> = new Set();
  private deferredPersistTimer: number | null = null;

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage() {
    if (typeof window === 'undefined') return;

    try {
      const rawRings = localStorage.getItem(STORAGE_KEYS.RINGS);
      if (rawRings) {
        const parsed = JSON.parse(rawRings);
        if (Array.isArray(parsed)) {
          const uniqueValid: string[] = [];
          const seen = new Set<string>();
          for (const id of parsed) {
            if (typeof id === 'string' && ALL_VALID_RING_IDS.has(id) && !seen.has(id)) {
              seen.add(id);
              uniqueValid.push(id);
              if (uniqueValid.length >= MAX_GLOBAL_RINGS) break;
            }
          }
          this.collectedIds = uniqueValid;
        }
      }
    } catch {
      this.collectedIds = [];
    }

    try {
      const rawMilestones = localStorage.getItem(STORAGE_KEYS.MILESTONES);
      const savedSet = new Set<MilestoneThreshold>();
      if (rawMilestones) {
        const parsed = JSON.parse(rawMilestones);
        if (Array.isArray(parsed)) {
          for (const m of parsed) {
            if (MILESTONE_THRESHOLDS.includes(m)) {
              savedSet.add(m as MilestoneThreshold);
            }
          }
        }
      }
      // Ensure any threshold already satisfied by collectedIds is marked permanently unlocked
      const count = this.collectedIds.length;
      for (const m of MILESTONE_THRESHOLDS) {
        if (count >= m) savedSet.add(m);
      }
      this.unlockedMilestones = Array.from(savedSet).sort((a, b) => a - b);
      localStorage.setItem(STORAGE_KEYS.MILESTONES, JSON.stringify(this.unlockedMilestones));
    } catch {
      this.unlockedMilestones = [];
    }

    try {
      this.bossCrownUnlocked = localStorage.getItem(STORAGE_KEYS.CROWN) === 'true';
    } catch {
      this.bossCrownUnlocked = false;
    }
  }

  private persist() {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEYS.RINGS, JSON.stringify(this.collectedIds));
      localStorage.setItem(STORAGE_KEYS.MILESTONES, JSON.stringify(this.unlockedMilestones));
      localStorage.setItem(STORAGE_KEYS.CROWN, this.bossCrownUnlocked ? 'true' : 'false');
    } catch {}
  }

  private scheduleDeferredPersist() {
    if (typeof window === 'undefined') return;
    if (this.deferredPersistTimer !== null) {
      window.clearTimeout(this.deferredPersistTimer);
    }
    this.deferredPersistTimer = window.setTimeout(() => {
      this.deferredPersistTimer = null;
      this.persist();
    }, 0);
  }

  private notifyState() {
    this.listeners.forEach((cb) => cb());
  }

  private emitNotification(notif: Omit<ProgressionNotification, 'id' | 'createdAt'>) {
    const fullNotif: ProgressionNotification = {
      ...notif,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now()
    };
    this.notifListeners.forEach((cb) => cb(fullNotif));
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public subscribeNotifications(listener: NotificationListener): () => void {
    this.notifListeners.add(listener);
    return () => {
      this.notifListeners.delete(listener);
    };
  }

  public getCollectedRingIds(): string[] {
    return this.collectedIds;
  }

  public hasCollectedRing(ringId: string): boolean {
    return this.collectedIds.includes(ringId);
  }

  public getTotalRings(): number {
    return Math.min(MAX_GLOBAL_RINGS, this.collectedIds.length);
  }

  public getUnlockedMilestones(): MilestoneThreshold[] {
    return this.unlockedMilestones;
  }

  public isMilestoneUnlocked(threshold: MilestoneThreshold): boolean {
    return (
      this.unlockedMilestones.includes(threshold) ||
      this.collectedIds.length >= threshold
    );
  }

  public hasBossCrown(): boolean {
    return this.bossCrownUnlocked;
  }

  public getTravelRingIdsForRoute(
    destination: 'OBSERVATORY' | 'SPARK' | 'SHOWCASE' | 'BIOGRAPHY'
  ): readonly string[] {
    switch (destination) {
      case 'OBSERVATORY':
        return OBSERVATORY_TRAVEL_RINGS;
      case 'SPARK':
        return SPARK_TRAVEL_RINGS;
      case 'SHOWCASE':
        return SHOWCASE_TRAVEL_RINGS;
      case 'BIOGRAPHY':
        return BIO_TRAVEL_RINGS;
    }
  }

  public collectRing(ringId: string): {
    added: boolean;
    total: number;
    newlyUnlockedMilestones: MilestoneThreshold[];
    awakenedRedVortex: boolean;
  } {
    if (!ALL_VALID_RING_IDS.has(ringId)) {
      return {
        added: false,
        total: this.getTotalRings(),
        newlyUnlockedMilestones: [],
        awakenedRedVortex: false
      };
    }

    if (this.collectedIds.includes(ringId) || this.collectedIds.length >= MAX_GLOBAL_RINGS) {
      return {
        added: false,
        total: this.getTotalRings(),
        newlyUnlockedMilestones: [],
        awakenedRedVortex: false
      };
    }

    this.collectedIds = [...this.collectedIds, ringId];
    const total = this.getTotalRings();

    const newlyUnlocked: MilestoneThreshold[] = [];
    const milestoneSet = new Set(this.unlockedMilestones);
    for (const threshold of MILESTONE_THRESHOLDS) {
      if (total >= threshold && !milestoneSet.has(threshold)) {
        milestoneSet.add(threshold);
        newlyUnlocked.push(threshold);
      }
    }
    this.unlockedMilestones = Array.from(milestoneSet).sort((a, b) => a - b);

    // Deferred localStorage write & React HUD notification so the active WebGL render frame never stalls
    this.scheduleDeferredPersist();

    let awakenedRedVortex = false;
    for (const m of newlyUnlocked) {
      if (m === 60) awakenedRedVortex = true;
    }

    if (typeof window !== 'undefined') {
      const unlockedSnapshot = [...newlyUnlocked];
      window.setTimeout(() => {
        this.notifyState();
        this.emitNotification({
          kind: 'ring',
          title: `ANILLO RECOLECTADO (#${total})`,
          message: '+1 Anillo Cósmico guardado en tu progreso.'
        });
        for (const m of unlockedSnapshot) {
          if (m === 60) {
            this.emitNotification({
              kind: 'achievement_60',
              title: '¡LOGRO DESBLOQUEADO!',
              message: MILESTONE_DESCRIPTIONS[60]
            });
          } else {
            this.emitNotification({
              kind: 'milestone',
              title: `HITO DESBLOQUEADO · ${m} ANILLOS`,
              message: MILESTONE_DESCRIPTIONS[m]
            });
          }
        }
      }, 0);
    } else {
      this.notifyState();
    }

    return {
      added: true,
      total,
      newlyUnlockedMilestones: newlyUnlocked,
      awakenedRedVortex
    };
  }

  public unlockBossCrown(): boolean {
    const firstTime = !this.bossCrownUnlocked;
    this.bossCrownUnlocked = true;
    this.scheduleDeferredPersist();
    this.notifyState();

    this.emitNotification({
      kind: 'crown',
      title: '¡CORONA CÓSMICA OBTENIDA!',
      message:
        'Has derrotado a la Entidad del Vacío. Tu dragón ahora porta la Corona Real permanentemente.'
    });

    return firstTime;
  }

  public resetAllProgress() {
    if (typeof window !== 'undefined') {
      if (this.deferredPersistTimer !== null) {
        window.clearTimeout(this.deferredPersistTimer);
        this.deferredPersistTimer = null;
      }
      try {
        localStorage.removeItem(STORAGE_KEYS.RINGS);
        localStorage.removeItem(STORAGE_KEYS.MILESTONES);
        localStorage.removeItem(STORAGE_KEYS.CROWN);
      } catch {}
    }

    this.collectedIds = [];
    this.unlockedMilestones = [];
    this.bossCrownUnlocked = false;
    this.notifyState();
  }
}

export const ringProgression = new SGXRingProgressionManager();

export function useRingProgression() {
  const [, setTick] = useState(0);

  useEffect(() => {
    return ringProgression.subscribe(() => {
      setTick((t) => t + 1);
    });
  }, []);

  const collectRing = useCallback((id: string) => ringProgression.collectRing(id), []);
  const unlockBossCrown = useCallback(() => ringProgression.unlockBossCrown(), []);
  const resetAllProgress = useCallback(() => ringProgression.resetAllProgress(), []);
  const hasCollectedRing = useCallback((id: string) => ringProgression.hasCollectedRing(id), []);
  const isMilestoneUnlocked = useCallback(
    (threshold: MilestoneThreshold) => ringProgression.isMilestoneUnlocked(threshold),
    []
  );

  return {
    collectedIds: ringProgression.getCollectedRingIds(),
    totalRings: ringProgression.getTotalRings(),
    unlockedMilestones: ringProgression.getUnlockedMilestones(),
    bossCrownUnlocked: ringProgression.hasBossCrown(),
    collectRing,
    unlockBossCrown,
    resetAllProgress,
    hasCollectedRing,
    isMilestoneUnlocked
  };
}
