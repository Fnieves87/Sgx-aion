/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Red Vortex Final Boss Battle (Entidad Cósmica del Vacío)
 * Unlocked at 60 Global Rings (or Admin).
 * - Composite Living Darkness Boss with 7 glowing red eyes & telegraphed attack patterns
 * - Controls: W/S/A/D flight + Mouse aim & Left Click fires cosmic dragon lasers
 * - Exact Damage: Dragon laser = 2% Boss HP (50 hits); Boss attack = 10% Dragon HP (10 hits)
 * - Victory permanently unlocks the Royal Cosmic Crown on the dragon's head
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createThreeStage } from '../services/three-stage';
import { soundEngine } from '../services/sound-effects';
import { createCosmicDragon, DragonInstance } from './CosmicDragonModel';
import { WebGLContextLostOverlay } from './WebGLContextLostOverlay';
import {
  createEmptyVirtualFlightInput,
  TouchFlightControls
} from './TouchFlightControls';
import { ringProgression } from '../services/ring-progression';
import { ArrowLeft, Crown, Flame, Shield, Skull } from 'lucide-react';

interface RedVortexBossSceneProps {
  onExitToSpace: () => void;
}

type BattleOutcome = 'FIGHTING' | 'VICTORY' | 'DEFEAT';

export const RedVortexBossScene: React.FC<RedVortexBossSceneProps> = ({
  onExitToSpace
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const [bossHp, setBossHp] = useState<number>(100);
  const [dragonHp, setDragonHp] = useState<number>(100);
  const [outcome, setOutcome] = useState<BattleOutcome>('FIGHTING');
  const [bossWarningLabel, setBossWarningLabel] = useState<string | null>(null);
  const [hitFlash, setHitFlash] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const outcomeRef = useRef<BattleOutcome>('FIGHTING');
  const bossHpRef = useRef<number>(100);
  const dragonHpRef = useRef<number>(100);
  const defeatTimerRef = useRef<number | null>(null);
  const hitFlashTimerRef = useRef<number | null>(null);
  const virtualInputRef = useRef(createEmptyVirtualFlightInput());
  const fireLaserRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    soundEngine.playBossMusic();

    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x110205, 0.0032);

    const camera = new THREE.PerspectiveCamera(
      66,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      2000
    );
    camera.position.set(0, 8, 52);

    const { renderer, dispose: disposeStage } = createThreeStage(container, scene, camera, {
      exposure: 1.25,
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false)
    });

    const ambLight = new THREE.AmbientLight(0x280810, 1.3);
    scene.add(ambLight);
    const rimLight = new THREE.DirectionalLight(0xff4455, 1.8);
    rimLight.position.set(-40, 60, -80);
    scene.add(rimLight);
    const frontLight = new THREE.DirectionalLight(0xcbe8ff, 1.4);
    frontLight.position.set(25, 45, 70);
    scene.add(frontLight);

    // Crimson Void Starfield
    const starCount = 3000;
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(starCount * 3);
    const starCols = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 100 + Math.random() * 420;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      starPos[i * 3 + 2] = r * Math.cos(ph);

      if (Math.random() > 0.35) {
        starCols[i * 3] = 0.95;
        starCols[i * 3 + 1] = 0.12;
        starCols[i * 3 + 2] = 0.22;
      } else {
        starCols[i * 3] = 0.55;
        starCols[i * 3 + 1] = 0.1;
        starCols[i * 3 + 2] = 0.7;
      }
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    const starMat = new THREE.PointsMaterial({
      size: 1.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.85
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // =====================================================
    // COMPOSITE FINAL BOSS: LIVING DARKNESS COSMIC ENTITY
    // =====================================================
    const bossPos = new THREE.Vector3(0, 6, -48);
    const bossGroup = new THREE.Group();
    bossGroup.position.copy(bossPos);
    scene.add(bossGroup);

    const darknessMat = new THREE.MeshStandardMaterial({
      color: 0x09040b,
      roughness: 0.35,
      metalness: 0.85,
      emissive: 0x22000a,
      emissiveIntensity: 0.7
    });

    const bossCoreGeo = new THREE.IcosahedronGeometry(7.2, 1);
    const bossCore = new THREE.Mesh(bossCoreGeo, darknessMat);
    bossGroup.add(bossCore);

    // Outer Obsidian Corona Rings
    const voidRingMat = new THREE.MeshStandardMaterial({
      color: 0x1a030a,
      emissive: 0xaa0018,
      emissiveIntensity: 0.8,
      metalness: 0.9,
      roughness: 0.2,
      wireframe: true
    });
    const voidRingA = new THREE.Mesh(new THREE.TorusGeometry(11.5, 0.55, 12, 48), voidRingMat);
    const voidRingB = new THREE.Mesh(new THREE.TorusGeometry(14.5, 0.4, 10, 48), voidRingMat);
    voidRingB.rotation.x = Math.PI / 2.4;
    voidRingB.rotation.y = 0.6;
    bossGroup.add(voidRingA, voidRingB);

    // Orbiting Shadow Shard Tentacles
    const shadowSpikesGroup = new THREE.Group();
    const spikeGeo = new THREE.ConeGeometry(1.3, 6.2, 5);
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI * 2;
      const spike = new THREE.Mesh(spikeGeo, darknessMat);
      spike.position.set(Math.cos(a) * 10.2, Math.sin(a * 2) * 3.2, Math.sin(a) * 10.2);
      spike.lookAt(0, 0, 0);
      spike.rotateX(-Math.PI / 2);
      shadowSpikesGroup.add(spike);
    }
    bossGroup.add(shadowSpikesGroup);

    // 7 Glowing Crimson Eyes across the Entity
    const bossEyeMat = new THREE.MeshStandardMaterial({
      color: 0xff1122,
      emissive: 0xff0022,
      emissiveIntensity: 2.2,
      roughness: 0.1,
      metalness: 0.2
    });
    const eyeCoords: [number, number, number, number][] = [
      [0, 1.5, 7.1, 1.45], // Giant central eye
      [-3.6, 3.2, 5.9, 0.85],
      [3.6, 3.2, 5.9, 0.85],
      [-4.8, -0.6, 5.3, 0.75],
      [4.8, -0.6, 5.3, 0.75],
      [-2.2, -3.4, 6.0, 0.7],
      [2.2, -3.4, 6.0, 0.7]
    ];
    const bossEyes: THREE.Mesh[] = [];
    const bossEyeGeo = new THREE.SphereGeometry(1, 16, 16);
    eyeCoords.forEach(([ex, ey, ez, sc]) => {
      const eye = new THREE.Mesh(bossEyeGeo, bossEyeMat);
      eye.position.set(ex, ey, ez);
      eye.scale.set(sc * 1.15, sc * 0.8, sc * 0.7);
      bossGroup.add(eye);
      bossEyes.push(eye);
    });

    const bossAuraLight = new THREE.PointLight(0xff1133, 6.0, 120);
    bossGroup.add(bossAuraLight);

    // Telegraph Indicator Group (Warning beams & charge sphere before attacks fire)
    const telegraphGroup = new THREE.Group();
    scene.add(telegraphGroup);
    const chargeSphereMat = new THREE.MeshBasicMaterial({
      color: 0xff2244,
      transparent: true,
      opacity: 0.75,
      wireframe: true
    });
    const chargeSphere = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 16), chargeSphereMat);
    chargeSphere.visible = false;
    telegraphGroup.add(chargeSphere);

    const warnLineMat = new THREE.LineBasicMaterial({
      color: 0xff3344,
      transparent: true,
      opacity: 0.85
    });
    const warnLines: THREE.Line[] = [];
    for (let i = 0; i < 7; i++) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(0, 0, 1)
      ]);
      const line = new THREE.Line(lineGeo, warnLineMat);
      line.visible = false;
      telegraphGroup.add(line);
      warnLines.push(line);
    }

    // Cosmic Dragon (Player)
    const dragon: DragonInstance = createCosmicDragon();
    dragon.group.scale.setScalar(1.2);
    dragon.group.rotation.order = 'YXZ';
    scene.add(dragon.group);

    // Projectiles
    interface PlayerLaser {
      mesh: THREE.Mesh;
      velocity: THREE.Vector3;
      life: number;
      hasHit: boolean;
    }

    interface BossProjectile {
      mesh: THREE.Mesh;
      velocity: THREE.Vector3;
      life: number;
      hasHit: boolean;
    }

    const playerLasers: PlayerLaser[] = [];
    const bossProjectiles: BossProjectile[] = [];

    const dragonLaserGeo = new THREE.CylinderGeometry(0.18, 0.18, 3.8, 8);
    dragonLaserGeo.rotateX(Math.PI / 2);
    const dragonLaserMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });

    const bossBoltGeo = new THREE.SphereGeometry(1.05, 12, 12);
    const bossBoltMat = new THREE.MeshBasicMaterial({ color: 0xff1e38 });

    // Input State (WASD + Mouse Aim & Click Fire)
    const keys = { w: false, s: false, a: false, d: false };
    const mouseNdc = new THREE.Vector2(0, 0);
    const raycaster = new THREE.Raycaster();
    const aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 48); // z = -48 plane
    const aimWorldPoint = new THREE.Vector3(0, 6, -48);
    let lastFireTime = 0;

    const dragonPos = new THREE.Vector3(0, 4, 34);
    const forwardVec = new THREE.Vector3(0, 0, -1);
    const shootDirScratch = new THREE.Vector3();
    const spawnOffsetScratch = new THREE.Vector3();
    const laserSpawnDelta = new THREE.Vector3(0, 0.6, -2.5);
    const camTargetPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    const camLookCurrent = new THREE.Vector3(0, 5, -19);

    let dragonYaw = 0;
    let yawVel = 0;
    let dragonRoll = 0;
    let dragonPitch = 0;
    let currentSpeed = 0;
    const maxSpeed = 30;
    const turnSpeed = 2.0;

    const fireDragonLaser = () => {
      if (outcomeRef.current !== 'FIGHTING') return;
      const now = performance.now();
      if (now - lastFireTime < 140) return;
      lastFireTime = now;

      // Compute ray from camera through mouse cursor onto boss depth plane
      raycaster.setFromCamera(mouseNdc, camera);
      const hitPlane = raycaster.ray.intersectPlane(aimPlane, aimWorldPoint);
      if (!hitPlane) {
        aimWorldPoint.copy(bossPos);
      }

      const mesh = new THREE.Mesh(dragonLaserGeo, dragonLaserMat);
      spawnOffsetScratch.copy(dragonPos).add(laserSpawnDelta);
      mesh.position.copy(spawnOffsetScratch);

      shootDirScratch.copy(aimWorldPoint).sub(spawnOffsetScratch).normalize();
      mesh.lookAt(aimWorldPoint);
      scene.add(mesh);

      playerLasers.push({
        mesh,
        velocity: shootDirScratch.clone().multiplyScalar(145),
        life: 1.8,
        hasHit: false
      });

      soundEngine.playDragonLaserSound();
    };

    fireLaserRef.current = fireDragonLaser;

    renderer.domElement.style.touchAction = 'none';
    const camLookDirScratch = new THREE.Vector3();

    let activeTouchId: number | null = null;
    let touchDownX = 0;
    let touchDownY = 0;
    let prevTouchX = 0;
    let prevTouchY = 0;
    let touchTotalMove = 0;
    let touchDownTime = 0;
    let lastTouchTime = 0;
    let lastFireStamp = 0;
    let targetLookYawOffset = 0;
    let targetLookPitchOffset = 0;
    let lookYawOffset = 0;
    let lookPitchOffset = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keys.w = true;
      if (k === 's' || e.key === 'ArrowDown') keys.s = true;
      if (k === 'a' || e.key === 'ArrowLeft') keys.a = true;
      if (k === 'd' || e.key === 'ArrowRight') keys.d = true;
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keys.w = false;
      if (k === 's' || e.key === 'ArrowDown') keys.s = false;
      if (k === 'a' || e.key === 'ArrowLeft') keys.a = false;
      if (k === 'd' || e.key === 'ArrowRight') keys.d = false;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        if (performance.now() - lastTouchTime < 800) return;
        const rect = container.getBoundingClientRect();
        mouseNdc.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
        mouseNdc.y = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);
        return;
      }

      if (e.pointerId !== activeTouchId) return;
      const dx = e.clientX - prevTouchX;
      const dy = e.clientY - prevTouchY;
      prevTouchX = e.clientX;
      prevTouchY = e.clientY;
      lastTouchTime = performance.now();
      touchTotalMove += Math.hypot(dx, dy);

      if (touchTotalMove > 6) {
        targetLookYawOffset = THREE.MathUtils.clamp(targetLookYawOffset - dx * 0.0045, -0.95, 0.95);
        targetLookPitchOffset = THREE.MathUtils.clamp(targetLookPitchOffset - dy * 0.0035, -0.42, 0.52);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        if (e.button !== 0 || performance.now() - lastTouchTime < 800) return;
        const rect = container.getBoundingClientRect();
        mouseNdc.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
        mouseNdc.y = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);
        fireDragonLaser();
        return;
      }

      if (activeTouchId !== null) return;
      activeTouchId = e.pointerId;
      touchDownX = e.clientX;
      touchDownY = e.clientY;
      prevTouchX = e.clientX;
      prevTouchY = e.clientY;
      touchTotalMove = 0;
      touchDownTime = performance.now();
      lastTouchTime = touchDownTime;
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || e.pointerId !== activeTouchId) return;
      activeTouchId = null;
      const now = performance.now();
      lastTouchTime = now;

      if (e.type === 'pointercancel') return;

      const elapsed = now - touchDownTime;
      const netDist = Math.hypot(e.clientX - touchDownX, e.clientY - touchDownY);
      if (touchTotalMove < 12 && netDist < 12 && elapsed < 380 && e.target === renderer.domElement) {
        if (e.cancelable) e.preventDefault();
        if (now - lastFireStamp > 80) {
          lastFireStamp = now;
          const rect = container.getBoundingClientRect();
          mouseNdc.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
          mouseNdc.y = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);
          fireDragonLaser();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    // =====================================================
    // BOSS TELEGRAPH & ATTACK STATE MACHINE
    // =====================================================
    let attackPhase: 'COOLDOWN' | 'TELEGRAPH' = 'COOLDOWN';
    let phaseTimer = 1.6;
    let currentPattern = 0; // 0 = Tri-Eye Sweep, 1 = Radial Nova Spread, 2 = Lock-On Lance
    const lockedTargetPos = new THREE.Vector3();
    const plannedDirs: THREE.Vector3[] = Array.from({ length: 7 }, () => new THREE.Vector3());

    const setLineSegment = (line: THREE.Line, start: THREE.Vector3, end: THREE.Vector3) => {
      const attr = line.geometry.attributes.position as THREE.BufferAttribute;
      attr.setXYZ(0, start.x, start.y, start.z);
      attr.setXYZ(1, end.x, end.y, end.z);
      attr.needsUpdate = true;
    };

    const hideTelegraphs = () => {
      chargeSphere.visible = false;
      for (let i = 0; i < warnLines.length; i++) {
        warnLines[i].visible = false;
      }
    };

    let animationFrameId = 0;
    const timer = new THREE.Timer();
    timer.connect(document);
    const tempDir = new THREE.Vector3();
    const tempEnd = new THREE.Vector3();

    const triggerVictory = () => {
      if (outcomeRef.current !== 'FIGHTING') return;
      outcomeRef.current = 'VICTORY';
      setOutcome('VICTORY');
      hideTelegraphs();
      setBossWarningLabel(null);
      ringProgression.unlockBossCrown();
      dragon.setCrownVisible(true);
      soundEngine.playBossVictoryFanfare();
    };

    const triggerDefeat = () => {
      if (outcomeRef.current !== 'FIGHTING') return;
      outcomeRef.current = 'DEFEAT';
      setOutcome('DEFEAT');
      hideTelegraphs();
      setBossWarningLabel(null);
      soundEngine.playArcadeCrashSound();
      if (defeatTimerRef.current !== null) {
        window.clearTimeout(defeatTimerRef.current);
      }
      defeatTimerRef.current = window.setTimeout(() => {
        defeatTimerRef.current = null;
        onExitToSpace();
      }, 2200);
    };

    const animate = (timestamp?: number) => {
      animationFrameId = requestAnimationFrame(animate);
      timer.update(timestamp);
      const delta = Math.min(Math.max(timer.getDelta(), 0), 0.1);
      const time = timer.getElapsed();

      starField.rotation.y += 0.018 * delta;

      const vInput = virtualInputRef.current;

      // Dragon Movement (WASD + virtual touch controls) with exponential damping
      if (outcomeRef.current === 'FIGHTING') {
        let targetYawVel = 0;
        if (keys.a || vInput.a) targetYawVel += turnSpeed;
        if (keys.d || vInput.d) targetYawVel -= turnSpeed;
        yawVel = THREE.MathUtils.damp(yawVel, targetYawVel, 8.5, delta);
        dragonYaw += yawVel * delta;

        let targetSpeed = 0;
        if (keys.w || vInput.w) targetSpeed = maxSpeed;
        else if (keys.s || vInput.s) targetSpeed = -maxSpeed * 0.7;
        currentSpeed = THREE.MathUtils.damp(currentSpeed, targetSpeed, 5.2, delta);

        forwardVec.set(-Math.sin(dragonYaw), 0, -Math.cos(dragonYaw));
        dragonPos.addScaledVector(forwardVec, currentSpeed * delta);

        // Mouse Y gives gentle altitude dodging agility with organic pitch tilt
        const targetAlt = THREE.MathUtils.clamp(4 + mouseNdc.y * 16, -12, 24);
        const prevAlt = dragonPos.y;
        dragonPos.y = THREE.MathUtils.damp(dragonPos.y, targetAlt, 4.5, delta);
        const vertVel = (dragonPos.y - prevAlt) / Math.max(delta, 0.001);
        dragonPitch = THREE.MathUtils.damp(
          dragonPitch,
          THREE.MathUtils.clamp(vertVel * 0.016, -0.32, 0.32),
          7.5,
          delta
        );
        dragonRoll = THREE.MathUtils.damp(dragonRoll, -yawVel * 0.18, 8.5, delta);

        // Arena bounds so dragon stays in combat range around boss
        dragonPos.x = THREE.MathUtils.clamp(dragonPos.x, -54, 54);
        dragonPos.z = THREE.MathUtils.clamp(dragonPos.z, -16, 62);
      }

      dragon.group.position.copy(dragonPos);
      dragon.group.rotation.set(dragonPitch, dragonYaw + Math.PI, dragonRoll);

      const speedRatio = Math.abs(currentSpeed) / maxSpeed;
      dragon.updateAnimation(time, false, keys.w || vInput.w, delta, {
        speedRatio,
        turnRate: yawVel,
        isGliding: speedRatio < 0.08 && !keys.w && !vInput.w
      });

      // Update Camera smoothly behind dragon looking toward Boss arena (plus damped touch drag look)
      lookYawOffset = THREE.MathUtils.damp(lookYawOffset, targetLookYawOffset, 10.0, delta);
      lookPitchOffset = THREE.MathUtils.damp(lookPitchOffset, targetLookPitchOffset, 10.0, delta);

      camTargetPos.set(
        dragonPos.x - forwardVec.x * 16,
        dragonPos.y + 6.2,
        dragonPos.z - forwardVec.z * 16
      );
      camera.position.lerp(camTargetPos, 1 - Math.exp(-8.0 * delta));
      lookTarget.set(
        THREE.MathUtils.lerp(dragonPos.x, bossPos.x, 0.55),
        THREE.MathUtils.lerp(dragonPos.y, bossPos.y, 0.55),
        bossPos.z + 10
      );
      if (Math.abs(lookYawOffset) > 0.0005 || Math.abs(lookPitchOffset) > 0.0005) {
        camLookDirScratch.copy(lookTarget).sub(camTargetPos);
        const lookLen = camLookDirScratch.length() || 1;
        const cosY = Math.cos(lookYawOffset);
        const sinY = Math.sin(lookYawOffset);
        const rx = camLookDirScratch.x * cosY + camLookDirScratch.z * sinY;
        const rz = -camLookDirScratch.x * sinY + camLookDirScratch.z * cosY;
        const ry = camLookDirScratch.y + Math.sin(lookPitchOffset) * lookLen * 0.65;
        lookTarget.set(camTargetPos.x + rx, camTargetPos.y + ry, camTargetPos.z + rz);
      }
      camLookCurrent.lerp(lookTarget, 1 - Math.exp(-10.0 * delta));
      camera.lookAt(camLookCurrent);

      // Boss Idle Hover & Menacing Eye Pulse
      if (outcomeRef.current !== 'VICTORY') {
        bossPos.x = Math.sin(time * 0.65) * 16;
        bossPos.y = 6 + Math.cos(time * 0.9) * 3.5;
        bossGroup.position.copy(bossPos);
        aimPlane.constant = -bossPos.z;

        bossCore.rotation.y += 0.45 * delta;
        bossCore.rotation.x += 0.22 * delta;
        voidRingA.rotation.z += 0.85 * delta;
        voidRingB.rotation.z -= 1.05 * delta;
        shadowSpikesGroup.rotation.y -= 0.7 * delta;
      } else {
        // Boss shatter/dissipate animation on victory
        bossGroup.scale.multiplyScalar(Math.max(0.01, 1 - delta * 1.8));
        bossGroup.rotation.y += delta * 6;
      }

      // =====================================================
      // BOSS ATTACK STATE MACHINE WITH TELEGRAPHS
      // =====================================================
      if (outcomeRef.current === 'FIGHTING') {
        phaseTimer -= delta;

        if (attackPhase === 'COOLDOWN') {
          bossEyeMat.emissiveIntensity = 1.8 + Math.sin(time * 4) * 0.4;
          if (phaseTimer <= 0) {
            attackPhase = 'TELEGRAPH';
            phaseTimer = 1.15;
            currentPattern = (currentPattern + 1) % 3;
            lockedTargetPos.copy(dragonPos);

            soundEngine.playBossChargeSound();
            chargeSphere.visible = true;
            chargeSphere.position.copy(bossPos);

            if (currentPattern === 0) {
              setBossWarningLabel('⚠ BARRIDO LÁSER TRICÉFALO');
              for (let i = 0; i < 3; i++) {
                const spreadAngle = (i - 1) * 0.24;
                tempDir.copy(lockedTargetPos).sub(bossPos).normalize();
                tempDir.applyAxisAngle(THREE.Object3D.DEFAULT_UP, spreadAngle);
                plannedDirs[i].copy(tempDir);
                tempEnd.copy(bossPos).addScaledVector(tempDir, 95);
                warnLines[i].visible = true;
                setLineSegment(warnLines[i], bossPos, tempEnd);
              }
            } else if (currentPattern === 1) {
              setBossWarningLabel('⚠ NOVA OSCURA RADIAL');
              for (let i = 0; i < 7; i++) {
                const spreadAngle = (i - 3) * 0.2;
                tempDir.copy(lockedTargetPos).sub(bossPos).normalize();
                tempDir.applyAxisAngle(THREE.Object3D.DEFAULT_UP, spreadAngle);
                plannedDirs[i].copy(tempDir);
                tempEnd.copy(bossPos).addScaledVector(tempDir, 95);
                warnLines[i].visible = true;
                setLineSegment(warnLines[i], bossPos, tempEnd);
              }
            } else {
              setBossWarningLabel('⚠ LANZA DE VACÍO DIRIGIDA');
              tempDir.copy(lockedTargetPos).sub(bossPos).normalize();
              plannedDirs[0].copy(tempDir);
              tempEnd.copy(bossPos).addScaledVector(tempDir, 105);
              warnLines[0].visible = true;
              setLineSegment(warnLines[0], bossPos, tempEnd);
            }
          }
        } else if (attackPhase === 'TELEGRAPH') {
          // Bright crimson charge pulse so player reads the incoming attack clearly
          const pulse = 1 + Math.sin(time * 26) * 0.3;
          chargeSphere.position.copy(bossPos);
          chargeSphere.scale.setScalar(pulse * 1.4);
          bossEyeMat.emissiveIntensity = 4.5 + Math.sin(time * 28) * 1.5;

          // Update lock-on trajectory during first 0.7s of telegraph, then freeze 0.45s so dodging works!
          if (currentPattern === 2 && phaseTimer > 0.45) {
            lockedTargetPos.copy(dragonPos);
            tempDir.copy(lockedTargetPos).sub(bossPos).normalize();
            plannedDirs[0].copy(tempDir);
            tempEnd.copy(bossPos).addScaledVector(tempDir, 105);
            setLineSegment(warnLines[0], bossPos, tempEnd);
          }

          if (phaseTimer <= 0) {
            hideTelegraphs();
            setBossWarningLabel(null);
            soundEngine.playBossLaserSound();

            if (currentPattern === 0) {
              // 3 Sweeping fast bolts
              for (let i = 0; i < 3; i++) {
                const bolt = new THREE.Mesh(bossBoltGeo, bossBoltMat);
                bolt.position.copy(bossPos);
                bolt.scale.setScalar(1.35);
                scene.add(bolt);
                bossProjectiles.push({
                  mesh: bolt,
                  velocity: plannedDirs[i].clone().multiplyScalar(56),
                  life: 3.5,
                  hasHit: false
                });
              }
            } else if (currentPattern === 1) {
              // 7 Radial Nova bolts at staggered speeds
              for (let i = 0; i < 7; i++) {
                const bolt = new THREE.Mesh(bossBoltGeo, bossBoltMat);
                bolt.position.copy(bossPos);
                bolt.scale.setScalar(1.1);
                scene.add(bolt);
                const spd = 38 + (i % 3) * 10;
                bossProjectiles.push({
                  mesh: bolt,
                  velocity: plannedDirs[i].clone().multiplyScalar(spd),
                  life: 3.8,
                  hasHit: false
                });
              }
            } else {
              // Lock-On high-velocity Lance
              const bolt = new THREE.Mesh(bossBoltGeo, bossBoltMat);
              bolt.position.copy(bossPos);
              bolt.scale.set(1.5, 1.5, 2.8);
              scene.add(bolt);
              bossProjectiles.push({
                mesh: bolt,
                velocity: plannedDirs[0].clone().multiplyScalar(78),
                life: 3.0,
                hasHit: false
              });
            }

            attackPhase = 'COOLDOWN';
            phaseTimer = 1.65;
          }
        }
      }

      // =====================================================
      // PROJECTILE UPDATES & SINGLE-HIT DAMAGE (2% / 10%)
      // =====================================================
      for (let i = playerLasers.length - 1; i >= 0; i--) {
        const laser = playerLasers[i];
        laser.mesh.position.addScaledVector(laser.velocity, delta);
        laser.life -= delta;

        if (!laser.hasHit && outcomeRef.current === 'FIGHTING') {
          if (laser.mesh.position.distanceTo(bossPos) < 9.5) {
            laser.hasHit = true;
            laser.life = 0;
            const nextHp = Math.max(0, bossHpRef.current - 2);
            bossHpRef.current = nextHp;
            setBossHp(nextHp);
            soundEngine.playPillarSwitchSound();

            if (nextHp <= 0) {
              triggerVictory();
            }
          }
        }

        if (laser.life <= 0) {
          scene.remove(laser.mesh);
          playerLasers.splice(i, 1);
        }
      }

      for (let i = bossProjectiles.length - 1; i >= 0; i--) {
        const proj = bossProjectiles[i];
        proj.mesh.position.addScaledVector(proj.velocity, delta);
        proj.life -= delta;

        if (!proj.hasHit && outcomeRef.current === 'FIGHTING') {
          if (proj.mesh.position.distanceTo(dragonPos) < 3.4) {
            proj.hasHit = true;
            proj.life = 0;
            const nextHp = Math.max(0, dragonHpRef.current - 10);
            dragonHpRef.current = nextHp;
            setDragonHp(nextHp);
            setHitFlash(true);
            if (hitFlashTimerRef.current !== null) {
              window.clearTimeout(hitFlashTimerRef.current);
            }
            hitFlashTimerRef.current = window.setTimeout(() => {
              hitFlashTimerRef.current = null;
              setHitFlash(false);
            }, 220);
            soundEngine.playDamageHitSound();

            if (nextHp <= 0) {
              triggerDefeat();
            }
          }
        }

        if (proj.life <= 0) {
          scene.remove(proj.mesh);
          bossProjectiles.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      if (defeatTimerRef.current !== null) {
        window.clearTimeout(defeatTimerRef.current);
        defeatTimerRef.current = null;
      }
      if (hitFlashTimerRef.current !== null) {
        window.clearTimeout(hitFlashTimerRef.current);
        hitFlashTimerRef.current = null;
      }
      fireLaserRef.current = null;
      cancelAnimationFrame(animationFrameId);
      timer.dispose();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);

      dragon.dispose();
      dragonLaserGeo.dispose();
      dragonLaserMat.dispose();
      bossBoltGeo.dispose();
      bossBoltMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      warnLines.forEach((l) => l.geometry.dispose());
      warnLineMat.dispose();
      disposeStage();
    };
  }, [onExitToSpace]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#0a0205]">
      <div ref={containerRef} className="absolute inset-0 z-0 cursor-crosshair" />
      <WebGLContextLostOverlay visible={contextLost} />

      {/* Crimson Hit Vignette Flash */}
      {hitFlash && (
        <div
          className="absolute inset-0 z-30 bg-red-600/30 transition-opacity"
          style={{ pointerEvents: 'none' }}
        />
      )}

      {/* Top Left Exit Button */}
      <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-4 z-20" style={{ pointerEvents: 'none' }}>
        <button
          type="button"
          style={{ pointerEvents: 'auto' }}
          onClick={() => {
            soundEngine.playClickSound();
            onExitToSpace();
          }}
          className="sgx-hud-btn inline-flex items-center gap-1.5 rounded-lg bg-[#0d070c]/90 hover:bg-[#1f0d16] border border-red-500/60 text-slate-200 font-mono-telemetry shadow-md transition-transform active:scale-95"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-red-400 shrink-0" />
          <span className="hidden sm:inline">← Espacio</span>
          <span className="sm:hidden">Espacio</span>
        </button>
      </div>

      {/* TOP CENTER: BOSS HEALTH BAR (clears row 1 on mobile/tablet, centered on lg+) */}
      <div
        className="fixed top-12 lg:top-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-1.5rem)] max-w-sm"
        style={{ pointerEvents: 'none' }}
      >
        <div
          style={{
            pointerEvents: 'none',
            clipPath:
              'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))'
          }}
          className="bg-[#0d0408]/90 border border-red-500/75 px-3 py-2 shadow-[0_0_20px_rgba(239,68,68,0.28)]"
        >
          <div className="flex items-center justify-between text-[10.5px] font-mono-telemetry mb-1">
            <div className="flex items-center gap-1.5 text-red-400 font-bold">
              <Flame className="w-3 h-3 animate-pulse shrink-0" />
              <span className="whitespace-nowrap" style={{ fontFamily: "'Orbitron', sans-serif" }}>
                ENTIDAD DEL VACÍO
              </span>
            </div>
            <span className="text-white font-bold tabular-nums">{bossHp}%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-black/80 border border-red-900 overflow-hidden p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-red-700 via-red-500 to-amber-400 transition-all duration-150"
              style={{ width: `${bossHp}%` }}
            />
          </div>
          {bossWarningLabel && (
            <div className="mt-1 text-center text-[9.5px] font-mono-telemetry text-amber-300 font-bold animate-pulse">
              {bossWarningLabel}
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM RIGHT: DRAGON HEALTH BAR (elevated on mobile above DISPARAR button) */}
      <div
        className="fixed bottom-28 sm:bottom-3 right-3 sm:right-4 z-30 w-44 sm:w-60"
        style={{ pointerEvents: 'none' }}
      >
        <div
          style={{
            pointerEvents: 'none',
            clipPath:
              'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))'
          }}
          className="bg-[#060d18]/90 border border-[#00FFFF]/65 px-2.5 py-1.5 shadow-[0_0_16px_rgba(0,255,255,0.2)]"
        >
          <div className="flex items-center justify-between text-[10px] font-mono-telemetry mb-1">
            <div className="flex items-center gap-1 text-[#00FFFF] font-bold">
              <Shield className="w-3 h-3 shrink-0" />
              <span className="whitespace-nowrap" style={{ fontFamily: "'Orbitron', sans-serif" }}>
                DRAGÓN
              </span>
            </div>
            <span className="text-white font-bold tabular-nums">{dragonHp}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-950 border border-slate-700 overflow-hidden p-0.5">
            <div
              className={`h-full rounded-full transition-all duration-150 ${
                dragonHp > 40
                  ? 'bg-gradient-to-r from-cyan-500 to-[#00F5A0]'
                  : 'bg-gradient-to-r from-red-600 to-amber-400'
              }`}
              style={{ width: `${dragonHp}%` }}
            />
          </div>
        </div>
      </div>

      {/* Bottom Left Controls Tag */}
      <div
        className="hidden lg:block fixed bottom-3 left-3 z-10 px-2.5 py-1 rounded-lg bg-[#05080f]/88 border border-red-900/60 text-[10px] font-mono-telemetry text-slate-300 shadow-md whitespace-nowrap"
        style={{ pointerEvents: 'none' }}
      >
        W/S: Avanzar · A/D: Girar · Mouse: Apuntar · Clic: Láser
      </div>

      {/* Virtual Touch Combat Controls */}
      {outcome === 'FIGHTING' && (
        <TouchFlightControls
          inputRef={virtualInputRef}
          mode="boss"
          onFire={() => fireLaserRef.current?.()}
        />
      )}

      {/* DEFEAT OVERLAY */}
      {outcome === 'DEFEAT' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-w-md w-full p-7 rounded-2xl bg-[#14050a] border-2 border-red-500 text-center space-y-3 shadow-[0_0_45px_rgba(239,68,68,0.45)]">
            <Skull className="w-12 h-12 text-red-400 mx-auto animate-pulse" />
            <h2 className="text-2xl font-heading font-black text-white">
              DRAGÓN DERROTADO (0% HP)
            </h2>
            <p className="text-xs font-mono-telemetry text-slate-300">
              Regresando al Espacio Profundo. El Vórtice Rojo permanece abierto para tu revancha.
            </p>
          </div>
        </div>
      )}

      {/* VICTORY + CROWN UNLOCK MODAL */}
      {outcome === 'VICTORY' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div
            style={{
              clipPath:
                'polygon(0 0, calc(100% - 20px) 0, 100% 20px, 100% 100%, 20px 100%, 0 calc(100% - 20px))'
            }}
            className="max-w-lg w-full p-8 bg-gradient-to-br from-[#141005]/96 via-[#080d1a]/96 to-[#05080f]/96 border-2 border-[#FDCC0D] text-center space-y-5 shadow-[0_0_55px_rgba(253,204,13,0.45)]"
          >
            <div className="w-16 h-16 rounded-2xl bg-[#FDCC0D]/20 border border-[#FDCC0D] flex items-center justify-center mx-auto shadow-[0_0_24px_rgba(253,204,13,0.4)]">
              <Crown className="w-9 h-9 text-[#FDCC0D]" />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono-telemetry uppercase tracking-widest text-[#00F5A0]">
                VICTORIA SUPREMA · JEFE FINAL PURIFICADO
              </div>
              <h2 className="text-3xl font-heading font-black text-white">
                ¡ENTIDAD DEL VACÍO DERROTADA!
              </h2>
              <p className="text-sm text-slate-200 leading-relaxed">
                Has conquistado el Vórtice Rojo. Tu dragón ahora porta permanentemente la <strong className="text-[#FDCC0D]">Corona Real Cósmica</strong> sobre su cabeza en todas las escenas.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClickSound();
                onExitToSpace();
              }}
              className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[#FDCC0D] via-amber-400 to-yellow-500 text-black font-heading font-black text-sm hover:brightness-110 active:scale-95 transition-all shadow-[0_0_24px_rgba(253,204,13,0.35)]"
            >
              Volver al Espacio Profundo con la Corona
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
