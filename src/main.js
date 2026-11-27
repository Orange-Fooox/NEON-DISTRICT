import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/UnrealBloomPass.js';

const $=id=>document.getElementById(id), canvas=$('scene'), scene=new THREE.Scene();
scene.background=new THREE.Color(0x050912); scene.fog=new THREE.FogExp2(0x07111a,.00225);
const camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,900); camera.position.set(0,5.8,12);
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setSize(innerWidth,innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.2; renderer.outputColorSpace=THREE.SRGBColorSpace;
const composer=new EffectComposer(renderer); composer.addPass(new RenderPass(scene,camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.82,.7,.14));
const clock=new THREE.Clock(), keys=Object.create(null), lanes=[-7.3,-2.45,2.45,7.3], FINISH=3200;
let mode='menu',speed=0,topSpeed=0,playerX=2.45,steerVelocity=0,nitro=100,distance=0,timeLeft=90,countdown=3,driftAngle=0,shake=0,toastTimer=0;
const traffic=[],roadDashes=[],buildings=[],lamps=[],smokeParticles=[];
let soundEnabled=true,audioContext=null,engineOsc=null,engineGain=null,engineFilter=null,fallbackCar=null,importedCar=null;
const carRoot=new THREE.Group(); scene.add(carRoot);
const mat=(c,m=0,r=.65,e=0,ei=0)=>new THREE.MeshStandardMaterial({color:c,metalness:m,roughness:r,emissive:e,emissiveIntensity:ei});
const boxGeo=new THREE.BoxGeometry(1,1,1), wheelGeo=new THREE.CylinderGeometry(.43,.43,.32,24), rimGeo=new THREE.CylinderGeometry(.235,.235,.34,20);
const wheelMat=mat(0x080a0d,.05,.78),glassMat=new THREE.MeshPhysicalMaterial({color:0x06131c,metalness:.42,roughness:.13,transparent:true,opacity:.94});
const add=(p,g,m,x,y,z,sx=1,sy=1,sz=1)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);p.add(o);return o;};
function wheel(parent,x,z){const w=new THREE.Group();w.position.set(x,.47,z);w.rotation.z=Math.PI/2;w.add(new THREE.Mesh(wheelGeo,wheelMat));w.add(new THREE.Mesh(rimGeo,mat(0x77838b,.86,.23)));w.add(new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.35,12),mat(0x3bdfe9,.35,.3,0x23b8d0,1.8)));parent.add(w);return w;}
function createCar(color=0x11798d,player=false){
 const root=new THREE.Group(),body=mat(color,.72,.24,player?0x03232c:0,player?.15:0),shape=new THREE.Shape();
 shape.moveTo(-.98,.06);shape.lineTo(.98,.06);shape.lineTo(1,.48);shape.lineTo(.78,.72);shape.lineTo(.48,.88);shape.lineTo(-.5,.88);shape.lineTo(-.82,.7);shape.lineTo(-1,.44);shape.closePath();
 const geo=new THREE.ExtrudeGeometry(shape,{depth:4.1,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.045,bevelThickness:.06});geo.translate(0,0,-2.05);
 add(root,geo,body,0,.28,0); add(root,boxGeo,body,0,1.02,-1.26,1.72,.28,1.25); add(root,boxGeo,body,0,1,1.37,1.72,.24,1.05);
 add(root,boxGeo,glassMat,0,1.22,-.17,1.42,.43,1.72); add(root,boxGeo,mat(0x0c1721,.68,.19),0,1.47,-.12,1.28,.09,1.08);
 add(root,boxGeo,mat(0x05090d,.4,.45),0,.94,2,1.95,.12,.14); add(root,boxGeo,mat(0x080d12,.75,.25),0,1.15,1.88,1.78,.07,.12);
 const windshield=add(root,boxGeo,glassMat,0,1.22,-1.04,1.42,.32,.075);windshield.rotation.x=-.14;
 const rear=add(root,boxGeo,glassMat,0,1.23,.76,1.42,.3,.08);rear.rotation.x=.18;
 const bumper=mat(0x071018,.62,.28);add(root,boxGeo,bumper,0,.43,-2.1,1.92,.2,.16);add(root,boxGeo,bumper,0,.43,2.08,1.92,.2,.16);
 const head=mat(0xe7fbff,.15,.18,0x9feeff,4.3),tail=mat(0xff202c,0,.2,0xff1024,3.2),wheels=[];
 for(const side of [-1,1]){add(root,boxGeo,head,side*.64,.78,-2.13,.48,.12,.07);add(root,boxGeo,tail,side*.66,.76,2.1,.48,.11,.07);add(root,boxGeo,mat(0x101b24,.4,.24),side, .57,-1,.09,.27,.56);}
 for(const x of [-1,1])for(const z of [-1.34,1.34])wheels.push(wheel(root,x,z));
 const glow=add(root,new THREE.PlaneGeometry(2.1,3.45),new THREE.MeshBasicMaterial({color:player?0x13d9ed:0x000000,transparent:true,opacity:.32,side:THREE.DoubleSide}),0,.22,0);glow.rotation.x=-Math.PI/2;
 root.userData.wheels=wheels;return root;
}
fallbackCar=createCar(0x0c7187,true);carRoot.add(fallbackCar);carRoot.position.set(playerX,0,0);
carRoot.add(new THREE.PointLight(0x05d4ee,12,9,2));
for(const side of [-1,1]){const l=new THREE.SpotLight(0xc7f7ff,210,95,Math.PI/8,.48,1.4);l.position.set(side*.62,.84,-1.8);l.target.position.set(side*.7,.05,-36);carRoot.add(l,l.target);}
function facade(seed){const c=document.createElement('canvas');c.width=256;c.height=512;const x=c.getContext('2d');x.fillStyle=seed%2?'#101a24':'#0a141d';x.fillRect(0,0,256,512);x.fillStyle='rgba(100,145,165,.12)';for(let y=0;y<512;y+=63)x.fillRect(0,y,256,3);const colors=['#56d8e8','#f3b65b','#bf6fe8','#9ac8ce'];for(let r=0;r<15;r++)for(let q=0;q<7;q++){x.globalAlpha=((r*17+q*13+seed*7)%11)>3?.5+((r+q)%4)*.1:.65;x.fillStyle=((r*17+q*13+seed*7)%11)>3?colors[(r+q+seed)%4]:'#17232d';x.fillRect(10+q*35,12+r*33,19,21);}x.globalAlpha=1;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;}
const facades=Array.from({length:8},(_,i)=>facade(i+1));
function sign(text,color,width=3.2){const c=document.createElement('canvas');c.width=512;c.height=160;const x=c.getContext('2d');x.fillStyle='rgba(4,8,14,.88)';x.fillRect(0,0,512,160);x.strokeStyle=color;x.lineWidth=5;x.strokeRect(5,5,502,150);x.shadowColor=color;x.shadowBlur=24;x.fillStyle=color;x.font='bold 76px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(text,256,83);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return new THREE.Mesh(new THREE.PlaneGeometry(width,width*.31),new THREE.MeshBasicMaterial({map:t,transparent:true,side:THREE.DoubleSide}));}
const words=['TURBO','MIDNIGHT','GARAGE','DRIFT','NO LIMIT','NITRO','TOKYO'],neons=[0x38e5f0,0xff3b91,0xffb63d,0x9f72ff];
function building(side,z,seed){const g=new THREE.Group(),w=7+(seed*7%9),d=8+(seed*11%11),h=18+(seed*19%47),col=neons[seed%4],bm=new THREE.MeshStandardMaterial({map:facades[seed%8],color:0x77818b,roughness:.88,metalness:.12,emissive:0x15202a,emissiveIntensity:.32});add(g,new THREE.BoxGeometry(w,h,d),bm,0,h/2,0);add(g,boxGeo,mat(0x0b131b,.3,.8),0,h+.15,0,w+.4,.3,d+.4);const s=sign(words[seed%words.length],'#'+col.toString(16).padStart(6,'0'),Math.min(4.3,w-1));s.position.set(-side*(w/2+.04),h*(.36+(seed%3)*.13),0);s.rotation.y=side<0?Math.PI/2:-Math.PI/2;g.add(s);const glow=new THREE.PointLight(col,9,13,2);glow.position.copy(s.position);g.add(glow);g.position.set(side*(16+(seed%4)*7),0,z);g.userData.span=480+(seed%3)*30;return g;}
for(let i=0;i<25;i++)for(const side of [-1,1]){const b=building(side,-i*19-25-(i%3)*5,i+(side>0?3:0));buildings.push(b);scene.add(b);}
function lamp(side,z){const g=new THREE.Group(),pm=mat(0x26343b,.78,.4);add(g,new THREE.CylinderGeometry(.075,.11,7.6,8),pm,0,3.8,0);add(g,boxGeo,pm,-side*.85,7.45,0,1.8,.11,.12);add(g,new THREE.BoxGeometry(.6,.12,.32),new THREE.MeshBasicMaterial({color:0xd8f8ff}),-side*1.65,7.35,0);const l=new THREE.PointLight(0x76d9ef,32,25,2);l.position.set(-side*1.65,7.1,0);g.add(l);g.position.set(side*10.7,0,z);return g;}
for(let i=0;i<26;i++)for(const side of [-1,1]){const l=lamp(side,-i*19-8);lamps.push(l);scene.add(l);}
const asphalt=mat(0x10171c,.34,.27),road=add(scene,new THREE.PlaneGeometry(21,700),asphalt,0,-.1,-300);road.rotation.x=-Math.PI/2;
for(const side of [-1,1]){const s=add(scene,new THREE.PlaneGeometry(8,720),mat(0x18232b,.25,.5),side*14.5,-.13,-300);s.rotation.x=-Math.PI/2;add(scene,boxGeo,mat(0x66717a,.28,.68),side*10.2,.04,-300,.35,.22,700);}
const lineMat=new THREE.MeshBasicMaterial({color:0xb1c5c7,transparent:true,opacity:.52}),edgeMat=new THREE.MeshBasicMaterial({color:0xe6a43f,transparent:true,opacity:.82});
for(let z=-590;z<10;z+=13)for(const x of [-5,0,5])roadDashes.push(add(scene,boxGeo,lineMat,x,.012,z,.11,.018,5.4));
for(const x of [-9.35,9.35])add(scene,boxGeo,edgeMat,x,.025,-300,.09,.025,700);
const ground=add(scene,new THREE.PlaneGeometry(500,900),mat(0x060d13,.05,1),0,-.25,-300);ground.rotation.x=-Math.PI/2;
scene.add(new THREE.HemisphereLight(0x9dbbcd,0x10151c,.58));const moon=new THREE.DirectionalLight(0x8dbbda,1.25);moon.position.set(-30,70,-80);scene.add(moon);
const amb=new THREE.PointLight(0x164a6a,75,130,2);amb.position.set(0,25,-80);scene.add(amb);const pink=new THREE.PointLight(0x7b2c57,36,100,2);pink.position.set(35,13,-180);scene.add(pink);
const sky=new THREE.Mesh(new THREE.SphereGeometry(280,28,18),new THREE.MeshBasicMaterial({color:0x111b2b,side:THREE.BackSide}));sky.position.set(0,55,-140);scene.add(sky);
const rainCount=850,rainPos=new Float32Array(rainCount*3);for(let i=0;i<rainCount;i++){rainPos[i*3]=(Math.random()-.5)*90;rainPos[i*3+1]=Math.random()*42+1;rainPos[i*3+2]=-Math.random()*160+15;}
const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0x83c9dc,size:.09,transparent:true,opacity:.44,depthWrite:false}));scene.add(rain);
function addTraffic(i){const colors=[0x9d2537,0x343e54,0xc3a45a,0x1c6971,0x6d477b,0x8d979b],c=createCar(colors[i%colors.length]);c.scale.setScalar(.92);c.position.set(lanes[i%4],0,-65-i*34-Math.random()*45);c.userData.baseSpeed=24+Math.random()*24;traffic.push(c);scene.add(c);}
for(let i=0;i<8;i++)addTraffic(i);
function smoke(pos){const p=new THREE.Mesh(new THREE.SphereGeometry(.18+Math.random()*.18,7,7),new THREE.MeshBasicMaterial({color:0x9baab0,transparent:true,opacity:.34,depthWrite:false}));p.position.copy(pos);p.userData.life=.65+Math.random()*.45;p.userData.max=p.userData.life;p.userData.v=new THREE.Vector3((Math.random()-.5)*.8,.7+Math.random()*.7,1+Math.random()*1.5);scene.add(p);smokeParticles.push(p);}
function updateSmoke(dt){for(let i=smokeParticles.length-1;i>=0;i--){const p=smokeParticles[i];p.userData.life-=dt;p.position.addScaledVector(p.userData.v,dt);p.scale.addScalar(dt*.9);p.material.opacity=Math.max(0,p.userData.life/p.userData.max*.3);if(p.userData.life<=0){scene.remove(p);p.geometry.dispose();p.material.dispose();smokeParticles.splice(i,1);}}}
new GLTFLoader().load('./assets/player-car.glb',gltf=>{const model=gltf.scene,b=new THREE.Box3().setFromObject(model),size=b.getSize(new THREE.Vector3()),scale=4.5/Math.max(size.x,size.z);if(!Number.isFinite(scale))return;model.scale.setScalar(scale);const bb=new THREE.Box3().setFromObject(model),center=bb.getCenter(new THREE.Vector3());model.position.x-=center.x;model.position.z-=center.z;model.position.y-=bb.min.y;model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material){o.material.metalness=Math.max(o.material.metalness||0,.32);o.material.roughness=Math.min(o.material.roughness||.55,.42);}}});carRoot.remove(fallbackCar);importedCar=model;carRoot.add(model);$('loading').classList.add('done');},undefined,e=>{console.warn('Using procedural coupe model',e);$('loading').classList.add('done');});
setTimeout(()=>$('loading').classList.add('done'),6500);
function initAudio(){if(!soundEnabled||audioContext)return;try{audioContext=new(window.AudioContext||window.webkitAudioContext)();engineOsc=audioContext.createOscillator();engineFilter=audioContext.createBiquadFilter();engineGain=audioContext.createGain();engineOsc.type='sawtooth';engineOsc.frequency.value=48;engineFilter.type='lowpass';engineFilter.frequency.value=150;engineGain.gain.value=.0001;engineOsc.connect(engineFilter);engineFilter.connect(engineGain);engineGain.connect(audioContext.destination);engineOsc.start();}catch(e){console.warn('Audio unavailable',e);}}
function updateAudio(){if(!audioContext||!engineOsc||!soundEnabled)return;const t=audioContext.currentTime;engineOsc.frequency.setTargetAtTime(42+speed*1.18,t,.08);engineFilter.frequency.setTargetAtTime(110+speed*5.2,t,.12);engineGain.gain.setTargetAtTime(mode==='race'?.025+speed/6500:.0001,t,.15);}
function fmt(n){const m=Math.floor(n/60),s=Math.floor(n%60),d=Math.floor(n%1*10);return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+'.'+d;}
function hud(){$('speed').textContent=String(Math.round(speed)).padStart(3,'0');$('gear').textContent=speed<2?'N':String(Math.min(6,Math.max(1,Math.floor(speed/42)+1)));$('rpm').style.width=(18+speed/270*82)+'%';$('nitro-fill').style.width=nitro+'%';$('nitro-percent').textContent=Math.round(nitro)+'%';$('timer').textContent=fmt(timeLeft);$('distance').innerHTML=(distance/1000).toFixed(2)+' <small>KM</small>';$('progress-fill').style.width=Math.min(100,distance/FINISH*100)+'%';const d=new Date();$('clock').textContent=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
function toast(){$('toast').classList.add('show');toastTimer=1.4;shake=.6;}
function finish(){mode='finish';$('finish-title').innerHTML=topSpeed>210?'CLEAN<br><em>GETAWAY.</em>':'NIGHT<br><em>RUNNER.</em>';$('result-time').textContent=fmt(90-timeLeft);$('result-speed').textContent=String(Math.round(topSpeed)).padStart(3,'0')+' KM/H';$('result-distance').textContent=(distance/1000).toFixed(2)+' KM';$('finish-screen').classList.remove('hidden');$('hud').classList.remove('active');$('bottom-hud').classList.remove('active');}
function reset(){speed=0;topSpeed=0;playerX=2.45;steerVelocity=0;nitro=100;distance=0;timeLeft=90;countdown=3;driftAngle=0;carRoot.position.set(playerX,0,0);carRoot.rotation.set(0,0,0);traffic.forEach((c,i)=>c.position.set(lanes[i%4],0,-70-i*38));buildings.forEach((b,i)=>b.position.z=-i*19-25-(i%3)*5);lamps.forEach((l,i)=>l.position.z=-Math.floor(i/2)*19-8);roadDashes.forEach((d,i)=>d.position.z=-Math.floor(i/3)*13);$('finish-screen').classList.add('hidden');$('start-screen').classList.add('hidden');$('hud').classList.add('active');$('bottom-hud').classList.add('active');$('center-message').textContent='3';mode='countdown';initAudio();}
$('start-button').addEventListener('click',reset);$('restart-button').addEventListener('click',reset);
$('sound-toggle').addEventListener('click',()=>{soundEnabled=!soundEnabled;$('sound-toggle').style.opacity=soundEnabled?'.85':'.28';if(soundEnabled)initAudio();else if(engineGain&&audioContext)engineGain.gain.setTargetAtTime(.0001,audioContext.currentTime,.08);});
function key(e){if(e.code==='ArrowUp')return'w';if(e.code==='ArrowDown')return's';if(e.code==='ArrowLeft')return'a';if(e.code==='ArrowRight')return'd';if(e.code==='ShiftLeft'||e.code==='ShiftRight')return'shift';if(e.code==='Space')return'space';return e.key.toLowerCase();}
window.addEventListener('keydown',e=>{const k=key(e);if(['w','a','s','d','shift','space'].includes(k))e.preventDefault();keys[k]=true;if(k==='c')camera.userData.hood=!camera.userData.hood;});
window.addEventListener('keyup',e=>keys[key(e)]=false);window.addEventListener('blur',()=>Object.keys(keys).forEach(k=>keys[k]=false));
document.querySelectorAll('.touch-controls button').forEach(b=>{const k=b.dataset.key;b.addEventListener('pointerdown',e=>{e.preventDefault();keys[k]=true;b.setPointerCapture(e.pointerId);});['pointerup','pointercancel','lostpointercapture'].forEach(t=>b.addEventListener(t,()=>keys[k]=false));});
function world(dt,ws){const move=ws*dt;roadDashes.forEach(d=>{d.position.z+=move;if(d.position.z>14)d.position.z-=600;});buildings.forEach(b=>{b.position.z+=move;if(b.position.z>34)b.position.z-=b.userData.span;});lamps.forEach(l=>{l.position.z+=move;if(l.position.z>18)l.position.z-=520;});for(const c of traffic){c.position.z+=Math.max(0,ws-c.userData.baseSpeed)*dt;if(c.position.z>15){c.position.z=-220-Math.random()*100;c.userData.lane=Math.floor(Math.random()*4);c.position.x=lanes[c.userData.lane];c.userData.baseSpeed=22+Math.random()*32;}if(mode==='race'&&Math.abs(c.position.z)<3.1&&Math.abs(c.position.x-playerX)<1.72&&speed>25){speed*=.48;c.position.z=18;toast();}}const p=rain.geometry.attributes.position.array;for(let i=0;i<rainCount;i++){const n=i*3;p[n+1]-=dt*(15+speed*.12);p[n+2]+=move*.7;if(p[n+1]<0){p[n+1]=35+Math.random()*12;p[n]=(Math.random()-.5)*90;}if(p[n+2]>18)p[n+2]=-160-Math.random()*40;}rain.geometry.attributes.position.needsUpdate=true;}
function drive(dt){const gas=keys.w||keys.arrowup?1:0,brake=keys.s||keys.arrowdown?1:0,steer=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0),hand=!!keys.space,boost=!!keys.shift&&nitro>0&&speed>30;if(gas)speed+=(boost?84:50)*dt;else speed-=12*dt;if(brake)speed-=(speed>20?110:52)*dt;if(boost){speed+=35*dt;nitro=Math.max(0,nitro-27*dt);}else nitro=Math.min(100,nitro+(hand?2.5:4.5)*dt);speed=THREE.MathUtils.clamp(speed,0,boost?288:270);topSpeed=Math.max(topSpeed,speed);
 const power=(.45+speed/115)*(hand?1.45:1);steerVelocity+=steer*power*dt*(hand?5:3.4);steerVelocity*=Math.pow(hand?.985:.91,dt*60);playerX+=steerVelocity*dt*Math.max(.55,speed/80);playerX=THREE.MathUtils.clamp(playerX,-8.1,8.1);if(Math.abs(playerX)>=8.05)steerVelocity*=-.25;
 driftAngle=THREE.MathUtils.damp(driftAngle,hand&&Math.abs(steer)>0&&speed>50?-steer*.42:-steer*Math.min(.18,speed/1100),hand?7:5,dt);
 carRoot.position.x=THREE.MathUtils.damp(carRoot.position.x,playerX,12,dt);carRoot.rotation.y=THREE.MathUtils.damp(carRoot.rotation.y,-steerVelocity*.045,7,dt);carRoot.rotation.z=THREE.MathUtils.damp(carRoot.rotation.z,driftAngle,7,dt);
 (fallbackCar.userData.wheels||[]).forEach(w=>w.rotation.x+=speed*dt*.065);if(fallbackCar.visible&&hand&&Math.abs(steer)>0&&speed>55&&Math.random()<dt*18)for(const side of [-1,1])smoke(new THREE.Vector3(playerX+side, .65,1.7));
 distance+=speed/3.6*dt;timeLeft-=dt;if(distance>=FINISH||timeLeft<=0)finish();world(dt,speed/3.6);}
