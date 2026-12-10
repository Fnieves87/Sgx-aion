/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Unified Persistence & Storage Manager
 * Stores large binary .GLB 3D models and game entries in browser IndexedDB
 * with localStorage metadata fallback, ensuring zero data loss on page refresh.
 */

export interface StoredModel {
  id: string;
  name: string;
  description: string;
  scale: number;
  dateAdded: string;
  hasCustomGlb: boolean;
  type: string;
}

export interface StoredGame {
  id: string;
  title: string;
  tagline: string;
  description: string;
  type: string;
  engine: string;
  status: string;
  playUrl: string;
  stars: number;
}

const DB_NAME = 'SGX_Cosmic_Portfolio_DB';
const DB_VERSION = 1;
const STORE_MODELS = 'models_meta';
const STORE_GLB_BLOBS = 'models_glb_blobs';
const STORE_GAMES = 'games_data';
const STORE_SETTINGS = 'settings';

const PASSCODE_STORAGE_KEY = 'sgx_owner_passcode';
const AUTH_SESSION_KEY = 'sgx_owner_authenticated';

function getEnvPasscode(): string {
  try {
    const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
    return (metaEnv?.VITE_SGX_OWNER_PASSCODE || '').trim();
  } catch {
    return '';
  }
}

function waitForTransaction(tx: IDBTransaction): Promise<boolean> {
  return new Promise((resolve) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
    tx.onabort = () => resolve(false);
  });
}

class SGXStorageManager {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private isUnlocked: boolean = false;
  private authListeners: Set<(isAuth: boolean) => void> = new Set();

  constructor() {
    if (typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined') {
      this.initDB().catch(() => {
        // IndexedDB unavailable in restricted environments; fallback defaults handle reads
      });
    }
  }

  public subscribeAuth(listener: (isAuth: boolean) => void): () => void {
    this.authListeners.add(listener);
    return () => {
      this.authListeners.delete(listener);
    };
  }

  private notifyAuth(): void {
    const status = this.isOwnerAuthenticated();
    this.authListeners.forEach((cb) => cb(status));
  }

