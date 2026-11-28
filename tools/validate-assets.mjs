import fs from 'node:fs';
import assert from 'node:assert/strict';

const main = fs.readFileSync('src/main.js', 'utf8');
const installer = fs.readFileSync('tools/install-assets.ps1', 'utf8');
const launcher = fs.readFileSync('start.bat', 'utf8');
const index = fs.readFileSync('index.html', 'utf8');
const readme = fs.readFileSync('README.md', 'utf8');
const credits = fs.readFileSync('ASSET-CREDITS.md', 'utf8');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

assert.equal(pkg.version, '0.35.0');
assert.ok(main.includes('NEON DISTRICT ' + pkg.version + ':'), 'runtime version marker mismatch');
assert.ok(index.includes('СБОРКА ' + pkg.version), 'menu version mismatch');
assert.ok(readme.includes('Текущая версия: ' + pkg.version), 'README version mismatch');

assert.ok(installer.includes("$files.gltf.'2k'.gltf"), 'Poly Haven GLTF API path missing');
assert.ok(installer.includes("$files.hdri.'4k'.hdr"), 'Poly Haven HDRI API path missing');
assert.ok(!installer.includes('$files.modelFiles'), 'obsolete modelFiles API wrapper found');
assert.ok(!installer.includes('$files.hdriFiles'), 'obsolete hdriFiles API wrapper found');
assert.ok(installer.includes('-Required'), 'required architectural model gate missing');
assert.ok(installer.includes('requiredAssetFailures.Add("Scanned PBR texture set "'), 'scanned PBR maps must be mandatory');
assert.ok(launcher.includes('Required imported city architecture could not be installed.'), 'launcher must stop when architecture is missing');

for (const assetPath of [
  './assets/city/facade/scene.gltf',
  './assets/city/factory/scene.gltf',
  './assets/city/street-lamp/scene.gltf',
  './assets/city/hydrant/scene.gltf'
]) assert.ok(main.includes(assetPath), 'imported city model reference missing: ' + assetPath);

assert.ok(main.includes('mergeGeometries(batch.geometries,false)'), 'imported mesh batching missing');
assert.ok(main.includes("musicTrack.preload='none'"), 'music must not prefetch and then abort while in menu');
assert.ok(!main.includes("musicTrack.preload='auto'"), 'eager soundtrack preload returned');
assert.ok(main.includes('const nightEnvironmentReady=new Promise'), 'real HDRI readiness gate missing');
assert.ok(main.includes('scene.background=texture;scene.backgroundIntensity=.72'), 'photographic HDRI background missing');
assert.ok(!main.includes('new THREE.SphereGeometry(900,48,32)'), 'procedural flat sky sphere returned');
assert.ok(main.includes('surfaceAssetsReady,nightEnvironmentReady'), 'loading gate does not await real HDRI');
assert.ok(main.includes('Imported city asset draw-call batching:'), 'mesh batching telemetry missing');
assert.ok(main.includes("loadSurfaceSet('asphalt'"), 'scanned asphalt maps missing');
assert.ok(main.includes("loadSurfaceSet('concrete'"), 'scanned concrete maps missing');
assert.ok(!main.includes('function makeFacade('), 'Canvas facade fallback returned');
assert.ok(!main.includes('function roadTexture('), 'procedural road texture returned');
assert.ok(!main.includes('function makeSidewalkTexture('), 'procedural sidewalk texture returned');
assert.ok(!main.includes('45000);'), 'forced loading timeout returned');
assert.ok(credits.includes('сканированные PBR-карты'), 'asset documentation must distinguish scanned surfaces');

console.log('Imported GLTF/PBR pipeline validated for NEON DISTRICT ' + pkg.version);
