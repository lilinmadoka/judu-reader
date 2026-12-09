"use strict";

const relaxPrecision = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

const relaxCamera = `
uniform vec2 uEye;
uniform vec2 uAim;
uniform vec2 uLens;
vec3 relaxRot(vec3 p) {
  vec2 c=cos(uAim),s=sin(uAim);
  vec3 v=vec3(c.x*p.x-s.x*p.z,p.y,s.x*p.x+c.x*p.z);
  return vec3(v.x,c.y*v.y-s.y*v.z,s.y*v.y+c.y*v.z);
}
vec3 relaxRay(vec2 clip) {
  vec3 v=vec3(clip/uLens,1.0);
  vec2 c=cos(uAim),s=sin(uAim);
  v=vec3(v.x,c.y*v.y+s.y*v.z,-s.y*v.y+c.y*v.z);
  return vec3(c.x*v.x+s.x*v.z,v.y,-s.x*v.x+c.x*v.z);
}
vec4 relaxProject(vec3 world) {
  vec3 v=relaxRot(world-vec3(uEye,0.0));
  // Match depth-test range to encoded optical depth, while retaining a near plane.
  float depth=(56.35*v.z-39.2)/55.65;
  return vec4(v.xy*uLens,depth,v.z);
}
`;

const relaxScreenVertex = `
attribute vec2 aClip;
varying vec2 vClip;
void main() { vClip=aClip; gl_Position=vec4(aClip,0.0,1.0); }
`;

// A calibrated photo surface. Multiplying by z preserves the centre-view photograph.
const relaxBackdropVertex = `
attribute vec3 aPhotoPoint;
attribute vec3 aPhotoSample;
uniform vec2 uPlate;
varying vec2 vPhotoUV;
varying float vDistance;
varying float vWater;
void main() {
  vPhotoUV=aPhotoSample.xy;
  vWater=aPhotoSample.z;
  float z=1.0/mix(1.0/38.0,1.0/6.4,aPhotoPoint.z);
  vec2 plane=(aPhotoPoint.xy*2.0-1.0)*vec2(1.0,-1.0)*uPlate;
  gl_Position=relaxProject(vec3(plane*z,z));
  vDistance=smoothstep(4.0,28.0,z);
}
`;
const relaxBackdropFragment = `
uniform sampler2D uPhoto;
uniform float uTime;
varying vec2 vPhotoUV;
varying float vDistance;
varying float vWater;
void main() {
  vec2 uv=vPhotoUV;
  if (vWater>0.0) {
    float wave=sin(uv.y*163.0+uv.x*12.0-uTime*.92);
    float ripple=sin(uv.y*311.0-uv.x*22.0-uTime*1.37);
    uv+=vWater*vec2(.0016*wave+.0007*ripple,.0011*ripple);
  }
  gl_FragColor=vec4(texture2D(uPhoto,uv).rgb,mix(.43,.95,vDistance));
}
`;

