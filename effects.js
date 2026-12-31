/* Motor Odyssey: lightweight, speed-dependent peripheral motion blur.
   One off-screen scene render and one full-screen pass. No extra libraries. */
const DriveFX = (() => {
  function create(renderer) {
    const dim = new THREE.Vector2();
    const uniforms = {
      tDiffuse: {value:null},
      strength: {value:0},
      aspect: {value:1}
    };
    const screen = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    const material = new THREE.ShaderMaterial({
      uniforms,
      depthTest:false,depthWrite:false,toneMapped:false,
      vertexShader:`
        varying vec2 uv0;
        void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}
      `,
      fragmentShader:`
        uniform sampler2D tDiffuse;
        uniform float strength,aspect;
        varying vec2 uv0;
        void main(){
          vec3 sharp=texture2D(tDiffuse,uv0).rgb;
          // The centre of expansion is near the road's horizon.
          vec2 d=uv0-vec2(.5,.55);
          // Keep the entire central chase-car silhouette and its immediate surroundings sharp.
          // Aspect scaling is deliberately bounded for portrait screens.
          float aw=clamp(aspect,0.8,2.0);
          vec2 carUV=(uv0-vec2(.5,.36))/vec2(clamp(.34/aw,.20,.32),.25);
          float preserve=smoothstep(.86,1.45,length(carUV));
          float edge=smoothstep(.18,.57,length(d*vec2(1.,.92)));
          float amount=strength*edge*preserve;
          if(amount<.015){gl_FragColor=linearToOutputTexel(vec4(sharp,1.));return;}
          // Inward taps create outward streaks; avoid aggressive full-screen smearing.
          vec2 shift=d*(amount*.075);
          vec3 trail=sharp*.24;
          trail+=texture2D(tDiffuse,clamp(uv0-shift*.17,vec2(.001),vec2(.999))).rgb*.20;
          trail+=texture2D(tDiffuse,clamp(uv0-shift*.33,vec2(.001),vec2(.999))).rgb*.17;
          trail+=texture2D(tDiffuse,clamp(uv0-shift*.50,vec2(.001),vec2(.999))).rgb*.14;
          trail+=texture2D(tDiffuse,clamp(uv0-shift*.67,vec2(.001),vec2(.999))).rgb*.11;
          trail+=texture2D(tDiffuse,clamp(uv0-shift*.83,vec2(.001),vec2(.999))).rgb*.08;
          trail+=texture2D(tDiffuse,clamp(uv0-shift,vec2(.001),vec2(.999))).rgb*.06;
          gl_FragColor=linearToOutputTexel(vec4(mix(sharp,trail,smoothstep(.015,.55,amount)),1.));
        }
      `
    });
    const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);quad.frustumCulled=false;screen.add(quad);
    let target=null,failed=false;
    const sync=()=>{
      renderer.getDrawingBufferSize(dim);
      const w=Math.max(1,Math.floor(dim.x)),h=Math.max(1,Math.floor(dim.y));
      uniforms.aspect.value=w/h;
      if(!target){
        const MSAA=renderer.capabilities?.isWebGL2&&THREE.WebGLMultisampleRenderTarget;
        const Target=MSAA?THREE.WebGLMultisampleRenderTarget:THREE.WebGLRenderTarget;
        target=new Target(w,h,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,depthBuffer:true,stencilBuffer:false});
        if(MSAA)target.samples=2;
        // Scene passes use linear display-referred ACES output; only the final quad encodes it.
        target.texture.encoding=THREE.LinearEncoding;
        target.texture.generateMipmaps=false;
        uniforms.tDiffuse.value=target.texture;
      }else if(target.width!==w||target.height!==h)target.setSize(w,h);
    };
    function render(scene,view,s){
      if(failed||s<.025){renderer.render(scene,view);return;}
      try{
        sync();uniforms.strength.value=s;
        renderer.setRenderTarget(target);renderer.render(scene,view);
        renderer.setRenderTarget(null);renderer.render(screen,camera);
      }catch(e){
        // Safe fallback if a device cannot allocate the motion-blur target.
        failed=true;renderer.setRenderTarget(null);target?.dispose();target=null;
        console.warn('[DriveFX] Motion blur unavailable; direct rendering restored.',e);
        renderer.render(scene,view);
      }
    }
    function dispose(){target?.dispose();material.dispose();screen.children[0].geometry.dispose();}
    return {render,dispose};
  }
  return {create};
})();
