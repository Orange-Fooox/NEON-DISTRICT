import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/OutputPass.js';

const $=id=>document.getElementById(id), BLOCK=130, ROAD=32, CITY_RADIUS=3;
const scene=new THREE.Scene(); scene.background=new THREE.Color(0x080e18); scene.fog=new THREE.FogExp2(0x09121d,.00155);
const camera=new THREE.PerspectiveCamera(61,innerWidth/innerHeight,.1,1800);camera.position.set(0,4.3,9);
const renderer=new THREE.WebGLRenderer({canvas:$('scene'),antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=true;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.useLegacyLights=false;renderer.setClearColor(0x080e18,1);
// Native-resolution WebGL pipeline: no intentional low-resolution scaling, restrained bloom, edge-aware SMAA and explicit output transform.
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.18,.2,.82));composer.addPass(new SMAAPass(Math.floor(innerWidth*renderer.getPixelRatio()),Math.floor(innerHeight*renderer.getPixelRatio())));composer.addPass(new OutputPass());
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
function makeSurfaceDetail(width,height,seed=1){
 const c=document.createElement('canvas');c.width=width;c.height=height;const x=c.getContext('2d');x.fillStyle='#888';x.fillRect(0,0,width,height);
 let n=seed;const rand=()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};
 for(let i=0;i<38000;i++){const v=70+Math.floor(rand()*125);x.fillStyle='rgba('+v+','+v+','+v+','+(.08+rand()*.28)+')';x.fillRect(rand()*width,rand()*height,1+rand()*3,1+rand()*2);}
 for(let i=0;i<180;i++){const v=65+Math.floor(rand()*150);x.fillStyle='rgba('+v+','+v+','+v+','+(.04+rand()*.13)+')';x.beginPath();x.ellipse(rand()*width,rand()*height,4+rand()*34,1+rand()*8,rand()*3,0,Math.PI*2);x.fill();}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(7,1);t.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),16);t.colorSpace=THREE.NoColorSpace;return t;
}
function normalFromHeightMap(heightMap,strength=2.2){
 const source=heightMap.image,w=source.width,h=source.height;
 const src=document.createElement('canvas');src.width=w;src.height=h;
 const sx=src.getContext('2d',{willReadFrequently:true});sx.drawImage(source,0,0);
 const input=sx.getImageData(0,0,w,h).data;
 const out=document.createElement('canvas');out.width=w;out.height=h;
 const ox=out.getContext('2d'),pixels=ox.createImageData(w,h),dst=pixels.data;
 const heightAt=(x,y)=>input[(Math.max(0,Math.min(h-1,y))*w+Math.max(0,Math.min(w-1,x)))*4];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,dx=(heightAt(x+1,y)-heightAt(x-1,y))/255*strength,dy=(heightAt(x,y-1)-heightAt(x,y+1))/255*strength;
  let nx=-dx,ny=-dy,nz=1,len=Math.hypot(nx,ny,nz);nx/=len;ny/=len;nz/=len;
  dst[i]=Math.round((nx*.5+.5)*255);dst[i+1]=Math.round((ny*.5+.5)*255);dst[i+2]=Math.round((nz*.5+.5)*255);dst[i+3]=255;
 }
 ox.putImageData(pixels,0,0);
 const texture=new THREE.CanvasTexture(out);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.copy(heightMap.repeat);texture.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),16);texture.colorSpace=THREE.NoColorSpace;texture.needsUpdate=true;
 return texture;
}
function roadTexture(){
 const c=document.createElement('canvas');c.width=2048;c.height=1024;const x=c.getContext('2d');x.scale(2,2);x.fillStyle='#11171d';x.fillRect(0,0,1024,512);
 // Fine aggregate, embedded grit and small tar repairs at the texture's native 2K resolution.
 for(let i=0;i<52000;i++){const v=17+Math.random()*48,a=.035+Math.random()*.2;x.fillStyle='rgba('+v+','+(v+4)+','+(v+8)+','+a+')';x.fillRect(Math.random()*1024,Math.random()*512,.35+Math.random()*1.8,.35+Math.random()*1.5);}
 for(let i=0;i<180;i++){x.fillStyle='rgba(66,112,129,'+(.018+Math.random()*.065)+')';x.beginPath();x.ellipse(Math.random()*1024,Math.random()*512,5+Math.random()*42,1+Math.random()*9,Math.random(),0,Math.PI*2);x.fill();}
 for(let i=0;i<34;i++){const px=Math.random()*1024,py=Math.random()*512;x.fillStyle='rgba(5,9,12,'+(.08+Math.random()*.14)+')';x.beginPath();x.ellipse(px,py,8+Math.random()*28,3+Math.random()*9,Math.random(),0,Math.PI*2);x.fill();x.strokeStyle='rgba(112,130,136,.12)';x.lineWidth=.8;x.stroke();}
 // Hairline asphalt cracks and sealed repair seams.
 for(let i=0;i<95;i++){let px=Math.random()*1024,py=Math.random()*512;x.beginPath();x.moveTo(px,py);for(let n=0;n<3+Math.random()*5;n++){px+=(Math.random()-.5)*15;py+=(Math.random()-.5)*13;x.lineTo(px,py);}x.strokeStyle='rgba(2,5,8,'+(.22+Math.random()*.25)+')';x.lineWidth=.55+Math.random()*.8;x.stroke();}
 return texFromCanvas(c,7,1);
}
function roadMarkingTexture(){
 const c=document.createElement('canvas');c.width=2048;c.height=1024;const x=c.getContext('2d');x.scale(2,2);
 x.fillStyle='rgba(232,239,239,.72)';x.fillRect(0,104,1024,3);x.fillRect(0,405,1024,3);
 x.fillStyle='rgba(232,239,239,.78)';for(let a=0;a<1024;a+=100){x.fillRect(a,145,46,3);x.fillRect(a,364,46,3);}
 x.fillStyle='rgba(230,174,73,.9)';x.fillRect(0,251,1024,3);x.fillRect(0,258,1024,3);
 for(const start of [18,966]){x.fillStyle='rgba(235,241,239,.88)';for(let y=116;y<398;y+=28)x.fillRect(start,y,24,16);x.fillStyle='rgba(245,245,230,.9)';x.fillRect(start-10,108,5,300);}
 return texFromCanvas(c,7,1);
}
const roadTexH=roadTexture(),roadTexV=roadTexH.clone();roadTexV.needsUpdate=true;roadTexV.rotation=Math.PI/2;roadTexV.center.set(.5,.5);
const roadBump=makeSurfaceDetail(1024,512,914),roadRough=makeSurfaceDetail(1024,512,331),roadNormal=normalFromHeightMap(roadBump,3.1),roadBumpV=roadBump.clone(),roadRoughV=roadRough.clone(),roadNormalV=roadNormal.clone();
for(const texture of [roadBumpV,roadRoughV,roadNormalV]){texture.rotation=Math.PI/2;texture.center.set(.5,.5);texture.needsUpdate=true;}
const roadMaterialH=new THREE.MeshPhysicalMaterial({map:roadTexH,normalMap:roadNormal,normalScale:new THREE.Vector2(.72,.72),bumpMap:roadBump,bumpScale:.035,roughnessMap:roadRough,color:0x9aa8b2,metalness:.08,roughness:.38,clearcoat:.62,clearcoatRoughness:.19,envMapIntensity:1.15});
const roadMaterialV=new THREE.MeshPhysicalMaterial({map:roadTexV,normalMap:roadNormalV,normalScale:new THREE.Vector2(.72,.72),bumpMap:roadBumpV,bumpScale:.035,roughnessMap:roadRoughV,color:0x9aa8b2,metalness:.08,roughness:.4,clearcoat:.58,clearcoatRoughness:.2,envMapIntensity:1.1});
const roadMarkTexH=roadMarkingTexture(),roadMarkTexV=roadMarkTexH.clone();roadMarkTexV.rotation=Math.PI/2;roadMarkTexV.center.set(.5,.5);roadMarkTexV.needsUpdate=true;
const roadMarkMaterialH=new THREE.MeshBasicMaterial({map:roadMarkTexH,transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1});
const roadMarkMaterialV=new THREE.MeshBasicMaterial({map:roadMarkTexV,transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1});

