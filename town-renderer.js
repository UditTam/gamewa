/* Motor Odyssey town renderer: road mesh tiles, terrain contact surfaces, residential
 * buildings and downtown facades. One shared renderer for all three regions.
 * Geometry and materials are still streamed by the existing WorldStream system.
 */
const TownRenderer = (() => {
  function registerRoads({WorldPBR,Graphics,WorldStream,BAKED,decode}) {
const asphalt=WorldPBR.create('asphalt',{color:0xd9dfe1,roughness:.93,detail:.13,env:.22}),wall=WorldPBR.create('concrete',{color:0xffffff,roughness:.96,detail:.13,env:.24}),line=new THREE.MeshBasicMaterial({color:0xe4ddca,side:2}),white=new THREE.MeshBasicMaterial({color:0xe0ded4,side:2});
const dirt=WorldPBR.create('dirt',{roughness:.97,detail:.20,env:.21}),pave=WorldPBR.create('paving',{color:0xe1dfd6,roughness:.91,detail:.18,env:.22});
const deckConcrete=WorldPBR.create('concrete',{color:0xdddcd6,roughness:.92,detail:.11}),deckBottom=WorldPBR.create('concrete',{color:0xbec4c0,roughness:.95,detail:.12}),railCap=WorldPBR.create('concrete',{color:0xe7e5df,roughness:.92,detail:.12}),grass=WorldPBR.create('ground',{roughness:.98,detail:.18});
const GroundSurface=(()=>{
 const tiles=new Map(),loaded=new Set();
 function add(key,pos,ix,mat,mix){
  let cells=tiles.get(key);if(!cells){cells=new Map();tiles.set(key,cells)}
  const data={pos,ix,mat,mix};
  for(let i=0;i<ix.length;i+=3){const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
   const minX=Math.floor(Math.min(pos[a],pos[b],pos[c])/32),maxX=Math.floor(Math.max(pos[a],pos[b],pos[c])/32),minZ=Math.floor(Math.min(pos[a+2],pos[b+2],pos[c+2])/32),maxZ=Math.floor(Math.max(pos[a+2],pos[b+2],pos[c+2])/32);
   for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){const k=x+','+z;if(!cells.has(k))cells.set(k,[]);cells.get(k).push([data,i])}
  }
 }
 function at(x,z,only=null){
  const cx=Math.floor(x/260),cz=Math.floor(z/260),key=Math.floor(x/32)+','+Math.floor(z/32);let best=null;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const [d,n] of tiles.get((cx+i)+','+(cz+j))?.get(key)||[]){
   if(only!==null&&d.mat!==only)continue;
   const {pos,ix,mat,mix}=d,a=ix[n]*3,b=ix[n+1]*3,c=ix[n+2]*3;
   const ax=pos[a],az=pos[a+2],bx=pos[b],bz=pos[b+2],cx=pos[c],cz=pos[c+2],den=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
   if(Math.abs(den)<1e-8)continue;
   const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/den,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/den,w=1-u-v;
   if(u<-.00001||v<-.00001||w<-.00001)continue;
   const y=pos[a+1]*u+pos[b+1]*v+pos[c+1]*w;
   if(!best||y>best.y){const blend=mix?(mix[ix[n]]*u+mix[ix[n+1]]*v+mix[ix[n+2]]*w)/255:mat===4?1:0;best={y,mat,mix:blend}}
  }
  return best
 }
 return{add,at,ready:key=>loaded.add(key),resident:(x,z)=>loaded.has(Math.floor(x/260)+','+Math.floor(z/260)),remove:key=>{tiles.delete(key);loaded.delete(key)}}
})();
const Pavement={height:(x,z)=>GroundSurface.at(x,z,5)?.y??null};
const transitionRoad=WorldPBR.create('dirt',{vertexColors:true,roughness:.93,detail:.18,env:.20});
const shoulder=WorldPBR.create('dirt',{transparent:true,depthWrite:false,roughness:.98,detail:.13,env:.19});
{const prior=shoulder.onBeforeCompile;shoulder.onBeforeCompile=shader=>{prior(shader);shader.vertexShader='attribute float edgeAlpha; varying float edgeOpacity;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nedgeOpacity=edgeAlpha;');shader.fragmentShader='varying float edgeOpacity;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=edgeOpacity;')};shoulder.customProgramCacheKey=()=> 'ScanPBR-shoulder-'+Graphics.tier;shoulder.userData.noCastShadow=true;}