// Row-major 65 x 49 relative inverse-depth samples, baked from each displayed photo.
function makeRelaxPhotoSurface(encoded,scene) {
  const depth=atob(encoded), columns=65, rows=49;
  if (depth.length!==rows*columns) throw new Error("Invalid window scene depth grid");
  const strip=[];
  function depthAt(x,v) {
    const y=Math.min(rows-1,Math.max(0,v*(rows-1))), i=Math.floor(y);
    const a=depth.charCodeAt(i*columns+x), b=depth.charCodeAt(Math.min(i+1,rows-1)*columns+x);
    return (a+(b-a)*(y-i))/255;
  }
  function band(rowCount,vertex) {
    for (let y=0;y<rowCount;y++) {
      const first=vertex(0,y/rowCount);
      if (strip.length) strip.push(...strip.slice(-6),...first);
      for (let x=0;x<columns;x++) strip.push(...vertex(x,y/rowCount),...vertex(x,(y+1)/rowCount));
    }
  }
  if (scene==="courtyard") {
    // Upper silhouette of the moss wall, fern banks and path entrance in this photo.
    // The two meshes share a silhouette in the centre view, but have different depths.
    const ridge=[.313,.331,.349,.363,.384,.428,.448,.465,.474,.472,.501,.541,.539,.490,.476,.478,.490];
    function profile(x) {
      const u=x/(columns-1), k=x/4, i=Math.floor(k);
      const edge=ridge[i]+(ridge[Math.min(i+1,16)]-ridge[i])*(k-i);
      const banks=Math.min(1,Math.abs(u-.725)*4.0);
      return {u,edge,base:depthAt(x,edge),banks};
    }
    band(28,(x,t)=>{
      const {u,edge,base,banks}=profile(x);
      // Extend adjacent distant scenery under the wall to cover the strip revealed by a lean.
      const v=t<=.875 ? edge*t/.875 : edge+(t-.875)*.48;
      const sampleV=v<=edge ? v : Math.max(0,2*edge-v);
      const far=Math.min(depthAt(x,sampleV),Math.max(0,base*(1-.62*banks)-.025));
      return [u,v,far,u,sampleV,0];
    });
    band(28,(x,t)=>{
      const {u,edge,base,banks}=profile(x), v=edge+(1-edge)*t;
      const wall=Math.max(base,.18+.47*banks);
      const blend=Math.min(1,t*3);
      const d=wall*(1-blend)+depthAt(x,v)*blend;
      return [u,v,d,u,v,0];
    });
  } else {
    band(rows-1,(x,v)=>{
      const u=x/(columns-1);
      // Bound the water inside the headland and the near shore of the lighthouse photo.
      const nearShore=.635+.52*u, farShore=.609;
      const water=scene==="lighthouse" ? Math.max(0,Math.min(1,(v-farShore)*38,(nearShore-v)*19)) : 0;
      return [u,v,depthAt(x,v),u,v,water];
    });
  }
  return new Float32Array(strip);
}

const relaxMeshVertex = `
attribute vec3 aPosition;
attribute vec3 aColour;
attribute vec4 aSurface;
uniform float uTime;
varying vec3 vColour;
varying vec4 vSurface;
varying vec3 vWorld;
void main() {
  vec3 p=aPosition;
  p.x += sin(uTime*.69 + p.y*1.7 + p.z)*.013*aSurface.y;
  p.y += sin(uTime*.53 + p.x*1.2 + p.z*.8)*.008*aSurface.y;
  vWorld=p;
  vColour=aColour;
  vSurface=aSurface;
  gl_Position=relaxProject(p);
}
`;

const relaxMeshFragment = `
uniform sampler2D uFoliage;
varying vec3 vColour;
varying vec4 vSurface;
varying vec3 vWorld;
void main() {
  float backlight=clamp(.45 + .43*vWorld.y + .13*vWorld.x,0.0,1.0);
  vec3 colour=vColour*vSurface.w;
  if (vSurface.z>.5) {
    float type=vSurface.z-1.0;
    vec2 tile=vec2(mod(type,2.0),floor(type*.5));
    // Anchor the opaque petiole of each atlas tile to the tip of its twig.
    float petioleY=type<.5 ? .538 : .531;
    float across=vSurface.x;
    vec2 plant=vec2(mix(.075,.994,vSurface.y),
                    .5-across*.5+(petioleY-.5)*(1.0-abs(across)));
    vec2 uv=(tile+clamp(plant,vec2(.006),vec2(.994)))*.5;
    vec4 texel=texture2D(uFoliage,uv);
    if (texel.a<.48) discard;
    float rim=pow(abs(vSurface.x),2.1);
    colour *= texel.rgb*(.57 + .47*backlight);
    colour += vec3(.085,.115,.031)*(rim*.52+.22)*backlight;
  }
  float depth=smoothstep(1.6,10.0,vWorld.z);
  gl_FragColor=vec4(mix(colour,vec3(.35,.38,.30),depth*.23),depth*.78);
}
`;

