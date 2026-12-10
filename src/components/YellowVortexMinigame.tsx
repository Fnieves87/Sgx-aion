/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Yellow Vortex Minigame (Arena de 25 Anillos)
 * Unlocked at 25 Global Rings (or Admin).
 * Controls: W (Forward), S (Backward), A/D (Turn Left/Right), Mouse (Vertical pitch/movement).
 * Progress is strictly persisted per ring ID (yellow_minigame_ring_01..25).
 */

import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { createThreeStage } from '../services/three-stage';
import { soundEngine } from '../services/sound-effects';
import { createCosmicDragon, DragonInstance } from './CosmicDragonModel';
import { RingBurstPool } from '../services/ring-burst-pool';
import { WebGLContextLostOverlay } from './WebGLContextLostOverlay';
import {
  createEmptyVirtualFlightInput,
  TouchFlightControls
} from './TouchFlightControls';
import {
  checkRingCollisions,
  ringProgression,
  useRingProgression,
  YELLOW_MINIGAME_RINGS
} from '../services/ring-progression';
import { ArrowLeft, Sparkles, CheckCircle2 } from 'lucide-react';

interface YellowVortexMinigameProps {
  onExitToSpace: () => void;
}

export const YellowVortexMinigame: React.FC<YellowVortexMinigameProps> = ({
  onExitToSpace
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { collectedIds, bossCrownUnlocked } = useRingProgression();

  const remainingCount = useMemo(
    () => YELLOW_MINIGAME_RINGS.filter((id) => !collectedIds.includes(id)).length,
    [collectedIds]
  );
  const collectedHereCount = YELLOW_MINIGAME_RINGS.length - remainingCount;

  const [arenaCollectedCount, setArenaCollectedCount] = useState<number>(collectedHereCount);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const virtualInputRef = useRef(createEmptyVirtualFlightInput());

  useEffect(() => {
    setArenaCollectedCount(collectedHereCount);
  }, [collectedHereCount]);

  useEffect(() => {
    soundEngine.playPartThreeMusic();

    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x090704, 0.0028);

    const camera = new THREE.PerspectiveCamera(
      68,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      2000
    );
    camera.position.set(0, 8, 22);

    const { renderer, dispose: disposeStage } = createThreeStage(container, scene, camera, {
      exposure: 1.3,
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false)
    });

    const ambLight = new THREE.AmbientLight(0x2a1e08, 1.4);
    scene.add(ambLight);
    const sunLight = new THREE.DirectionalLight(0xfff3c4, 2.2);
    sunLight.position.set(60, 90, 40);
    scene.add(sunLight);

    // Golden cosmic starfield
    const starCount = 3200;
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(starCount * 3);
    const starCols = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 90 + Math.random() * 420;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      starPos[i * 3 + 2] = r * Math.cos(ph);

      const roll = Math.random();
      if (roll > 0.45) {
        starCols[i * 3] = 0.99;
        starCols[i * 3 + 1] = 0.82;
        starCols[i * 3 + 2] = 0.15;
      } else {
        starCols[i * 3] = 0.25;
        starCols[i * 3 + 1] = 0.92;
        starCols[i * 3 + 2] = 1.0;
      }
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    const starMat = new THREE.PointsMaterial({
      size: 1.4,
      vertexColors: true,
      transparent: true,
      opacity: 0.9
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // Golden Solar Core Landmark at Center of Arena
    const arenaCoreGeo = new THREE.OctahedronGeometry(6.5, 1);
    const arenaCoreMat = new THREE.MeshStandardMaterial({
      color: 0xfdcc0d,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      metalness: 0.85,
      roughness: 0.2,
      wireframe: true
    });
    const arenaCore = new THREE.Mesh(arenaCoreGeo, arenaCoreMat);
    scene.add(arenaCore);

    // Cosmic Dragon
    const dragon: DragonInstance = createCosmicDragon();
    dragon.group.scale.setScalar(1.35);
    dragon.group.rotation.order = 'YXZ';
    scene.add(dragon.group);

    // Spawn only uncollected rings out of the 25 unique Yellow Minigame rings
    interface ArenaRingObj {
      id: string;
      group: THREE.Group;
      position: THREE.Vector3;
      collected: boolean;
      colorHex: number;
      phase: number;
    }

    const burstPool = new RingBurstPool(scene, 4, 20, 7.0, 0.95);
    const arenaRings: ArenaRingObj[] = [];
    const arenaRingGroups: THREE.Group[] = [];
    const ringTorusGeo = new THREE.TorusGeometry(4.2, 0.34, 14, 44);
    const ringHaloGeo = new THREE.TorusGeometry(5.3, 0.1, 8, 32);

    YELLOW_MINIGAME_RINGS.forEach((ringId, idx) => {
      if (ringProgression.hasCollectedRing(ringId)) return;

      // Deterministic, well-spaced 3D spiral/nebula coordinates across wide arena
      const angle = idx * 0.72;
      const radialDist = 34 + (idx % 5) * 26 + Math.floor(idx / 5) * 9;
      const heightY = Math.sin(idx * 1.15) * 34;
      const rx = Math.cos(angle) * radialDist;
      const rz = Math.sin(angle) * radialDist - 25;

      const rGroup = new THREE.Group();
      rGroup.position.set(rx, heightY, rz);

      const isCyanAccent = idx % 5 === 4;
      const colorHex = isCyanAccent ? 0x00ffff : 0xfdcc0d;
      const torusMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: isCyanAccent ? 0x00ffff : 0xf59e0b,
        emissiveIntensity: 0.9,
        metalness: 0.85,
        roughness: 0.18
      });
      rGroup.add(new THREE.Mesh(ringTorusGeo, torusMat));

      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        wireframe: true,
        transparent: true,
        opacity: 0.45
      });
      rGroup.add(new THREE.Mesh(ringHaloGeo, haloMat));

      rGroup.userData = {
        id: ringId,
        collected: false,
        colorHex
      };

      scene.add(rGroup);
      arenaRingGroups.push(rGroup);
      arenaRings.push({
        id: ringId,
        group: rGroup,
        position: new THREE.Vector3(rx, heightY, rz),
        collected: false,
        colorHex,
        phase: idx * 0.6
      });
    });

    // Flight Physics & Controls (WASD + Mouse / Touch Drag Look)
    const keys = { w: false, s: false, a: false, d: false };
    renderer.domElement.style.touchAction = 'none';

    let mouseNormX = 0;
    let mouseNormY = 0;
    let lookPointerId: number | null = null;
    let prevTouchX = 0;
    let prevTouchY = 0;
    let lastTouchTime = 0;
    let pendingTouchYaw = 0;
    let touchTargetPitch = 0;
    let hasTouchPitch = false;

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

    const handleMouseMove = (e: MouseEvent) => {
      if (performance.now() - lastTouchTime < 800) return;
      hasTouchPitch = false;
      const rect = container.getBoundingClientRect();
      mouseNormX = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      mouseNormY = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);
    };

    const handleTouchLookDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || lookPointerId !== null) return;
      lookPointerId = e.pointerId;
      prevTouchX = e.clientX;
      prevTouchY = e.clientY;
      mouseNormX = 0;
      mouseNormY = 0;
      lastTouchTime = performance.now();
    };

    const handleTouchLookMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || e.pointerId !== lookPointerId) return;
      const dx = e.clientX - prevTouchX;
      const dy = e.clientY - prevTouchY;
      prevTouchX = e.clientX;
      prevTouchY = e.clientY;
      lastTouchTime = performance.now();

      pendingTouchYaw -= dx * 0.0055;
      touchTargetPitch = THREE.MathUtils.clamp(touchTargetPitch - dy * 0.0045, -0.78, 0.78);
      hasTouchPitch = true;
    };

    const handleTouchLookUp = (e: PointerEvent) => {
      if (e.pointerId !== lookPointerId) return;
      lookPointerId = null;
      lastTouchTime = performance.now();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    renderer.domElement.addEventListener('pointerdown', handleTouchLookDown);
    window.addEventListener('pointermove', handleTouchLookMove);
    window.addEventListener('pointerup', handleTouchLookUp);
    window.addEventListener('pointercancel', handleTouchLookUp);

    const dragonPos = new THREE.Vector3(0, 0, 20);
    const forwardVec = new THREE.Vector3(0, 0, -1);
    const camTargetPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    const camLookCurrent = new THREE.Vector3(0, 1.2, 12);

    let dragonYaw = 0;
    let yawVel = 0;
    let dragonPitch = 0;
    let dragonRoll = 0;
    let currentSpeed = 0;
    const maxSpeed = 36;
    const turnSpeed = 2.05;

    let animationFrameId = 0;
    const timer = new THREE.Timer();
    timer.connect(document);

    const animate = (timestamp?: number) => {
      animationFrameId = requestAnimationFrame(animate);
      timer.update(timestamp);
      const delta = Math.min(Math.max(timer.getDelta(), 0), 0.1);
      const time = timer.getElapsed();

      starField.rotation.y += 0.015 * delta;
      arenaCore.rotation.y += 0.45 * delta;
      arenaCore.rotation.x += 0.25 * delta;

      const vInput = virtualInputRef.current;

      // Turn A/D + D-Pad + smooth touch drag yaw + subtle mouse horizontal steering complement
      let targetYawVel = 0;
      if (keys.a || vInput.a) targetYawVel += turnSpeed;
      if (keys.d || vInput.d) targetYawVel -= turnSpeed;
      targetYawVel -= mouseNormX * 0.45;
      yawVel = THREE.MathUtils.damp(yawVel, targetYawVel, 8.5, delta);
      dragonYaw += yawVel * delta;

      if (Math.abs(pendingTouchYaw) > 0.0001) {
        const yawStep = pendingTouchYaw * (1 - Math.exp(-15 * delta));
        dragonYaw += yawStep;
        pendingTouchYaw -= yawStep;
      }

      // Mouse vertical pitch / touch drag pitch + virtual touch climb/dive
      const touchVertInput = (vInput.up ? 1 : 0) - (vInput.down ? 1 : 0);
      const effectivePitch =
        touchVertInput !== 0
          ? touchVertInput * 0.55
          : hasTouchPitch
          ? touchTargetPitch
          : THREE.MathUtils.clamp(mouseNormY * 0.72, -0.78, 0.78);
      dragonPitch = THREE.MathUtils.damp(dragonPitch, effectivePitch, 7.2, delta);
      dragonRoll = THREE.MathUtils.damp(dragonRoll, -yawVel * 0.18, 8.5, delta);

      // Forward / Backward speed (W / S / virtual stick & turbo)
      const boostMultiplier = vInput.boost ? 1.35 : 1;
      let targetSpeed = 0;
      if (keys.w || vInput.w) targetSpeed = maxSpeed * boostMultiplier;
      else if (keys.s || vInput.s) targetSpeed = -maxSpeed * 0.55;
      currentSpeed = THREE.MathUtils.damp(currentSpeed, targetSpeed, 4.8, delta);

      // 3D heading incorporating yaw & pitch
      const cosPitch = Math.cos(dragonPitch);
      forwardVec.set(
        -Math.sin(dragonYaw) * cosPitch,
        Math.sin(dragonPitch),
        -Math.cos(dragonYaw) * cosPitch
      ).normalize();

      dragonPos.addScaledVector(forwardVec, currentSpeed * delta);
      // Direct gentle mouse vertical lift or explicit touch Up/Down climb
      const climbDelta = (mouseNormY * 6.5 + touchVertInput * 24) * delta;
      dragonPos.y = THREE.MathUtils.clamp(
        dragonPos.y + climbDelta,
        -65,
        65
      );
      if (dragonPos.length() > 210) {
        dragonPos.setLength(210);
      }

      dragon.group.position.copy(dragonPos);
      // Dragon model's head faces +Z locally -> add Math.PI yaw and invert pitch sign
      dragon.group.rotation.set(-dragonPitch, dragonYaw + Math.PI, dragonRoll);

      const speedRatio = Math.abs(currentSpeed) / maxSpeed;
      dragon.updateAnimation(time, false, keys.w || vInput.w || vInput.boost, delta, {
        speedRatio,
        turnRate: yawVel,
        isGliding: speedRatio < 0.08 && !keys.w && !vInput.w
      });

      // Follow camera behind dragon with smooth exponential damping
      const camBack = 18;
      camTargetPos.set(
        dragonPos.x - forwardVec.x * camBack,
        dragonPos.y - forwardVec.y * camBack + 5.2,
        dragonPos.z - forwardVec.z * camBack
      );
      camera.position.lerp(camTargetPos, 1 - Math.exp(-8.0 * delta));
      lookTarget.set(
        dragonPos.x + forwardVec.x * 8,
        dragonPos.y + forwardVec.y * 8 + 1.2,
        dragonPos.z + forwardVec.z * 8
      );
      camLookCurrent.lerp(lookTarget, 1 - Math.exp(-10.5 * delta));
      camera.lookAt(camLookCurrent);

      // Animate & collect the 25 unique Yellow Vortex rings (zero allocations / checkRingCollisions)
      for (let i = 0; i < arenaRings.length; i++) {
        const ring = arenaRings[i];
        if (!ring.group.visible || ring.group.userData.collected) continue;
        ring.group.rotation.y += 1.2 * delta;
        ring.group.rotation.z = Math.sin(time * 1.5 + ring.phase) * 0.25;
      }

      checkRingCollisions(dragonPos, arenaRingGroups, 40.96, (ringId, pos) => {
        const matched = arenaRings.find((r) => r.id === ringId);
        if (matched) matched.collected = true;
        burstPool.trigger(pos, matched?.colorHex ?? 0xfdcc0d);
        const res = ringProgression.collectRing(ringId);
        soundEngine.playRingCollectSound(res.added ? 6 : 2);
      });

      burstPool.update(delta);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
      timer.dispose();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      renderer.domElement.removeEventListener('pointerdown', handleTouchLookDown);
      window.removeEventListener('pointermove', handleTouchLookMove);
      window.removeEventListener('pointerup', handleTouchLookUp);
      window.removeEventListener('pointercancel', handleTouchLookUp);

      dragon.dispose();
      burstPool.dispose();
      ringTorusGeo.dispose();
      ringHaloGeo.dispose();
      arenaCoreGeo.dispose();
      arenaCoreMat.dispose();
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
      disposeStage();
    };
  }, [bossCrownUnlocked]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#090704]">
      <div ref={containerRef} className="absolute inset-0 z-0" />
      <WebGLContextLostOverlay visible={contextLost} />

      {/* Top Left Exit + Top Right Arena Progress */}
      <div
        className="absolute top-12 md:top-3 left-2.5 right-2.5 sm:left-4 sm:right-4 z-20 flex items-center justify-between gap-2"
        style={{ pointerEvents: 'none' }}
      >
        <button
          type="button"
          style={{ pointerEvents: 'auto' }}
          onClick={() => {
            soundEngine.playClickSound();
            onExitToSpace();
          }}
          className="sgx-hud-btn inline-flex items-center gap-1.5 rounded-lg bg-[#05080F]/88 hover:bg-[#0e1b2f] border border-[#FDCC0D]/60 text-slate-200 font-mono-telemetry shadow-md transition-transform active:scale-95"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#FDCC0D] shrink-0" />
          <span className="hidden sm:inline">← Espacio</span>
          <span className="sm:hidden">Espacio</span>
        </button>

        <div
          style={{
            pointerEvents: 'none',
            clipPath:
              'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))'
          }}
          className="flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] bg-[#0a0804]/90 border border-[#FDCC0D]/65 text-[11px] font-mono-telemetry shadow-md whitespace-nowrap"
        >
          {remainingCount === 0 ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-[#00F5A0] shrink-0" />
              <span className="text-[#00F5A0] font-bold">25/25</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5 text-[#FDCC0D] shrink-0" />
              <span className="text-[#FDCC0D] font-bold tabular-nums">
                {arenaCollectedCount}/25
              </span>
            </>
          )}
        </div>
      </div>

      {/* Arena Complete Banner */}
      {remainingCount === 0 && (
        <div
          className="fixed bottom-26 sm:bottom-12 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-xl bg-[#0a140f]/92 border border-[#00F5A0]/70 text-center shadow-2xl max-w-[calc(100vw-2rem)]"
          style={{ pointerEvents: 'none' }}
        >
          <div className="text-xs font-heading font-bold text-[#00F5A0]">
            ¡Anillos del Vórtice Amarillo Completados!
          </div>
        </div>
      )}

      {/* Discreet Bottom-Right Controls Tag */}
      <div
        className="hidden lg:block fixed bottom-3 right-3 z-10 px-2.5 py-1 rounded-lg bg-[#05080f]/88 border border-[#FDCC0D]/40 text-[10px] font-mono-telemetry text-slate-300 shadow-md whitespace-nowrap"
        style={{ pointerEvents: 'none' }}
      >
        W/S: Volar · A/D: Girar · Mouse: Dirección
      </div>

      {/* Virtual Touch Flight Controls */}
      <TouchFlightControls inputRef={virtualInputRef} mode="nexus" />
    </div>
  );
};
