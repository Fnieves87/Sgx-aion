/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX OMNI-CANVAS | Fabian Nieves Cosmic Remix
 * Interactive Astronomical Observatory -> Deep Space ->
 * Star Fox Galactic Dragon Flight (5 Celestial Rings on Spark/Showcase, Direct Portal on Observatory/Bio) ->
 * Nexus de Galaxias (SGX.Spark & Bio) & Galería 3D de Modelos/Ambientes (SGX.Showcase).
 */

import React, { Suspense, lazy, useState, useEffect, useCallback } from 'react';
import { PillarId } from './config/sgx-config';
import { soundEngine } from './services/sound-effects';
import {
  FastTravelDestination,
  SGXGlobalProgressionHUD
} from './components/SGXGlobalProgressionHUD';

const SGXLoader = lazy(() =>
  import('./components/SGXLoader').then((m) => ({ default: m.SGXLoader }))
);
const SGXRemixLab = lazy(() =>
  import('./components/SGXRemixLab').then((m) => ({ default: m.SGXRemixLab }))
);
const SGXGrimoireModal = lazy(() =>
  import('./components/SGXGrimoireModal').then((m) => ({ default: m.SGXGrimoireModal }))
);
const SGXExportModal = lazy(() =>
  import('./components/SGXExportModal').then((m) => ({ default: m.SGXExportModal }))
);
const SGXPillarScopeModal = lazy(() =>
  import('./components/SGXPillarScopeModal').then((m) => ({ default: m.SGXPillarScopeModal }))
);

// Custom Cosmic Remix Scenes
const ObservatorioScene = lazy(() =>
  import('./components/ObservatorioScene').then((m) => ({ default: m.ObservatorioScene }))
);
const BiographyView = lazy(() =>
  import('./components/BiographyView').then((m) => ({ default: m.BiographyView }))
);
const DeepSpaceScene = lazy(() =>
  import('./components/DeepSpaceScene').then((m) => ({ default: m.DeepSpaceScene }))
);
const DragonFlightMinigame = lazy(() =>
  import('./components/DragonFlightMinigame').then((m) => ({ default: m.DragonFlightMinigame }))
);
const GalaxyNexusView = lazy(() =>
  import('./components/GalaxyNexusView').then((m) => ({ default: m.GalaxyNexusView }))
);
const ShowcaseGalleryView = lazy(() =>
  import('./components/ShowcaseGalleryView').then((m) => ({ default: m.ShowcaseGalleryView }))
);
const YellowVortexMinigame = lazy(() =>
  import('./components/YellowVortexMinigame').then((m) => ({ default: m.YellowVortexMinigame }))
);
const RedVortexBossScene = lazy(() =>
  import('./components/RedVortexBossScene').then((m) => ({ default: m.RedVortexBossScene }))
);

// Baseline fallback modules
const StageModule = lazy(() =>
  import('./components/modules/StageModule').then((m) => ({ default: m.StageModule }))
);
const StoryModule = lazy(() =>
  import('./components/modules/StoryModule').then((m) => ({ default: m.StoryModule }))
);
const SystemModule = lazy(() =>
  import('./components/modules/SystemModule').then((m) => ({ default: m.SystemModule }))
);
const SynthesizeModule = lazy(() =>
  import('./components/modules/SynthesizeModule').then((m) => ({ default: m.SynthesizeModule }))
);