const relaxGlassFragment = `
uniform sampler2D uColour;
uniform sampler2D uGrain;
uniform vec2 uSize;
uniform float uFrost;
varying vec2 vClip;
void main() {
  vec3 ray=relaxRay(vClip);
  vec2 pane=uEye+ray.xy/ray.z;
  vec2 uv=gl_FragCoord.xy/uSize;
  // Distort one continuous height field at two scales; the normal stays fixed to the pane.
  vec2 warp=texture2D(uGrain,pane*.67).rg-.5;
  vec2 relief=pane*2.85+warp*.11;
  vec3 grain=texture2D(uGrain,relief).rgb;
  vec2 fine=texture2D(uGrain,relief*3.71+vec2(.17,.37)).rg-.5;
  vec2 slope=(grain.rg-.5)*.74+fine*.11;
  vec2 px=vec2(uSize.y/uSize.x,1.0);
  vec4 centre=texture2D(uColour,uv);
  float spread=mix(.0011,.014,centre.a)*uFrost;
  vec2 focus=uv+slope*px*spread;
  vec4 through=texture2D(uColour,focus);
  vec2 blur=px*(.00026+.0048*through.a*through.a)*uFrost;
  vec3 sum=through.rgb*.36;
  float weight=.36;
  for (int i=0;i<6;i++) {
    float angle=float(i)*1.04719755+.23;
    vec4 tap=texture2D(uColour,focus+blur*vec2(cos(angle),sin(angle)));
    // Restrict light bleeding from distant sky across an in-focus leaf silhouette.
    float w=.107*exp(-4.0*abs(tap.a-through.a));
    sum+=tap.rgb*w;
    weight+=w;
  }
  vec3 col=sum/weight;
  vec2 grid=(pane+slope*.00085)*12.5;
  vec2 distanceToWire=abs(fract(grid+.5)-.5);
  vec2 aa=clamp(12.5/(uLens*uSize*ray.z*ray.z),vec2(.001),vec2(.22));
  // Pixel coverage of a fine wire stays proportional to its projected width.
  vec2 wire=max(vec2(0.0),min(distanceToWire+aa,vec2(.011))-
                           max(distanceToWire-aa,vec2(-.011)))/(2.0*aa);
  float metal=max(wire.x,wire.y);
  vec3 view=normalize(vec3(-ray.xy,ray.z));
  vec3 normal=normalize(vec3(slope*.72,1.0));
  float halfDot=max(0.0,dot(normal,normalize(view+normalize(vec3(.34,.58,1.0)))));
  vec3 upper=texture2D(uColour,uv+px*vec2(.019,.040)).rgb;
  float incident=dot(mix(upper,through.rgb,.55),vec3(.2126,.7152,.0722));
  float sky=smoothstep(.20,.83,incident);
  col*=1.0-metal*(.10+.12*sky);
  col+=mix(upper,vec3(1.,.97,.89),.24)*sky*sky*uFrost*
       (.065*pow(halfDot,18.0)+.12*pow(halfDot,96.0));
  gl_FragColor=vec4(col,1.0);
}`;

function compileRelaxProgram(gl, vertex, fragment) {
  const program=gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
      const detail=gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      gl.deleteProgram(program);
      throw new Error(detail || "Window shader did not compile");
    }
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    const detail=gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(detail || "Window shader did not link");
  }
  return program;
}

// Bake a periodic hammered surface once. All mip levels describe the same physical pane.
function makeRelaxGlassNormals() {
  const size=256, cells=16, sites=[];
  let seed=16643;
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed/4294967296;
  }
  for (let i=0;i<cells*cells;i++) sites.push([.12+.76*random(),.12+.76*random()]);
  const height=new Float32Array(size*size);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const px=x*cells/size, py=y*cells/size;
    let nearest=4, second=4;
    for (let j=-1;j<=1;j++) for (let i=-1;i<=1;i++) {
      const cx=Math.floor(px)+i, cy=Math.floor(py)+j;
      const site=sites[((cy+cells)%cells)*cells+(cx+cells)%cells];
      const dx=cx+site[0]-px, dy=cy+site[1]-py, d=dx*dx+dy*dy;
      if (d<nearest) { second=nearest; nearest=d; }
      else second=Math.min(second,d);
    }
    const blend=Math.max(.22-(second-nearest),0);
    height[y*size+x]=Math.exp(-2.1*(nearest-blend*blend/.88));
  }
  const result=new Uint8ClampedArray(size*size*4);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const i=y*size+x;
    const dx=height[y*size+(x+1)%size]-height[y*size+(x+size-1)%size];
    const dy=height[((y+1)%size)*size+x]-height[((y+size-1)%size)*size+x];
    result[i*4]=Math.round(127.5+660*dx);
    result[i*4+1]=Math.round(127.5+660*dy);
    result[i*4+2]=Math.round(height[i]*255);
    result[i*4+3]=255;
  }
  return new Uint8Array(result.buffer);
}

