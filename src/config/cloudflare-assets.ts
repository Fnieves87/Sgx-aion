/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Central Cloudflare R2 Asset Registry & URL Normalizer for SGX.Aion
 * All .glb 3D models and looping soundtrack .mp3/.MP3 assets are served from Cloudflare R2.
 */

export const CLOUDFLARE_R2_BASE_URL = 'https://pub-da04dd1c55d548b2a0f7a72d93a1c580.r2.dev';

/**
 * Normalizes and safely encodes each path segment for Cloudflare R2 asset URLs
 * (handles spaces like "Office chair.glb", "Jen Icon.glb", "Aion Flyer.glb" without double-encoding).
 */
export function buildCloudflareAssetUrl(
  assetPathOrUrl: string,
  baseUrl: string = CLOUDFLARE_R2_BASE_URL
): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  const trimmed = (assetPathOrUrl || '').trim();
  if (!trimmed) return cleanBase;

  // If already a full http(s) URL, normalize pathname segments cleanly
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const encodedSegments = parsed.pathname
        .split('/')
        .filter((seg) => seg.length > 0)
        .map((seg) => {
          try {
            return encodeURIComponent(decodeURIComponent(seg));
          } catch {
            return encodeURIComponent(seg);
          }
        });
      parsed.pathname = '/' + encodedSegments.join('/');
      return parsed.toString();
    } catch {
      return trimmed;
    }
  }

  const normalizedRel = trimmed.replace(/^\/+/, '');
  const encodedPath = normalizedRel
    .split('/')
    .filter((seg) => seg.length > 0)
    .map((seg) => {
      try {
        return encodeURIComponent(decodeURIComponent(seg));
      } catch {
        return encodeURIComponent(seg);
      }
    })
    .join('/');

  return `${cleanBase}/${encodedPath}`;
}

/**
 * Primary Cosmic Dragon 3D Model (.GLB) served from Cloudflare R2
 */
export const CLOUDFLARE_DRAGON_MODEL = {
  fileName: 'Aion Flyer.glb',
  url: buildCloudflareAssetUrl('Aion Flyer.glb')
} as const;

/**
 * Observatory Sleeping Dragon 3D Model (.GLB) served from Cloudflare R2
 */
export const CLOUDFLARE_SLEEPER_DRAGON_MODEL = {
  fileName: 'Sleeper.glb',
  url: buildCloudflareAssetUrl('Sleeper.glb')
} as const;

/**
 * Asteroid 3D Model (.GLB) for Dragon Flight corridor
 */
export const CLOUDFLARE_ASTEROID_MODEL = {
  fileName: 'Asteroid.glb',
  url: buildCloudflareAssetUrl('Asteroid.glb')
} as const;

/**
 * 3D Star Model (.GLB) instanced across all starfields
 */
export const CLOUDFLARE_STAR_MODEL = {
  fileName: 'Star.glb',
  url: buildCloudflareAssetUrl('Star.glb')
} as const;

/**
 * Looping Zone Music Tracks served from Cloudflare R2 (exact case-sensitive filenames)
 */
export const CLOUDFLARE_AUDIO_TRACKS = {
  PartOne: {
    fileName: 'PartOne.mp3',
    url: buildCloudflareAssetUrl('PartOne.mp3'),
    label: 'PartOne (Observatorio Astral)'
  },
  PartTwo: {
    fileName: 'PartTwo.mp3',
    url: buildCloudflareAssetUrl('PartTwo.mp3'),
    label: 'PartTwo (Selección de Vórtices)'
  },
  PartThree: {
    fileName: 'PartThree.MP3',
    url: buildCloudflareAssetUrl('PartThree.MP3'),
    label: 'PartThree (Showcase · Spark · Bio · Anillos)'
  },
  Boss: {
    fileName: 'Boss.MP3',
    url: buildCloudflareAssetUrl('Boss.MP3'),
    label: 'Boss (Combate Jefe Final)'
  }
} as const;

