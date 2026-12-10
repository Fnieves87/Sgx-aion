import './setup-env';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCloudflareAssetUrl,
  CLOUDFLARE_ASTEROID_MODEL,
  CLOUDFLARE_AUDIO_TRACKS,
  CLOUDFLARE_DRAGON_MODEL,
  CLOUDFLARE_R2_BASE_URL,
  CLOUDFLARE_SHOWCASE_MODELS,
  CLOUDFLARE_SLEEPER_DRAGON_MODEL,
  CLOUDFLARE_SPARK_GAMES,
  CLOUDFLARE_STAR_MODEL,
  extractNormalizedAssetFileName,
  isBackgroundMusicTrack
} from '../src/config/cloudflare-assets';
import { soundEngine } from '../src/services/sound-effects';

test('buildCloudflareAssetUrl codifica espacios y normaliza barras sin doble codificación', () => {
  assert.equal(
    buildCloudflareAssetUrl('Office chair.glb'),
    `${CLOUDFLARE_R2_BASE_URL}/Office%20chair.glb`
  );
  assert.equal(
    buildCloudflareAssetUrl('/Jen Icon.glb'),
    `${CLOUDFLARE_R2_BASE_URL}/Jen%20Icon.glb`
  );
  assert.equal(
    buildCloudflareAssetUrl(`${CLOUDFLARE_R2_BASE_URL}/Aion%20Flyer.glb`),
    `${CLOUDFLARE_R2_BASE_URL}/Aion%20Flyer.glb`
  );
  assert.equal(
    buildCloudflareAssetUrl('PartThree.MP3'),
    `${CLOUDFLARE_R2_BASE_URL}/PartThree.MP3`
  );
});

test('catálogo de Cloudflare R2 conserva nombres exactos de dragón, Showcase, Spark y audio', () => {
  assert.equal(CLOUDFLARE_DRAGON_MODEL.fileName, 'Aion Flyer.glb');
  assert.equal(
    CLOUDFLARE_DRAGON_MODEL.url,
    'https://pub-da04dd1c55d548b2a0f7a72d93a1c580.r2.dev/Aion%20Flyer.glb'
  );
  assert.equal(CLOUDFLARE_SLEEPER_DRAGON_MODEL.fileName, 'Sleeper.glb');
  assert.equal(
    CLOUDFLARE_SLEEPER_DRAGON_MODEL.url,
    'https://pub-da04dd1c55d548b2a0f7a72d93a1c580.r2.dev/Sleeper.glb'
  );
  assert.equal(CLOUDFLARE_ASTEROID_MODEL.fileName, 'Asteroid.glb');
  assert.equal(
    CLOUDFLARE_ASTEROID_MODEL.url,
    'https://pub-da04dd1c55d548b2a0f7a72d93a1c580.r2.dev/Asteroid.glb'
  );
  assert.equal(CLOUDFLARE_STAR_MODEL.fileName, 'Star.glb');
  assert.equal(
    CLOUDFLARE_STAR_MODEL.url,
    'https://pub-da04dd1c55d548b2a0f7a72d93a1c580.r2.dev/Star.glb'
  );

  assert.deepEqual(
    CLOUDFLARE_SHOWCASE_MODELS.map((m) => m.glbFileName),
    [
      'Aldarionportfolio.glb',
      'FutuLamp.glb',
      'Lupu.glb',
      'Office chair.glb',
      'Projector.glb',
      'RaidenPortfolio.glb'
    ]
  );

  assert.deepEqual(
    CLOUDFLARE_SPARK_GAMES.map((g) => ({
      title: g.title,
      rings: g.requiredRings,
      color: g.galaxyColor,
      glb: g.customModelFileName,
      url: g.gameUrl
    })),
    [
      {
        title: 'Judgement cat',
        rings: 15,
        color: '#a855f7',
        glb: 'cartoon_skull.glb',
        url: 'https://rammy427.itch.io/judgment-cat'
      },
      {
        title: 'Bogo Gift Sort',
        rings: 30,
        color: '#ef4444',
        glb: 'gift_box.glb',
        url: 'https://rammy427.itch.io/bogo-gift-sort'
      },
      {
        title: 'Thalassophobia',
        rings: 50,
        color: '#3b82f6',
        glb: 'Jen Icon.glb',
        url: 'https://christianjm-81001.itch.io/thalassophobia'
      }
    ]
  );

  assert.equal(CLOUDFLARE_AUDIO_TRACKS.PartOne.fileName, 'PartOne.mp3');
  assert.equal(CLOUDFLARE_AUDIO_TRACKS.PartTwo.fileName, 'PartTwo.mp3');
  assert.equal(CLOUDFLARE_AUDIO_TRACKS.PartThree.fileName, 'PartThree.MP3');
  assert.equal(CLOUDFLARE_AUDIO_TRACKS.Boss.fileName, 'Boss.MP3');
});

