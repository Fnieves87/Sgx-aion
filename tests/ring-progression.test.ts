import './setup-env';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ALL_VALID_RING_IDS,
  BIO_TRAVEL_RINGS,
  MAX_GLOBAL_RINGS,
  MILESTONE_THRESHOLDS,
  OBSERVATORY_TRAVEL_RINGS,
  SHOWCASE_PLANET_RINGS,
  SHOWCASE_TRAVEL_RINGS,
  SPARK_TRAVEL_RINGS,
  SPARK_ZONE_RINGS,
  YELLOW_MINIGAME_RINGS,
  buildMilestoneChecklistSummary,
  checkRingCollisions,
  ringProgression
} from '../src/services/ring-progression';

beforeEach(() => {
  ringProgression.resetAllProgress();
  localStorage.clear();
});

test('los 60 IDs de anillos globales son únicos y cubren todas las rutas', () => {
  const combined = [
    ...OBSERVATORY_TRAVEL_RINGS,
    ...SPARK_TRAVEL_RINGS,
    ...SHOWCASE_TRAVEL_RINGS,
    ...BIO_TRAVEL_RINGS,
    ...SPARK_ZONE_RINGS,
    ...SHOWCASE_PLANET_RINGS,
    ...YELLOW_MINIGAME_RINGS
  ];

  assert.equal(combined.length, MAX_GLOBAL_RINGS);
  assert.equal(ALL_VALID_RING_IDS.size, MAX_GLOBAL_RINGS);
  assert.deepEqual(ringProgression.getTravelRingIdsForRoute('OBSERVATORY'), OBSERVATORY_TRAVEL_RINGS);
  assert.deepEqual(ringProgression.getTravelRingIdsForRoute('SPARK'), SPARK_TRAVEL_RINGS);
  assert.deepEqual(ringProgression.getTravelRingIdsForRoute('SHOWCASE'), SHOWCASE_TRAVEL_RINGS);
  assert.deepEqual(ringProgression.getTravelRingIdsForRoute('BIOGRAPHY'), BIO_TRAVEL_RINGS);
});

test('collectRing ignora IDs inválidos, evita duplicados y desbloquea hitos exactos hasta 60/60', () => {
  const invalid = ringProgression.collectRing('non_existent_ring');
  assert.equal(invalid.added, false);
  assert.equal(invalid.total, 0);

  const validIds = Array.from(ALL_VALID_RING_IDS);
  const first = ringProgression.collectRing(validIds[0]);
  assert.equal(first.added, true);
  assert.equal(first.total, 1);
  assert.deepEqual(first.newlyUnlockedMilestones, []);

  // Duplicate collection of the same ring must be ignored
  const dup = ringProgression.collectRing(validIds[0]);
  assert.equal(dup.added, false);
  assert.equal(dup.total, 1);

  const unlockedAtExactTotal = new Map<number, number[]>();
  let awakenedCount = 0;

  for (let i = 1; i < validIds.length; i++) {
    const res = ringProgression.collectRing(validIds[i]);
    assert.equal(res.added, true);
    assert.equal(res.total, i + 1);
    if (res.newlyUnlockedMilestones.length > 0) {
      unlockedAtExactTotal.set(res.total, res.newlyUnlockedMilestones);
    }
    if (res.awakenedRedVortex) {
      awakenedCount += 1;
      assert.equal(res.total, 60);
    }
  }

  assert.equal(ringProgression.getTotalRings(), 60);
  assert.equal(awakenedCount, 1);
  for (const threshold of MILESTONE_THRESHOLDS) {
    assert.deepEqual(unlockedAtExactTotal.get(threshold), [threshold]);
    assert.equal(ringProgression.isMilestoneUnlocked(threshold), true);
  }
});

test('unlockBossCrown y resetAllProgress gestionan la recompensa final y el reinicio limpio', () => {
  ringProgression.collectRing(OBSERVATORY_TRAVEL_RINGS[0]);
  assert.equal(ringProgression.hasBossCrown(), false);

  assert.equal(ringProgression.unlockBossCrown(), true);
  assert.equal(ringProgression.hasBossCrown(), true);
  assert.equal(ringProgression.unlockBossCrown(), false);

  ringProgression.resetAllProgress();
  assert.equal(ringProgression.getTotalRings(), 0);
  assert.deepEqual(ringProgression.getCollectedRingIds(), []);
  assert.deepEqual(ringProgression.getUnlockedMilestones(), []);
  assert.equal(ringProgression.hasBossCrown(), false);
});

test('checkRingCollisions recoge solo anillos visibles dentro del radio sin disparar duplicados', () => {
  const ringInRange = new THREE.Object3D();
  ringInRange.position.set(1, 0, 0);
  ringInRange.visible = true;
  ringInRange.userData = { id: 'observatory_ring_01', collected: false };

  const ringAlreadyCollected = new THREE.Object3D();
  ringAlreadyCollected.position.set(0.5, 0, 0);
  ringAlreadyCollected.visible = true;
  ringAlreadyCollected.userData = { id: 'observatory_ring_02', collected: true };

  const ringOutOfRange = new THREE.Object3D();
  ringOutOfRange.position.set(10, 0, 0);
  ringOutOfRange.visible = true;
  ringOutOfRange.userData = { id: 'observatory_ring_03', collected: false };

  const collectedIds: string[] = [];
  checkRingCollisions(
    { x: 0, y: 0, z: 0 },
    [ringInRange, ringAlreadyCollected, ringOutOfRange],
    4,
    (id) => collectedIds.push(id)
  );

  assert.deepEqual(collectedIds, ['observatory_ring_01']);
  assert.equal(ringInRange.userData.collected, true);
  assert.equal(ringInRange.visible, false);
  assert.equal(ringOutOfRange.userData.collected, false);
  assert.equal(ringOutOfRange.visible, true);

  // Calling again at same spot should not trigger again
  checkRingCollisions(
    { x: 0, y: 0, z: 0 },
    [ringInRange, ringAlreadyCollected, ringOutOfRange],
    4,
    (id) => collectedIds.push(id)
  );
  assert.deepEqual(collectedIds, ['observatory_ring_01']);
});

test('buildMilestoneChecklistSummary calcula anillos actuales y restantes para el siguiente hito', () => {
  const atZero = buildMilestoneChecklistSummary(0);
  assert.equal(atZero.totalRings, 0);
  assert.equal(atZero.completedCount, 0);
  assert.equal(atZero.nextMilestone, 10);
  assert.equal(atZero.ringsNeededForNext, 10);

  const atTwelve = buildMilestoneChecklistSummary(12);
  assert.equal(atTwelve.totalRings, 12);
  assert.equal(atTwelve.completedCount, 1);
  assert.equal(atTwelve.nextMilestone, 15);
  assert.equal(atTwelve.ringsNeededForNext, 3);
  assert.equal(atTwelve.items[0].unlocked, true);
  assert.equal(atTwelve.items[1].isNext, true);
  assert.equal(atTwelve.items[1].remaining, 3);
  assert.equal(atTwelve.items[3].remaining, 13);

  const atSixty = buildMilestoneChecklistSummary(60);
  assert.equal(atSixty.completedCount, MILESTONE_THRESHOLDS.length);
  assert.equal(atSixty.nextMilestone, null);
  assert.equal(atSixty.ringsNeededForNext, 0);
  assert.equal(atSixty.percentComplete, 100);
});
