import * as THREE from '/node_modules/three/build/three.module.js';
export {THREE};
export const clamp = (x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const smooth = x=>{x=clamp(x);return x*x*(3-2*x)};
export function palavra(c,w){const p=c.palavras?.find(p=>p.w.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')===w.toLowerCase());return p?c.ini+p.t:null}
export function fala(c,t){const i=Math.floor((t-c.ini)*(c.ampFps||60));return c.amp?.[i]||0}
export function cenaEm(TL,t){return TL.cenas.find(c=>t>=c.ini&&t<c.fim)||TL.cenas[t<TL.cenas[0].ini?0:TL.cenas.length-1]}
export function palco(canvas,{fundo=0x162b38}={}){
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
 renderer.setPixelRatio(window.devicePixelRatio);renderer.setSize(innerWidth,innerHeight,false);
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.outputColorSpace=THREE.SRGBColorSpace;
 const scene=new THREE.Scene();scene.background=new THREE.Color(fundo);
 const camera=new THREE.PerspectiveCamera(40,innerWidth/innerHeight,.1,100);
 scene.add(new THREE.HemisphereLight(0xffffff,0x596675,2));
 const light=new THREE.DirectionalLight(0xffe5ba,3);light.position.set(4,7,5);light.castShadow=true;light.shadow.mapSize.set(1024,1024);scene.add(light);
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshStandardMaterial({color:0x294b57}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
 return {scene,camera,renderer,desenhar(){renderer.render(scene,camera)}};
}
export function plano(camera,from,to,t,target=[0,1,0]){camera.position.fromArray(from).lerp(new THREE.Vector3(...to),smooth(t));camera.lookAt(...target)}
export function esfera(r,color){const m=new THREE.Mesh(new THREE.SphereGeometry(r,32,24),new THREE.MeshStandardMaterial({color}));m.castShadow=true;return m}
export function ator3d(color=0xe8a539){
 const root=new THREE.Group(), body=esfera(.65,color),head=esfera(.48,color),jaw=esfera(.13,0x292328);
 body.position.y=.85;head.position.set(0,1.75,0);jaw.position.set(0,1.61,.43);root.add(body,head,jaw);
 for(const x of [-.17,.17]){const eye=esfera(.09,0xffffff),pupil=esfera(.042,0x17222b);eye.position.set(x,1.87,.43);pupil.position.set(x,1.87,.51);root.add(eye,pupil)}
 const arms=[-1,1].map(s=>{const pivot=new THREE.Group();pivot.position.set(s*.53,1.15,0);const arm=esfera(.18,color);arm.scale.y=2;arm.position.y=-.28;pivot.add(arm);root.add(pivot);return pivot});
 return {root,atuar(t,amp=0){jaw.scale.y=.35+clamp(amp)*1.5;arms[0].rotation.z=.35+.25*Math.sin(t*3);arms[1].rotation.z=-.35-.25*Math.sin(t*3);head.rotation.y=.12*Math.sin(t*2)}};
}
