/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Observatorio Scene (Scene 1)
 * Features the exact master image 'observatorio_master.png' flat & extended with mouse parallax tilt,
 * subtle twinkling starfield overlay, sleeping cosmic dragon resting near the telescope,
 * and interactive telescope click to transport into outer space.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createThreeStage } from '../services/three-stage';
import { createStarfieldFromGlb } from '../services/space-glb-cache';
import { soundEngine } from '../services/sound-effects';
import { CLOUDFLARE_SLEEPER_DRAGON_MODEL } from '../config/cloudflare-assets';
import { createCosmicDragon, DragonInstance } from './CosmicDragonModel';
import { WebGLContextLostOverlay } from './WebGLContextLostOverlay';
import { Compass, Eye, AlertTriangle } from 'lucide-react';

const OBSERVATORIO_IMAGE_PATH = `${import.meta.env.BASE_URL}assets/aistudio/observatorio_master_5b716a1e.png`;

interface ObservatorioSceneProps {
  onLookThroughTelescope: () => void;
  onStartTelescopeTransition?: () => void;
  onRepeatObservatoryFlight?: () => void;
}

export const ObservatorioScene: React.FC<ObservatorioSceneProps> = ({
  onLookThroughTelescope,
  onStartTelescopeTransition,
  onRepeatObservatoryFlight
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const welcomeBannerRef = useRef<HTMLDivElement>(null);
  const [isZoomingOut, setIsZoomingOut] = useState<boolean>(false);
  const [fadeOutActive, setFadeOutActive] = useState<boolean>(false);
  const [imageState, setImageState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [contextLost, setContextLost] = useState<boolean>(false);

  const isZoomingOutRef = useRef<boolean>(false);
  const zoomTimerRef = useRef<number | null>(null);
  const fadeRafRef = useRef<number | null>(null);
  const onLookThroughTelescopeRef = useRef(onLookThroughTelescope);
  const onStartTelescopeTransitionRef = useRef(onStartTelescopeTransition);

  useEffect(() => {
    onLookThroughTelescopeRef.current = onLookThroughTelescope;
  }, [onLookThroughTelescope]);

  useEffect(() => {
    onStartTelescopeTransitionRef.current = onStartTelescopeTransition;
  }, [onStartTelescopeTransition]);

  const triggerTransportToSpace = useCallback(() => {
    if (isZoomingOutRef.current) return;
    isZoomingOutRef.current = true;
    setIsZoomingOut(true);
    onStartTelescopeTransitionRef.current?.();
    soundEngine.playWarpJump();

    if (fadeRafRef.current !== null) {
      cancelAnimationFrame(fadeRafRef.current);
    }
    fadeRafRef.current = requestAnimationFrame(() => {
      fadeRafRef.current = null;
      setFadeOutActive(true);
    });

    if (zoomTimerRef.current !== null) {
      window.clearTimeout(zoomTimerRef.current);
    }
    zoomTimerRef.current = window.setTimeout(() => {
      zoomTimerRef.current = null;
      onLookThroughTelescopeRef.current();
    }, 1050);
  }, []);

  useEffect(() => {
    // Start PartOne ambient music loop
    soundEngine.playPartOneMusic();

    const container = containerRef.current;
    if (!container) return;

    // Three.js Scene Setup
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      50,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      1000
    );
    camera.position.set(0, 0, 8.5);

    const { renderer, dispose: disposeStage } = createThreeStage(container, scene, camera, {
      exposure: 1.25,
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false)
    });

    // =========================================================================
    // 1. IMAGEN PRINCIPAL DEL OBSERVATORIO (Plana, extendida con Tilt Parallax)
    // =========================================================================
    const textureLoader = new THREE.TextureLoader();
    textureLoader.setCrossOrigin('anonymous');

    const masterTexture = textureLoader.load(
      OBSERVATORIO_IMAGE_PATH,
      () => setImageState('loaded'),
      undefined,
      () => setImageState('error')
    );
    masterTexture.colorSpace = THREE.SRGBColorSpace;

    // Plano principal con aspect ratio proporcional para cubrir el campo visual
    const planeAspect = 1.0; // Imagen cuadrada 1:1 original
    const planeHeight = 11.0;
    const planeWidth = planeHeight * planeAspect;

    const masterPlaneGeo = new THREE.PlaneGeometry(planeWidth, planeHeight, 32, 32);
    const masterPlaneMat = new THREE.MeshBasicMaterial({
      map: masterTexture,
      transparent: false,
      depthWrite: false
    });
    const masterPlaneMesh = new THREE.Mesh(masterPlaneGeo, masterPlaneMat);
    masterPlaneMesh.position.set(0, 0, -0.5);
    scene.add(masterPlaneMesh);

    // =========================================================================
    // 2. ESTRELLAS TITILANTES SUTILES EN EL CIELO DEL OBSERVATORIO
    // =========================================================================
    const starCount = 180;
    const starPositions = new Float32Array(starCount * 3);
    const starScales = new Float32Array(starCount);

    for (let i = 0; i < starCount; i++) {
      // Concentradas en la cúpula superior y el óculo celeste (y > 0.8)
      const u = (Math.random() - 0.5) * 6.5;
      const v = 0.8 + Math.random() * 4.2;
      const z = -0.2 + Math.random() * 0.4;

      starPositions[i * 3] = u;
      starPositions[i * 3 + 1] = v;
      starPositions[i * 3 + 2] = z;
      starScales[i] = 0.5 + Math.random() * 1.5;
    }

    const starField = createStarfieldFromGlb({
      scene,
      positions: starPositions,
      scales: starScales,
      baseScale: 0.14,
      tintHex: 0x99e6ff,
      opacity: 0.85,
      fog: false
    });

    // =========================================================================
    // 3. EL DRAGÓN CÓSMICO DURMIENDO PLÁCIDAMENTE CERCA DEL TELESCOPIO (Sleeper.glb)
    // =========================================================================
    const sleepingDragon: DragonInstance = createCosmicDragon(
      false,
      CLOUDFLARE_SLEEPER_DRAGON_MODEL.url
    );
    // Posicionar al dragón recostado sobre el suelo a la izquierda del telescopio, visible completo
    sleepingDragon.group.position.set(-1.35, -1.75, 1.2);
    sleepingDragon.group.rotation.set(0.15, Math.PI / 3.8, -0.05);
    sleepingDragon.group.scale.set(0.42, 0.42, 0.42);
    scene.add(sleepingDragon.group);

    // Luz ambiental suave para el dragón
    const dragonKeyLight = new THREE.DirectionalLight(0x38bdf8, 1.2);
    dragonKeyLight.position.set(-3, 2, 4);
    scene.add(dragonKeyLight);

    const dragonGoldRim = new THREE.PointLight(0xfdcc0d, 1.5, 6);
    dragonGoldRim.position.set(-1.35, -1.15, 2.5);
    scene.add(dragonGoldRim);

    // =========================================================================
    // 4. TELESCOPIO INTERACTIVO (Hitbox y Halo de Óptica)
    // =========================================================================
    const telescopeHitGroup = new THREE.Group();
    telescopeHitGroup.position.set(0.05, -0.9, 0.6);

    // Cilindro interactivo invisible para raycast exacto en el telescopio de la imagen
    const hitGeo = new THREE.CylinderGeometry(0.8, 1.2, 4.6, 16);
    const hitMat = new THREE.MeshBasicMaterial({
      visible: false
    });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData = { isTelescope: true };
    telescopeHitGroup.add(hitMesh);

    // Halo luminoso sutil en la lente del telescopio
    const lensGlowGeo = new THREE.RingGeometry(0.2, 0.55, 32);
    const lensGlowMat = new THREE.MeshBasicMaterial({
      color: 0x00ffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending
    });
    const lensGlow = new THREE.Mesh(lensGlowGeo, lensGlowMat);
    lensGlow.position.set(0.08, 0.9, 0.1);
    telescopeHitGroup.add(lensGlow);

    scene.add(telescopeHitGroup);

    // =========================================================================
    // 5. PARALAJE SUAVE CON EL RATÓN & INTERACCIÓN
    // =========================================================================
    let mouseX = 0;
    let mouseY = 0;
    let targetTiltX = 0;
    let targetTiltY = 0;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      mouseX = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      mouseY = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);

      targetTiltX = mouseX * 0.045; // inclinación sutil horizontal
      targetTiltY = -mouseY * 0.035; // inclinación sutil vertical
    };

    const raycaster = new THREE.Raycaster();
    const mouseVec = new THREE.Vector2();

    const handleClick = (e: MouseEvent) => {
      if (isZoomingOutRef.current) return;
      const rect = container.getBoundingClientRect();
      mouseVec.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      mouseVec.y = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);

      raycaster.setFromCamera(mouseVec, camera);
      const intersects = raycaster.intersectObjects([hitMesh], true);

      if (intersects.length > 0) {
        triggerTransportToSpace();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        if ((e.target as HTMLElement)?.tagName === 'BUTTON') return;
        e.preventDefault();
        triggerTransportToSpace();
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('keydown', handleKeyDown);
    container.addEventListener('click', handleClick);

    // ==========================================
    // ANIMATION LOOP
    // ==========================================
    let animationFrameId: number;
    const timer = new THREE.Timer();
    timer.connect(document);
    const dragonAnchorProj = new THREE.Vector3();

    const animate = (timestamp?: number) => {
      animationFrameId = requestAnimationFrame(animate);
      timer.update(timestamp);
      const delta = Math.min(Math.max(timer.getDelta(), 0), 0.1);
      const time = timer.getElapsed();

      // 1. Parallax sutil sobre la imagen y cámara (suavizado exponencial independiente de FPS)
      masterPlaneMesh.rotation.y = THREE.MathUtils.damp(
        masterPlaneMesh.rotation.y,
        targetTiltX,
        4.2,
        delta
      );
      masterPlaneMesh.rotation.x = THREE.MathUtils.damp(
        masterPlaneMesh.rotation.x,
        targetTiltY,
        4.2,
        delta
      );

      camera.position.x = THREE.MathUtils.damp(camera.position.x, mouseX * 0.35, 3.6, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, mouseY * 0.25, 3.6, delta);

      // 2. Respiración rítmica del dragón durmiente (o animación del modelo GLB)
      sleepingDragon.updateAnimation(time, true, false, delta, { speedRatio: 0, turnRate: 0 });

      // 3. Titileo de estrellas Star.glb en el cielo de la imagen
      starField.setOpacity(0.5 + Math.sin(time * 3.5) * 0.35);
      lensGlow.scale.setScalar(1 + Math.sin(time * 2.5) * 0.12);

      // Zoom out cinemático suave hacia el Hub (sin recrear WebGL)
      if (isZoomingOutRef.current) {
        camera.position.z = THREE.MathUtils.damp(camera.position.z, 17.5, 2.8, delta);
        camera.fov = THREE.MathUtils.damp(camera.fov, 72, 2.6, delta);
        camera.updateProjectionMatrix();
      }

      renderer.render(scene, camera);

      // Proyectar etiqueta de bienvenida a la derecha del dragón durmiente (sin GC)
      const bannerEl = welcomeBannerRef.current;
      if (bannerEl && !isZoomingOutRef.current) {
        dragonAnchorProj
          .set(
            sleepingDragon.group.position.x + 1.05,
            sleepingDragon.group.position.y + 0.12,
            sleepingDragon.group.position.z
          )
          .project(camera);

        const vw = container.clientWidth || window.innerWidth;
        const vh = container.clientHeight || window.innerHeight;
        const bw = bannerEl.offsetWidth || 240;
        const bh = bannerEl.offsetHeight || 56;

        const rawX = (dragonAnchorProj.x * 0.5 + 0.5) * vw;
        const rawY = (-dragonAnchorProj.y * 0.5 + 0.5) * vh - bh * 0.5;

        const clampedX = Math.max(12, Math.min(vw - bw - 12, rawX));
        const minSafeY = vh * 0.5 + 34;
        const maxSafeY = Math.max(minSafeY, vh - bh - 56);
        const clampedY = Math.max(minSafeY, Math.min(maxSafeY, rawY));

        bannerEl.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;
        bannerEl.style.opacity = '1';
      }
    };

    animate();

    return () => {
      if (zoomTimerRef.current !== null) {
        window.clearTimeout(zoomTimerRef.current);
        zoomTimerRef.current = null;
      }
      if (fadeRafRef.current !== null) {
        cancelAnimationFrame(fadeRafRef.current);
        fadeRafRef.current = null;
      }
      cancelAnimationFrame(animationFrameId);
      timer.dispose();
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('keydown', handleKeyDown);
      container.removeEventListener('click', handleClick);

      // Cleanup
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      starField.dispose();
      sleepingDragon.dispose();
      masterTexture.dispose();
      disposeStage();
    };
  }, [triggerTransportToSpace]);

  return (
    <div
      style={{
        pointerEvents: isZoomingOut ? 'none' : 'auto',
        opacity: fadeOutActive ? 0 : 1,
        transition: 'opacity 1000ms cubic-bezier(0.4, 0, 0.2, 1)',
        willChange: isZoomingOut ? 'opacity' : 'auto'
      }}
      className="relative w-full h-full overflow-hidden select-none bg-[#030611]"
    >
      {/* 3D Canvas Viewport */}
      <div ref={containerRef} className="absolute inset-0 z-0 cursor-pointer" />
      <WebGLContextLostOverlay visible={contextLost} />

      {/* Texture loading / error state */}
      {imageState === 'loading' && (
        <div className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center">
          <div className="px-4 py-2 rounded-lg bg-[#05080f]/90 border border-[#00FFFF]/40 text-xs font-mono-telemetry text-[#00FFFF]">
            Cargando cúpula del Observatorio Astral...
          </div>
        </div>
      )}

      {imageState === 'error' && (
        <div className="absolute inset-x-0 top-20 z-20 pointer-events-none flex justify-center px-4">
          <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16070c]/95 border border-rose-500/60 text-xs font-mono-telemetry text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>No se pudo cargar la ilustración del observatorio, pero el telescopio sigue activo.</span>
          </div>
        </div>
      )}

      {/* Accessible Dead-Center Telescope Entry Button (also works on touch / keyboard) */}
      {!isZoomingOut && (
        <div
          className="fixed inset-0 z-20 flex items-center justify-center px-4"
          style={{ pointerEvents: 'none' }}
        >
          <button
            type="button"
            style={{
              pointerEvents: 'auto',
              padding: 'clamp(10px, 1.5vw, 13px) clamp(18px, 2.8vw, 26px)',
              fontSize: 'clamp(12.5px, 1.45vw, 15px)',
              minHeight: '44px',
              clipPath:
                'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))'
            }}
            onClick={(e) => {
              e.stopPropagation();
              triggerTransportToSpace();
            }}
            className="flex items-center gap-2 bg-[#05080F]/82 backdrop-blur-md hover:bg-[#0c1a33]/92 border border-[#FDCC0D]/80 hover:border-[#00FFFF] text-white hover:text-[#00FFFF] font-mono-telemetry font-semibold tracking-wide shadow-[0_0_24px_rgba(253,204,13,0.28)] transition-transform active:scale-95"
          >
            <Eye className="w-4 h-4 sm:w-5 sm:h-5 text-[#FDCC0D] shrink-0" />
            <span className="whitespace-nowrap">Mirar por el Telescopio</span>
          </button>
        </div>
      )}

      {/* Welcome Message to the Right of the Sleeping Dragon */}
      {!isZoomingOut && (
        <div
          ref={welcomeBannerRef}
          style={{
            pointerEvents: 'none',
            opacity: 0,
            top: 0,
            left: 0,
            maxWidth: 'clamp(195px, 34vw, 310px)',
            padding: 'clamp(7px, 1vw, 11px) clamp(10px, 1.5vw, 15px)',
            clipPath:
              'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))'
          }}
          className="fixed z-20 bg-[#05080F]/84 backdrop-blur-md border border-[#00FFFF]/55 shadow-[0_0_20px_rgba(0,255,255,0.16)]"
        >
          <p
            className="text-slate-100 leading-snug font-sans"
            style={{ fontSize: 'clamp(11px, 1.25vw, 13.5px)' }}
          >
            <span className="font-heading font-bold text-[#FDCC0D]">Bienvenido a SGX Aion!</span>{' '}
            colecciona anillos para descubrir los secretos del universo
          </p>
        </div>
      )}

      {/* Discreet Button to Repeat Dragon Flight to Observatory */}
      {onRepeatObservatoryFlight && !isZoomingOut && (
        <button
          type="button"
          style={{ pointerEvents: 'auto' }}
          onClick={(e) => {
            e.stopPropagation();
            soundEngine.playDragonRoar();
            onRepeatObservatoryFlight();
          }}
          className="sgx-hud-btn fixed bottom-3 right-3 z-20 flex items-center gap-1.5 rounded-lg bg-[#05080f]/92 hover:bg-[#0c162b] border border-[#00FFFF]/45 hover:border-[#00FFFF]/80 text-slate-200 hover:text-[#00FFFF] font-mono-telemetry shadow-[0_0_14px_rgba(0,255,255,0.12)] transition-transform active:scale-95"
        >
          <Compass className="w-3.5 h-3.5 text-[#FDCC0D] shrink-0" />
          <span className="hidden sm:inline">Repetir Viaje</span>
          <span className="sm:hidden">Viaje</span>
        </button>
      )}

    </div>
  );
};