/**
 * Exact normalized filenames classified strictly as background music (case-insensitive)
 */
export const BACKGROUND_MUSIC_FILENAMES = [
  'partone.mp3',
  'parttwo.mp3',
  'partthree.mp3',
  'boss.mp3'
] as const;

/**
 * Extracts and lowercases the decoded filename from a filename, relative path, or URL.
 */
export function extractNormalizedAssetFileName(fileNameOrUrl: string): string {
  const raw = (fileNameOrUrl || '').trim();
  if (!raw) return '';

  let pathname = raw;
  if (/^https?:\/\//i.test(raw)) {
    try {
      pathname = new URL(raw).pathname;
    } catch {
      pathname = raw.split(/[?#]/)[0];
    }
  } else {
    pathname = raw.split(/[?#]/)[0];
  }

  const lastSegment = pathname.split('/').filter(Boolean).pop() ?? '';
  try {
    return decodeURIComponent(lastSegment).trim().toLowerCase();
  } catch {
    return lastSegment.trim().toLowerCase();
  }
}

/**
 * Strict classifier returning true ONLY for the 4 zone background music tracks
 * (PartOne.mp3, PartTwo.mp3, PartThree.MP3, Boss.MP3) and false for any SFX or other asset.
 */
export function isBackgroundMusicTrack(fileNameOrUrl: string): boolean {
  const normalized = extractNormalizedAssetFileName(fileNameOrUrl);
  return (BACKGROUND_MUSIC_FILENAMES as readonly string[]).includes(normalized);
}

export interface CloudflareShowcaseModelSpec {
  id: string;
  name: string;
  description: string;
  scale: number;
  dateAdded: string;
  hasCustomGlb: true;
  type: 'custom-glb';
  glbFileName: string;
  glbUrl: string;
}

/**
 * Exact 6 Showcase 3D Pillar Models hosted on Cloudflare R2
 */
export const CLOUDFLARE_SHOWCASE_MODELS: CloudflareShowcaseModelSpec[] = [
  {
    id: 'cf-showcase-1',
    name: 'Aldarion Portfolio',
    description: 'Pieza arquitectónica y showcase 3D de Aldarion desplegada desde Cloudflare R2.',
    scale: 1,
    dateAdded: '2026-12-01',
    hasCustomGlb: true,
    type: 'custom-glb',
    glbFileName: 'Aldarionportfolio.glb',
    glbUrl: buildCloudflareAssetUrl('Aldarionportfolio.glb')
  },
  {
    id: 'cf-showcase-2',
    name: 'FutuLamp',
    description: 'Luminaria futurista de diseño industrial con acabado PBR metálico.',
    scale: 1,
    dateAdded: '2026-12-02',
    hasCustomGlb: true,
    type: 'custom-glb',
    glbFileName: 'FutuLamp.glb',
    glbUrl: buildCloudflareAssetUrl('FutuLamp.glb')
  },
  {
    id: 'cf-showcase-3',
    name: 'Lupu',
    description: 'Escultura y modelo de personaje 3D estilizado Lupu con iluminación RoomEnvironment.',
    scale: 1,
    dateAdded: '2026-12-03',
    hasCustomGlb: true,
    type: 'custom-glb',
    glbFileName: 'Lupu.glb',
    glbUrl: buildCloudflareAssetUrl('Lupu.glb')
  },
  {
    id: 'cf-showcase-4',
    name: 'Office Chair',
    description: 'Modelo de mobiliario ergonómico detallado con malla y materiales optimizados.',
    scale: 1,
    dateAdded: '2026-12-04',
    hasCustomGlb: true,
    type: 'custom-glb',
    glbFileName: 'Office chair.glb',
    glbUrl: buildCloudflareAssetUrl('Office chair.glb')
  },
  {
    id: 'cf-showcase-5',
    name: 'Projector',
    description: 'Proyector holográfico de precisión con óptica y chasis geométrico PBR.',
    scale: 1,
    dateAdded: '2026-12-05',
    hasCustomGlb: true,
    type: 'custom-glb',
    glbFileName: 'Projector.glb',
    glbUrl: buildCloudflareAssetUrl('Projector.glb')
  },
  {
    id: 'cf-showcase-6',
    name: 'Raiden Portfolio',
    description: 'Modelo de exhibición Raiden Portfolio integrado desde almacenamiento espacial R2.',
    scale: 1,
    dateAdded: '2026-12-06',
    hasCustomGlb: true,
    type: 'custom-glb',
    glbFileName: 'RaidenPortfolio.glb',
    glbUrl: buildCloudflareAssetUrl('RaidenPortfolio.glb')
  }
];

export interface CloudflareSparkGameSpec {
  id: string;
  title: string;
  tagline: string;
  gameUrl: string;
  genre: string;
  platform: string;
  galaxyColor: string;
  modelType: 'custom';
  customModelUrl: string;
  customModelFileName: string;
  status: 'Jugable';
  orbitRadius: number;
  rotationSpeed: number;
  requiredRings: 15 | 30 | 50;
}

/**
 * Exact 3 Milestone-Unlockable Games in SGX.Spark with vortex colors and center .glb models
 */
export const CLOUDFLARE_SPARK_GAMES: CloudflareSparkGameSpec[] = [
  {
    id: 'spark-judgement-cat',
    title: 'Judgement cat',
    tagline: '¡Dispara a todos los enemigos con forma de calavera manejando al gato del juicio!',
    gameUrl: 'https://rammy427.itch.io/judgment-cat',
    genre: 'Arcade Shooter · Hito 15 Anillos',
    platform: 'Itch.io / Web',
    galaxyColor: '#a855f7', // Violeta
    modelType: 'custom',
    customModelUrl: buildCloudflareAssetUrl('cartoon_skull.glb'),
    customModelFileName: 'cartoon_skull.glb',
    status: 'Jugable',
    orbitRadius: 20,
    rotationSpeed: 0.0065,
    requiredRings: 15
  },
  {
    id: 'spark-bogo-gift-sort',
    title: 'Bogo Gift Sort',
    tagline:
      'Usa el ratón para clasificar los regalos y el carbón. Envía el carbón a la cinta transportadora de la izquierda, destinada a los niños que se han portado mal, y los regalos a la cinta transportadora de la derecha, para los niños que se han portado bien.',
    gameUrl: 'https://rammy427.itch.io/bogo-gift-sort',
    genre: 'Arcade / Clasificación · Hito 30 Anillos',
    platform: 'Itch.io / Web',
    galaxyColor: '#ef4444', // Rojo
    modelType: 'custom',
    customModelUrl: buildCloudflareAssetUrl('gift_box.glb'),
    customModelFileName: 'gift_box.glb',
    status: 'Jugable',
    orbitRadius: 34,
    rotationSpeed: 0.0048,
    requiredRings: 30
  },
  {
    id: 'spark-thalassophobia',
    title: 'Thalassophobia',
    tagline:
      'Thalassophobia es un videojuego de terror y supervivencia de inspiración retro. Resuelve acertijos, gestiona recursos limitados y sobrevive a criaturas aterradoras, todo ello mientras evitas una amenaza descomunal capaz de acabar con tu vida al instante.',
    gameUrl: 'https://christianjm-81001.itch.io/thalassophobia',
    genre: 'Survival Horror · Hito 50 Anillos',
    platform: 'Itch.io / Web',
    galaxyColor: '#3b82f6', // Azul
    modelType: 'custom',
    customModelUrl: buildCloudflareAssetUrl('Jen Icon.glb'),
    customModelFileName: 'Jen Icon.glb',
    status: 'Jugable',
    orbitRadius: 48,
    rotationSpeed: 0.0034,
    requiredRings: 50
  }
];
