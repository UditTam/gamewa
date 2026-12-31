// studio.js: cars, PBR texture sets and materials. Loaded after three.js, before the game script.
const Studio=(()=>{
// GLB files by car number (0 = Coupe … 7 = Pickup), e.g. {0:'models/coupe.glb'}
const MODELS={0:'models/getaway.glb',1:'models/gtv.glb',2:'models/nismo.glb',3:'models/celeste.glb',4:'models/virasat.glb',5:'models/scorpio.glb'};
// size tweak by car number, e.g. {0:1.1} makes the first car 10% bigger
const SIZES={};
// true = turn that car's model round 180 degrees; false = never; unlisted = detect from part names
const FLIP={4:true};
// User verified these three GLBs face backwards in the game. Reverse the existing orientation decision.
const REVERSE_ORIENTATION=new Set([1,2,4]);
// height of the road surface above the car's origin
const ROAD=.32;
const CARS=[['Getaway',0xe63946,62,26,.6,1],['GTV',0xffb000,66,30,.5,1.1],['Nismo',0x00b4d8,76,32,.45,.85],['Celeste',0xf1faee,52,24,.65,1.1],['Virasat',0x3a3f9e,57,22,.6,1.1],['Scorpio',0x2d6a4f,50,20,.85,1.5],['Buggy',0xff5d8f,48,25,.95,1.2],['Pickup',0x7a4b2a,52,21,.9,1.4]];

// tiling height noise
const S=256,hash=(x,y,s)=>{const n=Math.sin(x*127.1+y*311.7+s*74.7)*43758.5453;return n-Math.floor(n)};
function noise(x,y,f,s){const X=x*f/S,Y=y*f/S,i=Math.floor(X),j=Math.floor(Y),u=X-i,v=Y-j,a=u*u*(3-2*u),b=v*v*(3-2*v),h=(p,q)=>hash(p%f,q%f,s);
return (h(i,j)*(1-a)+h(i+1,j)*a)*(1-b)+(h(i,j+1)*(1-a)+h(i+1,j+1)*a)*b}
// one packed map per surface: R,G = normal, B = roughness, A = albedo
function set(height,albedo,rough,depth){const h=new Float32Array(S*S),d=new Uint8Array(S*S*4);
for(let y=0;y<S;y++)for(let x=0;x<S;x++)h[y*S+x]=height(x,y);
const at=(x,y)=>h[((y+S)%S)*S+(x+S)%S],b=v=>Math.max(0,Math.min(255,v*255));
for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=(y*S+x)*4,v=at(x,y);
d[i]=b(.5+(at(x-1,y)-at(x+1,y))*depth);d[i+1]=b(.5+(at(x,y-1)-at(x,y+1))*depth);d[i+2]=b(rough(v,x,y));d[i+3]=b(albedo(v,x,y))}
const t=new THREE.DataTexture(d,S,S,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t}

const asphalt=set((x,y)=>noise(x,y,96,1)*.7+noise(x,y,32,2)*.3,(v,x,y)=>.5+(v-.5)*.55+(hash(x,y,3)>.97?.2:0),v=>.75-v*.5,1.6);
const grass=set((x,y)=>noise(x,y,64,4)*.6+noise(x,y,128,5)*.4,v=>.5+(v-.5)*.9,v=>.65-v*.25,1.2);
const sand=set((x,y)=>noise(x,y,8,6)*.4+noise(x,y,48,7)*.4+hash(x,y,8)*.2,v=>.5+(v-.5)*.6,v=>.7-v*.3,1.3);
const concrete=set((x,y)=>(x%128<2||y%128<2)?0:.6+noise(x,y,16,9)*.25+noise(x,y,96,10)*.15,(v,x,y)=>.5+(v-.72)*.5+(noise(x,y,6,11)-.5)*.2,v=>.95-v*.55,1.1);
const flakes=set((x,y)=>hash(x,y,12),()=>.5,()=>.5,.6),grain=set((x,y)=>noise(x,y,64,13),()=>.5,()=>.5,1.5);

const maps={pA:{value:asphalt},pG:{value:grass},pS:{value:sand},pC:{value:concrete}};
// adds the texture sets to the game's world shader
function patch(s){Object.assign(s.uniforms,maps);
s.fragmentShader='uniform sampler2D pA,pG,pS,pC;vec4 pT=vec4(.5);vec3 pU,pV;float pOn=0.;\n'+s.fragmentShader
.replace('diffuseColor.rgb=c;}',`diffuseColor.rgb=c;}
{vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));bool flatS=abs(n.y)>.5;
pU=flatS?vec3(1.,0.,0.):normalize(vec3(n.z,0.,-n.x));pV=flatS?vec3(0.,0.,1.):vec3(0.,1.,0.);
vec2 q=vec2(dot(vW,pU),dot(vW,pV));
bool soil=kind==2||(kind==3&&diffuseColor.r>diffuseColor.b*1.9);
if(kind==0)pT=texture2D(pA,q/3.);else if(kind==1)pT=texture2D(pG,q/4.);else if(soil)pT=texture2D(pS,q/5.);else if(kind==3)pT=texture2D(pC,q/4.);
if(kind<4){pOn=1.;diffuseColor.rgb*=.3+1.4*pT.a;}}`)
.replace('#include <emissivemap_fragment>',`{vec2 g=(pT.rg-.5)*2.*pOn;normal=normalize(normal+mat3(viewMatrix)*(pU*g.x+pV*g.y));}
#include <emissivemap_fragment>`)
.replace('rr=clamp(rr,.1,1.);','rr+=(pT.b-.5)*.8*pOn;rr=clamp(rr,.1,1.);')}

// car materials: roughness, reflectance at head-on (metal = higher), normal map
function mat(p,rough,f0,map,bump){const m=new THREE.MeshPhongMaterial(Object.assign({specular:0x777777,shininess:2/Math.pow(rough,4)},p));
if(map){m.normalMap=map;m.normalScale.set(bump,bump)}
const u={uR:{value:rough},uF:{value:f0}};
m.onBeforeCompile=s=>{Object.assign(s.uniforms,EU,u);s.fragmentShader='uniform float uR,uF;\n'+s.fragmentShader.replace('#include <lights_phong_fragment>','rr=uR;\n#include <lights_phong_fragment>').replace('float fr=.04+.96*','float fr=uF+(1.-uF)*')};
m.customProgramCacheKey=()=>'car'+!!map+!!p.map+!!p.emissiveMap+!!p.specularMap;return m}
const carMat=c=>c===0x111111?mat({color:c,specular:0x080808},.9,.03,grain,.5):c===0x1b2733?mat({color:c,specularMap:smudge},.07,.1):mat({color:c,specularMap:smudge},.3,.14,flakes,.12);

// swaps a placeholder for its GLB model once it has loaded
let ready;
const CDN='https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/';
const script=f=>new Promise((ok,no)=>{const e=document.createElement('script');e.src=CDN+f;e.onload=ok;e.onerror=no;document.head.appendChild(e)});
// DRACOLoader unpacks Draco-compressed GLB files
const loader=()=>ready||(ready=Promise.all([script('loaders/GLTFLoader.js'),script('loaders/DRACOLoader.js')]).then(()=>{
const d=new THREE.DRACOLoader();d.setDecoderPath(CDN+'libs/draco/gltf/');return new THREE.GLTFLoader().setDRACOLoader(d)}));
function model(url,car,old){loader().then(l=>l.load(url,g=>{const m=g.scene;
m.traverse(n=>{if(!n.isMesh)return;const conv=a=>{const p={color:a.color,transparent:a.transparent,opacity:a.opacity,side:a.side};
for(const k of['map','emissiveMap'])if(a[k]){a[k].encoding=THREE.LinearEncoding;p[k]=a[k]}
if(a.emissive)p.emissive=a.emissive;
return mat(p,Math.max(.07,a.roughness??.5),.04+.5*(a.metalness??0),a.normalMap,1)};
n.material=Array.isArray(n.material)?n.material.map(conv):conv(n.material)});
const b=new THREE.Box3().setFromObject(m),s=b.getSize(new THREE.Vector3()),len=Math.max(s.x,s.z),k=(len>2&&len<8?1:4.6/len)*(SIZES[car.userData.t]??1),c=b.getCenter(new THREE.Vector3());
m.updateMatrixWorld(true);
const named=re=>{const bb=new THREE.Box3();m.traverse(n=>{if(n.isMesh&&re.test(n.name+' '+(n.parent?n.parent.name:'')))bb.expandByObject(n)});return bb.isEmpty()?null:bb};
// stand on the tyres, so stray geometry or a ground plane does not sink or lift the car
const tyres=named(/wheel|tyre|tire/i),floor=tyres?tyres.min.y:b.min.y;
const fr=named(/head.?(light|lamp)|front/i),re=named(/tail.?(light|lamp)|rear/i),ax=s.x>s.z?'x':'z';
const yaw=s.x>s.z?Math.PI/2:0;
let flip=FLIP[car.userData.t];
if(flip===undefined&&fr&&re){const df=fr.getCenter(new THREE.Vector3())[ax]-re.getCenter(new THREE.Vector3())[ax];
// after the quarter turn, +x points to the back of the game car
flip=ax==='x'?df>0:df<0}
if(REVERSE_ORIENTATION.has(car.userData.t))flip=!flip;
const w=new THREE.Group();m.position.set(-c.x,-floor,-c.z);w.add(m);w.scale.setScalar(k);w.position.y=ROAD;w.rotation.y=yaw+(flip?Math.PI:0);
old.forEach(o=>car.remove(o));car.add(w)},undefined,e=>console.warn('Model failed: '+url,e))).catch(()=>console.warn('GLTFLoader did not load'))}

function makeCar(t){const [,col,,,,tall]=CARS[t],o=new THREE.Group(),parts=[],add=(w,h,d,c,x,y,z)=>{const m=new THREE.Mesh(box,carMat(c));m.scale.set(w,h,d);m.position.set(x,y+ROAD+.45,z);o.add(m);parts.push(m)};
add(2.2,.7*tall,4.6,col,0,.45,0);add(1.9,.65*tall,2.2,0x1b2733,0,.45+.7*tall,-.3);for(const x of[-1.1,1.1])for(const z of[-1.5,1.5])add(.45,.9,.9,0x111111,x,0,z);
add(1.8,.2,.1,0xfff6c0,0,.8,2.3);add(1.8,.2,.1,0xff2020,0,.8,-2.35);const sh=new THREE.Mesh(flatPlane,carShade);sh.scale.set(5,1,8.4);sh.position.y=.34;o.add(sh);o.userData.sh=sh;o.userData.t=t;o.rotation.order='YXZ';scene.add(o);
if(MODELS[t])model(MODELS[t],o,parts);return o}
return{CARS,makeCar,patch}})();
const {CARS,makeCar}=Studio;
