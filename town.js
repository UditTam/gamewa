/* Motor Odyssey: deterministic streets, plots and residential architecture.
   Loads after Three.js and before the main game script. No external assets. */
const Town = (() => {
  'use strict';
  const DEFAULTS = {
    seed: 7341, townSpacing: 96, metroSpacing: 170,
    townDensity: 0.91, metroDensity: 0.92
  };
  const cfg = {...DEFAULTS};
  const PI = Math.PI, clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  const rng = seed => {let n = seed % 2147483647; return () => (n=n*16807%2147483647)/2147483647;};
  const hash = (x,z) => {const a=Math.sin(x*127.1+z*311.7)*43758.5453;return a-Math.floor(a);};
  const home = (x,z,p=0) => x>1450-p&&x<1575+p&&z>-562-p&&z<-448+p;
  const profiles = {
    'Harbour town': {angle:.29, sx:1.04, sz:.75, lobes:[[.28,-.38,.67],[-.51,.13,.61]], walls:[0xe6d7bd,0xb9c7bc,0xcfa88c,0xe4cfa4,0xd3c0ab], roofs:[0xa45137,0x985e46,0x634d47], shutter:0x42675d},
    'Old town': {angle:-.38,sx:1.04,sz:.78,lobes:[[.45,.15,.65],[-.35,-.3,.55]],walls:[0xddcdb3,0xe7d9c5,0xd1ae8d,0xc68a73,0xc2b6ab],roofs:[0x994f36,0x805449,0xb46a4f],shutter:0x43564f},
    'Forest town': {angle:.55,sx:.86,sz:1.02,lobes:[[.25,.25,.68],[-.28,-.56,.55]],walls:[0xd8c6ae,0xba9d85,0xd5d4c8,0xa9b1a1,0xc9a975],roofs:[0x65514a,0x785344,0x8c5c42],shutter:0x3e5443},
    'Downtown': {angle:.12,sx:1.12,sz:.76,lobes:[[.65,.17,.71],[-.36,-.22,.67]]},
    'Midtown': {angle:.12,sx:1.34,sz:.76,lobes:[[-.65,-.08,.72],[.64,.12,.76]]},
    'Point district': {angle:.12,sx:1.17,sz:.8,lobes:[[-.58,.1,.76],[.35,-.29,.63]]}
  };
  const profile = d => profiles[d[5]] || profiles['Old town'];
  function depth(d,x,z){
    const p=profile(d),c=Math.cos(p.angle),s=Math.sin(p.angle);
    const u=((x-d[0])*c+(z-d[1])*s)/d[2],v=(-(x-d[0])*s+(z-d[1])*c)/d[2];
    let a=Math.hypot(u/p.sx,v/p.sz);
    for(const [lx,lz,r] of p.lobes)a=Math.min(a,Math.hypot(u-lx,v-lz)/r);
    const rough=.07*Math.sin(u*8+v*5)+.055*Math.cos(v*10-u*3);
    return a+rough;
  }
  function district(DIST,x,z,kind){
    let best,score=1.04;
    for(const d of DIST){if(kind&&d[6]!==kind||d[6]==='m'&&z>=2340)continue;
      const t=depth(d,x,z);
      // Prefer the nearest actual centre where adjacent district envelopes overlap.
      const k=t+.18*Math.hypot(x-d[0],z-d[1])/d[2];
      if(t<1.04&&k<score){score=k;best=d;}
    }
    return best;
  }
  function roads(E){
    const {DIST,path,water,segs}=E;
    const random=rng(cfg.seed),between=(a,b)=>a+(b-a)*random();
    const original=segs.slice();
    const valid=(x,z)=>Math.abs(x)<2900&&Math.abs(z)<2340&&!water(x,z)&&!home(x,z,22);
    const link=(a,b,hw)=>{
      // Sample the whole street, not just its endpoints.
      for(let t=0;t<=1;t+=.08){const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
        if(!valid(x,z)||water(x+hw,z)||water(x-hw,z)||water(x,z+hw)||water(x,z-hw))return false;
      }
      return true;
    };
    path([[1380,-425],[1450,-443],[1512,-443],[1590,-443],[1690,-415]],5);
    // Local networks: irregularly spaced, rotated and warped linked blocks.
    // The full metro shares a single lattice; residential towns have distinct orientations.
    const areas=[...DIST.filter(d=>d[6]==='t'),DIST.find(d=>d[5]==='Midtown')].filter(Boolean);
    for(const d of areas){
      const metro=d[6]==='m',p=profile(d),gap=metro?cfg.metroSpacing:cfg.townSpacing;
      const cx=metro?0:d[0],cz=metro?1660:d[1],a=p.angle,c=Math.cos(a),s=Math.sin(a);
      const n=metro?Math.ceil(2400/gap):Math.ceil(d[2]*1.45/gap),m=metro?Math.ceil(890/gap):n;
      const us=[0],vs=[0];
      for(let i=1;i<=n;i++)us[i]=us[i-1]+gap*between(.76,1.25);
      for(let i=-1;i>=-n;i--)us[i]=us[i+1]-gap*between(.76,1.25);
      for(let j=1;j<=m;j++)vs[j]=vs[j-1]+gap*between(.72,1.30);
      for(let j=-1;j>=-m;j--)vs[j]=vs[j+1]-gap*between(.72,1.30);
      const nodes=new Map();
      for(let i=-n;i<=n;i++)for(let j=-m;j<=m;j++){
        const u=us[i]+Math.sin(j*.52+i*.24)*gap*.23+between(-.09,.09)*gap;
        const v=vs[j]+Math.sin(i*.68-j*.21)*gap*.25+between(-.09,.09)*gap;
        const x=cx+u*c-v*s,z=cz+u*s+v*c;
        const own=district(DIST,x,z,metro?'m':'t');
        if(!valid(x,z)||!own||(!metro&&own!==d))continue;
        // A few peripheral dead ends and discontinuities; leave the core connected.
        if(depth(own,x,z)>.81&&random()<.13)continue;
        nodes.set(i+','+j,[x,z]);
      }
      for(const axis of [0,1]){
        for(let i=axis?-m:-n;i<=(axis?m:n);i++){
          let run=[];
          const width=metro?(i%4===0?10:6.8):(i%5===0?6.2:3.8+between(0,.75));
          const flush=()=>{if(run.length>1)path(run,width);run=[];};
          for(let j=axis?-n:-m;j<=(axis?n:m);j++){
            const q=nodes.get(axis?j+','+i:i+','+j);
            if(!q){flush();continue;}
            if(run.length&&!link(run[run.length-1],q,width))flush();
            if(run.length&&depth(district(DIST,...q,metro?'m':'t')||d,...q)>.76&&random()<.08)flush();
            run.push(q);
          }
          flush();
        }
      }
      // Tie a few local junctions into the pre-existing highway/arterial network.
      let connections=0;
      const candidates=[...nodes.values()].sort((a,b)=>Math.hypot(a[0]-cx,a[1]-cz)-Math.hypot(b[0]-cx,b[1]-cz));
      const used=[];
      for(const q of candidates){
        if(connections>=8||used.some(p=>Math.hypot(p[0]-q[0],p[1]-q[1])<160))continue;
        let target,dist=100;
        for(const [a,b,, ,mud] of original){if(mud||a.e>0.1||b.e>0.1)continue;
          const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((q[0]-a.x)*dx+(q[1]-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
          const x=a.x+dx*t,z=a.z+dz*t,dd=Math.hypot(x-q[0],z-q[1]);
          if(dd<dist){dist=dd;target=[x,z];}
        }
        if(target&&dist>12&&link(q,target,4.2)){path([q,target],4.2);used.push(q);connections++;}
      }
    }
  }

  // Spatial lookup and oriented rectangles keep plots clear of intersections,
  // other buildings, water and the player's existing residence.
  function spatial(size=48) {
    const cells=new Map();
    function keys(x,z,r,fn){for(let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++)for(let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++)fn(i+','+j);}
    return {add(o,x,z,r){keys(x,z,r,k=>{if(!cells.has(k))cells.set(k,[]);cells.get(k).push(o);});},
      query(x,z,r){const out=new Set();keys(x,z,r,k=>{for(const o of cells.get(k)||[])out.add(o);});return out;}};
  }
  function overlaps(a,b,pad=.5){
    const dx=b.x-a.x,dz=b.z-a.z;
    for(const [c,s] of [[a.c,a.s],[-a.s,a.c],[b.c,b.s],[-b.s,b.c]]){
      const ext=o=>Math.abs(c*o.c+s*o.s)*o.w/2+Math.abs(-c*o.s+s*o.c)*o.d/2;
      if(Math.abs(dx*c+dz*s)>=ext(a)+ext(b)+pad)return false;
    }
    return true;
  }
  function segmentHits(o,g,pad){
    const [a,b,hw]=g,halfW=o.w/2+hw+pad,halfD=o.d/2+hw+pad;
    const local=p=>[(p.x-o.x)*o.c+(p.z-o.z)*o.s,-(p.x-o.x)*o.s+(p.z-o.z)*o.c];
    const A=local(a),B=local(b);let lo=0,hi=1;
    for(let i=0;i<2;i++){const h=i?halfD:halfW,d=B[i]-A[i];
      if(Math.abs(d)<1e-8){if(Math.abs(A[i])>h)return false;continue;}
      let a=(-h-A[i])/d,b=(h-A[i])/d;if(a>b)[a,b]=[b,a];lo=Math.max(lo,a);hi=Math.min(hi,b);if(lo>hi)return false;}
    return true;
  }
  function plots(E,kind){
    const {DIST,lines,segs,water,th,squares=[]}=E,metro=kind==='m';
    const random=rng(cfg.seed+(metro?831:121)),r=(a,b)=>a+(b-a)*random(),pick=a=>a[Math.floor(random()*a.length)];
    const streets=spatial(),occupied=spatial(),out=[];
    for(const g of segs){const [a,b,hw]=g;streets.add(g,(a.x+b.x)/2,(a.z+b.z)/2,Math.hypot(a.x-b.x,a.z-b.z)/2+hw);}
    const clear=o=>{
      const rad=Math.hypot(o.w,o.d)/2,margin=.7;
      if(home(o.x,o.z,rad+8)||squares.some(([x,z])=>Math.abs(o.x-x)<35+rad&&Math.abs(o.z-z)<35+rad))return false;
      for(const a of [-1,0,1])for(const b of [-1,0,1]){
        const x=o.x+a*o.c*(o.w/2+margin)-b*o.s*(o.d/2+margin);
        const z=o.z+a*o.s*(o.w/2+margin)+b*o.c*(o.d/2+margin);
        if(water(x,z)||Math.abs(x)>2890||z>=2335||z<-2890)return false;}
      for(const g of streets.query(o.x,o.z,rad+25)){if(segmentHits(o,g,1.25))return false;}
      for(const p of occupied.query(o.x,o.z,rad+5))if(overlaps(o,p,metro?1.5:.45))return false;
      return true;
    };
    // Place road-facing lots continuously, then fill occasional secondary plots.
    const eligible=lines.filter(q=>!q.mud&&q.some(p=>district(DIST,p.x,p.z,kind)&&p.e<.2));
    // Local streets are preferred to enormous highway frontage.
    eligible.sort((a,b)=>a.hw-b.hw);
    for(const q of eligible)for(const side of [-1,1]){
      let next=r(0,8),distance=0;
      for(let i=1;i<q.length;i++){
        const a=q[i-1],b=q[i],len=Math.hypot(b.x-a.x,b.z-a.z);if(len<.01)continue;
        while(next<=distance+len){
          const t=clamp((next-distance)/len,0,1),x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
          next+=metro?5.5:3.0;
          const area=district(DIST,x,z,kind);
          if(!area||a.e>.2||b.e>.2)continue;
          const zone=depth(area,x,z),noise=hash(Math.floor(x/65),Math.floor(z/65));
          if(zone>.69&&noise<.10)continue; // small parks and breaks in the fringe
          const density=metro?cfg.metroDensity:cfg.townDensity;
          if(random()>density*(zone>.85?.72:1))continue;
          const nx=(a.nx+b.nx)/2,nz=(a.nz+b.nz)/2,nn=Math.hypot(nx,nz)||1;
          const c=nz/nn,s=-nx/nn;
          let type,w,d,setback,floors;
          if(metro){
            const core=Math.max(0,1-Math.hypot(x-area[0],z-area[1])/(area[2]*.74));
            type=core>.58&&random()<.65?'tower':'urban';
            w=type==='tower'?r(23,38):r(16,28);d=type==='tower'?r(21,35):r(15,27);setback=r(5,8);
            floors=type==='tower'?Math.round(r(13,Math.max(14,area[4]/3.5))* (.74+.36*core)):Math.round(r(3,10+core*6));
          }else{
            type=zone<.53?pick(['terrace','terrace','apartment','shop','villa']):zone<.82?pick(['terrace','villa','villa','cottage','apartment']):pick(['cottage','villa','villa']);
            if(type==='terrace'){w=r(7.5,10.5);d=r(10,13);setback=r(3.2,4.2);floors=random()<.62?3:2;}
            else if(type==='apartment'||type==='shop'){w=r(13,19);d=r(11,15);setback=r(3.5,4.6);floors=type==='shop'?3:Math.floor(r(3,5));}
            else if(type==='villa'){w=r(9.5,14);d=r(9,12);setback=r(5,7.5);floors=random()<.8?2:1;}
            else{w=r(7.5,10);d=r(7,10);setback=r(5.5,8);floors=random()<.6?2:1;}
          }
          const offset=q.hw+setback+d/2,px=x+nx/nn*offset*side,pz=z+nz/nn*offset*side;
          // Establish +Z local facade toward the road, for either side.
          const o={x:px,z:pz,w,d,c:-c*side,s:-s*side,side,row:0,type,floors,area,zone,setback,roadX:x,roadZ:z};
          if(district(DIST,px,pz,kind)!==area||!clear(o))continue;
          const floor=th(px,pz);
          if(Math.abs(floor-th(x,z))>5)continue;
          occupied.add(o,px,pz,Math.hypot(w,d)/2);out.push(o);
          next+=w*.62+(metro?4:type==='terrace'?.1:1.5);
        }
        distance+=len;
      }
    }
    return {out,occupied,streets,clear};
  }

  function metroLots(E){
    const {out}=plots(E,'m');
    const random=rng(cfg.seed+21);
    return out.map(o=>[o.x,o.z,o.w,o.floors*3.35+random()*2,o.d,o.c,o.s,-1,o.type==='tower'?1:0]);
  }

  function build(E){
    const {DIST,th,lot,bxAdd,addSolid,add,unit,dmat,HI,water}=E;
    const random=rng(cfg.seed+991),r=(a,b)=>a+(b-a)*random(),pick=a=>a[Math.floor(random()*a.length)];
    const {out,occupied,streets}=plots(E,'t');
    const body=[],details=[],windows=[],doors=[],shops=[],leaf=[],roofG=[],roofH=[],gable=[],yard=[];
    const roofMaterial=dmat.clone();roofMaterial.side=THREE.DoubleSide;
    const gableMaterial=dmat.clone();gableMaterial.side=THREE.DoubleSide;
    // Subtle terracotta tile courses and plaster grain, generated once.
    function surfaceMap(tile){
      const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
      const ctx=canvas.getContext('2d'),noise=rng(cfg.seed+(tile?41:94));
      ctx.fillStyle=tile?'#ddd8d2':'#eeeae4';ctx.fillRect(0,0,256,256);
      if(tile){for(let row=0;row<14;row++){
        const y=row*256/14;
        for(let col=-1;col<14;col++){
          const x=col*256/13+(row%2)*9,v=194+Math.floor(noise()*45);
          ctx.fillStyle='rgb('+v+','+v+','+v+')';ctx.fillRect(x+1,y+1,19,17);
          ctx.fillStyle='#77736d';ctx.fillRect(x+1,y+16,19,1);
          ctx.fillStyle='#eee8df';ctx.fillRect(x+2,y+2,1.3,14);
        }
      }}else for(let i=0;i<2400;i++){
        const v=216+Math.floor(noise()*32);ctx.fillStyle='rgb('+v+','+v+','+v+')';
        ctx.fillRect(noise()*256,noise()*256,1+noise()*3,1+noise()*3);
      }
      const t=new THREE.CanvasTexture(canvas);t.anisotropy=4;return t;
    }
    roofMaterial.map=surfaceMap(true);
    const stuccoMaterial=dmat.clone();stuccoMaterial.map=surfaceMap(false);
    if(HI){roofMaterial.bumpMap=roofMaterial.map;roofMaterial.bumpScale=.035;stuccoMaterial.bumpMap=stuccoMaterial.map;stuccoMaterial.bumpScale=.015;}
    function geometry(tris){const pos=[],uv=[];for(const tri of tris)for(const p of tri){pos.push(...p);uv.push(p[0]+.5,p[2]+.5);}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;}
    const A=[-.5,0,.5],B=[.5,0,.5],C=[.5,0,-.5],D=[-.5,0,-.5],P=[-.5,1,0],Q=[.5,1,0],L=[-.26,1,0],R=[.26,1,0];
    const gableRoof=geometry([[A,B,Q],[A,Q,P],[C,D,P],[C,P,Q]]);
    const gableEnds=geometry([[D,A,P],[B,C,Q]]);
    const hipRoof=geometry([[A,B,R],[A,R,L],[C,D,L],[C,L,R],[D,A,L],[B,C,R]]);
    const plane=new THREE.PlaneGeometry(1,1);
    // Small hand-drawn procedural façade atlas: shading, mullions, frames,
    // reflected sky, shutters and shop awnings without per-window draw calls.
    function facade(kind){
      const c=document.createElement('canvas');c.width=128;c.height=256;const x=c.getContext('2d');x.scale(1,256/192);
      const fill=(col,a,b,w,h)=>{x.fillStyle=col;x.fillRect(a,b,w,h);};
      const glass=(a,b,w,h)=>{const g=x.createLinearGradient(0,b,0,b+h);g.addColorStop(0,'#91aebc');g.addColorStop(.4,'#526e7f');g.addColorStop(1,'#24343d');fill(g,a,b,w,h);
        fill('#d2dee0aa',a+5,b+8,w-10,3);fill('#c2c1b6',a+w/2-2,b,4,h);fill('#c2c1b6',a,b+h/2-2,w,4);};
      if(kind==='window'){
        fill('#7b746a',3,4,122,184);fill('#ded8ca',6,6,116,174);fill('#b7b2a8',12,12,104,161);glass(17,17,94,152);
        fill('#ebe4d6',0,174,128,12);fill('#766e65',0,186,128,6);
      }else if(kind==='door'){
        fill('#b5ada0',1,0,126,192);fill('#ded3bd',7,4,114,188);fill('#4d4439',14,12,100,180);
        fill('#786450',22,19,84,169);glass(30,26,68,72);fill('#544637',28,110,72,65);fill('#a98f60',91,108,5,14);
      }else{
        fill('#81766c',0,0,128,192);fill('#ded2c3',2,5,124,187);fill('#35444a',6,10,116,172);glass(11,52,106,119);fill('#4a514b',9,11,110,33);
        for(let i=0;i<6;i++)fill(i%2?'#bfa17e':'#586f65',3+i*21,45,21,15);fill('#b0a79b',0,182,128,10);
      }
      const t=new THREE.CanvasTexture(c);t.anisotropy=4;
      const m=new THREE.MeshPhongMaterial({map:t,color:0xffffff,specular:0x242424,shininess:18,side:THREE.DoubleSide});m.userData.noCastShadow=true;return m;
    }
    const winMat=facade('window'),doorMat=facade('door'),shopMat=facade('shop');
    const foliage=new THREE.IcosahedronGeometry(.5,1);
    const trunk=new THREE.CylinderGeometry(.65,1,1,7);
    const treeParts=[];
    const tree=(x,z,size)=>{const y=th(x,z);treeParts.push([x,z,y+size*.7,.30*size,1.4*size,.30*size,0,0x6a5641]);
      leaf.push([x,z,y+size*1.65,1.9*size,2.4*size,1.9*size,r(0,PI),pick([0x486739,0x587a42,0x637b42,0x3c5634])]);addSolid(x,z,.25*size,1.5*size);};
    for(const o of out){
      const {x,z,w,d,c,s,area,type,floors,zone,setback}=o,p=profile(area),yaw=-Math.atan2(s,c),base=th(x,z),h=floors*2.82+r(.2,.52);
      const wall=pick(p.walls),roof=pick(p.roofs),trim=pick([0xddd4c6,0xc7bba7,0xe2ddd1]),stone=0xa79c8c;
      const at=(u,v)=>[x+u*c-v*s,z+u*s+v*c];
      const put=(list,u,yy,v,a,b,dep,col,turn=0)=>{const [px,pz]=at(u,v);list.push([px,pz,base+yy,a,b,dep,yaw+turn,col]);};
      const flatRoof=type==='apartment'&&random()<.7||type==='shop'&&random()<.45||type==='villa'&&random()<.13;
      const rise=clamp(d*r(.19,.28),1.8,3.8),eave=type==='terrace'?.25:.62;
      put(body,0,h/2-.38,0,w,h+.76,d,wall);
      put(body,0,.16,0,w+.12,.65,d+.12,stone);
      put(details,0,h-.05,0,w+.25,.22,d+.25,trim);
      if(flatRoof){
        put(body,0,h+.1,0,w+.35,.22,d+.35,0x74716a);
        for(const e of [-1,1]){put(body,0,h+.49,e*d/2,w+.35,.85,.23,wall);put(body,e*w/2,h+.49,0,.23,.85,d+.35,wall);}
        put(body,w*.22,h+.78,-d*.20,1.4,1.1,1.8,0x91918b);
      }else{
        if(random()<.66||type==='terrace'){put(roofG,0,h,0,w+eave,rise,d+eave,roof);put(gable,0,h,0,w,rise,d,wall);}
        else put(roofH,0,h,0,w+eave,rise,d+eave,roof);
        if(random()<.7){put(details,w*.23,h+rise*.70,-d*.14,.55,1.6,.65,0xa77b64);put(details,w*.23,h+rise*.70+.85,-d*.14,.72,.13,.82,0x66544a);}
      }
      const ornate=type==='terrace'||type==='shop'||type==='apartment';
      // Facades face road, rear and both exposed sides. Window sizes stay in metres.
      for(let face=0;face<4;face++){
        const front=face===0,side=face%2===1,span=side?d:w,offset=(side?w:d)/2;
        const bays=Math.max(1,Math.round(span/(front?3.0:4.15))),bw=span/bays;
        const loc=(u,v)=>face===0?[u,v]:face===1?[v,-u]:face===2?[-u,-v]:[-v,u];
        const panel=(list,u,yy,v,a,b,col)=>{const [uu,vv]=loc(u,v);put(list,uu,yy,vv,a,b,1,col,face*PI/2);};
        const box=(list,u,yy,v,a,b,dep,col)=>{const [uu,vv]=loc(u,v);put(list,uu,yy,vv,a,b,dep,col,face*PI/2);};
        const entry=Math.floor(bays/2);
        for(let f=0;f<floors;f++){
          for(let i=0;i<bays;i++){
            const u=-span/2+bw*(i+.5),yy=1.60+f*2.82,ww=Math.min(1.43,bw*.66);
            if(f===0&&front&&type==='shop'){
              panel(shops,u,1.57,offset+.025,bw*.94,2.7,0xffffff);continue;
            }
            if(f===0&&front&&i===entry){
              panel(doors,u,1.16,offset+.026,Math.min(1.45,bw*.72),2.32,0xffffff);
              box(details,u,.22,offset+.35,1.75,.22,.75,stone);
              if(type==='villa'||type==='cottage')box(details,u,2.65,offset+.42,2.05,.17,.92,roof);
              continue;
            }
            panel(windows,u,yy,offset+.025,ww,1.64,0xffffff);
            if(front&&ornate){
              box(details,u,yy-.86,offset+.085,ww+.2,.10,.26,trim);
              if(f>0&&i===entry&&random()<.66){
                box(details,u,yy-.82,offset+.53,bw*.9,.17,1.04,stone);
                box(details,u,yy-.15,offset+1.01,bw*.89,.065,.09,0x424642);
                for(const e of [-1,0,1])box(details,u+e*bw*.4,yy-.49,offset+1.01,.07,.63,.07,0x424642);
              }
            }else if(front&&!ornate&&random()<.6){
              for(const e of [-1,1])box(details,u+e*(ww/2+.18),yy,offset+.055,.32,1.58,.08,p.shutter);
            }
          }
          if(ornate&&f>0&&front)box(details,0,f*2.82+.24,offset+.035,span,.13,.14,trim);
        }
      }
      // Individual plots, paved access paths and compact landscaped setbacks.
      lot(x,z,w+.3,d+.3,yaw,flatRoof?'#8c8a83':'#8b7967');
      bxAdd(x,z,w,d,c,s);
      if(!ornate){
        const front=d/2,depthY=Math.min(3.0,setback-2.7);
        const [px,pz]=at(0,front+depthY/2);
        const [gx,gz]=at(0,front+depthY/2);
        lot(gx,gz,w+.5,depthY,yaw,'#718351');
        lot(px,pz,1.7,depthY+1,yaw,'#b3aca0');
        for(const e of [-1,1]){
          put(yard,e*(w*.25+.35),.47,front+depthY,w*.5-.8,.92,.35,0x77835e);
          if(random()<.5)put(yard,e*(w*.25+.35),.2,front+depthY+.13,w*.5-.8,.42,.25,stone);
        }
      }
      if(type==='villa'&&random()<.4){
        const [tx,tz]=at(w*.33,d/2+2);
        if(!water(tx,tz))tree(tx,tz,r(.75,1.25));
      }
    }
    // Trees only in genuinely unused plots, never across roads or buildings.
    const seen=new Set();
    for(const d of DIST.filter(a=>a[6]==='t')){
      const [cx,cz,rad]=d;
      for(let i=cx-rad*1.2;i<cx+rad*1.2;i+=20)for(let j=cz-rad*1.2;j<cz+rad*1.2;j+=20){
        const x=i+r(-5,5),z=j+r(-5,5),key=Math.floor(x/15)+','+Math.floor(z/15);
        if(seen.has(key)||district(DIST,x,z,'t')!==d||water(x,z)||home(x,z,12)||random()>.56)continue;
        const o={x,z,w:4,d:4,c:1,s:0};
        if([...occupied.query(x,z,5)].some(b=>overlaps(o,b,2))||[...streets.query(x,z,15)].some(g=>segmentHits(o,g,2.5)))continue;
        if(E.squares?.some(([sx,sz])=>Math.hypot(sx-x,sz-z)<38))continue;
        seen.add(key);tree(x,z,r(1.0,2.1));
      }
    }
    const far=HI?820:520,detail=HI?220:135,faces=HI?480:300;
    add(unit,stuccoMaterial,body,200,0,far,true);
    add(gableRoof,roofMaterial,roofG,200,0,far,true);add(hipRoof,roofMaterial,roofH,200,0,far,true);add(gableEnds,gableMaterial,gable,200,0,far,true);
    add(unit,dmat,details.concat(yard),150,0,detail,true);
    add(plane,winMat,windows,180,0,faces,true);add(plane,doorMat,doors,180,0,faces,true);add(plane,shopMat,shops,180,0,faces,true);
    add(trunk,dmat,treeParts,200,0,far,true);add(foliage,dmat,leaf,200,0,far,true);
    console.info('[Town] residential buildings:',out.length,'windows:',windows.length,'trees:',leaf.length);
    return {buildings:out.length,windows:windows.length};
  }
  return {roads,build,metroLots,district,depth,config:cfg};
})();