function makeSidewalkTexture(){
 const c=document.createElement('canvas');c.width=1024;c.height=1024;const x=c.getContext('2d');x.scale(2,2);x.fillStyle='#62686a';x.fillRect(0,0,512,512);
 // Dense mineral grain, pores and aggregate variation survive close camera views.
 for(let i=0;i<42000;i++){const v=48+Math.floor(Math.random()*92),a=.035+Math.random()*.16;x.fillStyle='rgba('+v+','+(v+2)+','+(v+3)+','+a+')';x.fillRect(Math.random()*512,Math.random()*512,.35+Math.random()*1.8,.35+Math.random()*1.8);}
 // Small chips, hairline fractures and darkened joints.
 for(let i=0;i<75;i++){const px=Math.random()*512,py=Math.random()*512;x.beginPath();x.moveTo(px,py);for(let n=0;n<2+Math.random()*4;n++)x.lineTo(px+(Math.random()-.5)*13,py+(Math.random()-.5)*11);x.strokeStyle='rgba(12,18,20,'+(.12+Math.random()*.22)+')';x.lineWidth=.5+Math.random()*.8;x.stroke();}
 // Large cut-stone slabs, recessed joints, patched repairs and dark water staining.
 x.strokeStyle='rgba(8,14,18,.48)';x.lineWidth=5;for(let y=0;y<=512;y+=128){x.beginPath();x.moveTo(0,y);x.lineTo(512,y);x.stroke();}for(let row=0;row<4;row++)for(let col=0;col<4;col++){const ox=(row%2)*64;x.strokeStyle='rgba(170,180,178,.16)';x.lineWidth=2;x.strokeRect(col*128+ox+4,row*128+4,120,120);}
 for(let i=0;i<34;i++){x.fillStyle='rgba(12,23,28,'+(.035+Math.random()*.07)+')';x.beginPath();x.ellipse(Math.random()*512,Math.random()*512,8+Math.random()*34,4+Math.random()*16,Math.random()*Math.PI,0,Math.PI*2);x.fill();}
 x.fillStyle='rgba(20,28,31,.8)';x.fillRect(40,40,62,3);x.fillRect(40,40,3,62);x.fillStyle='rgba(180,190,188,.2)';x.fillRect(44,44,54,2);
 return texFromCanvas(c,3,3);
}
const sidewalkTexture=makeSidewalkTexture(),sidewalkNormal=normalFromHeightMap(sidewalkTexture,2.0),sidewalkGeo=new THREE.PlaneGeometry(BLOCK-ROAD,BLOCK-ROAD),sidewalkMat=new THREE.MeshStandardMaterial({map:sidewalkTexture,normalMap:sidewalkNormal,normalScale:new THREE.Vector2(.48,.48),color:0xa1a7a7,metalness:.04,roughness:.9});
const pbrTextureLoader=new THREE.TextureLoader();
function loadPbrMap(path,colorSpace=THREE.NoColorSpace){
 return new Promise(resolve=>pbrTextureLoader.load(path,texture=>{
  texture.colorSpace=colorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),16);texture.needsUpdate=true;resolve(texture);
 },undefined,()=>{console.warn('Optional PBR map missing:',path);resolve(null);}));
}
function rotatedPbrMap(source,repeatX,repeatY){
 const texture=source.clone();texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(repeatX,repeatY);texture.rotation=Math.PI/2;texture.center.set(.5,.5);texture.needsUpdate=true;return texture;
}
Promise.all([
 loadPbrMap('./assets/textures/asphalt-color.jpg',THREE.SRGBColorSpace),
 loadPbrMap('./assets/textures/asphalt-normal.jpg'),
 loadPbrMap('./assets/textures/asphalt-roughness.jpg')
]).then(([color,normal,roughness])=>{
 if(!color||!normal||!roughness){console.warn('Scanned asphalt PBR set incomplete; keeping fallback material.');return;}
 color.repeat.set(468,12.8);normal.repeat.set(468,12.8);roughness.repeat.set(468,12.8);
 roadMaterialH.map=color;roadMaterialH.normalMap=normal;roadMaterialH.roughnessMap=roughness;roadMaterialH.bumpMap=null;
 roadMaterialV.map=rotatedPbrMap(color,468,12.8);roadMaterialV.normalMap=rotatedPbrMap(normal,468,12.8);roadMaterialV.roughnessMap=rotatedPbrMap(roughness,468,12.8);roadMaterialV.bumpMap=null;
 for(const material of [roadMaterialH,roadMaterialV]){material.color.setHex(0x9aa3a8);material.metalness=.035;material.roughness=.62;material.clearcoat=.34;material.clearcoatRoughness=.28;material.needsUpdate=true;}
 console.info('Loaded scanned Asphalt033 PBR maps (2K, ambientCG CC0).');
});
Promise.all([
 loadPbrMap('./assets/textures/concrete-color.jpg',THREE.SRGBColorSpace),
 loadPbrMap('./assets/textures/concrete-normal.jpg'),
 loadPbrMap('./assets/textures/concrete-roughness.jpg')
]).then(([color,normal,roughness])=>{
 if(!color||!normal||!roughness){console.warn('Scanned concrete PBR set incomplete; keeping fallback sidewalk.');return;}
 color.repeat.set(88,88);normal.repeat.set(88,88);roughness.repeat.set(88,88);
 sidewalkMat.map=color;sidewalkMat.normalMap=normal;sidewalkMat.roughnessMap=roughness;sidewalkMat.color.setHex(0xffffff);sidewalkMat.normalScale.set(.62,.62);sidewalkMat.roughness=.92;sidewalkMat.needsUpdate=true;
 console.info('Loaded scanned Concrete049 PBR maps (2K, ambientCG CC0).');
});

