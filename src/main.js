import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js';

const $=id=>document.getElementById(id), BLOCK=130, ROAD=32, CITY_RADIUS=2;
const scene=new THREE.Scene(); scene.background=new THREE.Color(0x080e18); scene.fog=new THREE.FogExp2(0x09121d,.00155);
const camera=new THREE.PerspectiveCamera(61,innerWidth/innerHeight,.1,1800);camera.position.set(0,4.3,9);
const renderer=new THREE.WebGLRenderer({canvas:$('scene'),antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=true;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.68;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.useLegacyLights=false;renderer.setClearColor(0x080e18,1);
// Native-resolution WebGL pipeline: no intentional low-resolution scaling, restrained bloom, edge-aware SMAA and explicit output transform.
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.045,.1,.96));composer.addPass(new SMAAPass(Math.floor(innerWidth*renderer.getPixelRatio()),Math.floor(innerHeight*renderer.getPixelRatio())));composer.addPass(new OutputPass());
const clock=new THREE.Clock(),keys=Object.create(null),loader=new GLTFLoader(),templates={};
const traffic=[],rivals=[],police=[],smoke=[],trafficSignals=[],cityBlocks=new Map(),roadRows=[],roadColumns=[],roadMarkRows=[],roadMarkColumns=[];
const timer={elapsed:0};
const debris=[];
const skidMarks=[];const skidGeo=new THREE.PlaneGeometry(.19,.72);const skidMat=new THREE.MeshBasicMaterial({color:0x080b0e,transparent:true,opacity:.48,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
const state={mode:'menu',speed:0,topSpeed:0,yaw:0,moveYaw:0,yawRate:0,x:0,z:0,nitro:100,driftScore:0,bestDrift:0,driftCombo:1,driftTime:0,driftBankTimer:0,heat:0,speedingTime:0,pursuit:false,chaseStarted:false,distance:0,countdown:3,toast:0,shake:0,cameraMode:0,lastChunk:'',roadChunk:'',sound:true,damageCooldown:0};
const V3=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),clamp=THREE.MathUtils.clamp,damp=THREE.MathUtils.damp;
const playerVelocity=V3(),detachedVehicleParts=[];
const mod=(n,m)=>((n%m)+m)%m,smoothAngle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const forward=yaw=>V3(-Math.sin(yaw),0,-Math.cos(yaw)),right=yaw=>V3(Math.cos(yaw),0,-Math.sin(yaw)),headingTo=(dx,dz)=>Math.atan2(-dx,-dz);
const fmtClock=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
const seeded=(a,b,c=0)=>{const n=Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453;return n-Math.floor(n);};
function std(color,metalness=0,roughness=.6,emissive=0x000000,emissiveIntensity=0){return new THREE.MeshStandardMaterial({color,metalness,roughness,emissive,emissiveIntensity});}
const boxGeo=new THREE.BoxGeometry(1,1,1),metal=std(0x202c36,.82,.3),concrete=std(0x343c44,.12,.86),curbMat=std(0x777e82,.1,.72),cyan=std(0x4cecf4,.2,.24,0x25c7e0,3.5),glass=new THREE.MeshPhysicalMaterial({color:0x07131e,metalness:.4,roughness:.13,clearcoat:.7,clearcoatRoughness:.12});
function addBox(parent,material,x,y,z,sx,sy,sz,cast=false){const o=new THREE.Mesh(boxGeo,material);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=cast;o.receiveShadow=true;parent.add(o);return o;}
function texFromCanvas(c,rx=1,ry=1){const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),16);return t;}
const sidewalkGeo=new THREE.PlaneGeometry(BLOCK-ROAD,BLOCK-ROAD);
const pbrTextureLoader=new THREE.TextureLoader();
function configurePbrTexture(texture,repeatX,repeatY,colorSpace=THREE.NoColorSpace){
 texture.colorSpace=colorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(repeatX,repeatY);
 texture.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),16);texture.needsUpdate=true;return texture;
}
function rotatedPbrTexture(texture,repeatX,repeatY){
 const rotated=texture.clone();configurePbrTexture(rotated,repeatX,repeatY,texture.colorSpace);
 rotated.rotation=Math.PI/2;rotated.center.set(.5,.5);return rotated;
}
const roadMaterialH=new THREE.MeshPhysicalMaterial({color:0x8e999e,metalness:.025,roughness:.66,clearcoat:.32,clearcoatRoughness:.28,envMapIntensity:1.05});
const roadMaterialV=new THREE.MeshPhysicalMaterial({color:0x8e999e,metalness:.025,roughness:.66,clearcoat:.32,clearcoatRoughness:.28,envMapIntensity:1.05});
const sidewalkMat=new THREE.MeshStandardMaterial({color:0xb5b8b7,metalness:.015,roughness:.92,envMapIntensity:.55});
const roadMarkWhite=new THREE.MeshBasicMaterial({color:0xc4ccca,transparent:true,opacity:.78,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
const roadMarkYellow=new THREE.MeshBasicMaterial({color:0xd4a34a,transparent:true,opacity:.88,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
function loadSurfaceSet(prefix,materialSet,repeatX,repeatY){
 return Promise.all([
  pbrTextureLoader.loadAsync('./assets/textures/'+prefix+'-color.jpg'),
  pbrTextureLoader.loadAsync('./assets/textures/'+prefix+'-normal.jpg'),
  pbrTextureLoader.loadAsync('./assets/textures/'+prefix+'-roughness.jpg')
 ]).then(([color,normal,roughness])=>{
  configurePbrTexture(color,repeatX,repeatY,THREE.SRGBColorSpace);configurePbrTexture(normal,repeatX,repeatY);configurePbrTexture(roughness,repeatX,repeatY);
  for(const material of materialSet){
   material.map=material===roadMaterialV?rotatedPbrTexture(color,repeatX,repeatY):color;
   material.normalMap=material===roadMaterialV?rotatedPbrTexture(normal,repeatX,repeatY):normal;
   material.roughnessMap=material===roadMaterialV?rotatedPbrTexture(roughness,repeatX,repeatY):roughness;
   material.bumpMap=null;material.color.setHex(0xffffff);material.normalScale.set(.82,.82);material.roughness=.68;material.metalness=.02;material.needsUpdate=true;
  }
  console.info('Loaded scanned '+prefix+' PBR maps:',color.image.width+'x'+color.image.height);return true;
 }).catch(error=>{console.error('Scanned PBR set unavailable:',prefix,error);return false;});
}
const surfaceAssetsReady=Promise.all([loadSurfaceSet('asphalt',[roadMaterialH,roadMaterialV],468,12.8),loadSurfaceSet('concrete',[sidewalkMat],88,88)]);

scene.add(new THREE.HemisphereLight(0x9fc7e4,0x141923,.28));
const moon=new THREE.DirectionalLight(0x90b8d7,.58);moon.position.set(-60,95,-70);moon.castShadow=true;moon.shadow.mapSize.set(innerWidth<900?1024:2048,innerWidth<900?1024:2048);moon.shadow.camera.left=-120;moon.shadow.camera.right=120;moon.shadow.camera.top=120;moon.shadow.camera.bottom=-120;moon.shadow.bias=-.00016;scene.add(moon);
const fill=new THREE.PointLight(0x173e60,30,220,2);fill.position.set(0,35,-20);scene.add(fill);
const rose=new THREE.PointLight(0x772b64,15,150,2);rose.position.set(85,15,-100);scene.add(rose);
const streetGlowOffsets=[[-17,5,-26],[17,5,-26],[-17,5,26],[17,5,26]];
const streetGlowPool=[0xffbd78,0x49dff0,0xff5a9e,0x8dcaff].map(color=>{const l=new THREE.PointLight(color,4,30,2);scene.add(l);return l;});
const pmrem=new THREE.PMREMGenerator(renderer);pmrem.compileEquirectangularShader();
const nightEnvironmentReady=new Promise(resolve=>{
 const applyNightEnvironment=texture=>{
  texture.mapping=THREE.EquirectangularReflectionMapping;
  const target=pmrem.fromEquirectangular(texture);
  scene.environment=target.texture;scene.environmentIntensity=.72;scene.userData.environmentTarget=target;
  // Use the same real HDR panorama for the visible skyline and for physically based reflections.
  scene.background=texture;scene.backgroundIntensity=.34;scene.userData.backgroundEnvironment=texture;
  pmrem.dispose();resolve(true);
 };
 new RGBELoader().load('./assets/hdr/modern_buildings_night_4k.hdr',applyNightEnvironment,undefined,error=>{
  console.warn('4K night HDRI unavailable; loading bundled real HDRI.',error);
  new RGBELoader().load('./assets/hansaplatz_1k.hdr',applyNightEnvironment,undefined,fallbackError=>{
   console.error('No real night HDRI available; gameplay remains locked.',fallbackError);resolve(false);
  });
 });
});

const cityAssets={facade:null,facadeSize:null,factory:null,factorySize:null,streetLamp:null,streetLampSize:null,hydrant:null,hydrantSize:null};
function normalizeCityAsset(gltf,key='prop'){
 const source=gltf.scene.clone(true);source.updateMatrixWorld(true);
 const candidates=[];
 source.traverse(object=>{
  if(!object.isMesh||!object.geometry)return;
  const geometry=object.geometry;
  if(!geometry.boundingBox)geometry.computeBoundingBox();
  const bounds=geometry.boundingBox.clone().applyMatrix4(object.matrixWorld);
  const triangles=geometry.index?geometry.index.count/3:geometry.getAttribute('position').count/3;
  candidates.push({object,bounds,triangles});
 });

 // Poly Haven's apartment/factory assets are modular kits: their GLTF scene contains the assembled
 // primary facade plus loose sample panels and corner pieces laid out beside it. Do not render the
 // entire 51-metre kit as one building. Keep the dominant spatially connected structure.
 let selected=candidates;
 let clusterReport=[];
 if((key==='facade'||key==='factory')&&candidates.length>1){
  const parent=candidates.map((_,i)=>i);
  const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  const unite=(a,b)=>{const ra=find(a),rb=find(b);if(ra!==rb)parent[rb]=ra;};
  const gap=(a,b)=>{
   const dx=Math.max(0,a.min.x-b.max.x,b.min.x-a.max.x);
   const dy=Math.max(0,a.min.y-b.max.y,b.min.y-a.max.y);
   const dz=Math.max(0,a.min.z-b.max.z,b.min.z-a.max.z);
   return Math.hypot(dx,dy,dz);
  };
  for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++){
   if(gap(candidates[i].bounds,candidates[j].bounds)<2.35)unite(i,j);
  }
  const groups=new Map();
  for(let i=0;i<candidates.length;i++){
   const root=find(i);if(!groups.has(root))groups.set(root,{items:[],triangles:0,bounds:new THREE.Box3()});
   const group=groups.get(root);group.items.push(candidates[i]);group.triangles+=candidates[i].triangles;group.bounds.union(candidates[i].bounds);
  }
  const ranked=[...groups.values()].sort((a,b)=>b.triangles-a.triangles);
  const totalTriangles=ranked.reduce((sum,group)=>sum+group.triangles,0);
  clusterReport=ranked.slice(0,6).map(group=>({meshes:group.items.length,triangles:Math.round(group.triangles),bounds:group.bounds.getSize(V3()).toArray().map(v=>v.toFixed(1))}));
  if(ranked.length>1&&ranked[0].triangles/Math.max(1,totalTriangles)>.18){
   selected=ranked[0].items;
  }
  console.info('Modular building kit selection:',key,'clusters',ranked.length,'kept',selected.length+'/'+candidates.length,'largest cluster',Math.round(ranked[0].triangles/Math.max(1,totalTriangles)*100)+'%',clusterReport);
 }

 const bounds=new THREE.Box3();
 for(const item of selected)bounds.union(item.bounds);
 if(bounds.isEmpty())throw new Error('Imported city asset contains no renderable mesh: '+key);
 const size=bounds.getSize(V3()),center=bounds.getCenter(V3());
 const normalized=new THREE.Group(),offset=new THREE.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z);
 const batches=new Map(),unmerged=[];
 for(const item of selected){
  const object=item.object;object.castShadow=true;object.receiveShadow=true;object.frustumCulled=true;
  const materials=Array.isArray(object.material)?object.material:[object.material];
  for(const material of materials)if(material&&(material.isMeshStandardMaterial||material.isMeshPhysicalMaterial)){
   material.envMapIntensity=Math.max(material.envMapIntensity||0,.78);
   for(const map of [material.map,material.normalMap,material.roughnessMap,material.metalnessMap,material.aoMap,material.emissiveMap]){
    if(map)map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),16);
   }
  }
  const geometry=object.geometry.clone();geometry.applyMatrix4(object.matrixWorld);geometry.applyMatrix4(offset);
  if(Array.isArray(object.material)||!object.material||Object.keys(geometry.morphAttributes||{}).length){
   unmerged.push({geometry,material:object.material});continue;
  }
  geometry.clearGroups();
  if(!geometry.getAttribute('normal'))geometry.computeVertexNormals();
  const attributeKey=Object.keys(geometry.attributes).sort().map(name=>{
   const attribute=geometry.getAttribute(name);
   return name+':'+attribute.itemSize+':'+attribute.normalized;
  }).join('|');
  const batchKey=object.material.uuid+'|'+attributeKey+'|'+Boolean(geometry.index);
  if(!batches.has(batchKey))batches.set(batchKey,{material:object.material,geometries:[]});
  batches.get(batchKey).geometries.push(geometry);
 }
 for(const batch of batches.values()){
  let merged=null;
  try{merged=mergeGeometries(batch.geometries,false);}catch(error){console.warn('Imported city mesh merge skipped:',error);}
  if(merged){
   merged.computeBoundingBox();merged.computeBoundingSphere();
   const mesh=new THREE.Mesh(merged,batch.material);mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=true;normalized.add(mesh);
   batch.geometries.forEach(geometry=>geometry.dispose());
  }else{
   for(const geometry of batch.geometries){const mesh=new THREE.Mesh(geometry,batch.material);mesh.castShadow=true;mesh.receiveShadow=true;normalized.add(mesh);}
  }
 }
 for(const item of unmerged){const mesh=new THREE.Mesh(item.geometry,item.material);mesh.castShadow=true;mesh.receiveShadow=true;normalized.add(mesh);}
 normalized.userData.sourceMeshCount=candidates.length;normalized.userData.selectedMeshCount=selected.length;normalized.userData.renderMeshCount=normalized.children.length;
 console.info('Imported city asset batching:',key,candidates.length,'source meshes →',selected.length,'structure meshes →',normalized.children.length,'draw meshes; bounds',size.toArray().map(v=>v.toFixed(1)).join(' × '),'m');
 return {model:normalized,size};
}
function loadCityAsset(key,path){
 return loader.loadAsync(path).then(gltf=>{
  const asset=normalizeCityAsset(gltf,key);cityAssets[key]=asset.model;cityAssets[key+'Size']=asset.size;
  console.info('Loaded imported city asset:',key,asset.size.toArray().map(v=>v.toFixed(2)).join(' × '),'metres');
  return true;
 }).catch(error=>{console.error('Imported city asset unavailable:',key,error);return false;});
}
function makeBuilding(seed,x,z,width,depth,height,colorIndex){
 const group=new THREE.Group();group.position.set(x,0,z);
 const kind=seed%4===0?'factory':'facade';
 group.userData.cityAssetType=kind;group.userData.cityAssetSeed=seed;
 group.userData.targetWidth=width;group.userData.targetDepth=depth;group.userData.targetHeight=height;
 const turn=Math.floor(seeded(seed+41,seed+7)*4);group.rotation.y=turn*Math.PI*.5;
 group.userData.collision=turn%2?{width:depth,depth:width}:{width,depth};
 hydrateCityBuilding(group);return group;
}
function hydrateCityBuilding(building){
 const kind=building.userData.cityAssetType,modelSource=cityAssets[kind],size=cityAssets[kind+'Size'];
 if(!modelSource||!size||building.userData.assetHydrated)return;
 // A downloaded modular facade is already a complete multi-storey section, not a repeatable floor.
 // Clone it once. Stacking the entire kit creates floating windows, loose panels and model overdraw.
 const scale=clamp(building.userData.targetWidth/size.x,.66,1.62);
 const model=modelSource.clone(true);model.scale.setScalar(scale);model.position.y=0;building.add(model);
 const actualWidth=size.x*scale,actualDepth=size.z*scale,actualHeight=size.y*scale;
 const rotated=building.rotation.y===Math.PI/2||building.rotation.y===Math.PI*1.5;
 building.userData.collision=rotated?{width:actualDepth,depth:actualWidth}:{width:actualWidth,depth:actualDepth};
 building.userData.actualAssetDimensions={width:actualWidth,height:actualHeight,depth:actualDepth};
 building.userData.assetHydrated=true;
}
function addImportedCityProp(parent,key,x,z,scale=1){
 const modelSource=cityAssets[key];if(!modelSource)return null;
 const model=modelSource.clone(true);model.scale.setScalar(scale);model.position.set(x,0,z);
 model.userData.cityAssetProp=key;parent.add(model);return model;
}
function hydrateCityProps(block){
 if(block.userData.cityPropsHydrated)return;
 let placed=false;
 if(cityAssets.streetLamp){addImportedCityProp(block,'streetLamp',-42,-42,1.55);placed=true;}
 const seed=Math.abs(block.position.x*37+block.position.z*19);
 if(cityAssets.hydrant&&Math.round(seed)%7===0){addImportedCityProp(block,'hydrant',40,40,1);placed=true;}
 block.userData.cityPropsHydrated=placed;
}
function loadCityArchitecture(){
 return Promise.all([
  loadCityAsset('facade','./assets/city/facade/scene.gltf'),
  loadCityAsset('factory','./assets/city/factory/scene.gltf'),
  loadCityAsset('streetLamp','./assets/city/street-lamp/scene.gltf'),
  loadCityAsset('hydrant','./assets/city/hydrant/scene.gltf')
 ]).then(results=>{
  for(const block of cityBlocks.values()){for(const child of block.children)if(child.userData.cityAssetType)hydrateCityBuilding(child);hydrateCityProps(block);}
  return Boolean(results[0]&&results[1]);
 });
}
function buildBlock(ix,iz){
 const root=new THREE.Group(),seed=Math.abs(ix*104729+iz*130363),rand=n=>seeded(seed,n);
 const pad=new THREE.Mesh(sidewalkGeo,sidewalkMat);pad.rotation.x=-Math.PI/2;pad.position.y=-.13;pad.receiveShadow=true;root.add(pad);
 const width=39+rand(21)*12,depth=8+rand(22)*3,height=18+rand(8)*64;
 const xx=(rand(12)-.5)*40,zz=(rand(16)-.5)*38;
 root.add(makeBuilding(seed,xx,zz,width,depth,height,0));
 root.position.set((ix+.5)*BLOCK,0,(iz+.5)*BLOCK);root.userData.key=ix+','+iz;
 hydrateCityProps(root);return root;
}
const cityAssetPromise=loadCityArchitecture();
function syncCity(force=false){
 const cx=Math.floor(state.x/BLOCK),cz=Math.floor(state.z/BLOCK),chunk=cx+','+cz;if(!force&&chunk===state.lastChunk)return;state.lastChunk=chunk;const wanted=new Set();
 for(let x=cx-CITY_RADIUS;x<=cx+CITY_RADIUS;x++)for(let z=cz-CITY_RADIUS;z<=cz+CITY_RADIUS;z++){const key=x+','+z;wanted.add(key);if(!cityBlocks.has(key)){const b=buildBlock(x,z);cityBlocks.set(key,b);scene.add(b);}}
 for(const [key,b] of cityBlocks){if(!wanted.has(key)){for(let i=trafficSignals.length-1;i>=0;i--)if(trafficSignals[i].parent===b)trafficSignals.splice(i,1);scene.remove(b);cityBlocks.delete(key);}}
}
function syncRoadGrid(force=false){
 const cx=Math.floor(state.x/BLOCK),cz=Math.floor(state.z/BLOCK),token=cx+','+cz;if(!force&&token===state.roadChunk)return;state.roadChunk=token;const range=CITY_RADIUS+1;
 for(let i=0;i<roadRows.length;i++){const z=(cz-range+i)*BLOCK,x=(cx-range+i)*BLOCK;roadRows[i].position.set(state.x,-.06,z);roadColumns[i].position.set(x,-.055,state.z);roadMarkRows[i].position.set(state.x,-.056,z);roadMarkColumns[i].position.set(x,-.051,state.z);}
 streetGlowPool.forEach((light,i)=>light.position.set(state.x+streetGlowOffsets[i][0],streetGlowOffsets[i][1],state.z+streetGlowOffsets[i][2]));
}
const roadLength=BLOCK*(CITY_RADIUS*2+3);
function makeRoadMarkGroup(horizontal){
 const group=new THREE.Group();
 const line=(length,width,offset,material)=>{
  const geometry=horizontal?new THREE.PlaneGeometry(length,width):new THREE.PlaneGeometry(width,length);
  const mesh=new THREE.Mesh(geometry,material);mesh.rotation.x=-Math.PI/2;
  if(horizontal)mesh.position.set(0,.002,offset);else mesh.position.set(offset,.002,0);group.add(mesh);
 };
 line(roadLength,.15,-14.4,roadMarkWhite);line(roadLength,.15,14.4,roadMarkWhite);
 line(roadLength,.13,-.18,roadMarkYellow);line(roadLength,.13,.18,roadMarkYellow);
 return group;
}
for(let i=0;i<CITY_RADIUS*2+3;i++){
 const h=new THREE.Mesh(new THREE.PlaneGeometry(roadLength,ROAD),roadMaterialH);h.rotation.x=-Math.PI/2;h.receiveShadow=true;scene.add(h);roadRows.push(h);
 const v=new THREE.Mesh(new THREE.PlaneGeometry(ROAD,roadLength),roadMaterialV);v.rotation.x=-Math.PI/2;v.receiveShadow=true;scene.add(v);roadColumns.push(v);
 const hm=makeRoadMarkGroup(true);hm.position.y=-.056;scene.add(hm);roadMarkRows.push(hm);
 const vm=makeRoadMarkGroup(false);vm.position.y=-.051;scene.add(vm);roadMarkColumns.push(vm);
}
for(let i=-CITY_RADIUS;i<=CITY_RADIUS;i++)for(const side of [-1,1]){
 addBox(scene,curbMat,0,.02,i*BLOCK+side*(ROAD/2+.25),roadLength,.24,.5);
 addBox(scene,curbMat,i*BLOCK+side*(ROAD/2+.25),.02,0,.5,.24,roadLength);
}
syncRoadGrid(true);syncCity(true);

