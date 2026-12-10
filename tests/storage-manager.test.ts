import './setup-env';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { storageManager } from '../src/services/storage-manager';

beforeEach(() => {
  storageManager.logoutOwner();
  localStorage.clear();
  sessionStorage.clear();
});

test('configuración inicial de clave maestra exige >=4 caracteres y autentica solo una vez', () => {
  assert.equal(storageManager.hasConfiguredPasscode(), false);
  assert.equal(storageManager.isOwnerAuthenticated(), false);

  assert.equal(storageManager.setupInitialPasscode('123'), false);
  assert.equal(storageManager.setupInitialPasscode('   '), false);
  assert.equal(storageManager.hasConfiguredPasscode(), false);

  assert.equal(storageManager.setupInitialPasscode('astro2026'), true);
  assert.equal(storageManager.hasConfiguredPasscode(), true);
  assert.equal(storageManager.isOwnerAuthenticated(), true);

  // Subsequent setup attempts cannot overwrite an already-configured passcode
  assert.equal(storageManager.setupInitialPasscode('otraClave'), false);
});

test('verifyPasscode, setOwnerPasscode y logoutOwner validan acceso y notificaciones', () => {
  assert.equal(storageManager.setupInitialPasscode('cosmic99'), true);
  storageManager.logoutOwner();
  assert.equal(storageManager.isOwnerAuthenticated(), false);

  // Updating passcode fails when unauthenticated
  assert.equal(storageManager.setOwnerPasscode('nueva1234'), false);

  const authEvents: boolean[] = [];
  const unsubscribe = storageManager.subscribeAuth((isAuth) => {
    authEvents.push(isAuth);
  });

  assert.equal(storageManager.verifyPasscode('incorrecta'), false);
  assert.equal(storageManager.isOwnerAuthenticated(), false);

  assert.equal(storageManager.verifyPasscode('  cosmic99 '), true);
  assert.equal(storageManager.isOwnerAuthenticated(), true);
  assert.equal(sessionStorage.getItem('sgx_owner_authenticated'), 'true');

  // Updating passcode succeeds once authenticated (if >=4 chars)
  assert.equal(storageManager.setOwnerPasscode('abc'), false);
  assert.equal(storageManager.setOwnerPasscode('nova2027'), true);

  storageManager.logoutOwner();
  assert.equal(storageManager.isOwnerAuthenticated(), false);
  assert.equal(storageManager.verifyPasscode('cosmic99'), false);
  assert.equal(storageManager.verifyPasscode('nova2027'), true);

  unsubscribe();
  assert.deepEqual(authEvents, [true, false, true]);
});

test('getModels y getGames devuelven catálogos base completos cuando IndexedDB no está disponible', async () => {
  const models = await storageManager.getModels();
  const games = await storageManager.getGames();

  assert.equal(models.length, 4);
  assert.ok(models.some((m) => m.id === 'model-neural-core'));
  assert.equal(games.length, 3);
  assert.ok(games.some((g) => g.id === 'game-dragon-flight'));
});