function createRelaxViewRenderer(canvas) {
  const gl=canvas.getContext("webgl",{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:"low-power"});
  if (!gl) return null;
  const camera=relaxPrecision+relaxCamera;
  function pass(vertex,fragment,keys) {
    const program=compileRelaxProgram(gl,vertex,fragment);
    const u=Object.fromEntries(keys.split(" ").map(name=>[name,gl.getUniformLocation(program,"u"+name)]));
    return {program,u,locations:new Map()};
  }
  const back=pass(camera+relaxBackdropVertex,relaxPrecision+relaxBackdropFragment,"Eye Aim Lens Photo Plate Time");
  const mesh=pass(camera+relaxMeshVertex,relaxPrecision+relaxMeshFragment,"Eye Aim Lens Time Foliage");
  const glass=pass(relaxScreenVertex,camera+relaxGlassFragment,"Eye Aim Lens Colour Grain Size Frost");
  const rain=pass(camera+relaxRainVertex,relaxPrecision+relaxRainFragment,"Eye Aim Lens Colour Size Time");
  function buffer(data,usage=gl.STATIC_DRAW) {
    const id=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,id);
    gl.bufferData(gl.ARRAY_BUFFER,data,usage);
    return id;
  }
  const screen=buffer(new Float32Array([-1,-1,1,-1,-1,1,1,1]));
  const photoSurface=buffer(0,gl.DYNAMIC_DRAW);
  const geometry=buffer(0,gl.DYNAMIC_DRAW);
  const droplets=makeRelaxationRain(), water=buffer(droplets);
  function texture(repeat=false) {
    const id=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,id);
    for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    for (const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
    return id;
  }
  const photograph=texture(), colour=texture(), foliage=texture(), grain=texture(true);
  const noise=makeRelaxGlassNormals();
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,noise);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  const framebuffer=gl.createFramebuffer(), depth=gl.createRenderbuffer();
  let image, lensX=1,lensY=1.57, plateX=1,plateY=1,frost=1,meshCount=0,photoCount=0;
  let bindings=[];

  function select(stage,source,attributes) {
    gl.useProgram(stage.program);
    gl.bindBuffer(gl.ARRAY_BUFFER,source);
    for (const index of bindings) gl.disableVertexAttribArray(index);
    bindings=[];
    const stride=attributes.reduce((sum,[,size])=>sum+size,0)*4;
    let offset=0;
    for (const [name,size] of attributes) {
      if (!stage.locations.has(name)) stage.locations.set(name,gl.getAttribLocation(stage.program,"a"+name));
      const index=stage.locations.get(name);
      if (index>=0) {
        gl.enableVertexAttribArray(index);
        gl.vertexAttribPointer(index,size,gl.FLOAT,false,stride,offset);
        bindings.push(index);
      }
      offset+=size*4;
    }
    return stage.u;
  }
  const quad=[["Clip",2]], photoLayout=[["PhotoPoint",3],["PhotoSample",3]], surfaces=[["Position",3],["Colour",3],["Surface",4]];
  const dropLayout=[["Corner",2],["Drop",4],["Style",2]];
  function sample(unit,id,location) {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,id);
    gl.uniform1i(location,unit);
  }

  return {
    setFoliage(atlas) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,foliage);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    },
    setScene(photo) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,photograph);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,photo);
      const surface=makeRelaxPhotoSurface(photo.dataset.relief,photo.dataset.scene);
      gl.bindBuffer(gl.ARRAY_BUFFER,photoSurface);
      gl.bufferData(gl.ARRAY_BUFFER,surface,gl.DYNAMIC_DRAW);
      photoCount=surface.length/6;
      const scene=photo.dataset.scene, vertices=makeRelaxationMesh(scene);
      gl.bindBuffer(gl.ARRAY_BUFFER,geometry);
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.DYNAMIC_DRAW);
      meshCount=vertices.length/10;
      image=photo;
      frost=scene==="lighthouse" ? .73 : 1;
      return gl.getError()===gl.NO_ERROR;
    },
    resize(width,height) {
      const scale=Math.min(devicePixelRatio,1.45,Math.sqrt(1520000/(width*height)));
      const w=Math.max(1,Math.round(width*scale)), h=Math.max(1,Math.round(height*scale));
      const aspectRatio=width/height;
      lensY=Math.max(1.57,aspectRatio*.71);
      lensX=lensY/aspectRatio;
      const aspect=image.naturalWidth/image.naturalHeight;
      // Cover all four corners even at maximum combined mouse and idle travel.
      const yaw=.62*.235, pitch=.338*.21;
      const forward=Math.cos(yaw)*(Math.cos(pitch)-Math.sin(pitch)/lensY)-Math.sin(yaw)/lensX;
      const horizontal=(Math.cos(yaw)/lensX+Math.sin(yaw)*(Math.cos(pitch)+Math.sin(pitch)/lensY))/forward;
      const vertical=(Math.cos(pitch)/lensY+Math.sin(pitch))/forward;
      plateY=Math.max(vertical+.338/6.4,(horizontal+.62/6.4)/aspect)*1.015;
      plateX=plateY*aspect;
      if (canvas.width!==w || canvas.height!==h) { canvas.width=w; canvas.height=h; }
      gl.viewport(0,0,w,h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,colour);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
      gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,colour,0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
      const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      return complete;
    },
    draw(x,y,time) {
      const w=canvas.width,h=canvas.height;
      const aimX=-x*.235, aimY=-y*.21;
      function updateCamera(u) {
        gl.uniform2f(u.Eye,x,y);
        gl.uniform2f(u.Aim,aimX,aimY);
        gl.uniform2f(u.Lens,lensX,lensY);
      }
      // The glass and droplets read from this same camera frame.
      gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      let u=select(back,photoSurface,photoLayout);
      updateCamera(u);
      gl.uniform2f(u.Plate,plateX,plateY);
      gl.uniform1f(u.Time,time);
      sample(0,photograph,u.Photo);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,photoCount);
      u=select(mesh,geometry,surfaces);
      updateCamera(u);
      gl.uniform1f(u.Time,time);
      sample(1,foliage,u.Foliage);
      gl.drawArrays(gl.TRIANGLES,0,meshCount);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.disable(gl.DEPTH_TEST);
      u=select(glass,screen,quad);
      updateCamera(u);
      gl.uniform1f(u.Frost,frost);
      gl.uniform2f(u.Size,w,h);
      sample(0,colour,u.Colour);
      sample(1,grain,u.Grain);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      u=select(rain,water,dropLayout);
      updateCamera(u);
      gl.uniform1f(u.Time,time);
      gl.uniform2f(u.Size,w,h);
      sample(0,colour,u.Colour);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLES,0,droplets.length/8);
      gl.disable(gl.BLEND);
    },
  };
}