function carPlaceholder(color=0x176b7d){
 const root=new THREE.Group(),paint=std(color,.68,.23),dark=std(0x090f15,.55,.23),rubber=std(0x08090b,.05,.8);
 addBox(root,paint,0,.64,0,1.9,.66,4.5,true);addBox(root,paint,0,1.06,.05,1.58,.49,2.05,true);addBox(root,glass,0,1.1,-.05,1.42,.36,1.65);
 addBox(root,dark,0,.46,-2.25,1.8,.2,.14);addBox(root,dark,0,.46,2.25,1.8,.2,.14);
 const wheels=[];for(const x of [-1,1])for(const z of [-1.4,1.4]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.28,20),rubber);w.rotation.z=Math.PI/2;w.position.set(x,.42,z);root.add(w);wheels.push(w);}
 root.userData.wheels=wheels;return root;
}
function normalizeVehicleModel(source,targetLength=4.8){
 const model=source.clone(true);model.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(model),size=b.getSize(V3()),longest=Math.max(size.x,size.z);
 if(!Number.isFinite(longest)||longest<.001)return model;model.scale.setScalar(targetLength/longest);model.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(model),center=bounds.getCenter(V3());model.position.set(-center.x,-bounds.min.y,-center.z);model.rotation.y=Math.PI;
 model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=true;}});return model;
}
function makeVehicle(kind='civilian',color=0x0d7482){
 const root=new THREE.Group(),placeholder=carPlaceholder(color);root.add(placeholder);root.userData.placeholder=placeholder;root.userData.kind=kind;root.userData.wheels=placeholder.userData.wheels||[];root.userData.velocity=V3();root.userData.collisionVelocity=V3();root.userData.damage=0;root.userData.damageImpacts=[];root.userData.damageCooldown=0;root.userData.mass=kind==='police'?1780:kind==='rival'?1420:kind==='player'?1510:1360;root.userData.collider={halfLength:2.35,halfWidth:.98};root.userData.damagePrepared=false;root.userData.detachableParts=[];
 const headMat=new THREE.MeshBasicMaterial({color:0xd7f4ff}),tailMat=new THREE.MeshStandardMaterial({color:0x4b1018,emissive:0xff2038,emissiveIntensity:.62,roughness:.3,metalness:.12});root.userData.tailLights=[];
 for(const x of [-.62,.62]){const h=new THREE.Mesh(new THREE.BoxGeometry(.5,.12,.08),headMat);h.position.set(x,.68,-2.28);root.add(h);const t=new THREE.Mesh(new THREE.BoxGeometry(.45,.12,.08),tailMat.clone());t.position.set(x,.68,2.28);root.add(t);root.userData.tailLights.push(t.material);}
 if(kind==='police'){
  addBox(root,std(0x151a20,.5,.28),0,1.5,-.05,1.35,.16,.28);
  const red=new THREE.Mesh(new THREE.BoxGeometry(.43,.2,.3),new THREE.MeshBasicMaterial({color:0xff113d,transparent:true}));red.position.set(-.43,1.63,-.05);root.add(red);
  const blue=new THREE.Mesh(new THREE.BoxGeometry(.43,.2,.3),new THREE.MeshBasicMaterial({color:0x168cff,transparent:true}));blue.position.set(.43,1.63,-.05);root.add(blue);
  const rLight=new THREE.PointLight(0xff1538,0,24,2),bLight=new THREE.PointLight(0x148cff,0,24,2);rLight.position.set(-.6,1.8,0);bLight.position.set(.6,1.8,0);root.add(rLight,bLight);
  root.userData.red=red;root.userData.blue=blue;root.userData.rLight=rLight;root.userData.bLight=bLight;
 }
 return root;
}
function setBrakeLights(vehicle,active){for(const material of vehicle.userData.tailLights||[])material.emissiveIntensity=active?2.8:.62;for(const light of vehicle.userData.brakeGlow||[])light.intensity=active?4.5:0;}
function prepareDamageableBody(vehicle,model=vehicle.userData.model){
 if(!model||vehicle.userData.damagePrepared)return;
 const panels=[],detachable=[];vehicle.updateMatrixWorld(true);const invRoot=vehicle.matrixWorld.clone().invert();
 model.traverse(mesh=>{
  if(!mesh.isMesh||!mesh.geometry?.getAttribute('position')||/(wheel|tire|tyre|rim|glass|window|windshield|mirror|lamp|light)/i.test(mesh.name))return;
  mesh.geometry=mesh.geometry.clone();const pos=mesh.geometry.getAttribute('position'),rootBase=new Float32Array(pos.count*3),toRoot=invRoot.clone().multiply(mesh.matrixWorld),fromRoot=toRoot.clone().invert(),p=new THREE.Vector3();
  for(let i=0;i<pos.count;i++){const k=i*3;p.set(pos.getX(i),pos.getY(i),pos.getZ(i)).applyMatrix4(toRoot);rootBase[k]=p.x;rootBase[k+1]=p.y;rootBase[k+2]=p.z;}
  const bounds=new THREE.Box3().setFromObject(mesh),size=bounds.getSize(V3()),center=vehicle.worldToLocal(bounds.getCenter(V3()));
  const panel={mesh,rootBase,fromRoot,detached:false};panels.push(panel);
  if(/(bumper|hood|bonnet|door|fender|wing|spoiler|trunk|boot|side.?skirt)/i.test(mesh.name)){
   detachable.push({mesh,center,radius:Math.max(size.x,size.y,size.z)*.5,panel,detached:false,name:mesh.name});
  }
 });
 vehicle.userData.damagePanels=panels;vehicle.userData.detachableParts=detachable;vehicle.userData.damagePrepared=true;
}
function deformVehicleBody(vehicle){
 const panels=vehicle.userData.damagePanels||[],impacts=vehicle.userData.damageImpacts||[];if(!panels.length)return;
 const prepared=impacts.map(hit=>{const inward=hit.direction?.clone()||new THREE.Vector3(-hit.point.x,.7-hit.point.y,-hit.point.z);if(inward.lengthSq()<.0001)inward.set(0,0,1);return {point:hit.point,inward:inward.normalize(),severity:hit.severity};});
 const p=new THREE.Vector3(),updated=new THREE.Vector3();
 for(const panel of panels){
  if(panel.detached)continue;
  const {mesh,rootBase,fromRoot}=panel,pos=mesh.geometry.getAttribute('position');
  for(let i=0;i<pos.count;i++){
   const k=i*3;p.set(rootBase[k],rootBase[k+1],rootBase[k+2]);let ox=0,oy=0,oz=0;
   for(const hit of prepared){
    const dx=(p.x-hit.point.x)/1.22,dy=(p.y-hit.point.y)/.88,dz=(p.z-hit.point.z)/1.28,d2=dx*dx+dy*dy+dz*dz;
    if(d2>=1.65)continue;
    let amount=0;if(d2<1)amount=(1-d2)*(1-d2)*Math.min(.32,hit.severity*.24);else amount=-Math.sin(((d2-1)/.65)*Math.PI)*.035*hit.severity;
    ox+=hit.inward.x*amount;oy+=hit.inward.y*amount;oz+=hit.inward.z*amount;
   }
   p.x+=ox;p.y+=oy;p.z+=oz;updated.copy(p).applyMatrix4(fromRoot);pos.setXYZ(i,updated.x,updated.y,updated.z);
  }
  pos.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere();
 }
}
function deformPlayerBody(){deformVehicleBody(player);}
function detachVehiclePart(vehicle,part,impactDirection,severity){
 if(part.detached||!part.mesh.parent)return;
 const mesh=part.mesh,parent=mesh.parent;mesh.updateWorldMatrix(true,false);
 const localPosition=mesh.position.clone(),localQuaternion=mesh.quaternion.clone(),localScale=mesh.scale.clone(),originalMaterial=mesh.material;
 if(Array.isArray(mesh.material))mesh.material=mesh.material.map(m=>m.clone());else if(mesh.material)mesh.material=mesh.material.clone();
 const inherited=vehicle===player?playerVelocity.clone():vehicle.userData.velocity.clone();
 scene.attach(mesh);
 const velocity=inherited.addScaledVector(impactDirection,2.2+severity*4.4);velocity.y+=2.4+severity*2.5;
 detachedVehicleParts.push({mesh,parent,localPosition,localQuaternion,localScale,originalMaterial,panel:part.panel,damagePart:part,velocity,angular:V3((Math.random()-.5)*7,(Math.random()-.5)*8,(Math.random()-.5)*7),life:16+Math.random()*5,expired:false});
 part.detached=true;part.panel.detached=true;
}
function applyVehicleDamage(vehicle,amount=1,impactWorld=null,inwardWorld=null){
 if(!vehicle)return;
 vehicle.userData.damage=clamp((vehicle.userData.damage||0)+amount,0,3);
 vehicle.userData.damageImpacts??=[];
 vehicle.updateMatrixWorld(true);
 const worldPoint=impactWorld?.clone()||vehicle.getWorldPosition(V3()).add(V3(0,.7,0));
 const localPoint=vehicle.worldToLocal(worldPoint.clone());
 const localDirection=inwardWorld?vehicle.worldToLocal(worldPoint.clone().add(inwardWorld)).sub(localPoint).normalize():V3(-localPoint.x,.7-localPoint.y,-localPoint.z).normalize();
 vehicle.userData.damageImpacts.push({point:localPoint,direction:localDirection,severity:amount});
 if(vehicle.userData.damageImpacts.length>8)vehicle.userData.damageImpacts.shift();
 if(!vehicle.userData.damagePrepared&&vehicle.userData.model)prepareDamageableBody(vehicle,vehicle.userData.model);
 deformVehicleBody(vehicle);
 const parts=vehicle.userData.detachableParts||[];
 if(amount>.72&&parts.length){
  const candidate=parts.filter(part=>!part.detached).map(part=>({part,d:part.center.distanceTo(localPoint)})).sort((a,b)=>a.d-b.d)[0];
  if(candidate&&candidate.d<candidate.part.radius+1.1)detachVehiclePart(vehicle,candidate.part,inwardWorld||V3(0,0,1),amount);
 }
 if(vehicle===player){
  damageRig.visible=vehicle.userData.damage>0;dent.scale.x=1+vehicle.userData.damage*.35;crackedPane.visible=vehicle.userData.damage>=1.55;
  damageRig.children.slice(2).forEach(o=>o.visible=vehicle.userData.damage>=1.55);
  state.shake=.28+vehicle.userData.damage*.14;showToast(vehicle.userData.damage>=2.65?'КРИТИЧЕСКИЕ ПОВРЕЖДЕНИЯ':'КУЗОВ ПОВРЕЖДЁН');
 }
}
function applyCarDamage(amount=1,impactWorld=null){applyVehicleDamage(player,amount,impactWorld);}
function addPlayerBrakeHardware(vehicle,wheels){
 if(vehicle.userData.brakeHardwareAdded)return;
 vehicle.userData.brakeHardwareAdded=true;
 const rotorMat=new THREE.MeshStandardMaterial({color:0x59636a,metalness:.88,roughness:.3}),
  ringMat=new THREE.MeshStandardMaterial({color:0xaeb9bd,metalness:.92,roughness:.24}),
  boltMat=new THREE.MeshStandardMaterial({color:0xc8d0d2,metalness:.95,roughness:.2});
 for(const wheel of wheels){
  if(!wheel.geometry)continue;
  if(!wheel.geometry.boundingBox)wheel.geometry.computeBoundingBox();
  const bounds=wheel.geometry.boundingBox;if(!bounds)continue;
  const size=bounds.getSize(V3()),center=bounds.getCenter(V3());
  const dims=[size.x,size.y,size.z],axis=dims.indexOf(Math.min(...dims));
  const radius=Math.max(.01,Math.max(...dims.filter((_,i)=>i!==axis))*.34);
  const depth=Math.max(.008,dims[axis]*.28);
  const orient=new THREE.Euler();
  if(axis===0)orient.z=Math.PI/2;else if(axis===2)orient.x=Math.PI/2;
  const face=wheel.userData.vehicleSide||1,offset=dims[axis]*.22*face;
  const rotor=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,depth,32,1),rotorMat);
  rotor.rotation.copy(orient);rotor.position.copy(center);rotor.position.setComponent(axis,rotor.position.getComponent(axis)+offset);
  rotor.castShadow=false;rotor.receiveShadow=true;wheel.add(rotor);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(radius*.82,Math.max(.006,radius*.025),6,28),ringMat),ringOrient=new THREE.Euler();
  if(axis===0)ringOrient.y=Math.PI/2;else if(axis===1)ringOrient.x=Math.PI/2;
  ring.rotation.copy(ringOrient);ring.position.copy(rotor.position);wheel.add(ring);
  const bolts=new THREE.InstancedMesh(new THREE.SphereGeometry(Math.max(.009,radius*.035),8,6),boltMat,6),dummy=new THREE.Object3D();
  for(let i=0;i<6;i++){
   const a=i/6*Math.PI*2,point=center.clone();
   const u=(axis+1)%3,v=(axis+2)%3;
   point.setComponent(u,point.getComponent(u)+Math.cos(a)*radius*.67);
   point.setComponent(v,point.getComponent(v)+Math.sin(a)*radius*.67);
   point.setComponent(axis,point.getComponent(axis)+offset+face*depth*.58);
   dummy.position.copy(point);dummy.updateMatrix();bolts.setMatrixAt(i,dummy.matrix);
  }
  bolts.instanceMatrix.needsUpdate=true;wheel.add(bolts);
 }
}
function attachModel(vehicle,key,target=4.9){
 const t=templates[key];if(!t)return;const model=normalizeVehicleModel(t.model,target);vehicle.remove(vehicle.userData.placeholder);vehicle.add(model);vehicle.userData.model=model;vehicle.updateMatrixWorld(true);const modelBounds=new THREE.Box3().setFromObject(model),modelSize=modelBounds.getSize(V3());vehicle.userData.collider={halfLength:Math.max(modelSize.x,modelSize.z)*.46,halfWidth:Math.min(modelSize.x,modelSize.z)*.46};const wheels=[];model.traverse(o=>{if(o.isMesh&&/(wheel|tire|tyre|rim)/i.test(o.name)){const local=vehicle.worldToLocal(o.getWorldPosition(V3()));o.userData.vehicleSide=local.x<0?-1:1;o.userData.steerBaseY=o.rotation.y;o.userData.steerable=local.z<-.12;wheels.push(o);}});vehicle.userData.wheels=wheels;
 if(vehicle.userData.kind==='player')addPlayerBrakeHardware(vehicle,wheels);if(vehicle.userData.kind==='player'||vehicle.userData.damage>0)prepareDamageableBody(vehicle,model);if(vehicle.userData.damage>0)deformVehicleBody(vehicle);
}
function enhanceVehicleMaterial(material,cache){
 if(!material)return material;if(cache.has(material))return cache.get(material);
 const name=(material.name||'').toLowerCase();let enhanced=material;
 if(material.isMeshStandardMaterial&&/(paint|body|car.?paint|exterior|кузов)/i.test(name)){
  enhanced=new THREE.MeshPhysicalMaterial().copy(material);enhanced.clearcoat=Math.max(enhanced.clearcoat||0,.9);enhanced.clearcoatRoughness=Math.min(enhanced.clearcoatRoughness??.2,.12);enhanced.roughness=Math.min(enhanced.roughness??.5,.42);enhanced.metalness=Math.max(enhanced.metalness??.1,.32);enhanced.envMapIntensity=1.55;
 }else if(material.isMeshStandardMaterial&&/(glass|window|windshield)/i.test(name)){
  enhanced=new THREE.MeshPhysicalMaterial().copy(material);enhanced.roughness=Math.min(enhanced.roughness??.18,.14);enhanced.clearcoat=.9;enhanced.clearcoatRoughness=.07;enhanced.transmission=Math.max(enhanced.transmission||0,.12);enhanced.ior=1.46;enhanced.thickness=.08;
 }else if(material.isMeshStandardMaterial&&/(chrome|metal|trim|grille|exhaust|rim|wheel)/i.test(name)){
  enhanced=new THREE.MeshStandardMaterial().copy(material);enhanced.metalness=Math.max(enhanced.metalness??.2,.78);enhanced.roughness=Math.min(enhanced.roughness??.5,.3);enhanced.envMapIntensity=1.65;
 }else if(material.isMeshStandardMaterial&&/(rubber|tire|tyre)/i.test(name)){
  enhanced=new THREE.MeshStandardMaterial().copy(material);enhanced.color.multiplyScalar(.72);enhanced.roughness=Math.max(enhanced.roughness??.6,.78);enhanced.metalness=0;
 }else if(material.isMeshStandardMaterial&&/(head.?light|headlamp|taillight|tail.?light|brake.?light)/i.test(name)){
  enhanced=new THREE.MeshPhysicalMaterial().copy(material);enhanced.roughness=.16;enhanced.clearcoat=1;enhanced.emissiveIntensity=Math.max(enhanced.emissiveIntensity||0,.35);
 }else if(material.isMeshPhysicalMaterial){enhanced.clearcoat=Math.max(enhanced.clearcoat||0,.72);enhanced.clearcoatRoughness=Math.min(enhanced.clearcoatRoughness??.25,.2);}
 if('envMapIntensity'in enhanced)enhanced.envMapIntensity=Math.max(enhanced.envMapIntensity||0,1.25);
 enhanced.needsUpdate=true;cache.set(material,enhanced);return enhanced;
}
function loadModel(key,path){return loader.loadAsync(path).then(g=>{const materialCache=new Map();g.scene.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;const mats=Array.isArray(o.material)?o.material:[o.material],enhanced=mats.map(m=>enhanceVehicleMaterial(m,materialCache));o.material=Array.isArray(o.material)?enhanced:enhanced[0];});templates[key]={model:g.scene,animations:g.animations||[]};return templates[key];}).catch(e=>{console.warn('Model load failed:',key,e);return null;});}
const player=makeVehicle('player',0x0b8ba0);scene.add(player);player.position.set(0,0,0);
player.userData.brakeGlow=[-.62,.62].map(x=>{const light=new THREE.PointLight(0xff2038,0,7,2);light.position.set(x,.72,2.35);player.add(light);return light;});
const underglow=new THREE.PointLight(0x05dfff,18,12,2);underglow.position.set(0,.4,0);player.add(underglow);
for(const x of [-.68,.68]){const spot=new THREE.SpotLight(0xbcefff,82,88,Math.PI/8,.58,1.35);spot.position.set(x,.8,-1.75);spot.target.position.set(x*.8,.1,-40);player.add(spot,spot.target);}
const damageRig=new THREE.Group();damageRig.visible=false;player.add(damageRig);player.userData.damage=0;player.userData.damageImpacts=[];player.userData.damageRig=damageRig;
const dentMat=new THREE.MeshStandardMaterial({color:0x18232a,metalness:.8,roughness:.34});
const brokenGlass=new THREE.MeshStandardMaterial({color:0x273b43,metalness:.35,roughness:.2,transparent:true,opacity:.82});
const dent=new THREE.Mesh(new THREE.BoxGeometry(1.05,.18,.12),dentMat);dent.position.set(0,.68,-2.25);damageRig.add(dent);
const crackedPane=new THREE.Mesh(new THREE.BoxGeometry(1.15,.42,.025),brokenGlass);crackedPane.position.set(0,1.12,-.9);damageRig.add(crackedPane);
const crackMat=new THREE.LineBasicMaterial({color:0xd9edf0,transparent:true,opacity:.8});
for(const side of [-1,1]){const points=[new THREE.Vector3(0,1.12,-.92),new THREE.Vector3(side*.32,1.23,-.93),new THREE.Vector3(side*.5,1.04,-.94),new THREE.Vector3(side*.68,1.19,-.93)];damageRig.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),crackMat));}
const carLoads=Promise.all([loadModel('sport','./assets/player-car.glb'),loadModel('police','./assets/police-car.glb'),loadModel('sedan','./assets/silver-sedan.glb'),loadModel('suv','./assets/black-suv.glb')]).then(results=>{
 if(!results.every(Boolean))return false;
 attachModel(player,'sport',4.9);traffic.forEach((c,i)=>attachModel(c,i%3===0?'suv':'sedan',4.8));rivals.forEach(c=>attachModel(c,'sport',4.9));police.forEach(c=>attachModel(c,'police',4.9));
 return true;
});
Promise.all([carLoads,cityAssetPromise,surfaceAssetsReady,nightEnvironmentReady]).then(([carsReady,cityResults,surfaceResults,environmentReady])=>{
 const surfacesReady=surfaceResults.every(Boolean);
 if(carsReady&&cityResults&&surfacesReady&&environmentReady){
  $('loading').querySelector('small').textContent='ИМПОРТИРОВАННЫЕ МОДЕЛИ И PBR-МАТЕРИАЛЫ ЗАГРУЖЕНЫ';
  $('loading').classList.add('done');
 }else{
  const missing=[];if(!carsReady)missing.push('АВТОМОБИЛИ GLTF');if(!cityResults)missing.push('АРХИТЕКТУРА GLTF');if(!surfacesReady)missing.push('СКАНИРОВАННЫЕ PBR-ТЕКСТУРЫ');if(!environmentReady)missing.push('НОЧНОЙ HDRI');
  $('loading').querySelector('small').textContent='ОШИБКА РЕСУРСОВ: '+missing.join(' / ')+' — ПРОВЕРЬТЕ start.bat';
  console.error('Gameplay remains locked because imported assets are missing:',missing);
 }
});
function labelSprite(text,color='#5cebf4'){
 const c=document.createElement('canvas');c.width=512;c.height=112;const x=c.getContext('2d');x.fillStyle='rgba(3,8,15,.76)';x.fillRect(0,12,512,88);x.strokeStyle=color;x.lineWidth=4;x.strokeRect(3,14,506,84);x.fillStyle=color;x.font='bold 54px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(text,256,58);
 const s=new THREE.Sprite(new THREE.SpriteMaterial({map:texFromCanvas(c),transparent:true,depthWrite:false}));s.scale.set(2.7,.62,1);s.position.y=2.8;return s;
}
const rivalNames=['KAI // 07','MAYA // 13','ZERO // 22','AKIRA // 05','GHOST // 11'];
for(let i=0;i<5;i++){const c=makeVehicle('rival',[0xa91f38,0x1d7782,0x5e427a,0xc47b28,0x9ba7af][i]);c.userData.name=rivalNames[i];c.add(labelSprite(rivalNames[i],i%2?'#f7b743':'#4cecf4'));scene.add(c);rivals.push(c);}
for(let i=0;i<15;i++){const c=makeVehicle('civilian',[0x253a50,0x9d9d98,0x3d5962,0x403b51,0x665446][i%5]);scene.add(c);traffic.push(c);}
for(let i=0;i<2;i++){const c=makeVehicle('police',0x171d27);scene.add(c);police.push(c);}
function randomRoadSpawn(car,minRadius=70,maxRadius=280){
 const angle=Math.random()*Math.PI*2,dist=minRadius+Math.random()*(maxRadius-minRadius),tx=state.x+Math.cos(angle)*dist,tz=state.z+Math.sin(angle)*dist,horizontal=Math.random()<.5;let x,z,yaw;
 if(horizontal){const line=Math.round(tz/BLOCK)*BLOCK;x=tx;z=line+(Math.random()<.5?-5:5);yaw=Math.random()<.5?Math.PI/2:-Math.PI/2;}
 else{const line=Math.round(tx/BLOCK)*BLOCK;x=line+(Math.random()<.5?-5:5);z=tz;yaw=Math.random()<.5?0:Math.PI;}
 car.position.set(x,0,z);car.rotation.y=yaw;car.userData.velocity?.set(0,0,0);car.userData.collisionVelocity?.set(0,0,0);car.userData.yaw=yaw;car.userData.speed=car.userData.kind==='rival'?105+Math.random()*45:42+Math.random()*48;car.userData.cruiseSpeed=car.userData.speed;car.userData.dir=forward(yaw);car.userData.turnCooldown=0;
}
function setPoliceSpawn(c,index){const f=forward(state.yaw),r=right(state.yaw);c.position.copy(player.position).addScaledVector(f,-48-index*13).addScaledVector(r,(index===0?-1:1)*5);c.position.y=0;c.userData.velocity?.set(0,0,0);c.userData.collisionVelocity?.set(0,0,0);c.userData.yaw=state.yaw;c.rotation.y=state.yaw;c.userData.speed=70;c.userData.hitCooldown=0;}
traffic.forEach(c=>randomRoadSpawn(c,80,390));rivals.forEach(c=>randomRoadSpawn(c,110,190));police.forEach(setPoliceSpawn);
const allTrafficVehicles=[...traffic,...rivals,...police];
const trafficHeadlightPool=Array.from({length:8},()=>{const light=new THREE.SpotLight(0xb9eaff,0,48,Math.PI/10,.68,1.55);light.castShadow=false;scene.add(light,light.target);return light;});
function updateTrafficHeadlights(){
 const nearby=allTrafficVehicles.map(car=>({car,d:car.position.distanceTo(player.position)})).filter(entry=>entry.d<88).sort((a,b)=>a.d-b.d).slice(0,4);
 trafficHeadlightPool.forEach((light,index)=>{
  const entry=nearby[Math.floor(index/2)];if(!entry){light.intensity=0;return;}
  const side=index%2===0?-1:1,car=entry.car,f=forward(car.rotation.y),r=right(car.rotation.y),origin=car.localToWorld(V3(side*.62,.78,-1.92));
  light.position.copy(origin);light.target.position.copy(origin).addScaledVector(f,34).addScaledVector(r,side*.7);
  light.intensity=clamp(25-entry.d*.12,9,25);light.distance=48;
 });
}
function spinVehicleWheels(car,dt){const rate=(car.userData.speed||0)/3.6*dt*.22;for(const wheel of car.userData.wheels||[])wheel.rotation.x+=rate;}
function animateVehicleBody(car,dt,steer=0,brake=0,throttle=0){const pitchTarget=brake>0?-.042:throttle>0?.018:0;car.userData.bodyPitch=damp(car.userData.bodyPitch||0,pitchTarget,7,dt);car.userData.bodyRoll=damp(car.userData.bodyRoll||0,-steer*.16,5.5,dt);car.rotation.x=car.userData.bodyPitch;car.rotation.z=car.userData.bodyRoll;const speed=car===player?Math.abs(state.speed):(car.userData.speed||0);car.position.y=.012+Math.sin(timer.elapsed*4+car.position.x*.02)*Math.min(.012,speed/1200);}
function steerVehicleWheels(car,angle=0){for(const wheel of car.userData.wheels||[])if(wheel.userData.steerable)wheel.rotation.y=wheel.userData.steerBaseY+angle;}
function moveAIVehicle(car,direction,dt){
 const velocity=direction.clone().multiplyScalar((car.userData.speed||0)/3.6),kick=car.userData.collisionVelocity||V3();
 kick.multiplyScalar(Math.exp(-3.4*dt));velocity.add(kick);
 car.userData.velocity.copy(velocity);car.position.addScaledVector(velocity,dt);
}
function updateRoadTraffic(car,dt){
 const d=car.userData.dir||forward(car.rotation.y);
 // Basic forward-collision awareness: traffic eases off when a vehicle occupies its lane.
 let targetSpeed=car.userData.cruiseSpeed||car.userData.speed||55,nearestGap=Infinity;
 for(const other of allTrafficVehicles){
  if(other===car)continue;
  const dx=other.position.x-car.position.x,dz=other.position.z-car.position.z,ahead=dx*d.x+dz*d.z,lateral=Math.abs(dx*d.z-dz*d.x);
  if(ahead>0&&ahead<18&&lateral<2.65)nearestGap=Math.min(nearestGap,ahead);
 }
 if(nearestGap<14)targetSpeed=Math.min(targetSpeed,Math.max(8,(nearestGap-2.8)*6.2));
 car.userData.speed=damp(car.userData.speed,targetSpeed,nearestGap<14?5.5:1.1,dt);
 setBrakeLights(car,nearestGap<9&&car.userData.speed>targetSpeed+2);
 moveAIVehicle(car,d,dt);spinVehicleWheels(car,dt);
 car.userData.steerReturn=Math.max(0,(car.userData.steerReturn||0)-dt);if(car.userData.steerReturn<=0)car.userData.steerAngle=damp(car.userData.steerAngle||0,0,7,dt);
 const alongX=Math.abs(d.x)>.5,axis=alongX?car.position.x:car.position.z,nearest=Math.round(axis/BLOCK)*BLOCK;
 if(Math.abs(axis-nearest)<1.4&&car.userData.turnCooldown<=0&&Math.random()<dt*.7){
  const turn=Math.random()<.5?Math.PI/2:-Math.PI/2,yaw=car.rotation.y+turn;car.userData.yaw=yaw;car.rotation.y=yaw;car.userData.dir=forward(yaw);const lane=(Math.random()<.5?-1:1)*5;
  if(Math.abs(car.userData.dir.x)>.5)car.position.z=nearest+lane;else car.position.x=nearest+lane;car.userData.turnCooldown=4+Math.random()*3;car.userData.steerAngle=Math.sign(turn)*.42;car.userData.steerReturn=.3;
 }
 steerVehicleWheels(car,car.userData.steerAngle||0);animateVehicleBody(car,dt,car.userData.steerAngle||0,0,1);
 car.userData.turnCooldown=Math.max(0,(car.userData.turnCooldown||0)-dt);
 car.userData.hitCooldown=Math.max(0,(car.userData.hitCooldown||0)-dt);
 if(Math.hypot(car.position.x-state.x,car.position.z-state.z)>460)randomRoadSpawn(car,180,350);
}
function updateRivals(dt){
 const f=forward(state.yaw),r=right(state.yaw);
 rivals.forEach((c,i)=>{
  const phase=timer.elapsed*.26+i*1.6,offset=(i-2)*7+Math.sin(phase)*5,lead=20+(i%3)*14+Math.cos(phase*.8)*5;
  const target=player.position.clone().addScaledVector(f,lead).addScaledVector(r,offset),dx=target.x-c.position.x,dz=target.z-c.position.z,desired=headingTo(dx,dz);
  const previousYaw=c.userData.yaw??c.rotation.y;c.userData.yaw=smoothAngle(previousYaw,desired,1-Math.exp(-dt*1.8));c.rotation.y=c.userData.yaw;const wheelTurn=Math.atan2(Math.sin(c.userData.yaw-previousYaw),Math.cos(c.userData.yaw-previousYaw));steerVehicleWheels(c,clamp(wheelTurn*3.2,-.42,.42));animateVehicleBody(c,dt,clamp(wheelTurn*3.2,-.42,.42),0,1);
  c.userData.speed=damp(c.userData.speed,128+(i%3)*12+(state.heat>1?12:0),1.4,dt);moveAIVehicle(c,forward(c.userData.yaw),dt);spinVehicleWheels(c,dt);
  if(Math.hypot(dx,dz)>280)randomRoadSpawn(c,60,130);
  c.children.forEach(ch=>{if(ch.isSprite)ch.position.y=3.7+Math.sin(timer.elapsed*3+i)*.1;});
 });
}
function showToast(text){$('toast').textContent=text;$('toast').classList.add('show');state.toast=1.8;state.shake=.38;}
function startPursuit(force=false){
 if(state.pursuit)return;if(!force&&state.heat<1)return;state.pursuit=true;state.chaseStarted=true;police.forEach((c,i)=>setPoliceSpawn(c,i));
 $('objective-title').textContent='ЗА ТОБОЙ ОХОТЯТСЯ';$('objective-subtitle').textContent='Сбей хвост. Не дай патрулю прижать тебя к обочине.';showToast('ПОЛИЦИЯ ПОДНЯЛА ТРЕВОГУ // УХОДИ!');
}
function updatePolice(dt){
 police.forEach((c,i)=>{
  const active=state.pursuit,redOn=Math.sin(timer.elapsed*17+i*Math.PI)>0;
  c.userData.red.material.opacity=redOn?1:.24;c.userData.blue.material.opacity=redOn?.24:1;c.userData.rLight.intensity=active&&redOn?35:0;c.userData.bLight.intensity=active&&!redOn?35:0;
  if(!active)return;
  const f=forward(state.yaw),r=right(state.yaw),target=player.position.clone().addScaledVector(f,-11-i*6).addScaledVector(r,i===0?-5:5);
  const dx=target.x-c.position.x,dz=target.z-c.position.z,dist=Math.hypot(dx,dz),desired=headingTo(dx,dz);
  const previousYaw=c.userData.yaw??c.rotation.y;c.userData.yaw=smoothAngle(previousYaw,desired,1-Math.exp(-dt*2));c.rotation.y=c.userData.yaw;const wheelTurn=Math.atan2(Math.sin(c.userData.yaw-previousYaw),Math.cos(c.userData.yaw-previousYaw));steerVehicleWheels(c,clamp(wheelTurn*3.2,-.42,.42));animateVehicleBody(c,dt,clamp(wheelTurn*3.2,-.42,.42),0,1);
  c.userData.speed=damp(c.userData.speed,clamp(Math.abs(state.speed)+42+state.heat*8,115,235),1.15,dt);moveAIVehicle(c,forward(c.userData.yaw),dt);spinVehicleWheels(c,dt);
  if(dist>190){setPoliceSpawn(c,i);c.userData.speed=Math.max(95,state.speed+15);}
  c.userData.hitCooldown=Math.max(0,(c.userData.hitCooldown||0)-dt);
  if(dist<7&&Math.abs(state.speed)>35&&c.userData.hitCooldown<=0){state.speed*=.84;state.yaw+=i===0?-.12:.12;state.shake=.3;c.userData.hitCooldown=1.25;showToast('ПАТРУЛЬ ПРИЖИМАЕТ // УХОДИ!');}
 });
}
function makeRain(){
 const count=1350,p=new Float32Array(count*3);for(let i=0;i<count;i++){p[i*3]=(Math.random()-.5)*300;p[i*3+1]=Math.random()*70;p[i*3+2]=(Math.random()-.5)*300;}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));const r=new THREE.Points(g,new THREE.PointsMaterial({color:0x8bcce0,size:.13,transparent:true,opacity:.42,depthWrite:false}));scene.add(r);return r;
}
const rain=makeRain();
function updateRain(dt){const p=rain.geometry.attributes.position.array;for(let i=0;i<p.length;i+=3){p[i+1]-=dt*(18+Math.abs(state.speed)*.12);p[i+2]+=dt*(Math.abs(state.speed)/3.6*.45);if(p[i+1]<0||Math.abs(p[i]-state.x)>170||Math.abs(p[i+2]-state.z)>170){p[i+1]=35+Math.random()*38;p[i]=state.x+(Math.random()-.5)*260;p[i+2]=state.z+(Math.random()-.5)*260;}}rain.geometry.attributes.position.needsUpdate=true;}
function addSmoke(pos,velocity=V3()){
 const p=new THREE.Mesh(new THREE.SphereGeometry(.22+Math.random()*.2,7,7),new THREE.MeshBasicMaterial({color:0xb0bbc1,transparent:true,opacity:.32,depthWrite:false}));p.position.copy(pos);p.userData.life=.65+Math.random()*.45;p.userData.max=p.userData.life;p.userData.velocity=velocity.clone().add(V3((Math.random()-.5)*1,.65+Math.random()*.6,Math.random()*1.5));scene.add(p);smoke.push(p);
}
function updateSmoke(dt){for(let i=smoke.length-1;i>=0;i--){const p=smoke[i];p.userData.life-=dt;p.position.addScaledVector(p.userData.velocity,dt);p.scale.addScalar(dt*.85);p.material.opacity=Math.max(0,p.userData.life/p.userData.max*.3);if(p.userData.life<=0){scene.remove(p);p.geometry.dispose();p.material.dispose();smoke.splice(i,1);}}}
const puddles=[];
const puddleRippleStates=[];
let puddleRippleMesh=null;
const puddleRippleDummy=new THREE.Object3D(),puddleRippleTint=new THREE.Color();
function makePuddleGeometry(seed){
 const count=20,points=Array.from({length:count},(_,i)=>{
  const angle=i/count*Math.PI*2,radius=.76+seeded(seed,i)*.38;
  return new THREE.Vector2(Math.cos(angle)*radius,Math.sin(angle)*radius);
 });
 const midpoint=(a,b)=>new THREE.Vector2((a.x+b.x)*.5,(a.y+b.y)*.5);
 const first=midpoint(points[count-1],points[0]),shape=new THREE.Shape();
 shape.moveTo(first.x,first.y);
 for(let i=0;i<count;i++){
  const next=midpoint(points[i],points[(i+1)%count]);
  shape.quadraticCurveTo(points[i].x,points[i].y,next.x,next.y);
 }
 shape.closePath();
 return new THREE.ShapeGeometry(shape,32);
}
function createPuddles(){
 // A small shared material palette gives nearby pools different water depth and reflection response.
 const materials=[
  new THREE.MeshPhysicalMaterial({color:0x496979,metalness:.02,roughness:.052,transparent:true,opacity:.48,clearcoat:1,clearcoatRoughness:.025,envMapIntensity:1.8,depthWrite:false}),
  new THREE.MeshPhysicalMaterial({color:0x5b7885,metalness:.01,roughness:.082,transparent:true,opacity:.43,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:1.55,depthWrite:false}),
  new THREE.MeshPhysicalMaterial({color:0x3d5c6b,metalness:.03,roughness:.065,transparent:true,opacity:.55,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.7,depthWrite:false}),
  new THREE.MeshPhysicalMaterial({color:0x68818b,metalness:0,roughness:.105,transparent:true,opacity:.39,clearcoat:.95,clearcoatRoughness:.055,envMapIntensity:1.45,depthWrite:false})
 ];
 for(let i=0;i<28;i++){
  const p=new THREE.Mesh(makePuddleGeometry(i+41),materials[i%materials.length]);
  p.rotation.x=-Math.PI/2;p.rotation.z=Math.random()*Math.PI;
  p.position.set((Math.random()-.5)*400,-.005,(Math.random()-.5)*400);
  p.scale.set(2+Math.random()*8,.4+Math.random()*2,1);scene.add(p);puddles.push(p);
 }
 // Animated ripples share one instanced draw call instead of creating dozens of separate meshes.
 puddleRippleMesh=new THREE.InstancedMesh(new THREE.RingGeometry(.78,.84,32),new THREE.MeshBasicMaterial({color:0x9edce8,transparent:true,opacity:.2,depthWrite:false,side:THREE.DoubleSide}),puddles.length*2);
 puddleRippleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);puddleRippleMesh.frustumCulled=false;
 for(let i=0;i<puddles.length*2;i++)puddleRippleStates.push({puddle:i>>1,phase:Math.random(),rate:.12+Math.random()*.1});
 scene.add(puddleRippleMesh);
}
function updatePuddles(){for(const p of puddles){if(Math.hypot(p.position.x-state.x,p.position.z-state.z)>260){p.position.set(state.x+(Math.random()-.5)*360,-.005,state.z+(Math.random()-.5)*360);p.rotation.z=Math.random()*Math.PI;p.scale.set(2+Math.random()*8,.4+Math.random()*2,1);}}
 if(!puddleRippleMesh)return;
 for(let i=0;i<puddleRippleStates.length;i++){
  const ripple=puddleRippleStates[i],p=puddles[ripple.puddle],age=(timer.elapsed*ripple.rate+ripple.phase)%1,fade=(1-age)*(1-age),radius=.12+age*.68;
  puddleRippleDummy.position.set(p.position.x,.003+(i%2)*.0005,p.position.z);puddleRippleDummy.rotation.set(-Math.PI/2,0,p.rotation.z);puddleRippleDummy.scale.set(radius*p.scale.x,radius*p.scale.y,1);puddleRippleDummy.updateMatrix();
  puddleRippleMesh.setMatrixAt(i,puddleRippleDummy.matrix);puddleRippleTint.setRGB(fade,fade,fade);puddleRippleMesh.setColorAt(i,puddleRippleTint);
 }
 puddleRippleMesh.instanceMatrix.needsUpdate=true;if(puddleRippleMesh.instanceColor)puddleRippleMesh.instanceColor.needsUpdate=true;
}
createPuddles();
const musicTrack=new Audio('./assets/audio/darkness_road_climax_remake_bpm180.mp3');
// Do not prefetch the soundtrack in the menu: updateAudio pauses menu audio, which otherwise aborts the HTTP download.
musicTrack.preload='none';musicTrack.loop=true;musicTrack.volume=.38;
musicTrack.addEventListener('error',()=>console.warn('Racing music is missing. Run start.bat to install the CC0 soundtrack.'));
function startAudio(){
 if(!state.sound)return;
 if(musicTrack.paused)musicTrack.play().catch(e=>console.warn('Music playback was blocked:',e));
 if(window.audioContext){if(window.audioContext.state==='suspended')window.audioContext.resume();return;}
 try{window.audioContext=new(window.AudioContext||window.webkitAudioContext)();const ctx=window.audioContext;
  window.engineOsc=ctx.createOscillator();window.engineFilter=ctx.createBiquadFilter();window.engineGain=ctx.createGain();window.engineOsc.type='sawtooth';window.engineFilter.type='lowpass';window.engineFilter.frequency.value=120;window.engineGain.gain.value=.0001;window.engineOsc.connect(window.engineFilter);window.engineFilter.connect(window.engineGain);window.engineGain.connect(ctx.destination);window.engineOsc.start();
 }catch(e){console.warn('Engine audio disabled',e);}
}
function updateAudio(){
 if(state.mode==='menu'&&!musicTrack.paused)musicTrack.pause();
 const ctx=window.audioContext;if(!ctx)return;const t=ctx.currentTime,speed=Math.abs(state.speed);
 const gain=state.sound&&state.mode!=='menu'?.022+speed/7000:.0001;
 window.engineOsc.frequency.setTargetAtTime(42+speed*1.1,t,.08);
 window.engineFilter.frequency.setTargetAtTime(110+speed*5.2,t,.12);
 window.engineGain.gain.setTargetAtTime(gain,t,.15);
}
$('sound-toggle').addEventListener('click',()=>{
 state.sound=!state.sound;$('sound-toggle').style.opacity=state.sound?.85:.25;
 if(state.sound)startAudio();else musicTrack.pause();updateAudio();
});
function updateHeat(dt){if(state.speed>100){state.speedingTime+=dt;state.heat=Math.min(5,state.heat+dt*.095);}else{state.speedingTime=Math.max(0,state.speedingTime-dt*.5);if(!state.pursuit)state.heat=Math.max(0,state.heat-dt*.04);}if(state.speedingTime>5&&!state.pursuit)startPursuit();if(state.heat>2.2&&!state.pursuit)startPursuit();if(state.pursuit&&state.heat<1.1)state.heat=1.1;}
function isOnRoad(x,z){const dx=Math.abs(mod(x+BLOCK/2,BLOCK)-BLOCK/2),dz=Math.abs(mod(z+BLOCK/2,BLOCK)-BLOCK/2);return Math.min(dx,dz)<ROAD*.58;}
function driftUpdate(dt,steer,hand){
 const angle=Math.abs(THREE.MathUtils.radToDeg(Math.atan2(Math.sin(state.yaw-state.moveYaw),Math.cos(state.yaw-state.moveYaw))));
 const valid=hand&&Math.abs(steer)>.2&&state.speed>48&&angle>8&&angle<58;
 if(valid){const rate=(state.speed*.48+angle*5.2)*Math.max(1,angle/13);state.driftCombo=Math.min(5,1+state.driftTime*.42);state.driftScore+=rate*state.driftCombo*dt;state.driftTime+=dt;state.driftBankTimer=0;
  if(Math.random()<dt*18){const r=right(state.yaw),p=player.position.clone().addScaledVector(r,Math.random()<.5?-1.1:1.1).addScaledVector(forward(state.yaw),1.4);p.y=.5;addSmoke(p,V3(-state.yawRate*.5,0,0));}
 }else{state.driftBankTimer+=dt;if(state.driftBankTimer>.75){state.bestDrift=Math.max(state.bestDrift,Math.floor(state.driftScore));state.driftCombo=1;state.driftTime=0;}}
 $('drift-combo').textContent='x'+state.driftCombo.toFixed(1);$('drift-score').textContent=Math.floor(state.driftScore).toLocaleString('ru-RU');
}
function spawnDebris(position,color=0xffbd78){
 for(let i=0;i<9;i++){const mesh=new THREE.Mesh(new THREE.BoxGeometry(.12+Math.random()*.2,.12+Math.random()*.2,.12+Math.random()*.2),new THREE.MeshStandardMaterial({color,metalness:.45,roughness:.5,emissive:color,emissiveIntensity:.35}));mesh.position.copy(position);scene.add(mesh);debris.push({mesh,v:new THREE.Vector3((Math.random()-.5)*8,3+Math.random()*7,(Math.random()-.5)*8),life:1.5+Math.random()*.8});}
}
function updateDebris(dt){for(let i=debris.length-1;i>=0;i--){const d=debris[i];d.life-=dt;d.v.y-=18*dt;d.mesh.position.addScaledVector(d.v,dt);d.mesh.rotation.x+=dt*7;d.mesh.rotation.z+=dt*5;if(d.mesh.position.y<.12){d.mesh.position.y=.12;d.v.y=Math.abs(d.v.y)*.28;d.v.x*=.72;d.v.z*=.72;}if(d.life<=0){scene.remove(d.mesh);d.mesh.geometry.dispose();d.mesh.material.dispose();debris.splice(i,1);}}}
function updateDetachedVehicleParts(dt){
 for(const part of detachedVehicleParts){
  if(part.expired)continue;
  part.life-=dt;part.velocity.y-=13.5*dt;part.mesh.position.addScaledVector(part.velocity,dt);
  part.mesh.rotation.x+=part.angular.x*dt;part.mesh.rotation.y+=part.angular.y*dt;part.mesh.rotation.z+=part.angular.z*dt;
  if(part.mesh.position.y<.12){part.mesh.position.y=.12;part.velocity.y=Math.abs(part.velocity.y)*.2;part.velocity.x*=.72;part.velocity.z*=.72;part.angular.multiplyScalar(.7);}
  if(part.life<=0){
   scene.remove(part.mesh);
   if(Array.isArray(part.mesh.material))part.mesh.material.forEach(m=>m.dispose());else part.mesh.material?.dispose();
   part.mesh.material=part.originalMaterial;part.expired=true;
  }
 }
}
function addSkidMarks(){
 const rear=forward(state.yaw),side=right(state.yaw);for(const sign of [-1,1]){const mark=new THREE.Mesh(skidGeo,skidMat);mark.rotation.set(-Math.PI/2,0,state.yaw);mark.position.set(state.x-rear.x*2.15+side.x*sign*.67,.012,state.z-rear.z*2.15+side.z*sign*.67);scene.add(mark);skidMarks.push(mark);}
 while(skidMarks.length>720){const old=skidMarks.shift();scene.remove(old);}
}
function updatePlayer(dt){
 const throttle=keys.w||keys.arrowup?1:0,reverse=keys.s||keys.arrowdown?1:0;
 const steer=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0),hand=!!keys.space;
 const heading=forward(state.yaw),side=right(state.yaw),onRoad=isOnRoad(state.x,state.z);
 const forwardSpeed=playerVelocity.dot(heading),speedAbs=playerVelocity.length();
 const boost=!!keys.shift&&state.nitro>0&&forwardSpeed>7;
 let acceleration=0,braking=false;
 if(throttle&&!reverse){
  if(forwardSpeed<-.25){acceleration=14.5;braking=true;}
  else acceleration=9.4*(1-clamp(forwardSpeed/73,0,.78));
 }else if(reverse){
  if(forwardSpeed>.25){acceleration=-15.5;braking=true;}
  else acceleration=-4.2*(1-clamp(Math.abs(forwardSpeed)/17,0,.72));
 }else{
  acceleration=-Math.sign(forwardSpeed||0)*(0.42+forwardSpeed*forwardSpeed*.0034);
 }
 if(boost&&throttle){acceleration+=5.2;state.nitro=Math.max(0,state.nitro-24*dt);}
 else state.nitro=Math.min(100,state.nitro+(hand?2.2:4.4)*dt);
 if(!onRoad)acceleration-=Math.sign(forwardSpeed||0)*Math.min(2.4,Math.abs(forwardSpeed)*.075);
 playerVelocity.addScaledVector(heading,acceleration*dt);
 const currentForward=playerVelocity.dot(heading),currentSide=playerVelocity.dot(side);
 const forwardLimit=onRoad?68:34,reverseLimit=onRoad?16.2:9.5;
 const limitedForward=clamp(currentForward,-reverseLimit,forwardLimit+(boost?7.5:0));
 playerVelocity.addScaledVector(heading,limitedForward-currentForward);
 const grip=hand?1.35:(onRoad?6.9:2.35);
 playerVelocity.addScaledVector(side,-currentSide*(1-Math.exp(-grip*dt)));
 const signedSpeed=playerVelocity.dot(heading),travelSign=signedSpeed<-.3?-1:1;
 const steeringAuthority=clamp(Math.abs(signedSpeed)/7.5,0,1);
 const yawTarget=steer*(.08+steeringAuthority*1.24)*travelSign*(hand?1.16:1);
 state.yawRate=damp(state.yawRate,yawTarget,hand?3.25:5.4,dt);state.yaw+=state.yawRate*dt;
 const slipAngle=Math.atan2(playerVelocity.dot(side),Math.max(.1,Math.abs(playerVelocity.dot(heading))));
 state.moveYaw=speedAbs>.6?headingTo(playerVelocity.x,playerVelocity.z):state.yaw+(signedSpeed<0?Math.PI:0);
 state.speed=playerVelocity.dot(forward(state.yaw))*3.6;state.topSpeed=Math.max(state.topSpeed,Math.abs(state.speed));
 const maxLateral=hand?22:15,lateralNow=playerVelocity.dot(right(state.yaw));
 if(Math.abs(lateralNow)>maxLateral)playerVelocity.addScaledVector(right(state.yaw),Math.sign(lateralNow)*maxLateral-lateralNow);
 playerVelocity.clampLength(0,boost?79:73);
 player.position.x+=playerVelocity.x*dt;player.position.z+=playerVelocity.z*dt;
 state.x=player.position.x;state.z=player.position.z;state.distance+=playerVelocity.length()*dt;
 setBrakeLights(player,braking||hand&&Math.abs(state.speed)>12);
 animateVehicleBody(player,dt,steer*.42,braking?1:0,throttle);
 steerVehicleWheels(player,steer*.4);
 (player.userData.wheels||[]).forEach(w=>w.rotation.x+=state.speed*dt*.09);
 driftUpdate(dt,steer,hand);
 state.skidTimer=(state.skidTimer||0)-dt;
 if((hand&&Math.abs(state.speed)>34&&Math.abs(steer)>.18)||Math.abs(THREE.MathUtils.radToDeg(slipAngle))>12&&Math.abs(state.speed)>76){
  if(state.skidTimer<=0){addSkidMarks();state.skidTimer=hand?.055:.1;}
 }
 if(hand&&Math.abs(state.speed)>42&&Math.abs(steer)>.18)state.heat=Math.min(5,state.heat+dt*.025);
 state.damageCooldown=Math.max(0,(state.damageCooldown||0)-dt);
 updateHeat(dt);