  private initDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        reject(new Error('IndexedDB no soportado'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        if (!db.objectStoreNames.contains(STORE_MODELS)) {
          db.createObjectStore(STORE_MODELS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_GLB_BLOBS)) {
          db.createObjectStore(STORE_GLB_BLOBS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_GAMES)) {
          db.createObjectStore(STORE_GAMES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
          db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });

    return this.dbPromise;
  }

  // ==========================================
  // AUTHENTICATION & OWNER PERMISSIONS
  // ==========================================
  public hasConfiguredPasscode(): boolean {
    if (typeof localStorage !== 'undefined') {
      const saved = (localStorage.getItem(PASSCODE_STORAGE_KEY) || '').trim();
      if (saved.length > 0) return true;
    }
    return getEnvPasscode().length > 0;
  }

  public setupInitialPasscode(newPasscode: string): boolean {
    if (this.hasConfiguredPasscode()) return false;
    const cleaned = newPasscode.trim();
    if (cleaned.length < 4) return false;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PASSCODE_STORAGE_KEY, cleaned);
    }
    this.isUnlocked = true;
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(AUTH_SESSION_KEY, 'true');
    }
    this.notifyAuth();
    return true;
  }

  public verifyPasscode(inputPasscode: string): boolean {
    const saved =
      (typeof localStorage !== 'undefined' ? localStorage.getItem(PASSCODE_STORAGE_KEY) : null) ||
      getEnvPasscode();
    if (!saved) return false;
    const isValid = inputPasscode.trim() === saved.trim();
    if (isValid) {
      this.isUnlocked = true;
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(AUTH_SESSION_KEY, 'true');
      }
      this.notifyAuth();
    }
    return isValid;
  }

  public isOwnerAuthenticated(): boolean {
    if (this.isUnlocked) return true;
    if (typeof sessionStorage !== 'undefined') {
      return sessionStorage.getItem(AUTH_SESSION_KEY) === 'true';
    }
    return false;
  }

  public setOwnerPasscode(newPasscode: string): boolean {
    if (!this.isOwnerAuthenticated()) return false;
    const cleaned = newPasscode.trim();
    if (cleaned.length < 4) return false;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PASSCODE_STORAGE_KEY, cleaned);
    }
    return true;
  }

  public logoutOwner() {
    this.isUnlocked = false;
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    }
    this.notifyAuth();
  }

  // ==========================================
  // 3D MODELS MANAGEMENT (.GLB & METADATA)
  // ==========================================
  public async getModels(): Promise<StoredModel[]> {
    try {
      const db = await this.initDB();
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_MODELS, 'readonly');
        const store = tx.objectStore(STORE_MODELS);
        const req = store.getAll();
        req.onsuccess = () => {
          let results = req.result as StoredModel[];
          if (!results || results.length === 0) {
            results = this.getDefaultModels();
            // Seed defaults
            this.seedDefaultModels(results);
          }
          resolve(results);
        };
        req.onerror = () => resolve(this.getDefaultModels());
      });
    } catch {
      return this.getDefaultModels();
    }
  }

  private getDefaultModels(): StoredModel[] {
    return [
      {
        id: 'model-neural-core',
        name: 'Neural Core Alpha',
        description: 'Núcleo de procesamiento cuántico experimental con emissive cyan y geometría poliédrica.',
        scale: 1.0,
        dateAdded: '2026-11-01',
        hasCustomGlb: false,
        type: 'preset-neural'
      },
      {
        id: 'model-aero-drone',
        name: 'Aero-Drone V4',
        description: 'Vehículo autónomo de reconocimiento espacial de clase táctica con aleación de titanio.',
        scale: 1.1,
        dateAdded: '2026-11-02',
        hasCustomGlb: false,
        type: 'preset-drone'
      },
      {
        id: 'model-orbital-beacon',
        name: 'Faro Orbital SGX',
        description: 'Estructura de telecomunicaciones hiperespaciales con cristal resonador de plasma.',
        scale: 0.9,
        dateAdded: '2026-11-03',
        hasCustomGlb: false,
        type: 'preset-beacon'
      },
      {
        id: 'model-cosmic-astrolabe',
        name: 'Astrolabio Cósmico',
        description: 'Instrumento astronómico para medir curvaturas gravitacionales y horizontes de sucesos.',
        scale: 1.2,
        dateAdded: '2026-11-04',
        hasCustomGlb: false,
        type: 'preset-astrolabe'
      }
    ];
  }

  private async seedDefaultModels(defaults: StoredModel[]) {
    try {
      const db = await this.initDB();
      const tx = db.transaction(STORE_MODELS, 'readwrite');
      const store = tx.objectStore(STORE_MODELS);
      defaults.forEach((m) => store.put(m));
      await waitForTransaction(tx);
    } catch {}
  }

  public async saveModel(model: StoredModel, glbBlob?: Blob | ArrayBuffer): Promise<boolean> {
    try {
      const db = await this.initDB();
      const storeNames = glbBlob ? [STORE_MODELS, STORE_GLB_BLOBS] : [STORE_MODELS];
      const tx = db.transaction(storeNames, 'readwrite');

      tx.objectStore(STORE_MODELS).put({ ...model, hasCustomGlb: !!glbBlob || model.hasCustomGlb });
      if (glbBlob) {
        tx.objectStore(STORE_GLB_BLOBS).put({ id: model.id, blob: glbBlob, updatedAt: Date.now() });
      }

      return await waitForTransaction(tx);
    } catch (e) {
      console.error('Error guardando modelo:', e);
      return false;
    }
  }

  public async getModelBlob(modelId: string): Promise<Blob | ArrayBuffer | null> {
    try {
      const db = await this.initDB();
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_GLB_BLOBS, 'readonly');
        const store = tx.objectStore(STORE_GLB_BLOBS);
        const req = store.get(modelId);
        req.onsuccess = () => {
          if (req.result && req.result.blob) {
            resolve(req.result.blob);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  public async saveGlbBlob(blobId: string, glbBlob: Blob | ArrayBuffer): Promise<boolean> {
    try {
      const db = await this.initDB();
      const tx = db.transaction(STORE_GLB_BLOBS, 'readwrite');
      tx.objectStore(STORE_GLB_BLOBS).put({ id: blobId, blob: glbBlob, updatedAt: Date.now() });
      return await waitForTransaction(tx);
    } catch {
      return false;
    }
  }

  public async getGlbBlob(blobId: string): Promise<Blob | ArrayBuffer | null> {
    return this.getModelBlob(blobId);
  }

  public async deleteGlbBlob(blobId: string): Promise<boolean> {
    try {
      const db = await this.initDB();
      const tx = db.transaction(STORE_GLB_BLOBS, 'readwrite');
      tx.objectStore(STORE_GLB_BLOBS).delete(blobId);
      return await waitForTransaction(tx);
    } catch {
      return false;
    }
  }

  public async deleteModel(modelId: string): Promise<boolean> {
    try {
      const db = await this.initDB();
      const tx = db.transaction([STORE_MODELS, STORE_GLB_BLOBS], 'readwrite');
      tx.objectStore(STORE_MODELS).delete(modelId);
      tx.objectStore(STORE_GLB_BLOBS).delete(modelId);
      return await waitForTransaction(tx);
    } catch {
      return false;
    }
  }

  // ==========================================
  // GAMES MANAGEMENT (SGX.SPARK PERSISTENCE)
  // ==========================================
  public async getGames(): Promise<StoredGame[]> {
    try {
      const db = await this.initDB();
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_GAMES, 'readonly');
        const store = tx.objectStore(STORE_GAMES);
        const req = store.getAll();
        req.onsuccess = () => {
          let results = req.result as StoredGame[];
          if (!results || results.length === 0) {
            results = this.getDefaultGames();
            this.seedDefaultGames(results);
          }
          resolve(results);
        };
        req.onerror = () => resolve(this.getDefaultGames());
      });
    } catch {
      return this.getDefaultGames();
    }
  }

  private getDefaultGames(): StoredGame[] {
    return [
      {
        id: 'game-neon-runner',
        title: 'Neon Cyberpunk Odyssey',
        tagline: 'Arcade espacial procedural con física cuántica.',
        description: 'Vuela a través de rascacielos de neón flotantes esquivando drones centinela en un sector ciberespacial.',
        type: '3D Runner / Flight',
        engine: 'Three.js / WebGL',
        status: 'Disponible',
        playUrl: '#neon-odyssey',
        stars: 5
      },
      {
        id: 'game-void-runner',
        title: 'Void Runner: Anillo Orbital',
        tagline: 'Simulador espacial de gravedad cero.',
        description: 'Pilotea una nave de reconocimiento a través de anillos de asteroides en una carrera contra el colapso gravitatorio.',
        type: 'Simulación / Espacio',
        engine: 'Three.js / WebGL PBR',
        status: 'Disponible',
        playUrl: '#void-runner',
        stars: 5
      },
      {
        id: 'game-dragon-flight',
        title: 'Vuelo del Dragón Galáctico',
        tagline: 'Minijuego arcade de 7 anillos celestiales.',
        description: 'El desafío estelar de apertura: canaliza energía cósmica atravesando los 7 anillos para abrir el portal.',
        type: 'Action Arcade',
        engine: 'Three.js WebGL',
        status: 'Disponible',
        playUrl: '#dragon-flight',
        stars: 5
      }
    ];
  }

  private async seedDefaultGames(defaults: StoredGame[]) {
    try {
      const db = await this.initDB();
      const tx = db.transaction(STORE_GAMES, 'readwrite');
      const store = tx.objectStore(STORE_GAMES);
      defaults.forEach((g) => store.put(g));
      await waitForTransaction(tx);
    } catch {}
  }

  public async saveGame(game: StoredGame): Promise<boolean> {
    try {
      const db = await this.initDB();
      const tx = db.transaction(STORE_GAMES, 'readwrite');
      tx.objectStore(STORE_GAMES).put(game);
      return await waitForTransaction(tx);
    } catch {
      return false;
    }
  }

  public async deleteGame(gameId: string): Promise<boolean> {
    try {
      const db = await this.initDB();
      const tx = db.transaction(STORE_GAMES, 'readwrite');
      tx.objectStore(STORE_GAMES).delete(gameId);
      return await waitForTransaction(tx);
    } catch {
      return false;
    }
  }
}

export const storageManager = new SGXStorageManager();