const SceneLoadingFallback: React.FC = () => (
  <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-[#050505] text-slate-200">
    <div className="w-9 h-9 rounded-full border-2 border-[#00FFFF]/30 border-t-[#FDCC0D] animate-spin" />
    <span className="text-xs font-mono-telemetry tracking-widest uppercase text-[#00FFFF]">
      Sincronizando Sector Cósmico...
    </span>
  </div>
);

export type AppScene =
  | 'OBSERVATORY'
  | 'BIOGRAPHY'
  | 'DEEP_SPACE'
  | 'DRAGON_FLIGHT'
  | 'GALAXY_NEXUS'
  | 'SHOWCASE_GALLERY'
  | 'YELLOW_MINIGAME'
  | 'RED_BOSS'
  | 'MODULE_VIEW';

export default function App() {
  const [showLoader, setShowLoader] = useState<boolean>(false);
  // Initial experience begins with Dragon Flight direct portal entry into Observatory
  const [currentScene, setCurrentScene] = useState<AppScene>('DRAGON_FLIGHT');
  const [flightDestination, setFlightDestination] = useState<'OBSERVATORY' | 'SPARK' | 'SHOWCASE' | 'BIOGRAPHY'>('OBSERVATORY');
  const [collectedRingsSpark, setCollectedRingsSpark] = useState<number>(0);
  const [collectedRingsShowcase, setCollectedRingsShowcase] = useState<number>(0);
  const [sessionResetKey, setSessionResetKey] = useState<number>(0);
  const [activePillar, setActivePillar] = useState<PillarId>('SPARK');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isObservatoryToHubTransition, setIsObservatoryToHubTransition] = useState<boolean>(false);
  const [hubFadeVisible, setHubFadeVisible] = useState<boolean>(false);

  // Modals
  const [isRemixLabOpen, setIsRemixLabOpen] = useState<boolean>(false);
  const [isGrimoireOpen, setIsGrimoireOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isScopeModalOpen, setIsScopeModalOpen] = useState<boolean>(false);

  // Toggle Mute
  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      soundEngine.setMute(next);
      return next;
    });
  }, []);

  // Global Keyboard Shortcuts (M for Mute, Esc for Modals)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
      } else if (e.code === 'Escape') {
        if (isScopeModalOpen) setIsScopeModalOpen(false);
        else if (isRemixLabOpen) setIsRemixLabOpen(false);
        else if (isGrimoireOpen) setIsGrimoireOpen(false);
        else if (isExportOpen) setIsExportOpen(false);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [handleToggleMute, isExportOpen, isGrimoireOpen, isRemixLabOpen, isScopeModalOpen]);

  // Global audio context unlock on first user interaction
  useEffect(() => {
    const unlockAudio = () => {
      soundEngine.initContext();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Synchronize looping Cloudflare R2 zone music
  const playMusicForScene = useCallback((scene: AppScene, forceRestart = false) => {
    if (scene === 'OBSERVATORY') {
      soundEngine.playPartOneMusic(forceRestart);
    } else if (scene === 'DEEP_SPACE') {
      soundEngine.playPartTwoMusic(forceRestart);
    } else if (scene === 'RED_BOSS') {
      soundEngine.playBossMusic(forceRestart);
    } else {
      // SHOWCASE_GALLERY, GALAXY_NEXUS (Spark), BIOGRAPHY, YELLOW_MINIGAME, DRAGON_FLIGHT, MODULE_VIEW
      soundEngine.playPartThreeMusic(forceRestart);
    }
  }, []);

  useEffect(() => {
    playMusicForScene(currentScene);
  }, [currentScene, playMusicForScene]);

  // Preload Hub chunk while in Observatory so simultaneous zoom-out + fade-in starts instantaneously
  useEffect(() => {
    if (currentScene === 'OBSERVATORY') {
      void import('./components/DeepSpaceScene');
    } else {
      setIsObservatoryToHubTransition(false);
      setHubFadeVisible(false);
    }
  }, [currentScene]);

  useEffect(() => {
    if (!isObservatoryToHubTransition) {
      setHubFadeVisible(false);
      return;
    }
    const raf = requestAnimationFrame(() => {
      setHubFadeVisible(true);
    });
    return () => cancelAnimationFrame(raf);
  }, [isObservatoryToHubTransition]);

  const handleSelectPillar = (pillar: PillarId) => {
    setActivePillar(pillar);
    if (pillar === 'SPARK') {
      setCurrentScene('GALAXY_NEXUS');
    } else if (pillar === 'SHOWCASE') {
      setCurrentScene('SHOWCASE_GALLERY');
    } else {
      setCurrentScene('MODULE_VIEW');
    }
  };

  const handleFastTravel = useCallback(
    (dest: FastTravelDestination) => {
      playMusicForScene(dest, dest === 'OBSERVATORY');
      setCurrentScene(dest);
    },
    [playMusicForScene]
  );

  const handleResetProgress = useCallback(() => {
    setCollectedRingsSpark(0);
    setCollectedRingsShowcase(0);
    setIsRemixLabOpen(false);
    setIsGrimoireOpen(false);
    setIsExportOpen(false);
    setIsScopeModalOpen(false);
    setFlightDestination('OBSERVATORY');
    setSessionResetKey((k) => k + 1);
    setCurrentScene('DRAGON_FLIGHT');
  }, []);

  const handleRepeatObservatoryFlight = useCallback(() => {
    setFlightDestination('OBSERVATORY');
    setSessionResetKey((k) => k + 1);
    setCurrentScene('DRAGON_FLIGHT');
  }, []);

  return (
    <div className="relative w-full h-screen min-h-screen flex flex-col bg-[#050505] text-slate-100 overflow-hidden select-none">
      {/* Official SGX Holographic Loader */}
      {showLoader && (
        <Suspense fallback={null}>
          <SGXLoader onComplete={() => setShowLoader(false)} />
        </Suspense>
      )}

      {/* Synchronized Global Ring Progression Counter (X/60), Fast Travel & Notifications */}
      <SGXGlobalProgressionHUD
        currentScene={currentScene}
        onFastTravel={handleFastTravel}
        onResetProgress={handleResetProgress}
        onOpenRemixLab={() => setIsRemixLabOpen(true)}
      />

      {/* Main Viewport Content - Full Immersion Canvas */}
      <main className="relative flex-1 w-full h-full overflow-hidden bg-[#050505]">
        <Suspense fallback={<SceneLoadingFallback />}>
          {/* SCENE 2: ESPACIO PROFUNDO / HUB (Music PartTwo) - fades in smoothly during Observatory zoom-out */}
          {(currentScene === 'DEEP_SPACE' ||
            (currentScene === 'OBSERVATORY' && isObservatoryToHubTransition)) && (
            <div
              key="scene-deep-space-hub"
              style={{
                opacity: currentScene === 'DEEP_SPACE' || hubFadeVisible ? 1 : 0,
                pointerEvents:
                  currentScene === 'OBSERVATORY' && isObservatoryToHubTransition ? 'none' : 'auto',
                transition: 'opacity 850ms ease-out',
                willChange: isObservatoryToHubTransition ? 'opacity' : 'auto'
              }}
              className="absolute inset-0 z-0"
            >
              <Suspense fallback={null}>
                <DeepSpaceScene
                  onSelectOption={(option, bypassMinigame) => {
                    if (option === 'YELLOW_MINIGAME') {
                      setCurrentScene('YELLOW_MINIGAME');
                      return;
                    }
                    if (option === 'RED_BOSS') {
                      setCurrentScene('RED_BOSS');
                      return;
                    }
                    setFlightDestination(option);
                    if (bypassMinigame) {
                      if (option === 'SPARK') {
                        setCurrentScene('GALAXY_NEXUS');
                      } else if (option === 'SHOWCASE') {
                        setCurrentScene('SHOWCASE_GALLERY');
                      } else {
                        setCurrentScene('BIOGRAPHY');
                      }
                    } else {
                      setCurrentScene('DRAGON_FLIGHT');
                    }
                  }}
                  onBackToObservatory={() => {
                    soundEngine.playPartOneMusic();
                    setCurrentScene('OBSERVATORY');
                  }}
                />
              </Suspense>
            </div>
          )}

          {/* SCENE 1: OBSERVATORIO (Music PartOne) - stays above Hub while zooming out & fading */}
          {currentScene === 'OBSERVATORY' && (
            <div
              key="scene-observatory"
              style={{
                pointerEvents: isObservatoryToHubTransition ? 'none' : 'auto'
              }}
              className="absolute inset-0 z-10"
            >
              <ObservatorioScene
                onStartTelescopeTransition={() => setIsObservatoryToHubTransition(true)}
                onLookThroughTelescope={() => {
                  setIsObservatoryToHubTransition(false);
                  setCurrentScene('DEEP_SPACE');
                }}
                onRepeatObservatoryFlight={handleRepeatObservatoryFlight}
              />
            </div>
          )}

          {/* SCENE 1.1: BIOGRAFIA DE FABIAN NIEVES (Acceso desde vórtice Bio o 3ª Galaxia) */}
          {currentScene === 'BIOGRAPHY' && (
            <BiographyView
              onBack={() => setCurrentScene('DEEP_SPACE')}
              backLabel="← Volver al Espacio Profundo"
            />
          )}

          {/* SCENE 3: MINIJUEGO VUELO DEL DRAGÓN GALÁCTICO (5 ANILLOS / RUTA PORTAL) */}
          {currentScene === 'DRAGON_FLIGHT' && (
            <DragonFlightMinigame
              key={`${flightDestination}-${sessionResetKey}`}
              destination={flightDestination}
              onComplete={(collectedRings) => {
                if (flightDestination === 'OBSERVATORY') {
                  soundEngine.playPartOneMusic(true);
                  setCurrentScene('OBSERVATORY');
                } else if (flightDestination === 'SPARK') {
                  setCollectedRingsSpark(collectedRings);
                  setCurrentScene('GALAXY_NEXUS');
                } else if (flightDestination === 'SHOWCASE') {
                  setCollectedRingsShowcase(collectedRings);
                  setCurrentScene('SHOWCASE_GALLERY');
                } else if (flightDestination === 'BIOGRAPHY') {
                  setCurrentScene('BIOGRAPHY');
                }
              }}
              onExit={() => {
                if (flightDestination === 'OBSERVATORY') {
                  soundEngine.playPartOneMusic(true);
                  setCurrentScene('OBSERVATORY');
                } else {
                  setCurrentScene('DEEP_SPACE');
                }
              }}
            />
          )}

          {/* SCENE 4: NEXUS DE GALAXIAS (DESTINATION SGX.SPARK - Con 3ª Galaxia para Bio) */}
          {currentScene === 'GALAXY_NEXUS' && (
            <GalaxyNexusView
              collectedRings={collectedRingsSpark}
              onBackToSpace={() => setCurrentScene('DEEP_SPACE')}
              onGoToFlight={() => {
                setFlightDestination('SPARK');
                setCurrentScene('DRAGON_FLIGHT');
              }}
              onGoToBio={() => setCurrentScene('BIOGRAPHY')}
            />
          )}

          {/* SCENE 5: GALERIA 3D & AMBIENTES (DESTINATION SGX.SHOWCASE) */}
          {currentScene === 'SHOWCASE_GALLERY' && (
            <ShowcaseGalleryView
              collectedRings={collectedRingsShowcase}
              onBackToSpace={() => setCurrentScene('DEEP_SPACE')}
              onGoToFlight={() => {
                setFlightDestination('SHOWCASE');
                setCurrentScene('DRAGON_FLIGHT');
              }}
            />
          )}

          {/* SCENE 5.5: VÓRTICE AMARILLO (ARENA DE 25 ANILLOS - 25+ RINGS) */}
          {currentScene === 'YELLOW_MINIGAME' && (
            <YellowVortexMinigame onExitToSpace={() => setCurrentScene('DEEP_SPACE')} />
          )}

          {/* SCENE 5.6: VÓRTICE ROJO (JEFE FINAL - 60/60 RINGS) */}
          {currentScene === 'RED_BOSS' && (
            <RedVortexBossScene onExitToSpace={() => setCurrentScene('DEEP_SPACE')} />
          )}

          {/* SCENE 6: FALLBACK TO OTHER BASELINE PILLAR MODULES */}
          {currentScene === 'MODULE_VIEW' && (
            <div className="relative w-full h-full pt-14">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClickSound();
                  setCurrentScene('DEEP_SPACE');
                }}
                className="fixed bottom-4 left-4 z-40 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#05080f]/95 hover:bg-[#0f172a] border border-[#00FFFF]/50 text-[#00FFFF] text-xs font-mono-telemetry font-bold shadow-[0_0_20px_rgba(0,255,255,0.2)] transition-transform active:scale-95"
              >
                ← Volver al Espacio Profundo
              </button>
              {activePillar === 'STAGE' && <StageModule onOpenRemix={() => setIsRemixLabOpen(true)} isMuted={isMuted} />}
              {activePillar === 'STORY' && <StoryModule onOpenRemix={() => setIsRemixLabOpen(true)} isMuted={isMuted} />}
              {activePillar === 'SYSTEM' && <SystemModule onOpenRemix={() => setIsRemixLabOpen(true)} isMuted={isMuted} />}
              {activePillar === 'SYNTHESIZE' && (
                <SynthesizeModule
                  onOpenRemix={() => setIsRemixLabOpen(true)}
                  isMuted={isMuted}
                  onToggleMute={handleToggleMute}
                />
              )}
            </div>
          )}
        </Suspense>
      </main>

      {/* Modals (lazy-loaded only when opened) */}
      <Suspense fallback={null}>
        {isRemixLabOpen && (
          <SGXRemixLab
            initialPillar={activePillar}
            isOpen={isRemixLabOpen}
            onClose={() => setIsRemixLabOpen(false)}
            onSelectPillar={handleSelectPillar}
          />
        )}

        {isGrimoireOpen && (
          <SGXGrimoireModal
            isOpen={isGrimoireOpen}
            onClose={() => setIsGrimoireOpen(false)}
          />
        )}

        {isExportOpen && (
          <SGXExportModal
            isOpen={isExportOpen}
            activePillar={activePillar}
            onClose={() => setIsExportOpen(false)}
          />
        )}

        {isScopeModalOpen && (
          <SGXPillarScopeModal
            initialPillar={activePillar}
            isOpen={isScopeModalOpen}
            onClose={() => setIsScopeModalOpen(false)}
            onSelectPillar={handleSelectPillar}
          />
        )}
      </Suspense>
    </div>
  );
}