function cameraUpdate(dt){const hood=!!camera.userData.hood,p=hood?new THREE.Vector3(carRoot.position.x*.55,1.85,.2):new THREE.Vector3(carRoot.position.x*.48,5.7,12.5);p.x+=steerVelocity*.22;if(shake>0){p.x+=(Math.random()-.5)*shake;p.y+=(Math.random()-.5)*shake;shake=Math.max(0,shake-dt*2.3);}camera.position.lerp(p,1-Math.exp(-dt*(hood?10:4.5)));camera.lookAt(hood?new THREE.Vector3(carRoot.position.x*.4,1.35,-28):new THREE.Vector3(carRoot.position.x*.35,1.1,-24));camera.fov=THREE.MathUtils.damp(camera.fov,65+speed*.018,2.4,dt);camera.updateProjectionMatrix();}
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);
 if(mode==='race'){drive(dt);if(mode==='race'){hud();updateAudio();}}
 else if(mode==='countdown'){world(dt,0);countdown-=dt;const d=Math.ceil(countdown);$('center-message').textContent=d>0?String(d):'GO!';if(countdown<=-.35){mode='race';$('center-message').textContent='';}hud();}
 else{world(dt,5);carRoot.position.x=2.45+Math.sin(performance.now()*.00035)*.1;carRoot.rotation.y=Math.sin(performance.now()*.0004)*.025;updateAudio();}
 if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$('toast').classList.remove('show');}updateSmoke(dt);cameraUpdate(dt);composer.render();}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));composer.setSize(innerWidth,innerHeight);});
console.info('NEON DISTRICT ready. WASD/arrows, Shift nitro, Space drift, C camera.');