scene.add(new THREE.HemisphereLight(0x9fc7e4,0x141923,.63));
const moon=new THREE.DirectionalLight(0x90b8d7,1.45);moon.position.set(-60,95,-70);moon.castShadow=true;moon.shadow.mapSize.set(innerWidth<900?1024:2048,innerWidth<900?1024:2048);moon.shadow.camera.left=-120;moon.shadow.camera.right=120;moon.shadow.camera.top=120;moon.shadow.camera.bottom=-120;moon.shadow.bias=-.00016;scene.add(moon);
const fill=new THREE.PointLight(0x173e60,82,260,2);fill.position.set(0,35,-20);scene.add(fill);
const rose=new THREE.PointLight(0x772b64,42,180,2);rose.position.set(85,15,-100);scene.add(rose);
const streetGlowOffsets=[[-17,5,-26],[17,5,-26],[-17,5,26],[17,5,26]];
const streetGlowPool=[0xffbd78,0x49dff0,0xff5a9e,0x8dcaff].map(color=>{const l=new THREE.PointLight(color,10,34,2);scene.add(l);return l;});
new RGBELoader().load('./assets/hansaplatz_1k.hdr',tex=>{tex.mapping=THREE.EquirectangularReflectionMapping;scene.environment=tex;scene.environmentIntensity=.78;},undefined,e=>console.warn('HDR environment unavailable',e));
const sky=new THREE.Mesh(new THREE.SphereGeometry(900,32,24),new THREE.MeshBasicMaterial({color:0x090f1b,side:THREE.BackSide}));sky.position.y=80;scene.add(sky);
const starsGeo=new THREE.BufferGeometry(),stars=new Float32Array(550*3);for(let i=0;i<550;i++){stars[i*3]=(Math.random()-.5)*1600;stars[i*3+1]=120+Math.random()*250;stars[i*3+2]=(Math.random()-.5)*1600;}starsGeo.setAttribute('position',new THREE.BufferAttribute(stars,3));scene.add(new THREE.Points(starsGeo,new THREE.PointsMaterial({color:0x9fc0d8,size:.8,transparent:true,opacity:.28})));