function makeRoadVerge(isDirt){
 const m=WorldPBR.create(isDirt?'dirt':'asphalt',{...(isDirt?{}:{color:0xd9dfe1}),transparent:true,depthWrite:false,roughness:isDirt?.97:.93,detail:isDirt?.20:.13,env:isDirt?.21:.22});
 const prior=m.onBeforeCompile,soil=WorldPBR.tex('dirt','d'),turf=WorldPBR.tex('ground','d');
 m.onBeforeCompile=shader=>{
  prior(shader);shader.uniforms.vergeSoil={value:soil};shader.uniforms.vergeTurf={value:turf};
  shader.vertexShader='attribute float vergePhase; varying float vergeV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvergeV=vergePhase;');
  shader.fragmentShader='varying float vergeV; uniform sampler2D vergeSoil; uniform sampler2D vergeTurf;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   float v=clamp(vergeV,0.,1.);
   vec3 scanSoil=mapTexelToLinear(texture2D(vergeSoil,vUv*1.14)).rgb;
   vec3 scanTurf=mapTexelToLinear(texture2D(vergeTurf,vUv*.94)).rgb;
   float lum=dot(scanSoil,vec3(.299,.587,.114));
   vec3 gravel=mix(scanSoil*vec3(.78,.83,.88),vec3(lum)*.82,.58);
   float erosion=clamp((lum-.12)*.85,-.06,.06);
   float gravelMix=smoothstep(.08,.47,v+erosion);
   ${isDirt?'diffuseColor.rgb=mix(diffuseColor.rgb,scanSoil,smoothstep(.12,.45,v)*.62);':'diffuseColor.rgb=mix(diffuseColor.rgb,gravel,gravelMix);'}
   float turfMix=smoothstep(.52,.92,v+erosion);
   diffuseColor.rgb=mix(diffuseColor.rgb,scanTurf*.70,turfMix*.64);
   diffuseColor.a*=1.-smoothstep(.59,1.,v);
   `);
 };
 m.customProgramCacheKey=()=> 'ScanPBR-drivable-verge-'+Graphics.tier+'-'+Number(isDirt);
 m.userData.noCastShadow=true;return m
}
const pavedVerge=makeRoadVerge(false),trailVerge=makeRoadVerge(true);

wall.side=THREE.DoubleSide;deckConcrete.side=THREE.DoubleSide;deckBottom.emissive.setHex(0x282c29);deckBottom.emissiveIntensity=.33;deckConcrete.emissive.setHex(0x151917);deckConcrete.emissiveIntensity=.20;
for(const m of [line,white]){m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1;}
const roadMaterials=[asphalt,wall,line,white,dirt,pave,deckConcrete,deckBottom,railCap,grass,transitionRoad,shoulder,pavedVerge,trailVerge];
const asphaltColor=new THREE.Color(0xb7b9b8).convertSRGBToLinear(),gravelColor=new THREE.Color(0xffffff).convertSRGBToLinear();
for(const [key,records] of Object.entries(BAKED.groups)){
 const [cx,cz]=key.split(',').map(n=>(+n+.5)*260);
 WorldStream.add({x:cx,z:cz,lo:0,hi:1320,road:true,build:()=>{
 const obj=new THREE.Group();
 for(const [mi,mode,p,i,blend] of records){
  const packed=decode(p,Int16Array),indices=decode(i,Uint16Array),xyz=new Float32Array(packed.length);
  for(let n=3;n<packed.length;n++)packed[n]+=packed[n-3];for(let n=1;n<indices.length;n++)indices[n]+=indices[n-1];
  for(let n=0;n<packed.length;n+=3){xyz[n]=cx+packed[n]*.01;xyz[n+1]=packed[n+1]*.01;xyz[n+2]=cz+packed[n+2]*.01;
   if((mi===5||mi===1)&&xyz[n]>=-2340&&xyz[n]<=0&&xyz[n+2]>=780&&xyz[n+2]<=2860&&Math.abs(xyz[n+1]-.43)<.011)xyz[n+1]=.365;
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(xyz,3));geo.setIndex(new THREE.BufferAttribute(indices,1));
   const uv=new Float32Array(xyz.length/3*2),scale=mi===0||mi===4||mi===10||mi>=12?3.2:mi===5?2.45:3.0;
   geo.computeVertexNormals();const norms=geo.attributes.normal.array;
   for(let v=0;v<xyz.length/3;v++){const x=xyz[v*3],y=xyz[v*3+1],z=xyz[v*3+2],nx=norms[v*3],ny=norms[v*3+1],nz=norms[v*3+2];const upright=(mi===1||mi===6)&&Math.abs(ny)<.72;uv[v*2]=(upright?(Math.abs(nx)>Math.abs(nz)?z:x):x)/scale;uv[v*2+1]=(upright?y:z)/scale}geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  if(mi===11&&blend){const a=Float32Array.from(decode(blend,Uint8Array),v=>v/255);geo.setAttribute('edgeAlpha',new THREE.BufferAttribute(a,1))}let blendValues=null;if(mi>=12&&blend){blendValues=decode(blend,Uint8Array);geo.setAttribute('vergePhase',new THREE.BufferAttribute(Float32Array.from(blendValues,v=>v/255),1));}if(mi===10&&blend){blendValues=decode(blend,Uint8Array);const colors=new Float32Array(xyz.length),col=new THREE.Color();for(let n=0;n<blendValues.length;n++){col.copy(asphaltColor).lerp(gravelColor,blendValues[n]/255);colors.set([col.r,col.g,col.b],n*3)}geo.setAttribute('color',new THREE.BufferAttribute(colors,3))}
  geo.computeBoundingBox();const mesh=new THREE.Mesh(geo,roadMaterials[mi]);mesh.receiveShadow=Graphics.tier!=='low';mesh.castShadow=Graphics.tier==='high'&&(mi===6||mi===8);obj.add(mesh);
  if(mode===1&&(mi===0||mi===4||mi===5||mi===10||mi===12||mi===13))GroundSurface.add(key,xyz,indices,mi,blendValues);
 }
 GroundSurface.ready(key);obj.userData.chunkBounds=new THREE.Box3().setFromObject(obj);return obj
 },release:obj=>{GroundSurface.remove(key);obj.traverse(m=>{if(m.isMesh)m.geometry.dispose()})}})
}

    return {GroundSurface,Pavement};
  }
  function registerBuildings({WorldPBR,Graphics,WorldStream,th,cl,townLots,blds,tex}) {
const TownVisual=(()=>{
 const materials={
  plaster:WorldPBR.create('plaster',{vertexColors:true,roughness:.95,detail:.16,env:.20}),
  roof:WorldPBR.create('roof',{vertexColors:true,roughness:.85,detail:.28,env:.19}),
  stone:WorldPBR.create('concrete',{vertexColors:true,roughness:.87,detail:.13,env:.22}),
  trim:WorldPBR.create(null,{vertexColors:true,roughness:.79,env:.21}),
  glass:WorldPBR.create(null,{vertexColors:true,roughness:.36,metalness:.07,env:.31}),
  door:WorldPBR.create(null,{vertexColors:true,roughness:.66,env:.23}),
 };
 const palette=[[0xd5c5af,0xe5ddd1,0xc0b29d,0xcfa88f,0xb6c1b6,0xc8b994],[0xd8b99a,0xe4d2b8,0xc2b0a5,0xb6b8ae,0xc59378,0xc6b4a1],[0xc8b79e,0xd1c4b0,0xe0d4c2,0xa9aba0,0xc6a584,0xbcb9ac]];
 const roofs=[0xafa09b,0xc09c88,0x936b5a,0x897e76,0xb7aa9c,0x997d6d];
 const random=(x,z,i=0)=>{const a=Math.sin(x*12.9898+z*78.233+i*37.719)*43758.5453;return a-Math.floor(a)};
 // Middle-distance facades preserve variety using three photo-surface-inspired window
 // rhythms instead of one atlas tiled over every floor of every house.
 function facade(style){
  const c=document.createElement('canvas');c.width=128;c.height=128;const q=c.getContext('2d');q.fillStyle='#ded9ce';q.fillRect(0,0,128,128);
  const s=style===0?38:style===1?52:82,x=(128-s)/2,y=style===2?19:24,h=style===2?70:79;
  q.fillStyle='#b8b0a4';q.fillRect(x-5,y-5,s+10,h+10);q.fillStyle='#494946';q.fillRect(x-1,y-1,s+2,h+2);
  const grad=q.createLinearGradient(0,y,0,y+h);grad.addColorStop(0,'#788d94');grad.addColorStop(.52,'#41515a');grad.addColorStop(1,'#24323a');q.fillStyle=grad;q.fillRect(x,y,s,h);
  q.fillStyle='#a8a59a';q.fillRect(x+s*.5-1,y,2,h);q.fillRect(x,y+h*.54,s,2);q.fillStyle='#a8a197';q.fillRect(x-5,y+h+4,s+10,4);
  if(style===0){q.fillStyle='#777b69';q.fillRect(x-13,y,8,h);q.fillRect(x+s+5,y,8,h);}
  q.fillStyle='#c7c1b4';q.fillRect(0,0,128,3);
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=2;
  return WorldPBR.create(null,{map:t,vertexColors:true,roughness:.88,env:.23});
 }
 const mid=[facade(0),facade(1),facade(2)],sectors=new Map();
 function make(list,lod){
  const obj=new THREE.Group(),buckets=new Map(),co=new THREE.Color();
  function emit(mat,vs,hex,U=1,V=1){
   if(lod===2)mat=materials.trim;else if(lod===1&&Graphics.tier==='low'&&(mat===materials.roof||mat===materials.stone))mat=materials.trim;let g=buckets.get(mat);if(!g){g={p:[],uv:[],col:[]};buckets.set(mat,g)}
   co.set(hex).convertSRGBToLinear();
   const ix=vs.length===4?[0,1,2,0,2,3]:[0,1,2],uv=vs.length===4?[[0,0],[U,0],[U,V],[0,V]]:[[0,0],[U,0],[U*.5,V]];
   for(const i of ix){g.p.push(...vs[i]);g.uv.push(...uv[i]);g.col.push(co.r,co.g,co.b)}
  }
  for(const [x,z,w,d,c,s,originalFloors,type,area] of list){
   const seed=random(x,z),style=Math.floor(random(x,z,3)*5),res=type===3||type===4,store=type===2||type===1&&seed<.52;
   const floors=res?Math.max(1,Math.min(originalFloors,seed<.38?1:seed<.84?2:3)):Math.max(1,Math.min(4,originalFloors+(style===4&&seed>.7?1:0)));
   const a=w/2,b=d/2,fh=style===0?3.04:style===4?3.18:2.83,base=.40,h=floors*fh+base,y=th(x,z),wall=palette[cl(area-3,0,2)][Math.floor(seed*6)],roof=roofs[Math.floor(random(x,z,7)*roofs.length)];
   const p=(u,v,t)=>[x+c*u-s*t,y+v,z+s*u+c*t],F=(u,v,t,dir)=>dir===0?p(u,v,t):dir===1?p(t,v,-u):dir===2?p(-u,v,-t):p(-t,v,u);
   const face=(mat,dir,u0,u1,v0,v1,t,hex,U=1,V=1)=>emit(mat,[F(u0,v0,t,dir),F(u1,v0,t,dir),F(u1,v1,t,dir),F(u0,v1,t,dir)],hex,U,V);
   function block(mat,u,v,t,sx,sy,sz,col,dir=0){
    const l=u-sx/2,r=u+sx/2,bot=v-sy/2,top=v+sy/2,f=t+sz/2,bk=t-sz/2,fp=(i,j,k)=>F(i,j,k,dir);
    for(const vs of [[[l,bot,f],[r,bot,f],[r,top,f],[l,top,f]],[[r,bot,f],[r,bot,bk],[r,top,bk],[r,top,f]],[[r,bot,bk],[l,bot,bk],[l,top,bk],[r,top,bk]],[[l,bot,bk],[l,bot,f],[l,top,f],[l,top,bk]],[[l,top,f],[r,top,f],[r,top,bk],[l,top,bk]]])emit(mat,vs.map(a=>fp(...a)),col,Math.max(1,sx/2),Math.max(1,sy/2));
   }
   const roofType=res?(style===0?2:style===1?3:1):(style===1||style===4?0:style===2?2:1),e=lod===2?.03:Math.min(.33,w*.035,d*.035),rise=roofType===0?0:cl(Math.min(w,d)*(.20+seed*.12),1.3,3.8);
   for(let dir=0;dir<4;dir++){
    const span=dir%2?d:w,t=dir%2?a:b;
    face(materials.stone,dir,-span/2,span/2,-.06,base,t+.018,0xa6a098,span/3,1);
    if(lod===2){face(materials.plaster,dir,-span/2,span/2,base,h,t,wall,span/4,h/4);continue}
    if(lod===1){const bays=Math.max(1,Math.round(span/(style===3?3.0:3.7)));face(mid[Graphics.tier==='low'?1:style%3],dir,-span/2,span/2,base,h,t,wall,bays,floors);continue}
    face(materials.plaster,dir,-span/2,span/2,base,h,t,wall,span/4,h/4);
    // Different trim details and facade bays depending on house archetype.
    const trimColor=style===0?0xd9d3c7:style===2?0xa9a197:0xc2baaa;
    for(const end of [-1,1])if(style===0||style===4)block(materials.trim,end*(span/2-.14),(h+base)/2,t+.06,.26,h-base,.13,trimColor,dir);
    if(!res||style===0)block(materials.trim,0,h-.065,t+.12,span+.18,.20,.24,trimColor,dir);
    if(style===0||style===4)for(let f=1;f<floors;f++)block(materials.trim,0,base+fh*f,t+.065,span,.13,.14,trimColor,dir);
    const bays=Math.max(1,Math.round(span/(res?3.3:style===3?2.9:3.15))),bay=span/bays;
    const front=(dir===0||dir===2),entr=j=>front&&j===Math.floor(bays/2);
    for(let f=0;f<floors;f++){
     const y0=base+f*fh;
     for(let j=0;j<bays;j++){
      const u=-span/2+bay*(j+.5),n=random(x+dir*11,z+f*4,j),wide=Math.min(bay*.63,style===3?1.84:1.55),high=style===0?1.58:1.28;
      if(f===0&&entr(j)&&!store){
       const ww=Math.min(bay*.53,1.35),v=y0+1.04;
       face(materials.trim,dir,u-ww/2-.11,u+ww/2+.11,y0-.03,y0+2.18,t+.029,0xa29d90);
       face(materials.door,dir,u-ww/2,u+ww/2,y0,y0+2.04,t+.04,[0x4b5148,0x665144,0x655b4e,0x3e4c50][style%4]);
       face(materials.glass,dir,u-.23,u+.23,y0+1.30,y0+1.84,t+.053,0x657883);
       block(materials.trim,u,.16,t+.18,ww+.36,.18,.38,0xc0b8a9,dir);continue
      }
      const ww=store&&f===0?Math.min(bay*.82,2.4):wide,hh=store&&f===0?2.25:high,lo=y0+(store&&f===0?.12:.78),hi=lo+hh;
      if(!front&&!res&&n<.11)continue;
      face(materials.trim,dir,u-ww/2-.085,u+ww/2+.085,lo-.075,hi+.09,t+.018,trimColor);
      face(materials.door,dir,u-ww/2,u+ww/2,lo,hi,t+.031,0x343b3c);
      face(materials.glass,dir,u-ww/2+.065,u+ww/2-.065,lo+.07,hi-.07,t+.041,[0x405763,0x52636c,0x2d3f4b,0x677a7c][Math.floor(n*4)]);
      face(materials.trim,dir,u-.026,u+.026,lo+.04,hi-.04,t+.052,0x8c8a83);
      if(style!==3)face(materials.trim,dir,u-ww/2,u+ww/2,lo+hh*.52,lo+hh*.52+.035,t+.052,0x8c8a83);
      block(materials.trim,u,lo-.065,t+.14,ww+.24,.105,.27,trimColor,dir);
      if(res&&(style===1||style===2)&&n>.24&&bay>2.6){
       const sh=Math.min(.33,ww*.26);for(const k of [-1,1])face(materials.door,dir,u+k*(ww/2+sh/2)-sh/2,u+k*(ww/2+sh/2)+sh/2,lo,hi,t+.052,[0x5d665b,0x53616b,0x766450][style%3]);
      }
      if(!res&&f>0&&front&&(style===0||style===3)&&n>.53&&w>7){
       const bw=Math.min(bay*.84,2.55);block(materials.stone,u,lo-.88,t+.45,bw,.14,.67,0xb7aea1,dir);
       block(materials.trim,u,lo-.46,t+.77,bw,.08,.063,0x777e7a,dir);
       for(const k of [-1,0,1])face(materials.trim,dir,u+k*bw*.43-.025,u+k*bw*.43+.025,lo-.87,lo-.46,t+.79,0x65706b);
      }
      if(store&&f===0&&front&&style!==4&&n>.35){
       const sw=Math.min(bay*.94,2.8);
       emit(materials.door,[F(u-sw/2,hi+.35,t+.04,dir),F(u+sw/2,hi+.35,t+.04,dir),F(u+sw/2,hi+.05,t+.70,dir),F(u-sw/2,hi+.05,t+.70,dir)],[0x6a4940,0x435f53,0x53647a][style%3]);
       face(materials.trim,dir,u-sw/2,u+sw/2,hi-.11,hi+.05,t+.70,0xd2c6af);
      }
     }
    }
   }
   // Actual roof geometry: hip, gable, flat/terrace or offset ridge.
   const q=(u,v,t)=>p(u,v,t),r=rise,rm=materials.roof,L=a+e,B=b+e;
   if(!r){
    emit(rm,[q(-L,h,B),q(L,h,B),q(L,h,-B),q(-L,h,-B)],0xa4a4a0,w/3,d/3);
    if(lod===0)for(let dir=0;dir<4;dir++){const t=dir%2?a:b,span=dir%2?d:w;block(materials.stone,0,h+.25,t,span+.12,.50,.17,0xb3ada3,dir)}
   }else if(roofType===2){
    const ridge=a*.45;
    emit(rm,[q(-L,h,B),q(L,h,B),q(ridge,h+r,0),q(-ridge,h+r,0)],roof,w/3,d/3);
    emit(rm,[q(L,h,-B),q(-L,h,-B),q(-ridge,h+r,0),q(ridge,h+r,0)],roof,w/3,d/3);
    emit(rm,[q(L,h,B),q(L,h,-B),q(ridge,h+r,0)],roof,d/3,r/3);
    emit(rm,[q(-L,h,-B),q(-L,h,B),q(-ridge,h+r,0)],roof,d/3,r/3);
   }else{
    const ridge=roofType===3?B*.21:0;
    emit(rm,[q(-L,h,B),q(L,h,B),q(L,h+r,ridge),q(-L,h+r,ridge)],roof,w/3,d/3);
    emit(rm,[q(L,h,-B),q(-L,h,-B),q(-L,h+r,ridge),q(L,h+r,ridge)],roof,w/3,d/3);
    emit(materials.plaster,[q(a,h,-b),q(a,h,b),q(a,h+r,ridge)],wall,d/4,r/4);
    emit(materials.plaster,[q(-a,h,b),q(-a,h,-b),q(-a,h+r,ridge)],wall,d/4,r/4);
    if(lod<2){block(materials.trim,0,h-.07,b+e,w+e*2,.13,.15,0x8c8075,0);block(materials.trim,0,h-.07,b+e,w+e*2,.13,.15,0x8c8075,2)}
   }
   if(lod===0&&r&&seed>.19)block(materials.stone,a*.40,h+r*.72+.58,b*.18,.60,1.28,.72,0xa59888);
  }
  for(const [mat,g] of buckets){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(g.p,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(g.uv,2));geo.setAttribute('color',new THREE.Float32BufferAttribute(g.col,3));geo.computeVertexNormals();geo.computeBoundingBox();const mesh=new THREE.Mesh(geo,mat);mesh.castShadow=lod===0&&Graphics.tier!=='low';mesh.receiveShadow=Graphics.tier!=='low';obj.add(mesh)}
  obj.userData.chunkBounds=new THREE.Box3().setFromObject(obj);return obj;
 }
 for(const v of townLots){const k=Math.floor(v[0]/105)+','+Math.floor(v[1]/105);if(!sectors.has(k))sectors.set(k,[]);sectors.get(k).push(v)}
 for(const [k,list] of sectors){const [x,z]=k.split(',').map(n=>(+n+.5)*105);WorldStream.add({x,z,hi:1100,lo:0,city:true,town:true,build:lod=>make(list,lod),release:g=>g.traverse(m=>{if(m.isMesh)m.geometry.dispose()})})}
 return{sectors};
})();

tex.needsUpdate=true;
// DOWNTOWN: original architecture, reusable facade atlases and three sector LODs.
// Inspired by real masonry high streets and mixed-use office districts, not copied assets.
const nm=[];
const City=(()=>{
 const R=(c,v,x,y,w,h)=>{c.fillStyle=v;c.fillRect(x,y,w,h)},rand=(x,z)=>{let v=Math.sin(x*12.9898+z*78.233)*43758.5453;return v-Math.floor(v)};
 function tex(w,h,paint){const c=document.createElement('canvas'),scale=Graphics.tier==='low'?.5:1;c.width=Math.round(w*scale);c.height=Math.round(h*scale);const ctx=c.getContext('2d');ctx.scale(scale,scale);paint(ctx);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Graphics.tier==='low'?2:4;return t}
 function skin(w,h,paint,emissive,shininess=25){const glass=shininess>40;const m=WorldPBR.create(null,{map:tex(w,h,paint),roughness:glass?.43:.82,metalness:glass?.12:0,env:glass?.45:.24,emissive:emissive?0xffffff:0,emissiveMap:emissive?tex(w,h,emissive):null,emissiveIntensity:0});if(emissive)nm.push(m);return m}
 const palettes=[['#78736a','#b7ab94','#514d47',0x999084],['#846a57','#c5b29a','#534438',0xa18b76],['#a6a29a','#d2c9b8','#6b6861',0xb7b2a7],['#46545d','#788b92','#28343c',0x596a76],['#656969','#a8adaa','#41474b',0x82898a]];
 let facades,shops,roof;
 function ensureCityAtlases(){
  if(facades)return;
 facades=palettes.map(([stone,trim,dark],style)=>{
  const curs=style>=3,lit=Array.from({length:16},(_,i)=>rand(i+style*23,31)>.59);
  const windows=fn=>{for(let i=0;i<16;i++)fn(i%4*128,Math.floor(i/4)*128,i)};
  return skin(512,512,c=>{
   R(c,stone,0,0,512,512);
   if(!curs){for(let row=0;row<32;row++){const y=row*16;R(c,row%8===0?'#423e3a':'#5a55504d',0,y,512,row%8===0?2:1);for(let n=0;n<10;n++){const x=n*58-(row%2)*28;R(c,'#534e484c',x,y,1,16);R(c,'#ffffff0c',x+2,y+2,55,1)}}}
   for(let i=0;i<1300;i++){const x=rand(i,style)*512,y=rand(i,style+9)*512;R(c,i%2?'#ffffff0a':'#00000012',x,y,1+rand(i,7)*3,1+rand(i,9)*2)}
   windows((x,y,i)=>{if(curs){R(c,dark,x+5,y+5,118,118);R(c,trim,x+2,y+1,5,126);R(c,trim,x+121,y,5,128);R(c,trim,x,y+121,128,6)}else{R(c,dark,x+22,y+12,84,104);R(c,trim,x+19,y+8,90,104);R(c,'#3b3732',x+27,y+17,74,89);R(c,'#292d31',x+30,y+20,68,83);R(c,trim,x+15,y+108,99,7);R(c,'#383530',x+15,y+115,99,4);R(c,trim,x+18,y+4,92,7);}
    const a=curs?x+9:x+31,b=curs?y+8:y+21,w=curs?110:66,h=curs?110:81;
    const grad=c.createLinearGradient(a,b,a+w,b+h);grad.addColorStop(0,curs?'#9db4be':'#667883');grad.addColorStop(.4,'#40535c');grad.addColorStop(1,'#17272e');R(c,grad,a,b,w,h);
    if(lit[i]){R(c,'#c7af78',a+3,b+6,w-6,h-11);for(let row=0;row<6;row++)R(c,'#4e473533',a+3,b+8+row*(h-12)/6,w-6,2);R(c,'#453a2c88',a+w*.66,b+5,w*.30,h-10)}
    R(c,'#d7e5df35',a+3,b+4,w-6,3);R(c,trim,a+w/2-2,b,4,h);R(c,trim,a,b+h*.56,w,3);
    if(!curs){R(c,'#ffffff18',x+2,y+3,4,124);R(c,'#00000023',x+119,y+4,4,123);if(style===1||style===2){R(c,trim,x,y+125,128,3)}}
   });
  },c=>{R(c,'#000000',0,0,512,512);windows((x,y,i)=>{if(!lit[i])return;const a=curs?x+9:x+31,b=curs?y+8:y+21,w=curs?110:66,h=curs?110:81;R(c,i%3===0?'#c3d6c5':'#e5bc7b',a+3,b+6,w-6,h-11);R(c,'#18140f',a+w/2-2,b,4,h);R(c,'#241e17',a,b+h*.56,w,3);R(c,'#42392e',a+w*.72,b+5,w*.24,h-10)})},curs?48:20);
 });
 const names=['MILESTONE COFFEE','VIA MARKET','ATELIER 27','NORTHLINE BOOKS','RIVERSIDE BAKERY','OLIVE & STONE'];
 const signColors=['#315b46','#714239','#263a50','#4b4c36','#765336','#28606a'];
 shops=names.map((name,i)=>skin(512,256,c=>{const base=palettes[i%3];R(c,base[0],0,0,512,256);for(let y=0;y<256;y+=31)R(c,'#393b384d',0,y,512,2);R(c,base[1],0,0,512,8);R(c,base[2],0,8,512,57);R(c,signColors[i],10,14,492,40);R(c,'#c9b98b',12,15,488,2);c.textAlign='center';c.font='bold 27px Arial';c.fillStyle='#eee6c9';c.fillText(name,256,43);R(c,'#262d29',9,66,494,180);
  for(let bay=0;bay<3;bay++){const x=14+bay*163;R(c,base[1],x,68,155,174);R(c,'#263631',x+5,73,145,164);const grad=c.createLinearGradient(x,74,x,236);grad.addColorStop(0,'#e1c49b');grad.addColorStop(.55,'#8e7757');grad.addColorStop(1,'#38342f');R(c,grad,x+11,80,133,145);for(let k=0;k<6;k++){R(c,k%2?'#936b42':'#d6b37c',x+15+k*21,151+(k%2)*7,15,29);R(c,'#5b4735',x+15+k*21,180,15,4)}R(c,'#5d503b',x+11,193,133,5);R(c,'#293332',x+74,74,6,164);R(c,'#292f2b',x+5,126,145,5);R(c,'#b1cbc63a',x+13,83,130,6);R(c,'#454039',x+12,225,132,11);}
  R(c,base[1],0,242,512,14);},c=>{R(c,'#000000',0,0,512,256);R(c,signColors[i],10,14,492,40);c.fillStyle='#e2d4a9';c.textAlign='center';c.font='bold 27px Arial';c.fillText(name,256,43);for(let bay=0;bay<3;bay++){let x=14+bay*163;R(c,'#dca971',x+11,80,133,145);R(c,'#181d18',x+74,74,6,164);R(c,'#28251a',x+5,126,145,5)}},26));
 roof=skin(128,128,c=>{R(c,'#505252',0,0,128,128);for(let x=0;x<128;x+=32){R(c,'#3b3d3d',x,0,1,128);R(c,'#626565',x+1,0,1,128)}for(let i=0;i<400;i++)R(c,i%2?'#a0a0a018':'#00000025',rand(i,1)*128,rand(i,2)*128,2,2)});
 }
 const solid=WorldPBR.create('plaster',{vertexColors:true,roughness:.92,detail:.11,env:.22});const sectors=new Map();
 function makeSector(list,lod){if(lod<2)ensureCityAtlases();const groups=new Map(),obj=new THREE.Group(),color=new THREE.Color();
  function buffer(mat){let b=groups.get(mat);if(!b)groups.set(mat,b={p:[],uv:[],col:[]});return b}
  function quad(mat,p,w=1,h=1,c=0xffffff){const b=buffer(mat);color.set(c).convertSRGBToLinear();for(const i of [0,1,2,0,2,3]){b.p.push(...p[i]);b.uv.push(i===1||i===2?w:0,i>1?h:0);b.col.push(color.r,color.g,color.b)}}
  for(const [x,z,w,h,d,co,si,side,row] of list){const y0=th(x,z),r=rand(x,z),style=h>72?(r<.61?3:4):Math.floor(r*3),tone=palettes[style][3],shop=shops[Math.floor(rand(z,x)*shops.length)],F=(u,y,v)=>[x+u*co-v*si,y0+y,z+u*si+v*co];
   const face=(u,y,v,dir)=>dir===0?F(u,y,v):dir===1?F(v,y,-u):dir===2?F(-u,y,-v):F(-v,y,u);
   function block(u,y,v,sx,sy,sz,col,dir=0){const f=(a,b,c)=>face(u+a,y+b,v+c,dir),a=sx*.5,b=sy*.5,c=sz*.5,p=[f(-a,-b,c),f(a,-b,c),f(a,b,c),f(-a,b,c),f(-a,-b,-c),f(a,-b,-c),f(a,b,-c),f(-a,b,-c)];for(const q of [[0,1,2,3],[1,5,6,2],[5,4,7,6],[4,0,3,7],[3,2,6,7],[4,5,1,0]])quad(solid,q.map(i=>p[i]),1,1,col)}
   const corners=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
   if(lod===2){block(0,h/2,0,w,h,d,tone);if(h>75)block(0,h+3,0,w*.58,6,d*.66,0x697478);continue}
   const base=Math.min(4.5,h*.45);
   for(let dir=0;dir<4;dir++){const span=dir%2?d:w,v=(dir%2?w:d)/2,wall=(m,a,b,u,vv)=>quad(m,[face(-span/2,a,v,dir),face(span/2,a,v,dir),face(span/2,b,v,dir),face(-span/2,b,v,dir)],u,vv);
    wall(shop,0,base,Math.max(1,Math.round(span/8)),1);wall(facades[style],base,h,Math.max(1,Math.round(span/3.2))/4,Math.max(1,Math.round((h-base)/3.35))/4);
    if(lod===0){const trim=style>=3?0x9ca5a5:0xb8ac96;block(0,.27,v+.10,span+.18,.54,.24,0x88847b,dir);block(0,base+.05,v+.13,span+.36,.34,.32,trim,dir);block(0,h-.05,v+.15,span+.58,.42,.40,trim,dir);
     for(const edge of [-1,1])block(edge*(span/2-.23),(h+base)/2,v+.09,.51,h-base,.28,trim,dir);
     if(style<3&&h<56)for(let y=base+6.7;y<h-1;y+=10.05)block(0,y,v+.09,span,.17,.22,trim,dir);
     // Street-facing canvas awnings with segmented curved profile and contrasting valance.
     if(dir===0&&r>.18&&h<85){const bays=Math.max(1,Math.round(span/7.6)),bw=span/bays;for(let i=0;i<bays;i++){const u=-span/2+bw*(i+.5),aw=bw*.88,awning=[0x284d40,0x775044,0x33465a][Math.floor(r*3)];for(let j=0;j<4;j++){const a=j*Math.PI/8,b=(j+1)*Math.PI/8,v1=v+.10+1.25*Math.sin(a),v2=v+.10+1.25*Math.sin(b),y1=base-.94+.79*Math.cos(a),y2=base-.94+.79*Math.cos(b);quad(solid,[face(u-aw/2,y1,v1,dir),face(u+aw/2,y1,v1,dir),face(u+aw/2,y2,v2,dir),face(u-aw/2,y2,v2,dir)],1,1,awning)}block(u,base-1.03,v+1.34,aw,.20,.10,awning,dir)}}
    }
   }
   quad(roof,corners.map(([u,v])=>F(u,h,v)),Math.max(1,w/7),Math.max(1,d/7));
   if(h>72){const top=h>112?7.2:4.7,ww=r>.5?.70:.86,dd=r>.5?.72:.58;block(0,h+top*.5,0,w*ww,top,d*dd,0x798487);block(0,h+top+.85,0,w*.48,1.7,d*.48,0xaab4b4);if(r>.73)block(0,h+top+4,0,.4,6,.4,0x9ba2a3);if(lod===0)for(let dir=0;dir<4;dir++){const t=dir%2?w/2:d/2,span=dir%2?d:w;for(let height=base+15;height<h-8;height+=18)block(0,height,t+.10,span,.22,.21,0xadb4b5,dir)}}
   else if(lod===0){for(const e of [-1,1]){block(0,h+.37,e*d/2,w+.1,.74,.27,tone);block(e*w/2,h+.37,0,.27,.74,d+.1,tone)}block(w*.19,h+.72,-d*.20,2.4,1.44,2.1,0x717777);}
   if(lod===0&&r>.48&&h<72){block(w*.27,.72,d/2+2.05,.56,1.44,.56,0x42484a);block(w*.27,1.48,d/2+2.05,.63,.12,.63,0x747a7b);block(-w*.26,.48,d/2+1.85,2.1,.12,.47,0x655245);for(const u of [-w*.26-.78,-w*.26+.78])block(u,.23,d/2+1.85,.13,.46,.43,0x42494c);}
  }
  for(const [mat,b] of groups){const ge=new THREE.BufferGeometry();ge.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));ge.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));if(mat===solid)ge.setAttribute('color',new THREE.Float32BufferAttribute(b.col,3));ge.computeVertexNormals();ge.computeBoundingBox();const mesh=new THREE.Mesh(ge,mat);mesh.castShadow=lod===0;mesh.receiveShadow=lod<2;obj.add(mesh)}
  obj.userData.chunkBounds=new THREE.Box3().setFromObject(obj);return obj;
 }
 function register(list){for(const b of list){const key=Math.floor(b[0]/240)+','+Math.floor(b[1]/240);if(!sectors.has(key))sectors.set(key,[]);sectors.get(key).push(b)}for(const [key,a] of sectors){const [x,z]=key.split(',').map(n=>(+n+.5)*240);WorldStream.add({x,z,lo:0,hi:1450,city:true,build:lod=>makeSector(a,lod),release:g=>g.traverse(m=>{if(m.isMesh)m.geometry.dispose()})})}console.info('[City] '+list.length+' buildings in '+sectors.size+' streamed districts; three LODs.');}
 return {register,makeSector,sectors};
})();
City.register(blds);

    return {TownVisual,City,nm};
  }
  return {registerRoads,registerBuildings};
})();