for(const block of cityBlocks.values())for(const building of block.children){const hit=building.userData.collision;if(hit){const dx=state.x-(block.position.x+building.position.x),dz=state.z-(block.position.z+building.position.z),px=hit.width/2+1.3-Math.abs(dx),pz=hit.depth/2+2.7-Math.abs(dz);if(px>0&&pz>0){if(px<pz)state.x+=(dx>=0?1:-1)*px;else state.z+=(dz>=0?1:-1)*pz;state.speed*=.28;playerVelocity.multiplyScalar(.28);showToast('УДАР // ЗДАНИЕ');player.position.set(state.x,0,state.z);}}
  if(building.userData.breakable&&!building.userData.broken&&Math.abs(state.speed)>32){const p=building.getWorldPosition(V3()),dx=state.x-p.x,dz=state.z-p.z;if(Math.hypot(dx,dz)<2.9){building.userData.broken=true;block.remove(building);spawnDebris(p,building.userData.propType==='signal'?0xff3737:building.userData.propType==='glass'?0x9bdde8:0xffc36b);state.speed*=.82;playerVelocity.multiplyScalar(.82);state.heat=Math.min(5,state.heat+.18);showToast('ОБЪЕКТ РАЗРУШЕН // '+(building.userData.propType||'ФОНАРЬ').toUpperCase());}}
 }
 syncCity();syncRoadGrid();
}
function vehicleVelocity(vehicle){return vehicle===player?playerVelocity:vehicle.userData.velocity;}
function vehicleInvMass(vehicle){return 1/Math.max(500,vehicle.userData.mass||1400);}
function vehicleProjectionRadius(vehicle,axis){
 const f=forward(vehicle.rotation.y),r=right(vehicle.rotation.y),box=vehicle.userData.collider||{halfLength:2.35,halfWidth:.98};
 return box.halfLength*Math.abs(f.dot(axis))+box.halfWidth*Math.abs(r.dot(axis));
}
function addVehicleImpulse(vehicle,impulse){
 if(vehicle===player)playerVelocity.add(impulse);
 else vehicle.userData.collisionVelocity.add(impulse);
}
function resolveVehicleCollisions(){
 const vehicles=[player,...allTrafficVehicles];
 for(let i=0;i<vehicles.length;i++)for(let j=i+1;j<vehicles.length;j++){
  const a=vehicles[i],b=vehicles[j],delta=V3(b.position.x-a.position.x,0,b.position.z-a.position.z);
  if(delta.lengthSq()>100)continue;
  const axes=[forward(a.rotation.y),right(a.rotation.y),forward(b.rotation.y),right(b.rotation.y)];
  let minOverlap=Infinity,normal=null,separated=false;
  for(const axis of axes){
   const overlap=vehicleProjectionRadius(a,axis)+vehicleProjectionRadius(b,axis)-Math.abs(delta.dot(axis));
   if(overlap<=0){separated=true;break;}
   if(overlap<minOverlap){minOverlap=overlap;normal=axis.clone();if(delta.dot(normal)<0)normal.negate();}
  }
  if(separated||!normal)continue;
  const invA=vehicleInvMass(a),invB=vehicleInvMass(b),invTotal=invA+invB;
  const correction=minOverlap+.018;
  a.position.addScaledVector(normal,-correction*invA/invTotal);b.position.addScaledVector(normal,correction*invB/invTotal);
  const va=vehicleVelocity(a),vb=vehicleVelocity(b),relative=vb.clone().sub(va),closing=relative.dot(normal);
  let impactSpeed=0;
  if(closing<0){
   impactSpeed=-closing;
   const impulse=-(1+.16)*closing/invTotal;
   addVehicleImpulse(a,normal.clone().multiplyScalar(-impulse*invA));
   addVehicleImpulse(b,normal.clone().multiplyScalar(impulse*invB));
   if(a!==player)a.userData.speed=Math.max(0,(a.userData.speed||0)*.72);
   if(b!==player)b.userData.speed=Math.max(0,(b.userData.speed||0)*.72);
  }
  if(impactSpeed>3.6){
   const point=a.position.clone().addScaledVector(normal,vehicleProjectionRadius(a,normal)*.86);point.y=.72;
   const severity=clamp((impactSpeed-3.6)*.075,.14,1.25);
   applyVehicleDamage(a,severity,point,normal.clone().negate());
   applyVehicleDamage(b,severity,point,normal);
   spawnDebris(point,impactSpeed>12?0xffb84d:0xa7b8c0);
   if(a===player||b===player){state.damageCooldown=.28;state.heat=Math.min(5,state.heat+.08+impactSpeed*.006);}
  }
 }
 state.x=player.position.x;state.z=player.position.z;
 state.speed=playerVelocity.dot(forward(state.yaw))*3.6;
}
function updateTrafficSignals(){
 for(let i=trafficSignals.length-1;i>=0;i--){
  const signal=trafficSignals[i];if(!signal.parent){trafficSignals.splice(i,1);continue;}
  const phase=(timer.elapsed+signal.userData.phase)%12,active=phase<5?2:phase<6?1:0;
  if(active!==signal.userData.activeIndex){signal.userData.activeIndex=active;signal.userData.bulbs.forEach((bulb,index)=>bulb.material.color.setHex(index===active?bulb.userData.signalColor:0x101820));}
 }
}
function updateMinimap(){
 const c=$('mini-map'),ctx=c.getContext('2d'),w=c.width,h=c.height,scale=1.15;ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(w/2,h/2);ctx.fillStyle='rgba(4,10,16,.96)';ctx.fillRect(-w/2,-h/2,w,h);ctx.rotate(-state.yaw);
 ctx.strokeStyle='rgba(96,130,145,.65)';ctx.lineWidth=9;for(let i=-5;i<=5;i++){const g=i*BLOCK*scale;ctx.beginPath();ctx.moveTo(-w,g);ctx.lineTo(w,g);ctx.stroke();ctx.beginPath();ctx.moveTo(g,-h);ctx.lineTo(g,h);ctx.stroke();}
 ctx.strokeStyle='rgba(210,214,205,.6)';ctx.lineWidth=1.3;for(let i=-5;i<=5;i++){const g=i*BLOCK*scale;ctx.beginPath();ctx.moveTo(-w,g);ctx.lineTo(w,g);ctx.stroke();ctx.beginPath();ctx.moveTo(g,-h);ctx.lineTo(g,h);ctx.stroke();}
 const dot=(p,color,size)=>{const x=(p.x-state.x)*scale,y=(p.z-state.z)*scale;if(Math.abs(x)<w/2&&Math.abs(y)<h/2){ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=8;ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}};
 traffic.forEach(v=>dot(v.position,'#d8dfe0',2));rivals.forEach(v=>dot(v.position,'#ffb63e',3));if(state.pursuit)police.forEach(v=>dot(v.position,'#ff3757',4));
 ctx.fillStyle='#3cf1ef';ctx.shadowColor='#3cf1ef';ctx.shadowBlur=14;ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(7,8);ctx.lineTo(0,4);ctx.lineTo(-7,8);ctx.closePath();ctx.fill();ctx.shadowBlur=0;ctx.restore();
}
function updateHUD(){
 const displayedSpeed=Math.abs(state.speed);$('speed').textContent=String(Math.round(displayedSpeed)).padStart(3,'0');$('speed-dial').textContent=String(Math.round(displayedSpeed)).padStart(3,'0');$('speed-needle').style.transform='rotate('+(-130+clamp(displayedSpeed/260,0,1)*260)+'deg)';$('gear').textContent=state.speed<-.5?'R':state.speed<2?'N':String(Math.min(6,Math.max(1,Math.floor(state.speed/43)+1)));$('rpm').style.width=(17+displayedSpeed/270*83)+'%';
 $('nitro-fill').style.width=state.nitro+'%';$('nitro-percent').textContent=Math.round(state.nitro)+'%';$('timer').textContent=fmtClock(timer.elapsed);$('distance').innerHTML=(state.distance/1000).toFixed(2)+' <small>КМ</small>';
 $('heat-fill').style.width=state.heat/5*100+'%';$('heat-level').textContent=state.heat.toFixed(1)+' / 5';$('police-state').textContent=state.pursuit?'ПОЛИЦИЯ // ПОГОНЯ':'ПОЛИЦИЯ // СПОКОЙНО';$('police-state').parentElement.parentElement.classList.toggle('hot',state.pursuit);
 $('rival-count').textContent=String(rivals.length).padStart(2,'0');const damagePct=Math.round((1-(player.userData.damage||0)/3)*100);$('damage-percent').textContent=damagePct+'%';$('damage-fill').style.width=damagePct+'%';$('damage-readout').classList.toggle('damaged',damagePct<65);const d=new Date();$('clock').textContent=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
 $('district').textContent=Math.abs(state.x)>250||Math.abs(state.z)>250?'ВОСТОЧНЫЙ СЕКТОР':'ПОРТОВЫЙ РАЙОН';
}
function resetGame(){
 Object.assign(state,{mode:'countdown',speed:0,topSpeed:0,yaw:0,moveYaw:0,yawRate:0,x:0,z:0,nitro:100,driftScore:0,bestDrift:0,driftCombo:1,driftTime:0,driftBankTimer:0,heat:0,speedingTime:0,pursuit:false,chaseStarted:false,distance:0,countdown:3,toast:0,shake:0,damageCooldown:0});playerVelocity.set(0,0,0);
 timer.elapsed=0;setBrakeLights(player,false);for(const mark of skidMarks)scene.remove(mark);skidMarks.length=0;
 // Reattach detached body panels before resetting damage, so the next run starts with a complete car mesh.
 for(const part of detachedVehicleParts){
  scene.remove(part.mesh);part.parent.add(part.mesh);part.mesh.position.copy(part.localPosition);part.mesh.quaternion.copy(part.localQuaternion);part.mesh.scale.copy(part.localScale);
  if(part.panel)part.panel.detached=false;if(part.damagePart)part.damagePart.detached=false;
  if(part.mesh.material!==part.originalMaterial){
   if(Array.isArray(part.mesh.material))part.mesh.material.forEach(m=>m.dispose());
   else part.mesh.material?.dispose();
  }
  part.mesh.material=part.originalMaterial;
 }
 detachedVehicleParts.length=0;
 player.position.set(0,0,0);player.rotation.set(0,0,0);player.userData.damage=0;player.userData.damageImpacts.length=0;deformPlayerBody();damageRig.visible=false;dent.scale.set(1,1,1);crackedPane.visible=false;damageRig.children.slice(2).forEach(o=>o.visible=false);
 for(const vehicle of allTrafficVehicles){vehicle.userData.damage=0;vehicle.userData.damageImpacts=[];deformVehicleBody(vehicle);}
 state.damageSmokeTimer=0;traffic.forEach(c=>randomRoadSpawn(c,90,340));rivals.forEach(c=>randomRoadSpawn(c,110,180));police.forEach(setPoliceSpawn);syncCity(true);syncRoadGrid(true);
 $('start-screen').classList.add('hidden');$('finish-screen').classList.add('hidden');$('hud').classList.add('active');$('bottom-hud').classList.add('active');$('mini-map-wrap').classList.add('active');
 $('center-message').textContent='3';$('objective-title').textContent='ГОРОД ТВОЙ';$('objective-subtitle').textContent='Исследуй улицы. Уходи от копов. Найди соперников.';startAudio();
}
$('start-button').addEventListener('click',resetGame);$('restart-button').addEventListener('click',resetGame);
function keyName(e){if(e.code==='ArrowUp')return'w';if(e.code==='ArrowDown')return's';if(e.code==='ArrowLeft')return'a';if(e.code==='ArrowRight')return'd';if(e.code==='ShiftLeft'||e.code==='ShiftRight')return'shift';if(e.code==='Space')return'space';return e.key.toLowerCase();}
window.addEventListener('keydown',e=>{const k=keyName(e);if(['w','a','s','d','shift','space'].includes(k))e.preventDefault();keys[k]=true;if(k==='c')state.cameraMode=(state.cameraMode+1)%3;if(k==='p'){state.heat=Math.max(1,state.heat);startPursuit(true);}if(k==='escape'&&state.mode==='drive'){$('start-screen').classList.remove('hidden');$('hud').classList.remove('active');$('bottom-hud').classList.remove('active');$('mini-map-wrap').classList.remove('active');state.mode='menu';}});
window.addEventListener('keyup',e=>keys[keyName(e)]=false);window.addEventListener('blur',()=>Object.keys(keys).forEach(k=>keys[k]=false));
document.querySelectorAll('.touch-controls button').forEach(b=>{const k=b.dataset.key;b.addEventListener('pointerdown',e=>{e.preventDefault();keys[k]=true;b.setPointerCapture(e.pointerId);});['pointerup','pointercancel','lostpointercapture'].forEach(t=>b.addEventListener(t,()=>keys[k]=false));});
function updateCamera(dt){
 const cameraYaw=state.yaw+(state.speed<-.5?Math.PI:0),f=forward(cameraYaw);let offset=state.cameraMode===1?V3(0,1.95,4.8):state.cameraMode===2?V3(0,1.35,.3):V3(0,2.35,5.7);
 const desired=player.position.clone().add(offset.applyAxisAngle(V3(0,1,0),cameraYaw));
 if(state.shake>0){desired.x+=(Math.random()-.5)*state.shake;desired.y+=(Math.random()-.5)*state.shake;state.shake=Math.max(0,state.shake-dt*1.9);}
 camera.position.lerp(desired,1-Math.exp(-dt*(state.cameraMode===2?12:4.2)));
 const target=player.position.clone().addScaledVector(f,state.cameraMode===2?22:13.5);target.y=state.cameraMode===2?1.25:1.65;camera.lookAt(target);camera.fov=damp(camera.fov,56+Math.abs(state.speed)*.018,2.4,dt);camera.updateProjectionMatrix();
}
function animate(){
 requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.12);
 if(state.mode==='countdown'){state.countdown-=dt;const n=Math.ceil(state.countdown);$('center-message').textContent=n>0?String(n):'ПОЕХАЛИ!';if(state.countdown<=-.45){state.mode='drive';$('center-message').textContent='';}}
 else if(state.mode==='drive'){timer.elapsed+=dt;updatePlayer(dt);updateRivals(dt);updatePolice(dt);traffic.forEach(c=>updateRoadTraffic(c,dt));resolveVehicleCollisions();updateHUD();updateMinimap();}
 else{player.rotation.y=Math.sin(performance.now()*.0003)*.025;}
 updateTrafficSignals();updateTrafficHeadlights();updateRain(dt);updatePuddles();updateSmoke(dt);updateDebris(dt);updateDetachedVehicleParts(dt);if(state.mode==='drive'&&player.userData.damage>=2){state.damageSmokeTimer=(state.damageSmokeTimer||0)-dt;if(state.damageSmokeTimer<=0){const p=player.position.clone().addScaledVector(forward(state.yaw),2.1);p.y=.72;addSmoke(p,V3(0,.15,0));state.damageSmokeTimer=.18;}}updateCamera(dt);updateAudio();
 if(state.toast>0){state.toast-=dt;if(state.toast<=0)$('toast').classList.remove('show');}
 composer.render();
}
animate();
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);});
window.NEON_DEBUG=()=>({mode:state.mode,speed:state.speed,x:state.x,z:state.z,heat:state.heat,pursuit:state.pursuit,drift:state.driftScore,blocks:cityBlocks.size,traffic:traffic.length,rivals:rivals.length,police:police.length,render:{width:renderer.domElement.width,height:renderer.domElement.height,pixelRatio:renderer.getPixelRatio(),maxAnisotropy:renderer.capabilities.getMaxAnisotropy(),webgl2:renderer.capabilities.isWebGL2,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles}});
console.info('NEON DISTRICT 0.36.0: primary facade-cluster extraction, single-pass modular building placement, restrained HDRI exposure and reduced bloom.');