function makeFacade(seed){
 const c=document.createElement('canvas');c.width=640;c.height=1280;const x=c.getContext('2d');x.scale(1.25,1.25);
 const bases=['#111923','#171f2a','#20242c','#101923','#25242a'];x.fillStyle=bases[Math.floor(seeded(seed,1)*bases.length)];x.fillRect(0,0,512,1024);
 // Fine concrete grain, mineral speckling and subtle panel-to-panel value shifts.
 // Deterministic marks keep generated blocks stable while adding high-frequency surface detail.
 for(let i=0;i<4200;i++){
  const px=seeded(seed+101,i)*512,py=seeded(seed+103,i)*1024,size=.35+seeded(seed+107,i)*1.45;
  const light=seeded(seed+109,i)>.57,alpha=.025+seeded(seed+113,i)*.075;
  x.fillStyle=light?'rgba(184,204,211,'+alpha+')':'rgba(0,3,8,'+alpha+')';
  x.fillRect(px,py,size,size*(1+seeded(seed+127,i)*2.8));
 }
 for(let panel=0;panel<48;panel++){
  const px=(panel%6)*86+seeded(seed+131,panel)*12,py=Math.floor(panel/6)*128+seeded(seed+137,panel)*24;
  const shade=.025+seeded(seed+139,panel)*.055;
  x.fillStyle='rgba(0,0,0,'+shade+')';x.fillRect(px,py,54+seeded(seed+149,panel)*22,2+seeded(seed+151,panel)*5);
  x.fillStyle='rgba(175,195,205,'+(shade*.42)+')';x.fillRect(px+2,py+5,38+seeded(seed+157,panel)*24,1);
 }
 // Rain-borne dirt accumulates beneath sills and along vertical concrete joints.
 for(let seam=0;seam<8;seam++){
  const sx=seam*64+seeded(seed+163,seam)*10;
  for(let streak=0;streak<18;streak++){
   const sy=seeded(seed+167,seam,streak)*1024,len=18+seeded(seed+173,seam,streak)*150;
   x.fillStyle='rgba(0,4,9,'+(.025+seeded(seed+179,seam,streak)*.065)+')';
   x.fillRect(sx+seeded(seed+181,seam,streak)*5,sy,1+seeded(seed+191,seam,streak)*2,len);
  }
 }
 const glow=document.createElement('canvas');glow.width=640;glow.height=1280;const g=glow.getContext('2d');g.scale(1.25,1.25);g.fillStyle='#000';g.fillRect(0,0,512,1024);
 // Concrete facade panels, weathering and rain streaks give each generated tower a less synthetic surface.
 for(let row=0;row<16;row++){
  const y=row*64;x.fillStyle=row%2?'rgba(110,132,145,.055)':'rgba(0,0,0,.12)';x.fillRect(0,y,512,64);
  x.fillStyle='rgba(170,190,200,.13)';x.fillRect(0,y+61,512,3);
 }
 for(let i=0;i<210;i++){const xx=seeded(seed+31,i)*512,yy=seeded(seed+37,i)*1024,len=8+seeded(seed+41,i)*105;x.fillStyle='rgba(2,7,12,'+(.08+seeded(seed+43,i)*.2)+')';x.fillRect(xx,yy,1+seeded(seed+47,i)*3,len);}
 const colors=['#f7bd6b','#5fdbea','#b3d4e4','#e88c65','#86a9c3','#d7a2c9'];
 for(let row=0;row<15;row++)for(let col=0;col<8;col++){
  const wx=12+col*62,wy=12+row*67,lit=seeded(seed,row,col)>.38,tone=colors[Math.floor(seeded(seed+7,row,col)*colors.length)];
  // Deep window recess and anodised metal frame.
  x.fillStyle='#050a10';x.fillRect(wx-5,wy-5,52,49);x.fillStyle='#56636d';x.fillRect(wx-2,wy-2,46,43);
  x.fillStyle=lit?tone:'#14232e';x.globalAlpha=lit?.52+seeded(seed+4,row,col)*.43:.95;x.fillRect(wx+1,wy+1,40,37);x.globalAlpha=1;
  // Window mullions, sill, reflected sky and occasional blinds/curtains.
  x.fillStyle='rgba(5,12,19,.85)';x.fillRect(wx+19,wy,3,39);x.fillRect(wx,wy+18,42,2);
  x.fillStyle='rgba(255,255,255,.18)';x.fillRect(wx+3,wy+3,3,31);x.fillStyle='rgba(0,0,0,.25)';x.fillRect(wx+5,wy+34,35,3);
  if(seeded(seed+11,row,col)>.73){x.fillStyle='rgba(5,10,16,.62)';for(let k=0;k<5;k++)x.fillRect(wx+1,wy+5+k*6,40,2);}
  if(seeded(seed+13,row,col)>.88){x.fillStyle='#202c35';x.fillRect(wx+5,wy+39,34,7);x.fillStyle='#667781';x.fillRect(wx+5,wy+39,34,2);}
  if(lit){g.fillStyle=tone;g.globalAlpha=.22+seeded(seed+17,row,col)*.2;g.fillRect(wx+1,wy+1,40,37);g.globalAlpha=1;}
 }
 // Mechanical ventilation grilles, utility panels and occasional illuminated office floors.
 for(let row=0;row<15;row++)for(let col=0;col<4;col++)if(seeded(seed+23,row,col)>.62){
  const xx=24+col*124,yy=48+row*67;x.fillStyle='#0a1118';x.fillRect(xx,yy,30,9);x.fillStyle='#53636d';for(let k=0;k<5;k++)x.fillRect(xx+2+k*6,yy+2,2,5);
 }
 // Vertical architectural joints and subtle corner shadowing.
 x.fillStyle='rgba(0,0,0,.22)';x.fillRect(0,0,8,1024);x.fillRect(504,0,8,1024);
 x.fillStyle='rgba(150,180,195,.13)';for(let y=0;y<1024;y+=128)x.fillRect(0,y,512,2);
 return {color:texFromCanvas(c),emissive:texFromCanvas(glow)};
}
const facadeCache=Array.from({length:20},(_,i)=>makeFacade(i+1)),facadeDetailCache=Array.from({length:20},(_,i)=>makeSurfaceDetail(512,1024,700+i)),facadeNormalCache=facadeDetailCache.map(t=>normalFromHeightMap(t,1.65)),shopWords=['SPEED SHOP','NIGHT SHIFT','MIDNIGHT','TURBO LAB','DRIFT CLUB','GARAGE 09','NO LIMIT','CITY LIGHT'];
const neonCache=new Map();
function makeNeon(text,color,w=8){
 const key=text+'|'+color;let map=neonCache.get(key);
 if(!map){const c=document.createElement('canvas');c.width=512;c.height=128;const x=c.getContext('2d');x.fillStyle='rgba(5,9,14,.96)';x.fillRect(0,0,512,128);x.strokeStyle=color;x.lineWidth=5;x.strokeRect(4,4,504,120);x.shadowBlur=24;x.shadowColor=color;x.fillStyle=color;x.textAlign='center';x.textBaseline='middle';x.font='900 56px Arial';x.fillText(text,256,67);map=texFromCanvas(c);neonCache.set(key,map);}
 return new THREE.Mesh(new THREE.PlaneGeometry(w,w*.25),new THREE.MeshBasicMaterial({map,transparent:true,side:THREE.DoubleSide}));
}
function makeBuilding(seed,x,z,width,depth,height,colorIndex){
 const group=new THREE.Group(),face=facadeCache[seed%facadeCache.length],tint=[0x8896a3,0x9dabb2,0x7a8996,0xa0a0a3,0x728795][colorIndex%5];
 const wallBump=facadeDetailCache[seed%facadeDetailCache.length],wallNormal=facadeNormalCache[seed%facadeNormalCache.length];
 const wall=new THREE.MeshStandardMaterial({map:face.color,emissiveMap:face.emissive,normalMap:wallNormal,normalScale:new THREE.Vector2(.34,.34),bumpMap:wallBump,bumpScale:.022,roughnessMap:wallBump,emissive:0xb6e0ee,emissiveIntensity:.42,color:tint,metalness:.12,roughness:.82,envMapIntensity:.72});
 const body=new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),wall);body.position.y=height/2;body.castShadow=true;body.receiveShadow=true;group.add(body);
 addBox(group,std(0x111922,.55,.5),0,height+.18,0,width+.6,.36,depth+.6,true);
 const edge=new THREE.Mesh(new THREE.BoxGeometry(width+.5,.16,depth+.5),std(0x202c38,.72,.28,0x173b4a,.35));edge.position.set(0,height+.36,0);group.add(edge);
 // Layered street-level storefronts, metal mullions and recessed entrances break up the flat tower silhouette.
 const shopGlass=new THREE.MeshPhysicalMaterial({color:0x102632,metalness:.68,roughness:.16,clearcoat:1,emissive:0x0b2630,emissiveIntensity:.42});
 addBox(group,std(0x080d13,.65,.38),0,2.25,depth/2+.12,width*.82,4.35,.22,true);
 addBox(group,shopGlass,0,2.35,depth/2+.25,width*.76,3.55,.08);
 // Projecting rain canopy, ribbed underside and illuminated fascia over the shop entrance.
 addBox(group,std(0x182a34,.72,.28),0,4.35,depth/2+.82,width*.86,.18,1.25,true);
 addBox(group,std(seed%2?0x173c49:0x4a263b,.45,.36,seed%2?0x0b8795:0x8d2856,.55),0,4.47,depth/2+.82,width*.84,.16,.08);
 for(let rib=-2;rib<=2;rib++)addBox(group,std(0x71838a,.7,.32),rib*width*.14,4.245,depth/2+.82,.045,.08,1.12);
 for(let k=-2;k<=2;k++)addBox(group,std(0x637681,.72,.28),k*width*.145,2.35,depth/2+.32,.1,3.8,.12);
 addBox(group,std(0x283943,.8,.28),0,4.55,depth/2+.2,width*.84,.18,.3);
 // Repeating architectural floor bands, projecting ledges and vertical metal fins.
 const floors=Math.min(7,Math.floor(height/5.5));
 for(let f=1;f<=floors;f++){
  const y=f*height/(floors+1);addBox(group,std(0x56636b,.72,.36),0,y,depth/2+.12,width+.22,.13,.22);
  if(f%2===0)addBox(group,std(0x111a22,.8,.28),0,y+.34,depth/2+.23,width*.62,.12,.65);
  // Selective recessed balconies add real depth and break the repeated flat-tower rhythm.
  if(f>1&&seeded(seed,f,73)>.58){const bx=(seeded(seed,f,74)>.5?1:-1)*width*.2,bw=Math.min(3.6,width*.22),bz=depth/2+.62;
   addBox(group,std(0x26343d,.78,.3),bx,y+.12,bz,bw,.16,1.12,true);
   addBox(group,metal,bx,y+.68,bz+.53,bw,.075,.075);
   for(const edge of [-1,1]){addBox(group,metal,bx+edge*(bw/2-.04),y+.42,bz+.53,.075,.55,.075);addBox(group,metal,bx+edge*(bw/2-.04),y+.42,bz-.46,.075,.55,.075);}
   addBox(group,metal,bx,y+.42,bz-.46,bw,.55,.075);
  }
 }
 for(const side of [-1,1]){addBox(group,std(0x35434d,.8,.3),side*(width/2-.28),height*.52,depth/2+.13,.34,height*.94,.32,true);addBox(group,std(0x35434d,.8,.3),side*(width/2-.28),height*.52,-depth/2-.13,.34,height*.94,.32,true);}
 // Rooftop plant, vents and antenna silhouettes catch the skyline light.
 addBox(group,std(0x111922,.65,.4),width*.2,height+.8,-depth*.12,width*.28,1.1,depth*.3,true);
 addBox(group,std(0x64737b,.7,.3),width*.2,height+1.42,-depth*.12,width*.3,.16,depth*.32,true);
 // Rooftop HVAC plant: service housings, louvred intake faces, duct runs and fan caps.
 for(let unit=0;unit<2;unit++){const ux=-width*.27+unit*width*.19,uz=depth*.2;
  addBox(group,std(0x293943,.72,.34),ux,height+.62,uz,Math.min(3.8,width*.18),1.15,2.2,true);
  addBox(group,std(0x65747c,.76,.3),ux,height+1.22,uz,Math.min(3.9,width*.18),.12,2.28);
  for(let slat=0;slat<5;slat++)addBox(group,std(0x111a20,.7,.4),ux,height+.48+slat*.13,uz+1.12,Math.min(2.9,width*.14),.035,.035);
  const fan=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.09,12),std(0x18242b,.6,.38));fan.position.set(ux,height+1.32,uz);group.add(fan);
  for(let blade=0;blade<4;blade++){const a=blade*Math.PI/2,fin=addBox(group,metal,ux+Math.cos(a)*.2,height+1.39,uz+Math.sin(a)*.2,.48,.035,.12);fin.rotation.y=-a;}
 }
 addBox(group,std(0x34434d,.75,.34),0,height+.28,depth*.36,width*.62,.12,.12);
 addBox(group,std(0x34434d,.75,.34),0,height+.28,-depth*.36,width*.62,.12,.12);
 const antenna=addBox(group,metal,-width*.22,height+2.2,-depth*.2,.12,2.8,.12,true);
 const sign=makeNeon(shopWords[seed%shopWords.length],seed%2?'#38dfe9':'#ff4b91',Math.min(width-1,9));sign.position.set(0,height*.58,depth/2+.035);group.add(sign);
 // Secondary vertical lightbox and rooftop identity panel create a layered skyline silhouette.
 const blade=makeNeon(seed%3===0?'HOTEL':seed%3===1?'GARAGE':'NIGHT','#ffad55',Math.min(5,width*.32));blade.rotation.z=Math.PI/2;blade.position.set(width*.43,height*.72,depth/2+.08);group.add(blade);
 const roofSign=makeNeon(seed%2?'DISTRICT 09':'NEON CITY',seed%2?'#42dce8':'#ff5b9c',Math.min(width*.72,11));roofSign.position.set(0,height+.58,-depth*.12);roofSign.rotation.x=-.12;group.add(roofSign);
 // Small illuminated corner marker gives each generated block a recognisable night-city identity.
 addBox(group,std(0x17232d,.6,.35,seed%2?0x1b8caa:0x9d275c,.9),0,height*.76,-depth/2-.18,Math.min(width*.45,5),.18,.25,true);
 group.position.set(x,0,z);group.userData.collision={width,depth};return group;
}
function streetLamp(){
 const g=new THREE.Group();
 // Cast-metal footing, access plate and segmented pole collars.
 const base=new THREE.Mesh(new THREE.CylinderGeometry(.34,.48,.32,12),std(0x26343c,.82,.32));base.position.y=.16;base.castShadow=true;g.add(base);
 const foot=new THREE.Mesh(new THREE.CylinderGeometry(.25,.29,.18,12),metal);foot.position.y=.39;g.add(foot);
 addBox(g,std(0x101820,.55,.48),0,.72,.19,.12,.3,.035);
 const pole=new THREE.Mesh(new THREE.CylinderGeometry(.105,.19,7.25,12,3),std(0x34434d,.78,.3));pole.position.y=4.05;pole.castShadow=true;pole.receiveShadow=true;g.add(pole);
 for(const y of [.55,1.05,6.9,7.2]){const ring=new THREE.Mesh(new THREE.TorusGeometry(y<2?.18:.12,.035,6,12),metal);ring.rotation.x=Math.PI/2;ring.position.y=y;g.add(ring);}
 addBox(g,metal,.88,7.57,0,1.95,.13,.14,true);
 // Slim service cable and a recessed LED luminaire with diffuser and heat sink ribs.
 addBox(g,std(0x202c35,.7,.4),1.57,7.43,0,.55,.28,.76,true);
 addBox(g,std(0x71838a,.68,.28),1.72,7.38,0,.78,.055,.64);
 const bulb=new THREE.Mesh(new THREE.BoxGeometry(.78,.045,.58),new THREE.MeshBasicMaterial({color:0xe3fbff}));bulb.position.set(1.72,7.34,0);g.add(bulb);
 for(let i=0;i<5;i++)addBox(g,std(0x66747b,.8,.32),1.35+i*.13,7.57,-.34,.035,.035,.1);
 const halo=new THREE.Mesh(new THREE.SphereGeometry(.42,12,8),new THREE.MeshBasicMaterial({color:0xffd69a,transparent:true,opacity:.12,depthWrite:false}));halo.position.copy(bulb.position);g.add(halo);
 g.userData.breakable=true;g.userData.broken=false;g.userData.propType='streetlamp';return g;
}
const streetPropMats={
 cabinet:std(0x26343d,.62,.38),dark:std(0x101820,.35,.62),steel:std(0x687780,.78,.3),
 glass:new THREE.MeshPhysicalMaterial({color:0x17313d,metalness:.45,roughness:.16,clearcoat:1,emissive:0x0b3540,emissiveIntensity:.55}),
 amber:new THREE.MeshBasicMaterial({color:0xffb84a}),cyan:new THREE.MeshBasicMaterial({color:0x43e7ef}),
 wood:std(0x493b30,.05,.88),leaf:std(0x173d3b,.05,.92),leaf2:std(0x28584d,.04,.9)
};
const propCylinder=new THREE.CylinderGeometry(.12,.16,.18,10);
function makeStreetProp(seed){
 const g=new THREE.Group(),variant=seed%8;
 if(variant===0){
  // Illuminated vending machine with a glass product bay and control panel.
  addBox(g,streetPropMats.cabinet,0,1.15,0,1.15,2.3,.72,true);
  addBox(g,streetPropMats.glass,-.12,1.35,.37,.72,1.25,.035);
  addBox(g,streetPropMats.dark,.42,1.25,.39,.22,.95,.035);
  addBox(g,streetPropMats.cyan,.42,1.68,.415,.11,.08,.025);
  addBox(g,streetPropMats.amber,.42,1.48,.415,.07,.07,.025);
  addBox(g,streetPropMats.steel,0,2.34,0,1.22,.08,.78);
  g.userData.propType='vending';
 }else if(variant===1){
  // Heavy steel waste container with lid, reinforced corners and small wheels.
  addBox(g,streetPropMats.cabinet,0,.72,0,1.65,1.35,1.12,true);
  addBox(g,streetPropMats.steel,0,1.43,-.04,1.78,.16,1.2,true);
  addBox(g,streetPropMats.dark,0,.18,.58,1.25,.24,.08);
  for(const x of [-.58,.58]){const wheel=new THREE.Mesh(propCylinder,streetPropMats.dark);wheel.rotation.z=Math.PI/2;wheel.position.set(x,.18,-.35);g.add(wheel);}
  g.userData.propType='dumpster';
 }else if(variant===2){
  // Concrete planter and a compact rain-darkened street tree.
  addBox(g,streetPropMats.steel,0,.38,0,1.9,.76,1.55,true);
  addBox(g,streetPropMats.dark,0,.79,0,1.72,.08,1.38);
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.13,.2,2.2,7),streetPropMats.wood);trunk.position.y=1.9;trunk.castShadow=true;g.add(trunk);
  for(const [x,y,z,scale] of [[0,3.05,0,1.1],[-.48,2.85,.08,.78],[.48,2.82,-.06,.82],[0,3.55,.08,.72]]){
   const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(scale,1),seed%2?streetPropMats.leaf:streetPropMats.leaf2);crown.position.set(x,y,z);crown.castShadow=true;g.add(crown);
  }
  g.userData.propType='planter';
 }else if(variant===3){
  // Street-side electrical cabinet with ventilation slots and warning lamp.
  addBox(g,streetPropMats.cabinet,0,.9,0,1.2,1.8,.72,true);
  addBox(g,streetPropMats.steel,0,1.84,0,1.28,.12,.8);
  for(let i=0;i<6;i++)addBox(g,streetPropMats.dark,-.25,.72+i*.13,.37,.55,.035,.025);
  const lamp=new THREE.Mesh(new THREE.SphereGeometry(.09,8,6),streetPropMats.amber);lamp.position.set(.42,1.57,.39);g.add(lamp);
  g.userData.propType='utility';
 }else if(variant===4){
  // Weathered public bench with timber slats, steel legs and a supported backrest.
  for(let i=0;i<5;i++)addBox(g,streetPropMats.wood,0,.72+i*.012,-.12+i*.13,2.8,.12,.105,true);
  for(const x of [-1.12,1.12]){
   addBox(g,streetPropMats.steel,x,.42,-.1,.12,.78,.14,true);
   addBox(g,streetPropMats.steel,x,1.08,-.66,.12,1.25,.14,true);
  }
  for(let i=0;i<4;i++)addBox(g,streetPropMats.wood,0,1.12+i*.22,-.66,2.8,.14,.12,true);
  g.userData.propType='bench';
 }else if(variant===5){
  // Compact glass bus shelter with metal framing, roof canopy, route panel and seat.
  for(const x of [-2.35,0,2.35])addBox(g,streetPropMats.steel,x,1.3,0,.09,2.6,.1,true);
  for(const x of [-1.18,1.18])addBox(g,streetPropMats.glass,x,1.28,0,.035,2.35,1.55);
  addBox(g,streetPropMats.steel,0,2.62,0,4.9,.14,1.8,true);
  addBox(g,streetPropMats.dark,0,2.72,0,4.7,.08,1.7);
  addBox(g,streetPropMats.wood,0,.78,-.48,3.3,.13,.42,true);
  for(const x of [-1.35,1.35])addBox(g,streetPropMats.steel,x,.42,-.48,.1,.72,.1,true);
  addBox(g,streetPropMats.cyan,1.95,2.12,.08,.48,.62,.06);
  g.userData.propType='bus-stop';
 }else if(variant===6){
  // Three inverted-U bicycle stands anchored to a low steel rail.
  addBox(g,streetPropMats.steel,0,.08,0,4.2,.12,.34,true);
  for(const x of [-1.25,0,1.25]){
   for(const dx of [-.36,.36]){const post=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.72,10),streetPropMats.steel);post.position.set(x+dx,.43,0);g.add(post);}
   const rail=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.72,10),streetPropMats.steel);rail.rotation.z=Math.PI/2;rail.position.set(x,.79,0);g.add(rail);
  }
  g.userData.propType='bike-rack';
 }else{
  // Compact cast-iron fire hydrant with side outlets, bonnet and reflective band.
  const body=new THREE.Mesh(new THREE.CylinderGeometry(.22,.3,.82,12),streetPropMats.amber);body.position.y=.56;body.castShadow=true;g.add(body);
  const bonnet=new THREE.Mesh(new THREE.CylinderGeometry(.17,.24,.2,12),streetPropMats.steel);bonnet.position.y=1.08;g.add(bonnet);
  const cap=new THREE.Mesh(new THREE.SphereGeometry(.17,12,8),streetPropMats.amber);cap.position.y=1.22;g.add(cap);
  for(const side of [-1,1]){const outlet=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,.32,10),streetPropMats.steel);outlet.rotation.z=Math.PI/2;outlet.position.set(side*.28,.62,0);g.add(outlet);addBox(g,streetPropMats.dark,side*.45,.62,0,.1,.18,.18);}
  addBox(g,streetPropMats.steel,0,.22,0,.72,.12,.72,true);
  g.userData.propType='hydrant';
 }
 g.userData.breakable=true;g.userData.broken=false;return g;
}
function buildBlock(ix,iz){
 const root=new THREE.Group(),seed=Math.abs(ix*104729+iz*130363),rand=n=>seeded(seed,n);
 const pad=new THREE.Mesh(sidewalkGeo,sidewalkMat);pad.rotation.x=-Math.PI/2;pad.position.y=-.13;root.add(pad);
 const count=1+(rand(1)>.7?1:0);
 for(let i=0;i<count;i++){const w=22+rand(2+i)*23,d=22+rand(5+i)*26,h=18+rand(8+i)*64,xx=(rand(12+i)-.5)*55,zz=(rand(16+i)-.5)*55;root.add(makeBuilding(seed+i*3,xx,zz,w,d,h,i+seed));}
 const la=streetLamp();la.position.set(-43,0,-43);root.add(la);
 // One deterministic street-life landmark per block keeps the sidewalks from feeling empty.
 const streetProp=makeStreetProp(seed%8);streetProp.position.set(0,0,43);streetProp.rotation.y=(seeded(seed,91)-.5)*.28;root.add(streetProp);
 // A freestanding shopfront glass panel can shatter into short-lived fragments.
 const shopfront=new THREE.Group();addBox(shopfront,std(0x102632,.55,.12,0x12313a,.25),0,1.8,0,4.2,3.6,.12,true);for(const x of [-2.1,0,2.1])addBox(shopfront,metal,x,1.8,.09,.09,3.8,.2,true);shopfront.position.set(44,0,0);shopfront.userData.breakable=true;shopfront.userData.broken=false;shopfront.userData.propType='glass';root.add(shopfront);
 // Breakable roadside props: traffic sign, signal head and protective bollards.
 const sign=new THREE.Group();addBox(sign,std(0x697985,.72,.28),0,1.45,0,.13,2.9,.13,true);addBox(sign,std(0x263e50,.65,.3,0x0b2430,.2),0,3.05,0,1.05,.82,.16,true);addBox(sign,std(0xdce5e8,.3,.55,0x163f54,.25),0,3.05,.1,.78,.56,.035,true);sign.position.set(43,0,-43);sign.userData.breakable=true;sign.userData.broken=false;sign.userData.propType='sign';root.add(sign);
 const signal=new THREE.Group();addBox(signal,metal,0,2.3,0,.16,4.6,.16,true);addBox(signal,std(0x12191e,.45,.28),0,4.15,0,.48,1.35,.42,true);signal.userData.bulbs=[];signal.userData.phase=seeded(seed,67)*12;signal.userData.activeIndex=-1;for(let n=0;n<3;n++){const bulb=new THREE.Mesh(new THREE.SphereGeometry(.13,12,10),new THREE.MeshBasicMaterial({color:0x101820}));bulb.position.set(0,4.55-n*.4,.22);bulb.userData.signalColor=[0xff3737,0xffc33b,0x3cff87][n];signal.userData.bulbs.push(bulb);signal.add(bulb);}signal.position.set(-43,0,43);signal.userData.breakable=true;signal.userData.broken=false;signal.userData.propType='signal';root.add(signal);trafficSignals.push(signal);
 for(const side of [-1,1])for(let n=0;n<3;n++){const bollard=addBox(root,std(0x26333c,.72,.3,0xffb52e,.45),side*37,.65,20+n*2,.28,1.3,.28,true);bollard.userData.breakable=true;bollard.userData.broken=false;bollard.userData.propType='bollard';}
 root.position.set((ix+.5)*BLOCK,0,(iz+.5)*BLOCK);root.userData.key=ix+','+iz;return root;
}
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
for(let i=0;i<CITY_RADIUS*2+3;i++){
 const h=new THREE.Mesh(new THREE.PlaneGeometry(roadLength,ROAD),roadMaterialH);h.rotation.x=-Math.PI/2;h.receiveShadow=true;scene.add(h);roadRows.push(h);
 const v=new THREE.Mesh(new THREE.PlaneGeometry(ROAD,roadLength),roadMaterialV);v.rotation.x=-Math.PI/2;v.receiveShadow=true;scene.add(v);roadColumns.push(v);
 const hm=new THREE.Mesh(new THREE.PlaneGeometry(roadLength,ROAD),roadMarkMaterialH);hm.rotation.x=-Math.PI/2;hm.position.y=-.056;scene.add(hm);roadMarkRows.push(hm);
 const vm=new THREE.Mesh(new THREE.PlaneGeometry(ROAD,roadLength),roadMarkMaterialV);vm.rotation.x=-Math.PI/2;vm.position.y=-.051;scene.add(vm);roadMarkColumns.push(vm);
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
 const mesh=part.mesh;mesh.updateWorldMatrix(true,false);
 if(Array.isArray(mesh.material))mesh.material=mesh.material.map(m=>m.clone());else if(mesh.material)mesh.material=mesh.material.clone();
 const inherited=vehicle===player?playerVelocity.clone():vehicle.userData.velocity.clone();
 scene.attach(mesh);
 const velocity=inherited.addScaledVector(impactDirection,2.2+severity*4.4);velocity.y+=2.4+severity*2.5;
 detachedVehicleParts.push({mesh,velocity,angular:V3((Math.random()-.5)*7,(Math.random()-.5)*8,(Math.random()-.5)*7),life:16+Math.random()*5});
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
function applyCarDamage(amount=1,impactWorld=null){player.userData.damage=Math.min(3,player.userData.damage+amount);player.updateMatrixWorld(true);const impactLocal=impactWorld?player.worldToLocal(impactWorld.clone()):new THREE.Vector3(0,.72,-2.08);player.userData.damageImpacts.push({point:impactLocal,severity:amount});if(player.userData.damageImpacts.length>6)player.userData.damageImpacts.shift();deformPlayerBody();damageRig.visible=player.userData.damage>0;dent.scale.x=1+player.userData.damage*.35;crackedPane.visible=player.userData.damage>=2;damageRig.children.slice(2).forEach(o=>o.visible=player.userData.damage>=2);state.shake=.35+player.userData.damage*.12;showToast(player.userData.damage>=3?'КРИТИЧЕСКИЕ ПОВРЕЖДЕНИЯ':'КУЗОВ ПОВРЕЖДЁН');if(player.userData.damage>=2)spawnDebris(player.position.clone().add(forward(state.yaw).multiplyScalar(-1.7)),0x91aab3);}
const carLoads=Promise.all([loadModel('sport','./assets/player-car.glb'),loadModel('police','./assets/police-car.glb'),loadModel('sedan','./assets/silver-sedan.glb'),loadModel('suv','./assets/black-suv.glb')]).then(()=>{
 attachModel(player,'sport',4.9);traffic.forEach((c,i)=>attachModel(c,i%3===0?'suv':'sedan',4.8));rivals.forEach(c=>attachModel(c,'sport',4.9));police.forEach(c=>attachModel(c,'police',4.9));$('loading').classList.add('done');
});
setTimeout(()=>$('loading').classList.add('done'),8500);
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
 car.position.set(x,0,z);car.rotation.y=yaw;car.userData.yaw=yaw;car.userData.speed=car.userData.kind==='rival'?105+Math.random()*45:42+Math.random()*48;car.userData.cruiseSpeed=car.userData.speed;car.userData.dir=forward(yaw);car.userData.turnCooldown=0;
}
function setPoliceSpawn(c,index){const f=forward(state.yaw),r=right(state.yaw);c.position.copy(player.position).addScaledVector(f,-48-index*13).addScaledVector(r,(index===0?-1:1)*5);c.position.y=0;c.userData.yaw=state.yaw;c.rotation.y=state.yaw;c.userData.speed=70;c.userData.hitCooldown=0;}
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
musicTrack.preload='auto';musicTrack.loop=true;musicTrack.volume=.38;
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
 for(let i=detachedVehicleParts.length-1;i>=0;i--){
  const part=detachedVehicleParts[i];part.life-=dt;part.velocity.y-=13.5*dt;part.mesh.position.addScaledVector(part.velocity,dt);
  part.mesh.rotation.x+=part.angular.x*dt;part.mesh.rotation.y+=part.angular.y*dt;part.mesh.rotation.z+=part.angular.z*dt;
  if(part.mesh.position.y<.12){part.mesh.position.y=.12;part.velocity.y=Math.abs(part.velocity.y)*.2;part.velocity.x*=.72;part.velocity.z*=.72;part.angular.multiplyScalar(.7);}
  if(part.life<=0){scene.remove(part.mesh);part.mesh.geometry?.dispose();if(Array.isArray(part.mesh.material))part.mesh.material.forEach(m=>m.dispose());else part.mesh.material?.dispose();detachedVehicleParts.splice(i,1);}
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
 timer.elapsed=0;setBrakeLights(player,false);for(const mark of skidMarks)scene.remove(mark);skidMarks.length=0;player.position.set(0,0,0);player.rotation.set(0,0,0);player.userData.damage=0;player.userData.damageImpacts.length=0;deformPlayerBody();damageRig.visible=false;dent.scale.set(1,1,1);crackedPane.visible=false;damageRig.children.slice(2).forEach(o=>o.visible=false);for(const vehicle of allTrafficVehicles){vehicle.userData.damage=0;vehicle.userData.damageImpacts=[];deformVehicleBody(vehicle);}for(let i=detachedVehicleParts.length-1;i>=0;i--){const part=detachedVehicleParts[i];scene.remove(part.mesh);part.mesh.geometry?.dispose();if(Array.isArray(part.mesh.material))part.mesh.material.forEach(m=>m.dispose());else part.mesh.material?.dispose();detachedVehicleParts.splice(i,1);}state.damageSmokeTimer=0;traffic.forEach(c=>randomRoadSpawn(c,90,340));rivals.forEach(c=>randomRoadSpawn(c,110,180));police.forEach(setPoliceSpawn);syncCity(true);syncRoadGrid(true);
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
console.info('NEON DISTRICT 0.30.0: tire-force handling, OBB car collisions, per-vehicle panel deformation and detachable body parts.');