function bindRelaxationView(dialog,panorama) {
  const canvas=get("relax-view"), transition=get("relax-transition");
  const glassLight=get("relax-glass-reflection"), speed=get("relax-motion-toggle");
  const fallback=get("relax-rain-fallback");
  const preferences=[reduceMotion,matchMedia("(prefers-reduced-transparency: reduce)"),matchMedia("(forced-colors: active)")];
  let renderer, image, atlas, loading, blocked=false, paused=false, ready=false, frame=0, previous, elapsed=0;
  let pointerX=0,pointerY=0,trackedX=0,trackedY=0,x=0,y=0;

  function limited() { return preferences.some(query=>query.matches); }
  function display() {
    const show=ready && !limited();
    dialog.dataset.render=show ? "webgl" : "photo";
    canvas.hidden=!show;
    if (!show && limited()) panorama.style.transform="";
  }
  function render() {
    if (ready && !limited()) renderer.draw(x,y,elapsed);
    else {
      panorama.style.transform=`translate3d(${-x*7}%,${y*7}%,0)`;
      glassLight.style.transform=`translate3d(${x*19}%,${-y*19}%,0) rotate(-12deg)`;
    }
  }
  function tick(now) {
    if (previous===undefined || now-previous>14) {
      const dt=previous===undefined ? 0 : Math.min(now-previous,64)/1000;
      previous=now;
      elapsed+=dt;
      const catchUp=1-Math.exp(-dt*4.9);
      trackedX+=(pointerX-trackedX)*catchUp;
      trackedY+=(pointerY-trackedY)*catchUp;
      x=Math.sin(elapsed*.16)*.069+trackedX;
      y=Math.sin(elapsed*.127-.56)*.034+trackedY;
      render();
    }
    frame=requestAnimationFrame(tick);
  }
  function sync() {
    const running=dialog.open && !document.hidden && !paused && !limited() && Boolean(image);
    if (running && !frame) {
      previous=undefined;
      frame=requestAnimationFrame(tick);
    } else if (!running && frame) {
      cancelAnimationFrame(frame);
      frame=0;
    }
    speed.hidden=limited();
    speed.textContent=paused ? "播放动态" : "暂停动态";
    dialog.dataset.viewMotion=running ? ready ? "depth" : "flat" : "off";
    dialog.dataset.rain=running ? ready ? "webgl" : "css" : "off";
    fallback.hidden=!running || ready;
    display();
  }
  function resize() {
    if (!renderer || !image || !ready || !dialog.clientWidth || !dialog.clientHeight) return;
    ready=renderer.resize(dialog.clientWidth,dialog.clientHeight);
    if (ready) render();
    sync();
  }
  function setup() {
    if (!image || !dialog.open || limited()) return;
    if (!atlas) {
      if (!loading) {
        const source=get("relax-scenes").content.querySelector("#relax-foliage");
        const sheet=new Image();
        sheet.src=source.getAttribute("src");
        loading=sheet.decode().then(()=>{
          atlas=sheet;
          setup();
          sync();
        }).catch(()=>{ blocked=true; });
      }
      return;
    }
    if (!renderer && !blocked) {
      try {
        renderer=createRelaxViewRenderer(canvas);
        renderer?.setFoliage(atlas);
      } catch { renderer=null; }
      blocked=!renderer;
    }
    try { ready=Boolean(renderer?.setScene(image)); }
    catch { ready=false; }
    resize();
  }
  speed.onclick=()=>{ paused=!paused; sync(); };
  dialog.addEventListener("pointermove",event=>{
    if (event.pointerType==="touch" || event.target.closest("button")) return;
    const bounds=dialog.getBoundingClientRect();
    pointerX=((event.clientX-bounds.left)/bounds.width-.5)*.88;
    pointerY=(.5-(event.clientY-bounds.top)/bounds.height)*.49;
  },{passive:true});
  dialog.addEventListener("pointerleave",()=>{ pointerX=pointerY=0; });
  document.addEventListener("visibilitychange",sync);
  for (const query of preferences) query.addEventListener("change",()=>{ if (!limited() && !ready) setup(); sync(); });
  new ResizeObserver(()=>{ if (dialog.open) resize(); }).observe(dialog);
  canvas.addEventListener("webglcontextlost",event=>{
    event.preventDefault();
    renderer=null;
    blocked=true;
    ready=false;
    sync();
  });
  canvas.addEventListener("webglcontextrestored",()=>{ blocked=false; setup(); sync(); });
  dialog.addEventListener("close",()=>{
    if (dialog.open) return;
    image=undefined;
    stopEffect(transition);
    transition.hidden=true;
    sync();
  });
  return function setScene(photo) {
    if (image && ready && !limited()) {
      render();
      transition.width=canvas.width;
      transition.height=canvas.height;
      transition.getContext("2d").drawImage(canvas,0,0);
      transition.hidden=false;
      playEffect(transition,[{opacity:1},{opacity:0}],{duration:420,after:()=>{ transition.hidden=true; }});
    }
    image=photo;
    ready=false;
    setup();
    sync();
  };
}