test('isBackgroundMusicTrack clasifica estrictamente las 4 pistas musicales sin incluir SFX ni otros archivos', () => {
  assert.equal(isBackgroundMusicTrack('PartOne.mp3'), true);
  assert.equal(isBackgroundMusicTrack('partone.mp3'), true);
  assert.equal(isBackgroundMusicTrack(CLOUDFLARE_AUDIO_TRACKS.PartTwo.url), true);
  assert.equal(isBackgroundMusicTrack('https://pub-da04dd1c55d548b2a0f7a72d93a1c580.r2.dev/PartThree.MP3?v=2'), true);
  assert.equal(isBackgroundMusicTrack('/audio/BOSS.MP3'), true);

  assert.equal(extractNormalizedAssetFileName(CLOUDFLARE_AUDIO_TRACKS.PartThree.url), 'partthree.mp3');
  assert.equal(isBackgroundMusicTrack('sfx_ring_collect.mp3'), false);
  assert.equal(isBackgroundMusicTrack('PartFour.mp3'), false);
  assert.equal(isBackgroundMusicTrack('Aion Flyer.glb'), false);
  assert.equal(isBackgroundMusicTrack(''), false);
});

test('isMusicMuted silencia solo música entre cambios de zona sin alterar SFX ni el mute global', () => {
  const createdAudios: Array<{
    src: string;
    loop: boolean;
    volume: number;
    muted: boolean;
    paused: boolean;
    currentTime: number;
    play: () => Promise<void>;
    pause: () => void;
    removeAttribute: () => void;
    load: () => void;
  }> = [];

  const OriginalAudio = (globalThis as unknown as { Audio?: unknown }).Audio;
  class MockAudio {
    public src: string;
    public loop = false;
    public preload = '';
    public volume = 1;
    public muted = false;
    public paused = true;
    public currentTime = 0;

    constructor(url: string) {
      this.src = url;
      createdAudios.push(this);
    }

    public play() {
      this.paused = false;
      return Promise.resolve();
    }

    public pause() {
      this.paused = true;
    }

    public removeAttribute() {}
    public load() {}
  }

  (globalThis as unknown as { Audio: typeof MockAudio }).Audio = MockAudio;
  try {
    soundEngine.stopMusic();
    soundEngine.setMute(false);
    soundEngine.setMusicMuted(false);
    assert.equal(soundEngine.getIsMusicMuted(), false);

    soundEngine.playPartOneMusic(true);
    assert.equal(createdAudios.length, 1);
    assert.equal(createdAudios[0].src, CLOUDFLARE_AUDIO_TRACKS.PartOne.url);
    assert.equal(createdAudios[0].muted, false);

    // Mutear solo música
    soundEngine.setMusicMuted(true);
    assert.equal(soundEngine.getIsMusicMuted(), true);
    assert.equal(soundEngine.getIsMuted(), false);
    assert.equal(createdAudios[0].muted, true);

    // Cambiar de zona a PartTwo -> PartThree -> Boss debe respetar isMusicMuted = true
    soundEngine.playPartTwoMusic(true);
    assert.equal(createdAudios[1].src, CLOUDFLARE_AUDIO_TRACKS.PartTwo.url);
    assert.equal(createdAudios[1].muted, true);

    soundEngine.playPartThreeMusic(true);
    assert.equal(createdAudios[2].src, CLOUDFLARE_AUDIO_TRACKS.PartThree.url);
    assert.equal(createdAudios[2].muted, true);

    soundEngine.playBossMusic(true);
    assert.equal(createdAudios[3].src, CLOUDFLARE_AUDIO_TRACKS.Boss.url);
    assert.equal(createdAudios[3].muted, true);

    // Desmutear música activa inmediatamente la pista de la zona actual
    soundEngine.setMusicMuted(false);
    assert.equal(createdAudios[3].muted, false);
    assert.equal(localStorage.getItem('sgx_music_muted'), 'false');
  } finally {
    soundEngine.stopMusic();
    soundEngine.setMusicMuted(false);
    if (OriginalAudio === undefined) {
      delete (globalThis as unknown as { Audio?: unknown }).Audio;
    } else {
      (globalThis as unknown as { Audio: unknown }).Audio = OriginalAudio;
    }
  }
});
