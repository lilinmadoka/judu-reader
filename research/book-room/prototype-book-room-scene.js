"use strict";

async function createRoomScene(canvas,{paper:paperSource,leather:leatherSource,onWord,onSpan,onOpenBook,onPosition,onState,onLayout,onCameraChange,cameraSettings}) {
  const THREE = window.THREE;
  if (!THREE) throw new Error("缺少三维书房组件");
  const renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"default"});
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const load = (src) => new Promise((resolve,reject) => {
    const bitmap = new Image();
    bitmap.onload = () => resolve(bitmap);
    bitmap.onerror = reject;
    bitmap.src = src;
  });
  const [paperImage,leatherImage] = await Promise.all([load(paperSource),load(leatherSource),
    document.fonts?.load('500 40px "Judu Book"')]);
  const tones = [0x657850,0xa9646d,0x6b81a3,0xa38562];
  const clamp = (v) => Math.min(1,Math.max(0,v));
  const ease = (t) => t*t*(3-2*t);
  const settle = (t) => t*t*t*(t*(6*t-15)+10);
  const H=2.78,W=H,SPINE=.013,HEIGHT=.15;
  const bindingWidth=2*(W+SPINE)+.12,bindingHeight=H+.13;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x242121);
  scene.fog = new THREE.Fog(0x242121,9,23);
  const camera = new THREE.PerspectiveCamera(34,1,.06,40);
  scene.add(new THREE.HemisphereLight(0xf5f3eb,0x5c5a69,1.82));
  const windowLight = new THREE.DirectionalLight(0xffefd5,2.55);
  windowLight.position.set(-4.3,6.8,-3.6);
  windowLight.castShadow = true;
  windowLight.shadow.mapSize.set(1536,1536);
  Object.assign(windowLight.shadow.camera,{left:-5.55,right:5.55,top:5.2,bottom:-6.2,near:.75,far:18});
  windowLight.shadow.normalBias = .017;
  windowLight.shadow.bias = -.00018;
  scene.add(windowLight);
  const bounce = new THREE.DirectionalLight(0xb6c9e9,.72);
  bounce.position.set(3.6,4.7,4.5);
  scene.add(bounce);

  const maxAnisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());
  function canvasTexture(node) {
    const tex = new THREE.CanvasTexture(node);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return tex;
  }
  function material(options) { return new THREE.MeshStandardMaterial({roughness:.83,...options}); }
  function box(parent,size,position,surface,casts = true) {
    const item = new THREE.Mesh(new THREE.BoxGeometry(...size),surface);
    item.position.set(...position);
    item.castShadow = casts;
    item.receiveShadow = true;
    parent.add(item);
    return item;
  }
  function roundedSlab(parent,width,length,thickness,radius,position,surface,bevel=.008) {
    const hw=width*.5,hl=length*.5,r=radius;
    const outline=new THREE.Shape();
    outline.moveTo(-hw+r,-hl);
    outline.lineTo(hw-r,-hl);outline.quadraticCurveTo(hw,-hl,hw,-hl+r);
    outline.lineTo(hw,hl-r);outline.quadraticCurveTo(hw,hl,hw-r,hl);
    outline.lineTo(-hw+r,hl);outline.quadraticCurveTo(-hw,hl,-hw,hl-r);
    outline.lineTo(-hw,-hl+r);outline.quadraticCurveTo(-hw,-hl,-hw+r,-hl);
    const geometry=new THREE.ExtrudeGeometry(outline,{depth:thickness,steps:1,curveSegments:5,
      bevelEnabled:true,bevelSegments:2,bevelSize:bevel,bevelThickness:bevel});
    const item=new THREE.Mesh(geometry,surface);
    item.rotation.x=-Math.PI/2;
    item.position.set(position[0],position[1]-thickness*.5,position[2]);
    item.castShadow=true;
    item.receiveShadow=true;
    parent.add(item);
    return item;
  }
  function woodTexture() {
    const art = document.createElement("canvas");
    art.width=1024;
    art.height=1024;
    const ctx = art.getContext("2d");
    const data = ctx.createImageData(1024,1024);
    let seed = 20261126;
    const random = () => {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      return seed/4294967296;
    };
    for (let y=0; y<1024; y++) {
      const lowKnot=Math.sin(y*.018)*.6;
      const plankIndex=Math.floor(y/256),joint=y%256;
      const seam=joint<2?-.24:joint===2?.056:0;
      const warmStrip=[-.042,.025,.062,-.012][plankIndex];
      for (let x=0; x<1024; x++) {
        const grain=y+Math.sin(x*.006+y*.018)*5+Math.sin(x*.0027-y*.014)*9;
        const knot=4.8*Math.sin(x*.004+lowKnot);
        const flow=6*Math.sin(grain*.064)+3.2*Math.sin(grain*.24+knot)+2.4*Math.cos(grain*.86+knot*2);
        const pores=Math.abs(Math.sin(grain*.525+x*.004));
        const value=(flow+(random()-.5)*6-6*Math.pow(1-pores,8))/71+warmStrip+seam;
        const i = (y*1024+x)*4;
        data.data[i]=83*(1+value);data.data[i+1]=61*(1+value);data.data[i+2]=45*(1+value);
        data.data[i+3]=255;
      }
    }
    ctx.putImageData(data,0,0);
    const map=canvasTexture(art);
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    return map;
  }
  const wood = woodTexture();
  const deskWood = material({map:wood,color:0xb7a992,roughness:.84});
  const furniture = material({map:wood,color:0x9e876a,roughness:.85});
  const floorWood = material({map:wood,color:0x6d665a});
  const plaster = material({color:0x645747,roughness:.97});
  box(scene,[18,.22,15],[0,-2.12,-1],floorWood,false);
  box(scene,[15,7,.18],[0,1.3,-5.18],plaster,false);
  box(scene,[.16,7,12],[-7.1,1.3,-.5],plaster,false);
  box(scene,[8.5,.19,5],[.05,-.095,.04],deskWood);
  for (const x of [-3.79,3.9]) for (const z of [-2.15,2.21]) {
    box(scene,[.23,2,.23],[x,-1.1,z],furniture);
  }
  box(scene,[8.12,.18,.12],[.05,-.27,2.34],furniture);
  const wallFill = new THREE.PointLight(0xa8c3e5,10.2,8,2);
  wallFill.position.set(-.8,2.9,-2.45);scene.add(wallFill);
  const windowTint = material({color:0x465569,emissive:0x526478,emissiveIntensity:.18,roughness:.72});
  box(scene,[1.12,1.7,.055],[-.28,1.73,-5.055],windowTint,false);
  for(const x of [-.86,-.28,.3]) box(scene,[.063,1.79,.107],[x,1.73,-5.0],furniture,false);
  for(const y of [.86,1.73,2.60]) box(scene,[1.21,.063,.107],[-.28,y,-5.0],furniture,false);
  // The desk shadow is static. The turned leaf casts its changing shadow through the same light.
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width=128;shadowCanvas.height=128;
  const shadowCtx=shadowCanvas.getContext("2d");
  const shade=shadowCtx.createRadialGradient(64,64,20,64,64,64);
  shade.addColorStop(0,"#100804d4");shade.addColorStop(.7,"#160d0570");shade.addColorStop(1,"#12080200");
  shadowCtx.fillStyle=shade;shadowCtx.fillRect(0,0,128,128);
  const contactMap=canvasTexture(shadowCanvas);
  const contact=new THREE.Mesh(new THREE.PlaneGeometry(bindingWidth+.62,bindingHeight+.51),
    new THREE.MeshBasicMaterial({map:contactMap,transparent:true,opacity:.66,depthWrite:false}));
  contact.rotation.x=-Math.PI/2;contact.position.set(.03,.006,.12);scene.add(contact);

  const leather = new THREE.Texture(leatherImage);
  leather.needsUpdate = true; leather.colorSpace = THREE.SRGBColorSpace;
  leather.wrapS=leather.wrapT=THREE.RepeatWrapping;
  leather.anisotropy=maxAnisotropy;
  const coverMats = tones.map((color)=>material({map:leather,bumpMap:leather,bumpScale:.018,color,roughness:.88}));
  const brass = material({color:0xb78d55,metalness:.59,roughness:.46});
  const tableLamp = new THREE.Group();
  tableLamp.position.set(3.81,0,-1.14);
  scene.add(tableLamp);
  const lampShade = material({color:0xc8a36e,emissive:0xd68f40,emissiveIntensity:.13,roughness:.61,side:THREE.DoubleSide});
  const profile=(points)=>new THREE.LatheGeometry(points.map(([radius,height])=>new THREE.Vector2(radius,height)),36);
  const lampPart=(geometry,surface,x,y,z)=>{
    const part=new THREE.Mesh(geometry,surface);
    part.position.set(x,y,z);part.castShadow=true;part.receiveShadow=true;tableLamp.add(part);
    return part;
  };
  lampPart(profile([[0,.012],[.185,.012],[.217,.023],[.221,.043],[.192,.066],[.145,.078],[.048,.079],[0,.079]]),brass,0,0,0);
  const neck=new THREE.CatmullRomCurve3([[0,.065,0],[.006,.32,-.027],[-.01,.65,-.056],[-.117,.792,-.073],[-.32,.744,-.06]]
    .map(([x,y,z])=>new THREE.Vector3(x,y,z)));
  lampPart(new THREE.TubeGeometry(neck,21,.025,9,false),brass,0,0,0);
  const shadeMesh=lampPart(profile([[.082,.208],[.093,.193],[.122,.160],[.177,.069],[.228,.018],[.23,0]]),
    lampShade,-.32,.556,-.06);
  shadeMesh.rotation.z=-.13;
  const rim=lampPart(new THREE.TorusGeometry(.23,.009,7,34),brass,-.32,.556,-.06);
  rim.rotation.x=-Math.PI/2;rim.rotation.y=-.13;
  const glow=lampPart(new THREE.SphereGeometry(.047,16,10),
    new THREE.MeshBasicMaterial({color:0xffd99b}),-.32,.598,-.06);
  glow.castShadow=false;
  const warm=new THREE.PointLight(0xffbd76,2.9,2.55,2);
  warm.position.set(-.33,.527,-.06);tableLamp.add(warm);
  const ribbonMat = material({color:0x703446,roughness:.96,side:THREE.DoubleSide});
  const layersCanvas=document.createElement("canvas");
  layersCanvas.width=512;layersCanvas.height=128;
  const lc=layersCanvas.getContext("2d");
  for(let y=0;y<128;y++){
    lc.fillStyle=y%6===0?"#ae9776":y%3===1?"#dbc7a3":"#eddfc2";
    lc.fillRect(0,y,512,1);
    lc.fillStyle=y%2?"#87705020":"#fff4d926";
    lc.fillRect((y*37)%340,y,82+y%39,1);
  }
  const leafStack=material({map:canvasTexture(layersCanvas),roughness:.96,side:THREE.DoubleSide});

  const paperTints={
    plain:["#fffaf0dc","#b89a7729"],
    book:["#fff3d5b5","#90663e55"],
    parchment:["#f7d9a370","#8960428c"],
    manuscript:["#fff1d173","#78533280"],
  };
  const paperStock=new Map();
  function stock(ctx,w,h) {
    const key=w+":"+h;
    let background=paperStock.get(key);
    if(!background){
      background=textureCanvas(w,h);
      const paint=background.getContext("2d");
      const [fill,vignette]=paperTints[chapter?.paper]||paperTints.manuscript;
      paint.fillStyle=paint.createPattern(paperImage,"repeat");
      paint.fillRect(0,0,w,h);
      paint.fillStyle=fill;paint.fillRect(0,0,w,h);
      const edge=paint.createRadialGradient(w*.5,h*.47,h*.21,w*.5,h*.47,h*.67);
      edge.addColorStop(0,"#fff4de15");edge.addColorStop(.79,"#b8906022");edge.addColorStop(1,vignette);
      paint.fillStyle=edge;paint.fillRect(0,0,w,h);
      paperStock.set(key,background);
    }
    ctx.drawImage(background,0,0);
  }
  const fibers=new THREE.Texture(paperImage);
  fibers.needsUpdate=true;
  fibers.anisotropy=maxAnisotropy;
  fibers.wrapS=fibers.wrapT=THREE.RepeatWrapping;
  fibers.repeat.set(1.45,1.45);
  const paperSurface=(options)=>material({roughness:.94,bumpMap:fibers,bumpScale:.012,...options});
  const book=new THREE.Group();
  scene.add(book);
  const cover=roundedSlab(book,bindingWidth,bindingHeight,.042,.11,[0,.035,0],coverMats[0],.011);
  function paperStack(direction){
    const margin=.018,z=H*.5-margin;
    const points=[[margin,-z],[W-margin,-z],[W-margin,z],[margin,z]];
    const vertices=[],uv=[],indices=[];
    for(let edge=0;edge<4;edge++){
      const [a,b]=[points[edge],points[(edge+1)%4]];
      for(let i=0;i<29;i++){
        const t=i/28,d=a[0]+(b[0]-a[0])*t,along=a[1]+(b[1]-a[1])*t;
        const ripple=.0026*Math.sin(t*28+edge)+.0018*Math.sin(t*58+edge);
        const x=direction*(SPINE+d);
        const top=HEIGHT+verticalRelief(d/W)-.008+ripple;
        const inner=direction*(SPINE+d+(edge===1?.009:0));
        const index=vertices.length/3;
        vertices.push(x,.064,along,inner,top,along+ripple);
        uv.push(t,0,t,1);
        if(i<28){
          if(direction>0)indices.push(index,index+1,index+2,index+1,index+3,index+2);
          else indices.push(index,index+2,index+1,index+1,index+2,index+3);
        }
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const stack=new THREE.Mesh(geometry,leafStack);
    stack.castShadow=true;stack.receiveShadow=true;book.add(stack);
  }
  const cornerShape=new THREE.Shape().moveTo(0,.11).quadraticCurveTo(0,.017,.021,.006)
    .lineTo(.143,0).lineTo(.161,.022).lineTo(.072,.041).lineTo(.035,.073).lineTo(.018,.144).closePath();
  const cornerGeometry=new THREE.ExtrudeGeometry(cornerShape,{depth:.011,curveSegments:4,bevelSegments:1,
    bevelEnabled:true,bevelSize:.003,bevelThickness:.003});
  for(const x of [-1,1]){
    paperStack(x);
    for(const z of [-1,1]){
      const corner=new THREE.Mesh(cornerGeometry,brass);
      corner.rotation.x=-Math.PI/2;corner.scale.set(-x,z,1);
      corner.position.set(x*(bindingWidth*.5-.041),.058,z*(bindingHeight*.5-.018));
      corner.castShadow=true;corner.receiveShadow=true;book.add(corner);
    }
  }
  const ridge=new THREE.Mesh(new THREE.CylinderGeometry(.023,.032,bindingHeight-.064,20),coverMats[0]);
  ridge.rotation.x=Math.PI/2;ridge.position.set(0,.114,0);ridge.receiveShadow=true;book.add(ridge);
  const ribbonGeometry=new THREE.PlaneGeometry(.105,.55,1,17);
  const tail=new THREE.Mesh(ribbonGeometry,ribbonMat);
  tail.receiveShadow=true;tail.castShadow=true;book.add(tail);
  function restRibbon(lift=0){
    const positions=ribbonGeometry.getAttribute("position");
    for(let i=0;i<=17;i++){
      const t=i/17, width=.052*(1-.10*t);
      const x=-.19-.10*t+.02*Math.sin(3*Math.PI*t);
      const y=Math.max(.008,.085*(1-t)**2+.008+.020*Math.sin(2*Math.PI*t)*t)+lift*Math.sin(Math.PI*t);
      for(let edge=0;edge<2;edge++)positions.setXYZ(i*2+edge,x+(edge?width:-width),y,H*.5-.13+t*.58);
    }
    positions.needsUpdate=true;ribbonGeometry.computeVertexNormals();
    ribbonGeometry.boundingSphere??=new THREE.Sphere(new THREE.Vector3(-.25,.06,H*.5+.15),.5);
  }
  restRibbon();

  // Both stationary pages and moving faces use the same world coordinates and dimensions.
  function paperGeometry(rows,columns,mirrored = false) {
    const geom=new THREE.BufferGeometry(),points=new Float32Array((rows+1)*(columns+1)*3);
    const uv=new Float32Array((rows+1)*(columns+1)*2),indices=[];
    for(let j=0;j<=rows;j++) for(let i=0;i<=columns;i++){
      const a=j*(columns+1)+i;
      uv[a*2]=mirrored?1-i/columns:i/columns;uv[a*2+1]=1-j/rows;
      if(i===columns||j===rows) continue;
      const b=a+1,c=a+columns+1,d=c+1;
      indices.push(a,c,b,b,c,d);
    }
    geom.setAttribute("position",new THREE.BufferAttribute(points,3));
    geom.setAttribute("uv",new THREE.BufferAttribute(uv,2));geom.setIndex(indices);
    const steps=Array.from({length:columns+1},(_,i)=>{
      const u=i/columns;
      return {raised:verticalRelief(u),lag:.85*Math.pow(u,1.6),curl:u*u*1.32-u*.39,square:u*u};
    });
    geom.userData={rows,columns,steps};
    return geom;
  }
  function leafSurface(geometry,t,direction,width,height,offsetY,spine,flex=1) {
    const {rows,columns,steps}=geometry.userData;
    const pos=geometry.getAttribute("position");
    const lift=Math.sin(Math.PI*t);
    const angle=Math.PI*t;
    const hinge=spine*Math.cos(angle);
    const curl=lift*flex;
    const leadingEdge=Math.sin(Math.PI*clamp(t*1.26))*flex;
    const stripWidth=width/columns;
    for(let j=0;j<=rows;j++){
      const v=j/rows;
      let x=0,y=0;
      for(let i=0;i<=columns;i++){
        const step=steps[i];
        if(i){
          // Integrating each strip keeps the sheet's length as the free edge curls.
          const local=angle+curl*(v-.37)*step.lag+leadingEdge*step.curl;
          x+=Math.cos(local)*stripWidth;
          y+=Math.sin(local)*stripWidth;
        }
        pos.setXYZ(j*(columns+1)+i,direction*(x+hinge),
          offsetY+Math.max(-.004,y)+step.raised+.009*lift,
          (v-.5)*height+.060*curl*(v-.28)*step.square);
      }
    }
    pos.needsUpdate=true;geometry.computeVertexNormals();
    geometry.boundingSphere??=new THREE.Sphere(new THREE.Vector3(0,offsetY,0),Math.hypot(width,height*.5)+.23);
  }
  function staticLeaf(direction) {
    const geometry=paperGeometry(24,35,direction<0);
    leafSurface(geometry,0,direction,W,H,HEIGHT,SPINE);
    const mesh=new THREE.Mesh(geometry,paperSurface({side:THREE.DoubleSide}));
    mesh.receiveShadow=true;
    book.add(mesh);
    return mesh;
  }
  const left=staticLeaf(-1),right=staticLeaf(1);
  const highlightMaterial=new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,blending:THREE.MultiplyBlending,depthWrite:false,
    toneMapped:false,fog:false,side:THREE.DoubleSide,forceSinglePass:true,
  });
  const highlightMeshes=[left,right].map(()=>{
    const sheet=new THREE.Mesh(new THREE.BufferGeometry(),highlightMaterial);
    sheet.frustumCulled=false;
    sheet.visible=false;
    book.add(sheet);
    return sheet;
  });
  const highlightColors={
    review:new THREE.Color("#e6b25b"),phrase:new THREE.Color("#c5acd8"),
    current:new THREE.Color("#c6b9d0"),picked:new THREE.Color("#bf9ad4"),available:new THREE.Color("#e6d8ed"),
  };
  const turningGeometry=paperGeometry(25,42);
  const turningBackGeometry=paperGeometry(25,42,true);
  const turnUV=turningGeometry.getAttribute("uv"),turnReverseUV=turningBackGeometry.getAttribute("uv");
  const turnFront=new THREE.Mesh(turningGeometry,paperSurface({side:THREE.FrontSide,shadowSide:THREE.DoubleSide}));
  const turnBack=new THREE.Mesh(turningBackGeometry,paperSurface({side:THREE.BackSide}));
  turnFront.castShadow=true;turnFront.receiveShadow=true;turnBack.receiveShadow=true;
  turnFront.visible=turnBack.visible=false;
  book.add(turnFront,turnBack);

  const dict=new THREE.Group();scene.add(dict);
  const dictionaryWidth=1.53,dictionaryHeight=2.29;
  const dictionaryCover=material({map:leather,color:0xa2ae9a,roughness:.87});
  roundedSlab(dict,dictionaryWidth+.063,dictionaryHeight+.074,.037,.046,[0,.03,0],dictionaryCover,.007);
  roundedSlab(dict,dictionaryWidth+.009,dictionaryHeight+.009,.037,.024,[.006,.069,0],leafStack,.006);
  const dictContact=new THREE.Mesh(new THREE.PlaneGeometry(dictionaryWidth*1.43,dictionaryHeight*1.27),
    new THREE.MeshBasicMaterial({map:contactMap,transparent:true,opacity:.45,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
  dictContact.rotation.x=-Math.PI/2;scene.add(dictContact);
  const dictPage=new THREE.Mesh(new THREE.PlaneGeometry(dictionaryWidth,dictionaryHeight),paperSurface({side:THREE.DoubleSide,bumpScale:.005}));
  dictPage.rotation.x=-Math.PI/2;dictPage.position.set(.011,.094,0);
  dictPage.receiveShadow=true;dict.add(dictPage);
  const dictFlipGeometry=paperGeometry(13,24);
  const dictFlip=new THREE.Mesh(dictFlipGeometry,paperSurface({side:THREE.DoubleSide,bumpScale:.005}));
  dictFlip.castShadow=true;dictFlip.receiveShadow=true;
  const dictionaryLift=.43;
  dictFlip.position.set(-dictionaryWidth*.5+.011,.099*(1-dictionaryLift),0);
  dictFlip.scale.y=dictionaryLift;dictFlip.visible=false;dict.add(dictFlip);
  const reviewCards=new THREE.Group();scene.add(reviewCards);
  const cardColors=[0x5e6b68,0x969579,0xdfcfac];
  for(let n=0;n<cardColors.length;n++){
    const card=roundedSlab(reviewCards,1.15,1.55,.014,.044,[n*.023,.019*n,n*.032],material({color:cardColors[n]}),.003);
    card.rotateOnWorldAxis(new THREE.Vector3(0,1,0),(n-1)*.058);
  }
  reviewCards.visible=false;
  const cabinet=new THREE.Group();cabinet.position.set(-2.50,-.48,-4.79);scene.add(cabinet);
  const cabinetBack=material({map:wood,color:0x74705d,roughness:.92});
  box(cabinet,[2.65,4.2,.22],[0,1.18,-.36],cabinetBack);
  for(const x of [-1.33,1.33]){
    box(cabinet,[.16,4.3,1.02],[x,1.13,.03],furniture);
    box(cabinet,[.064,4.22,.031],[x,1.13,.557],cabinetBack,false);
  }
  for(const y of [-.71,.50,1.71,2.94,3.29]){
    box(cabinet,[2.65,.13,1.02],[0,y,.05],furniture);
    box(cabinet,[2.69,.033,.029],[0,y+.052,.572],cabinetBack,false);
  }
  box(cabinet,[2.88,.14,1.085],[0,3.315,.055],furniture);
  function textureCanvas(width,height) {
    const canvas = document.createElement("canvas");
    canvas.width=width;canvas.height=height;
    return canvas;
  }

  const pageHeight=1500, pageWidth=Math.round(pageHeight*W/H);
  const textProbe=textureCanvas(1,1).getContext("2d");
  let chapter, pages=[], spread=0, side="left", view="left", running=false, animation={}, frame=0, turn=null;
  let selected=null,marked=new Map(),detailTexture=null,outgoingDetail=null,detailSpare=null,detailInfo=null;
  let takingBook=false,roomBooks=[],transientBook=null;
  let reviewKeys=new Set(), choosingSentence=false, paragraphScope=null, hoveredSentence="", reviewOn=false, arrival=null, atFirstShelf=false;
  let locked=false,sheetOn=false,selectingPhrase=false,phraseKeys=new Set();
  let highlightsDirty=true,layoutDirty=true,shadowDirty=true,lastShadow=-Infinity;
  let bounds=null,pixelRatio=0,viewportWidth=0,viewportHeight=0,deviceRatio=1;
  let previousMotion=false,previousCasterMotion=false;
  let textureSize=pageHeight, textureTimer=0, idleWork=0, queuedTurn=null, movingPage=false, warmed=false;
  let detailPages=[], detailIndex=0, detailScale=1, detailPrintSize=1160;
  const pageTop=new THREE.Vector3(), projected=new THREE.Vector3();
  const measureCamera=camera.clone(), measureAim=new THREE.Vector3();
  const nextFrame=(callback)=>window.requestIdleCallback?window.requestIdleCallback(callback,{timeout:260}):setTimeout(callback,40);
  const cancelIdle=(id)=>window.cancelIdleCallback?window.cancelIdleCallback(id):clearTimeout(id);
  const casterAnimations=new Set(["dictionary","dictionaryLeaf","cards","turn","take","flap"]);
  const angle={yaw:0,pitch:0,zoom:1,x:0,z:0};
  const limits={yaw:[-.94,.94],pitch:[-.75,.75],zoom:[.68,1.68],x:[-2.1,2.1],z:[-1.66,1.66]};
  const readingLimits={yaw:[-.35,.35],pitch:[0,.30],zoom:[.85,1.35]};
  const limit=(key,value,next=view)=>{
    const [min,max]=(next==="left"||next==="right")&&readingLimits[key]||limits[key];
    return Math.max(min,Math.min(max,value));
  };
  for(const key of Object.keys(angle)){
    if(Number.isFinite(cameraSettings?.[key]))angle[key]=limit(key,cameraSettings[key]);
  }
  const printed=new Map();
  const shelfBooks=[];
  const yawGuide={
    left:{eye:[-.53,HEIGHT+5.54,0],aim:[-.53,HEIGHT,0]},
    right:{eye:[1.98,HEIGHT+5.54,0],aim:[1.98,HEIGHT,0]},
    overview:{eye:[.02,6.78,2.63],aim:[.02,.08,.035]},
    turn:{eye:[.04,7.46,2.83],aim:[.04,.74,-.10]},
    shelf:{eye:[.58,1.83,1.14],aim:[-2.42,1.10,-4.67]},
  };
  const parked=new THREE.Vector3(1.25,HEIGHT+.020,.12), aside=new THREE.Vector3(3.70,.012,.36);
  const aim=new THREE.Vector3(...yawGuide.left.aim);

  function orient(cam,target,theta=0){
    // When seen from directly above, the top of the page supplies the camera's up direction.
    if(Math.hypot(cam.position.x-target.x,cam.position.z-target.z)<1e-7){
      cam.up.set(-Math.sin(theta),0,-Math.cos(theta));
    } else cam.up.set(0,1,0);
    cam.lookAt(target);
  }
  function poseQuaternion({goal,center,theta}){
    measureCamera.position.copy(goal);
    orient(measureCamera,center,theta);
    return measureCamera.quaternion.clone();
  }
  camera.position.set(...yawGuide.left.eye);
  orient(camera,aim);
  dict.position.copy(parked);
  updateDictionaryContact();

  function typeface(size,weight=500) { return weight+" "+size+'px "Judu Book", "Songti SC", serif'; }
  function layoutLines(paragraph,size,margin) {
    textProbe.font=typeface(size);
    const lines=[[]];
    let width=0;
    const space=textProbe.measureText(" ").width;
    const add=(text,words=[])=>{
      const piece={text,words,width:textProbe.measureText(text).width};
      if(width && width+piece.width>pageWidth-2*margin){
        lines.push([]);
        width=0;
      }
      lines.at(-1).push({...piece,x:width});
      width+=piece.width+space;
    };
    if(paragraph.label) add(paragraph.label+")");
    for(const sentence of paragraph.sentences){
      let token=0;
      for(const match of sentence.text.matchAll(/\S+/g)){
        const raw=match[0], start=match.index, stop=start+raw.length;
        const text=raw.replace(/___(\d+)___/g,"($1)");
        const words=[];
        while(token<sentence.words.length && sentence.words[token].char<stop){
          const {text:word,char}=sentence.words[token];
          const offset=raw.slice(0,char-start).replace(/___(\d+)___/g,"($1)");
          words.push({key:sentence.id+":"+token,x:textProbe.measureText(offset).width,w:textProbe.measureText(word).width});
          token++;
        }
        // Extremely long unbroken items are kept within the leaf margin.
        if (textProbe.measureText(text).width > pageWidth-2*margin) {
          const pivot=Math.max(1,Math.floor((pageWidth-2*margin)/Math.max(1,textProbe.measureText("M").width)));
          for(let offset=0;offset<text.length;offset+=pivot){
            const piece=text.slice(offset,offset+pivot);
            add(piece,offset ? [] : words);
          }
        } else add(text,words);
      }
    }
    return lines.filter((line)=>line.length);
  }
  function translationLines(text, size, width) {
    textProbe.font=typeface(size);
    const lines=[];
    let line="";
    for(const part of text.match(/[^\p{Script=Han}\p{P}\s]+|./gu)||[]){
      if(line&&textProbe.measureText(line+part).width>width){
        lines.push(line);
        line="";
      }
      line+=part;
    }
    if(line)lines.push(line);
    return lines;
  }

  function paginate(data) {
    let page={lines:[],keys:[],first:true},y=296, priorKey="";
    const result=[page],leading=Math.round(data.font*1.54);
    const end=1348, newPage=()=>{
      page={lines:[],keys:[],first:false,priorKey};
      result.push(page);
      y=216;
    };
    for(const paragraph of data.paragraphs){
      const lines=layoutLines(paragraph,data.font,data.margin);
      if(lines.length>1&&lines.length<7&&y+leading*(lines.length-1)>end&&page.lines.length) newPage();
      for(const line of lines){
        if(y>end)newPage();
        const words=line.flatMap(piece=>piece.words);
        page.keys.push(...words.map((word)=>word.key));
        priorKey=words.at(-1)?.key||priorKey;
        page.lines.push({line,y,paragraph:paragraph.number,key:words[0]?.key});
        y+=leading;
      }
      if(paragraph.expanded&&paragraph.translation){
        const size=Math.round(data.font*.82);
        y+=Math.round(size*.45);
        const lines=translationLines(paragraph.translation,size,pageWidth-2*data.margin-48);
        for(const text of lines){
          if(y>end)newPage();
          page.lines.push({text,y,paragraph:paragraph.number,size,key:priorKey});
          y+=Math.round(size*1.56);
        }
      }
      if(lines.length)y+=Math.round(data.font*.56);
    }
    return result;
  }
  function paperTexture(index) {
    let entry=printed.get(index);
    if(entry?.map.image.height!==textureSize){
      entry?.map.dispose();
      entry=null;
    }
    if(entry&&!entry.dirty)return entry;
    const scale=textureSize/pageHeight;
    const art=entry?.map.image||textureCanvas(Math.round(pageWidth*scale),textureSize);
    const ctx=art.getContext("2d",{alpha:false});
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.textAlign="left";
    ctx.textRendering="optimizeLegibility";
    stock(ctx,pageWidth,pageHeight);
    const sheet=pages[index];
    const boxes=[];
    const rows=[];
    if(sheet){
      const {margin}=chapter;
      const inner=index%2?0:pageWidth;
      const edge=ctx.createLinearGradient(inner,0,inner+(index%2?115:-115),0);
      edge.addColorStop(0,"#4e322a5e");
      edge.addColorStop(.23,"#77553620");
      edge.addColorStop(.65,"#9b76500c");
      edge.addColorStop(1,"#65513900");
      ctx.fillStyle=edge;ctx.fillRect(index%2?0:pageWidth-115,0,115,pageHeight);
      ctx.fillStyle="#38291e";ctx.font=typeface(sheet.first?65:37,600);
      ctx.fillText(chapter.title,margin,sheet.first?167:137,pageWidth-2*margin);
      ctx.strokeStyle="#7956385b";ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(margin,sheet.first?215:164);ctx.lineTo(pageWidth-margin,sheet.first?215:164);ctx.stroke();
      for(const row of sheet.lines){
        const {line,y}=row;
        if(!line){
          ctx.font=typeface(row.size);
          ctx.fillStyle="#88704a";ctx.fillRect(margin,y-row.size+1,3,row.size+11);
          ctx.fillStyle="#443224";ctx.fillText(row.text,margin+30,y,pageWidth-2*margin-38);
          continue;
        }
        ctx.font=typeface(chapter.font);
        const lineTapes=new Map(), lineBoxes=[];
        for(const piece of line){
          const x=margin+piece.x;
          for(const word of piece.words){
            const rect={key:word.key,sentence:word.key.slice(0,word.key.lastIndexOf(":")),
              x:x+word.x-3,y:y-chapter.font+2,w:word.w+6,h:chapter.font*1.19,paragraph:row.paragraph};
            const tape=marked.get(word.key);
            if(tape){
              const first=lineTapes.get(tape);
              if(first)first.w=rect.x+rect.w-first.x;
              else lineTapes.set(tape,{...rect});
            }
            lineBoxes.push(rect);
          }
        }
        for(const [key,rect] of lineTapes)paintTape(ctx,key,rect,y);
        if(lineBoxes.length)rows.push(lineBoxes);
        boxes.push(...lineBoxes);
        for(const piece of line){
          const x=margin+piece.x;
          ctx.fillStyle="#2a1f16";ctx.fillText(piece.text,x,y,pageWidth-x-margin);
        }
      }
      ctx.font=typeface(31);
      ctx.fillStyle="#5e412d";
      ctx.textAlign=index%2?"right":"left";
      ctx.fillText(String(index+1),index%2?pageWidth-margin:margin,1409);
    }
    if(entry){
      entry.map.needsUpdate=true;
      Object.assign(entry,{boxes,rows,dirty:false});
    } else {
      entry={map:canvasTexture(art),boxes,rows,dirty:false};
      printed.set(index,entry);
    }
    return entry;
  }
  function paintTape(ctx,key,rect,line){
    const {x,y,w,h}=rect;
    const random=tapeRandom(key+"/"+line);
    const angle=(random()-.5)*.071;
    ctx.save();
    ctx.translate(x+w/2,y+h/2);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-w/2,-h*.47);
    ctx.lineTo(w/2,-h*.49);
    for(let i=1;i<=9;i++)ctx.lineTo(w/2+(random()-.76)*10,-h*.49+h*i/9);
    ctx.lineTo(-w/2,h*.49);
    for(let i=8;i>=0;i--)ctx.lineTo(-w/2+(random()-.24)*10,-h*.49+h*i/9);
    ctx.closePath();
    ctx.globalAlpha=.64;
    ctx.fillStyle=tapeColor(key);
    ctx.shadowColor="#5d352762";ctx.shadowOffsetY=2;ctx.shadowBlur=3;
    ctx.fill();
    ctx.restore();
  }
  function trimPrinted() {
    for(const [index,page] of printed){
      if(index!==-1&&(index<spread*2-2||index>spread*2+3)){page.map.dispose();printed.delete(index);}
    }
  }

  const dictionaryPaper={width:820,height:1160,inset:70};
  function dictionaryMetrics(){
    const scale=Math.min(dictionaryProjection("left",parked),dictionaryProjection("right",aside))/dictionaryPaper.height;
    const dpr=Math.min(deviceRatio,Math.sqrt(12_000_000/Math.max(1,viewportWidth*viewportHeight)));
    return {
      cssScale:scale||.417,
      height:Math.min(3072,renderer.capabilities.maxTextureSize,Math.max(512,Math.round(scale*dictionaryPaper.height*dpr))),
    };
  }
  function dictionaryProjection(side,destination){
    if(!viewportHeight)return 484;
    const pose=poseFor(side);
    measureCamera.position.copy(pose.goal);
    orient(measureCamera,pose.center,pose.theta);
    measureCamera.aspect=camera.aspect;
    measureCamera.updateProjectionMatrix();measureCamera.updateMatrixWorld();
    const y=destination.y+.094;
    const top=pageTop.set(destination.x,y,destination.z-dictionaryHeight*.5).project(measureCamera).y;
    const bottom=projected.set(destination.x,y,destination.z+dictionaryHeight*.5).project(measureCamera).y;
    return Math.abs(top-bottom)*viewportHeight*.5;
  }
  function paginateDictionary(info,scale){
    const {width,inset}=dictionaryPaper, measure=width-2*inset;
    const pages=[[]];
    let y=80;
    const fontSize=(base,min)=>Math.max(base,Math.ceil(min/scale));
    const rows=(text,size,weight)=>{
      textProbe.font=typeface(size,weight);
      const lines=[];
      for(const part of String(text).split(/\n/)){
        let row="";
        for(const segment of part.match(/[\p{Script=Han}\p{P}]+|[^\p{Script=Han}\p{P}\s]+\s*|\s+/gu)||[]){
          const chunks=textProbe.measureText(segment).width>measure||/^\p{Script=Han}/u.test(segment)?Array.from(segment):[segment];
          for(const piece of chunks){
            if(row&&textProbe.measureText(row+piece).width>measure){
              lines.push(row.trimEnd());row="";
            }
            row+=row?piece:piece.trimStart();
          }
        }
        if(row.trim())lines.push(row.trimEnd());
      }
      return lines;
    };
    const newPage=()=>{pages.push([]);y=90;};
    const add=(lines,size,weight,color)=>{
      for(const text of lines){
        if(y+size>1052)newPage();
        pages.at(-1).push({text,y:y+size,size,weight,color});
        y+=Math.ceil(size*1.34);
      }
    };
    add([info?.label||"字典"],fontSize(32,13),600,"#73543b");
    y+=20;
    if(!info){
      add(["点原文单词查义","从段落外侧的印记选句"],fontSize(36,15),500,"#35271d");
      return pages;
    }
    const titleSize=info.label==="句子解析"?fontSize(39,15):fontSize(info.ipa?69:58,24);
    add(rows(info.title,titleSize,600),titleSize,600,"#2a1f16");
    if(info.ipa)add(rows(info.ipa,fontSize(34,14),500),fontSize(34,14),500,"#685046");
    y+=28;
    for(const section of info.sections){
      const heading=fontSize(32,13), size=fontSize(36,section.minFont||15);
      if(y+heading*1.34+size>1052)newPage();
      add([section.title],heading,600,"#62446d");
      for(const item of section.lines){
        add(rows(item,size,500),size,500,"#312319");
        y+=9;
      }
      y+=20;
    }
    return pages;
  }
  function printDictionary(index,reuse) {
    const {width,height,inset}=dictionaryPaper;
    if(reuse?.image.height!==detailPrintSize){reuse?.dispose();reuse=null;}
    const scale=detailPrintSize/height;
    const art=reuse?.image||textureCanvas(Math.round(width*scale),detailPrintSize);
    const ctx=art.getContext("2d",{alpha:false});
    ctx.setTransform(scale,0,0,scale,0,0);
    stock(ctx,width,height);
    ctx.textRendering="optimizeLegibility";
    for(const {text,y,size,weight,color} of detailPages[index]){
      ctx.font=typeface(size,weight);ctx.fillStyle=color;ctx.fillText(text,inset,y);
    }
    if(reuse){reuse.needsUpdate=true;return reuse;}
    return canvasTexture(art);
  }

  function mountPages() {
    for(const [mesh,index] of [[left,spread*2],[right,spread*2+1]]){
      const covered=sheetOn&&(index%2?"right":"left")===side;
      const map=paperTexture(covered?-1:index).map;
      if(mesh.material.map!==map){
        const firstMap=!mesh.material.map;
        mesh.material.map=map;
        if(firstMap)mesh.material.needsUpdate=true;
      }
      mesh.userData.index=index;
    }
    trimPrinted();
    highlightsDirty=layoutDirty=true;
    draw();
  }
  function repaint(keys) {
    const reset=new Set(keys);
    for(const [index,image] of printed){
      if(pages[index]?.keys.some((key)=>reset.has(key)))image.dirty=true;
    }
    if(chapter&&!turn)mountPages();
  }
  function markSet(next) {
    const changed=[...new Set([...marked.keys(),...next.keys()])].filter((key)=>marked.get(key)!==next.get(key));
    marked=next;
    if(changed.length)repaint(changed);
  }
  function select(key) {
    if(selected===key)return;
    selected=key;
    redrawHighlights();
  }
  function redrawHighlights(){
    highlightsDirty=true;
    draw();
  }
  function sentenceMode(value,paragraph=null){
    if(choosingSentence===value&&paragraphScope===paragraph)return;
    choosingSentence=value;
    paragraphScope=paragraph;
    hoveredSentence="";
    redrawHighlights();
  }
  function highlightReview(keys){
    reviewKeys=new Set(keys);
    redrawHighlights();
  }
  function paintPhrase(from="",to=""){
    const previous=phraseKeys;
    const [sentence,a]=from.split(":"),[end,b]=to.split(":");
    phraseKeys=new Set();
    if(sentence===end&&a!==undefined&&b!==undefined){
      for(let i=Math.min(Number(a),Number(b));i<=Math.max(Number(a),Number(b));i++){
        phraseKeys.add(sentence+":"+i);
      }
    }
    if(previous.size||phraseKeys.size)redrawHighlights();
  }
  function shadeFor(word){
    if(reviewKeys.has(word.key))return highlightColors.review;
    if(phraseKeys.has(word.key))return highlightColors.phrase;
    if(choosingSentence&&(paragraphScope===null||word.paragraph===paragraphScope)){
      return word.sentence===hoveredSentence?highlightColors.picked:highlightColors.available;
    }
    return word.key===selected?highlightColors.current:null;
  }
  function verticalRelief(distance){
    const shoulder=(distance-.11)*8;
    return -.010*Math.exp(-distance*42)+.029*Math.exp(-shoulder*shoulder)+.014*Math.sin(distance*Math.PI)+.007*distance**5;
  }
  function paperCoordinates(index,x,y,lift=0){
    const rightPage=index%2===1;
    const fromSpine=rightPage?x/pageWidth:1-x/pageWidth;
    return [(rightPage?1:-1)*(SPINE+W*fromSpine),HEIGHT+verticalRelief(fromSpine)+lift,(y/pageHeight-.5)*H];
  }
  function updateHighlights(){
    for(const [sideIndex,mesh] of highlightMeshes.entries()){
      const index=spread*2+sideIndex;
      mesh.visible=false;
      if(turn||!chapter||!book.visible||(sideIndex===0&&!left.visible)||view==="shelf"||sheetOn&&currentIndex()===index)continue;
      const data=printed.get(index);
      if(!data)continue;
      const spans=[];
      for(const row of data.rows){
        let span=null;
        for(const word of row){
          const color=shadeFor(word);
          if(!color){span=null;continue;}
          if(span?.color===color&&word.x-span.right<25)span.right=word.x+word.w;
          else {
            span={color,left:word.x,right:word.x+word.w,y:word.y,h:word.h};
            spans.push(span);
          }
        }
      }
      const geometry=mesh.geometry;
      const vertices=spans.reduce((count,{left,right})=>count+Math.ceil((right-left)/86)*6,0);
      if(!vertices)continue;
      if((geometry.getAttribute("position")?.count||0)<vertices){
        geometry.dispose();
        const size=Math.max(192,2**Math.ceil(Math.log2(vertices)));
        for(const key of ["position","color"]){
          geometry.setAttribute(key,new THREE.BufferAttribute(new Float32Array(size*3),3).setUsage(THREE.DynamicDrawUsage));
        }
      }
      const position=geometry.getAttribute("position"),color=geometry.getAttribute("color");
      let vertex=0;
      for(const strip of spans){
        const pieces=Math.ceil((strip.right-strip.left)/86);
        for(let i=0;i<pieces;i++){
          const x0=strip.left+(strip.right-strip.left)*i/pieces,x1=strip.left+(strip.right-strip.left)*(i+1)/pieces;
          const top=strip.y,bottom=strip.y+strip.h;
          for(const [x,y] of [[x0,top],[x0,bottom],[x1,top],[x1,top],[x0,bottom],[x1,bottom]]){
            position.setXYZ(vertex,...paperCoordinates(index,x,y,.0035));
            color.setXYZ(vertex++,strip.color.r,strip.color.g,strip.color.b);
          }
        }
      }
      geometry.setDrawRange(0,vertex);
      position.needsUpdate=color.needsUpdate=true;
      mesh.visible=true;
    }
  }
  function pagePoint(index,x,y){
    const point=new THREE.Vector3(...paperCoordinates(index,x,y)).project(camera);
    return {x:(point.x+1)*viewportWidth*.5,y:(1-point.y)*viewportHeight*.5};
  }
  function paragraphLandmarks(){
    if(sheetOn||reviewOn)return [];
    const index=currentIndex();
    const current=pages[index], positions=[];
    if(!current)return positions;
    if(!current.landmarks){
      const first=new Map();
      for(const row of current.lines){
        if(row.key&&!first.has(row.paragraph))first.set(row.paragraph,row);
      }
      current.landmarks=[...first.values()];
    }
    const x=index%2?pageWidth-chapter.margin*.5:chapter.margin*.5;
    for(const row of current.landmarks){
      positions.push({number:row.paragraph,key:row.key,...pagePoint(index,x,row.y-chapter.font*.39)});
    }
    return positions;
  }
  function wordRects(keys){
    const included=new Set(keys), rows=new Map();
    for(const index of [spread*2,spread*2+1]){
      if(sheetOn&&(index%2?"right":"left")===side)continue;
      for(const word of paperTexture(index).boxes){
        if(!included.has(word.key))continue;
        const id=index+":"+word.y;
        const row=rows.get(id);
        if(row)row.right=Math.max(row.right,word.x+word.w);
        else rows.set(id,{index,left:word.x,right:word.x+word.w,y:word.y,h:word.h});
      }
    }
    return [...rows.values()].map(({index,left,right,y,h})=>{
      const a=pagePoint(index,left,y),b=pagePoint(index,right,y+h);
      return {left:bounds.left+Math.min(a.x,b.x),right:bounds.left+Math.max(a.x,b.x),
        top:bounds.top+Math.min(a.y,b.y),bottom:bounds.top+Math.max(a.y,b.y),
        width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y)};
    });
  }

  function projectedBox(x,z,y,w,h,object=null){
    const corners=[[-1,-1],[1,-1],[-1,1],[1,1]].map(([sx,sz])=>{
      const point=new THREE.Vector3(x+sx*w*.5,y,z+sz*h*.5);
      if(object)point.applyMatrix4(object.matrixWorld);
      point.project(camera);
      return [(point.x+1)*viewportWidth*.5,(1-point.y)*viewportHeight*.5];
    });
    return {
      left:Math.max(corners[0][0],corners[2][0]), right:Math.min(corners[1][0],corners[3][0]),
      top:Math.max(corners[0][1],corners[1][1]), bottom:Math.min(corners[2][1],corners[3][1]),
    };
  }

  function draw(){
    if(frame||!running)return;
    frame=requestAnimationFrame((now)=>{
      frame=0;
      const moves=Object.entries(animation);
      const casterMotion=Boolean(turn)||moves.some(([name])=>casterAnimations.has(name));
      const motion=moves.some(([name])=>name!=="dictionaryLeaf")||Boolean(drag?.moved||turn||pinch);
      if(motion!==previousMotion)applyPixelBudget(motion);
      previousMotion=motion;
      for(const [name,move] of moves){
        const t=clamp((now-move.begin)/move.time);
        move.draw(move.curve(t));
        if(t===1&&animation[name]===move){delete animation[name];move.done?.();}
      }
      if(highlightsDirty){
        highlightsDirty=false;
        updateHighlights();
      }
      if(shadowDirty||(casterMotion&&now-lastShadow>=1000/27)||(previousCasterMotion&&!casterMotion)){
        renderer.shadowMap.needsUpdate=true;
        shadowDirty=false;
        lastShadow=now;
      }
      previousCasterMotion=casterMotion;
      renderer.render(scene,camera);
      if((layoutDirty||moves.some(([name])=>name==="camera"||name==="dictionary"||name==="cards"))&&
        view!=="shelf"&&!turn&&!takingBook&&chapter){
        layoutDirty=false;
        const focus=side==="right"?1:-1;
        const paper=projectedBox(focus*(W*.5+SPINE),0,HEIGHT+.012,W*.91,H*.92);
        const tool=reviewOn?projectedBox(0,.033,.06,1.15,1.55,reviewCards):
          projectedBox(.011,0,.094,dictionaryWidth,dictionaryHeight,dict);
        const anchor=pagePoint(currentIndex(),currentIndex()%2?pageWidth-62:62,60);
        onLayout({paper,tool,anchor,detailIndex,detailCount:detailPages.length,
          paragraphs:paragraphLandmarks(),width:viewportWidth,height:viewportHeight});
      }
      if(Object.keys(animation).length||moves.length&&motion)draw();
    });
  }
  function animate(name,time,paint,done,curve=ease) {
    if(reduceMotion.matches){
      delete animation[name];paint(1);done?.();
      if(casterAnimations.has(name))shadowDirty=true;
      layoutDirty=true;draw();return;
    }
    animation[name]={begin:performance.now(),time,draw:paint,done,curve};
    draw();
  }
  function currentIndex() { return Math.min(Math.max(0,pages.length-1),spread*2+(side==="right"?1:0)); }
  function currentAnchor(exact=false) {
    const sheet=pages[currentIndex()];
    const keys=sheet?.keys||[];
    return exact&&keys.includes(selected)?selected:keys[0]||sheet?.priorKey||"";
  }
  function tell() {
    layoutDirty=highlightsDirty=true;
    const index=turn?.committed?turn.nextIndex+(turn.direction>0?0:1):currentIndex();
    onState({view,side,turning:Boolean(turn),moving:movingPage,busy:takingBook,index,count:pages.length,
      canBack:currentIndex()>0,canNext:currentIndex()+1<pages.length,
      canFlip:spread*2+2<pages.length,hasRight:spread*2+1<pages.length});
  }
  function readablePage(){
    const rows=pages[currentIndex()]?.lines||[];
    return rows.map(({line,text,paragraph})=>({paragraph,text:line?line.map((part)=>part.text).join(" "):text,
      language:line?"en":"zh-CN"}));
  }
  function updateDictionaryContact(){
    const onPaper=ease(clamp((W+dictionaryWidth*.28-dict.position.x)/(dictionaryWidth*.6)));
    const paperY=HEIGHT+verticalRelief(clamp(dict.position.x/W));
    dictContact.position.set(dict.position.x,.006+paperY*onPaper,dict.position.z+.028);
    dictContact.rotation.order="YXZ";
    dictContact.rotation.y=dict.rotation.y;
    const lift=Math.max(0,dict.position.y-paperY*onPaper);
    dictContact.material.opacity=.54-Math.min(lift*1.3,.29);
    const spread=1+lift*.73;
    dictContact.scale.set(spread,spread,1);
  }
  function moveDictionary(destination,time=510) {
    const origin=dict.position.clone(),startAngle=dict.rotation.y,startTilt=dict.rotation.z;
    if(origin.distanceToSquared(destination)<.00006&&Math.abs(startTilt)<.001)return;
    const travel=origin.distanceTo(destination);
    animate("dictionary",time,(t)=>{
      const glide=ease(clamp((t-.07)/.90));
      const lift=Math.sin(Math.PI*t);
      dict.position.lerpVectors(origin,destination,glide);
      dict.position.y+=lift*(.064+Math.min(travel,.8)*.095);
      dict.rotation.y=startAngle*(1-glide);
      dict.rotation.z=startTilt*(1-t)-Math.sign(destination.x-origin.x)*.061*lift;
      updateDictionaryContact();
    });
  }
  function moveCards(destination,time=460){
    const goal=destination.clone().setY(destination.y+.012);
    const from=reviewCards.position.clone();
    animate("cards",time,(t)=>{
      reviewCards.position.lerpVectors(from,goal,t);
      reviewCards.position.y+=Math.sin(Math.PI*t)*.09;
      reviewCards.rotation.y=.045+t*.02;
    });
  }
  function setReview(value){
    if(reviewOn===value)return;
    reviewOn=value;
    const position=side==="right"?aside:parked;
    if(value){
      reviewCards.position.copy(position).add(new THREE.Vector3(.56,.04,1.64));
      reviewCards.visible=true;
      moveCards(position);
      moveDictionary(new THREE.Vector3(3.76,.014,2.40),400);
    } else {
      const from=reviewCards.position.clone();
      animate("cards",315,(t)=>{
        reviewCards.position.copy(from).add(new THREE.Vector3(t*.49,Math.sin(Math.PI*t)*.075,t*1.72));
      },()=>{reviewCards.visible=false;});
      moveDictionary(position,410);
    }
    draw();
  }
  function poseFor(next){
    const goal=new THREE.Vector3(...yawGuide[next].eye), center=new THREE.Vector3(...yawGuide[next].aim);
    if(next==="shelf")return {goal,center};
    const aspect=Math.max(.32,viewportWidth/Math.max(1,viewportHeight));
    const readingPage=next==="left"||next==="right";
    if(aspect<1.58)goal.y+=(1.58-Math.max(.65,aspect))*3.8;
    if(aspect<1.17){
      if(readingPage){
        const centering=clamp((1.17-aspect)/.28);
        const pageCenter=(next==="left"?-1:1)*(W*.5+SPINE);
        center.x+=(pageCenter-center.x)*centering;
        goal.x=center.x;
      }
      // Fit the active leaf in close-up, or the complete spread in the two wide views.
      const span=readingPage?W+.44:bindingWidth+.58;
      const halfAngle=THREE.MathUtils.degToRad(camera.fov*.5);
      goal.y=Math.max(goal.y,center.y+span/(2*aspect*Math.tan(halfAngle)));
    }
    const orbit=new THREE.Spherical().setFromVector3(goal.sub(center));
    orbit.theta+=limit("yaw",angle.yaw,next);
    orbit.phi=Math.min(1.22,Math.max(readingPage?0:.075,orbit.phi+limit("pitch",angle.pitch,next)));
    orbit.radius*=limit("zoom",angle.zoom,next);
    center.x+=angle.x;
    center.z+=angle.z;
    goal.setFromSpherical(orbit).add(center);
    return {goal,center,theta:orbit.theta};
  }
  function moveView(next,time=640,placeDict=true,after=null){
    if(!yawGuide[next])return;
    const origin=camera.position.clone(),originAim=aim.clone();
    const pose=poseFor(next),{goal,center:goalAim}=pose;
    const start=camera.quaternion.clone(), end=poseQuaternion(pose);
    arrival?.();
    arrival=after;
    if(next==="left"||next==="right")side=next;
    view=next;
    if(placeDict&&next!=="shelf"){
      const toolPosition=next==="right"||turn?aside:parked;
      if(reviewOn)moveCards(toolPosition);
      else moveDictionary(toolPosition,movingPage?380:510);
    }
    tell();
    animate("camera",time,(t)=>{
      const drift=t*.76+settle(t)*.24;
      camera.position.lerpVectors(origin,goal,drift);
      if(!movingPage&&origin.distanceToSquared(goal)>.001)camera.position.y+=Math.sin(Math.PI*drift)*(next==="shelf"?.19:.065);
      aim.lerpVectors(originAim,goalAim,drift);
      camera.quaternion.slerpQuaternions(start,end,drift);
    },()=>{
      const done=arrival;arrival=null;done?.(true);
      schedulePrints();
    });
  }
  function adjustView(change,smooth=false){
    if(locked||view==="shelf"||turn||movingPage||takingBook)return false;
    for(const key of Object.keys(change))angle[key]=limit(key,change[key]);
    onCameraChange({...angle});
    const {goal,center,theta}=poseFor(view);
    if(smooth){
      moveView(view,205,false);
    } else {
      arrival?.();arrival=null;delete animation.camera;
      camera.position.copy(goal);aim.copy(center);orient(camera,aim,theta);layoutDirty=true;draw();
      schedulePrints();
    }
    return true;
  }
  function zoom(factor,smooth=false){
    return adjustView({zoom:angle.zoom*factor},smooth);
  }

  function openChapter(next,anchor="",reflow=false){
    const changedPaper=chapter?.paper!==next.paper;
    if(changedPaper)paperStock.clear();
    chapter=next;
    movingPage=false;queuedTurn=null;delete animation.turn;
    if(!reflow)selected=null;
    marked=new Map(next.marked);
    for(const texture of printed.values())texture.map.dispose();
    printed.clear();
    pages=paginate(next);
    const at=pages.findIndex(page=>page.keys.includes(anchor));
    const index=at<0&&reflow?Math.min(currentIndex(),pages.length-1):Math.max(0,at);
    spread=Math.floor(index/2);
    const nextSide=index%2?"right":"left";
    cover.material=ridge.material=coverMats[next.tone%tones.length];
    turn=null;turnFront.visible=turnBack.visible=false;
    warm.visible=next.candle;
    glow.visible=next.candle;
    lampShade.emissiveIntensity=next.candle?.32:.045;
    const keepPose=reflow&&(view==="overview"||view===nextSide||view==="shelf");
    side=nextSide;
    textureSize=desiredTextureSize();
    mountPages();
    schedulePrints();
    if(changedPaper&&reflow&&detailTexture)setDetail(detailInfo,false);
    if(keepPose)tell();
    else moveView(side,510);
  }

  function turnProgress(fraction) {
    const {direction,startIndex,nextIndex,below}=turn;
    turn.fraction=fraction;
    const index=fraction>.02?(direction===1?nextIndex+1:nextIndex):startIndex;
    if(index!==turn.underIndex){
      below.material.map=paperTexture(index).map;
      below.material.needsUpdate=true;
      turn.underIndex=index;
    }
    leafSurface(turningGeometry,fraction,direction,W,H,HEIGHT+.007,SPINE);
    restRibbon(.025*Math.sin(Math.PI*fraction));
    turningBackGeometry.setAttribute("position",turningGeometry.getAttribute("position"));
    turningBackGeometry.setAttribute("normal",turningGeometry.getAttribute("normal"));
    turningBackGeometry.boundingSphere=turningGeometry.boundingSphere;
    draw();
  }
  function beginTurn(direction,manual=false){
    if(!chapter||turn||takingBook||view==="shelf")return false;
    const target=spread+direction;
    if(target<0||target*2>=pages.length)return false;
    const forward=direction>0;
    const startIndex=spread*2+(forward?1:0), nextIndex=target*2;
    turningGeometry.setAttribute("uv",forward?turnUV:turnReverseUV);
    turningBackGeometry.setAttribute("uv",forward?turnReverseUV:turnUV);
    turnFront.material.side=forward?THREE.FrontSide:THREE.BackSide;
    turnBack.material.side=forward?THREE.BackSide:THREE.FrontSide;
    turnFront.material.map=paperTexture(startIndex).map;
    turnBack.material.map=paperTexture(nextIndex+(forward?0:1)).map;
    turnFront.material.needsUpdate=turnBack.material.needsUpdate=true;
    turnFront.visible=turnBack.visible=true;
    shadowDirty=highlightsDirty=true;
    turn={direction,startIndex,nextIndex,below:forward?right:left,fraction:0,source:side};
    if(!manual&&direction<0)moveDictionary(aside,200);
    tell();
    turnProgress(0);
    return true;
  }
  function settlePage(){
    movingPage=false;
    tell();
    schedulePrints();
    const next=queuedTurn;queuedTurn=null;
    if(next)requestAnimationFrame(next);
  }
  function land(commit,fromDrag=true){
    if(!turn)return;
    const pending=turn, origin=pending.fraction;
    if(!commit){
      animate("turn",160+140*origin,(t)=>turnProgress(origin*(1-t)),()=>{
        turn=null;turnFront.visible=turnBack.visible=false;shadowDirty=true;
        restRibbon();mountPages();settlePage();
      });
      return;
    }

    const forward=pending.direction>0;
    const next=forward?"left":"right";
    pending.committed=true;
    const from=camera.position.clone(), startAim=aim.clone(), start=camera.quaternion.clone();
    const pose=poseFor(next), end=poseQuaternion(pose);
    const paperTime=fromDrag?120+300*(1-origin):360;
    const wait=fromDrag||forward?0:36;
    const paperEnd=paperTime+wait;
    const total=fromDrag?paperTime+300:800;
    let mounted=false;
    const mount=()=>{
      if(mounted)return;
      mounted=true;
      spread+=pending.direction;side=view=next;
      turnFront.visible=turnBack.visible=false;shadowDirty=true;restRibbon();
      mountPages();
      if(forward)moveDictionary(parked,Math.min(400,Math.max(1,total-paperEnd)));
    };
    movingPage=true;
    tell();
    if(fromDrag&&!forward)moveDictionary(aside,200);
    animate("turn",total,(t)=>{
      const elapsed=t*total, progress=clamp((elapsed-wait)/paperTime);
      const earlyCurl=forward?0:1.35*progress*(1-progress)**4;
      const paper=fromDrag?1-(1-progress)**1.32:.35*progress+.65*ease(progress)+earlyCurl;
      const horizontal=fromDrag?1-(1-paper)**2:settle(paper);
      const peak=fromDrag?.275:.25;
      const lift=t<peak?Math.sin(Math.PI*t/(2*peak)):Math.cos(Math.PI*(t-peak)/(2*(1-peak)));
      camera.position.lerpVectors(from,pose.goal,horizontal);
      camera.position.y+=lift*.10*(from.y-startAim.y);
      aim.lerpVectors(startAim,pose.center,horizontal);
      camera.quaternion.slerpQuaternions(start,end,horizontal);
      if(!mounted)turnProgress(origin+(1-origin)*paper);
      if(elapsed>=paperEnd)mount();
      layoutDirty=true;
    },()=>{
      mount();turn=null;
      camera.position.copy(pose.goal);aim.copy(pose.center);camera.quaternion.copy(end);
      if(forward)onPosition(currentAnchor());
      settlePage();
    },(t)=>t);
  }
  function flip(direction) {
    if(turn||movingPage){queuedTurn=()=>flip(direction);return true;}
    if(!beginTurn(direction))return false;
    land(true,false);
    return true;
  }
  function focus(next,save=false,onArrival=null,animateView=true){
    if(!chapter||turn||takingBook)return;
    if(next==="right"&&spread*2+1>=pages.length)return;
    if(view===next&&!animation.camera){
      if(save)onPosition(currentAnchor());
      onArrival?.();
      return;
    }
    movingPage=true;
    moveView(next,animateView?450:1,true,(landed)=>{
      if(landed&&save)onPosition(currentAnchor());
      if(landed)settlePage();
      onArrival?.();
    });
  }
  function step(direction){
    if(!chapter||takingBook||view==="shelf")return;
    if(turn||movingPage){queuedTurn=()=>step(direction);return;}
    if(direction===1&&side==="left"&&spread*2+1<pages.length){focus("right",true);return;}
    if(direction===-1&&side==="right"){focus("left");return;}
    flip(direction);
  }
  function seek(key,onArrival=null,animateView=true){
    if(!key||turn||takingBook)return false;
    const index=pages.findIndex(page=>page.keys.includes(key));
    if(index<0)return false;
    queuedTurn=null;
    const spreadChanged=Math.floor(index/2)!==spread;
    spread=Math.floor(index/2);
    if(spreadChanged)mountPages();
    focus(index%2?"right":"left",false,onArrival,animateView);
    return true;
  }
  function setDetail(info,animatePage=true,keepPage=false){
    detailInfo=info;
    const metrics=dictionaryMetrics();
    detailScale=metrics.cssScale;
    detailPrintSize=metrics.height;
    detailPages=paginateDictionary(info,detailScale);
    detailIndex=keepPage?Math.min(detailIndex,detailPages.length-1):0;
    showDetailPage(detailIndex,animatePage);
  }
  function showDetailPage(index,animatePage=true){
    if(index<0||index>=detailPages.length)return;
    detailIndex=index;
    const next=printDictionary(index,outgoingDetail||detailSpare);
    detailSpare=null;
    outgoingDetail=detailTexture;
    const firstPage=!detailTexture;
    detailTexture=next;
    dictPage.material.map=next;
    if(firstPage)dictPage.material.needsUpdate=true;
    const clearPage=()=>{
      dictFlip.visible=false;
      detailSpare=outgoingDetail;
      outgoingDetail=null;
      shadowDirty=true;
    };
    if(outgoingDetail&&animatePage){
      const firstFlip=!dictFlip.material.map;
      dictFlip.material.map=outgoingDetail;
      if(firstFlip)dictFlip.material.needsUpdate=true;
      dictFlip.visible=true;
      animate("dictionaryLeaf",134,(t)=>{
        leafSurface(dictFlipGeometry,t*.86,1,dictionaryWidth,dictionaryHeight,.099,0,.76);
      },clearPage);
    } else {
      delete animation.dictionaryLeaf;
      clearPage();
    }
    layoutDirty=true;
    draw();
  }

  function renderShelf(items){
    const changed=items.length!==roomBooks.length||items.some((item,i)=>{
      const old=roomBooks[i];
      return !old||old.id!==item.id||old.tone!==item.tone||old.title!==item.title;
    });
    roomBooks=items;
    if(!changed){
      for(const entry of shelfBooks){
        const visible=atFirstShelf||entry.id!==chapter?.book;
        if(entry.group.visible!==visible){entry.group.visible=visible;shadowDirty=true;}
      }
      draw();
      return;
    }
    for(const entry of shelfBooks){
      cabinet.remove(entry.group);
      entry.group.traverse((child)=>{
        if(child.isMesh)child.geometry.dispose();
      });
      entry.face.material.map.dispose();entry.face.material.dispose();
    }
    shelfBooks.length=0;
    const featured=items.slice(0,9);
    for(const [i,info] of featured.entries()){
      const ar=textureCanvas(280,560),ctx=ar.getContext("2d");
      ctx.drawImage(leatherImage,0,0,280,560);
      ctx.strokeStyle="#b99a64";ctx.lineWidth=5;ctx.strokeRect(18,19,244,522);
      ctx.fillStyle="#ecd2a1";ctx.font=typeface(51,600);ctx.textAlign="center";
      const name=[...info.title];
      for(let row=0;row<Math.min(5,Math.ceil(name.length/2));row++){
        const printed=name.slice(row*2,row*2+2).join("");
        ctx.fillText(row===4&&name.length>10?printed+"…":printed,140,115+row*78,221);
      }
      const group=new THREE.Group();
      group.position.set(-.79+(i%3)*.79,[.98,2.19,-.24][Math.floor(i/3)],.36);
      cabinet.add(group);
      const body=box(group,[.62,.903,.28],[0,0,0],coverMats[info.tone%tones.length]);
      body.userData.bookId=info.id;
      const face=new THREE.Mesh(new THREE.PlaneGeometry(.575,.865),material({map:canvasTexture(ar),color:0xecd5b9}));
      face.position.z=.143;face.userData.bookId=info.id;group.add(face);
      group.visible=atFirstShelf||info.id!==chapter?.book;
      shelfBooks.push({group,face,id:info.id});
    }
    shadowDirty=true;
    draw();
  }
  function openShelf(instant=false){
    if(turn||takingBook||!chapter)return;
    atFirstShelf=instant;
    for(const entry of shelfBooks)entry.group.visible=instant||entry.id!==chapter.book;
    shadowDirty=true;
    moveDictionary(parked,440);
    if(instant){
      const {goal,center}=poseFor("shelf");
      camera.position.copy(goal);aim.copy(center);orient(camera,aim);
    }
    moveView("shelf",instant?1:1100,false);
  }
  function takeBook(id){
    if(takingBook||view!=="shelf")return;
    const row=roomBooks.find((entry)=>entry.id===id);
    if(!row?.available){onOpenBook(id);return;}
    if(id===chapter.book&&!atFirstShelf){focus(side);return;}
    atFirstShelf=false;
    const shelf=shelfBooks.find((book)=>book.id===id);
    const from=shelf?.group.getWorldPosition(new THREE.Vector3())||new THREE.Vector3(-2.45,.95,-4.3);
    const raised=from.clone().add(new THREE.Vector3(0,.09,.66));
    const over=new THREE.Vector3(-.76,1.45,-1.02),desk=new THREE.Vector3(0,.22,0);
    const prop=new THREE.Group();
    const solid=box(prop,[.66,.96,.28],[0,0,0],coverMats[row.tone%tones.length]);
    if(shelf)prop.add(shelf.face.clone());
    scene.add(prop);
    transientBook={prop,geometry:solid.geometry};
    takingBook=true;
    if(shelf)shelf.group.visible=false;
    book.visible=false;
    moveView("left",1440,false);
    animate("take",1480,(t)=>{
      if(t<.24)prop.position.lerpVectors(from,raised,t/.24);
      else {
        const q=(t-.24)/.76;
        prop.position.copy(raised).multiplyScalar((1-q)*(1-q));
        prop.position.addScaledVector(over,2*q*(1-q)).addScaledVector(desk,q*q);
      }
      prop.rotation.x=-Math.PI*.5*t;
      prop.rotation.y=Math.sin(Math.PI*t)*.19;
      prop.scale.setScalar(1+t*.72);
    },()=>{
      scene.remove(prop);solid.geometry.dispose();transientBook=null;takingBook=false;book.visible=true;
      onOpenBook(id);
      const flap=new THREE.Group();flap.userData.roomOpening=true;flap.position.y=.208;book.add(flap);
      const coverLeaf=bindingWidth*.5;
      const leaf=roundedSlab(flap,coverLeaf,bindingHeight,.021,.074,[coverLeaf*.5,0,0],cover.material,.006);
      left.visible=false;
      animate("flap",525,(t)=>{
        flap.rotation.z=Math.PI*t;
        flap.position.y=.208+.038*Math.sin(Math.PI*t);
        const revealed=t>.53;
        if(left.visible!==revealed){left.visible=revealed;highlightsDirty=true;}
      },()=>{
        left.visible=true;
        book.remove(flap);
        leaf.geometry.dispose();
      });
      tell();
    });
  }

  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
  function aimRay(event){
    pointer.set((event.clientX-bounds.left)/viewportWidth*2-1,1-(event.clientY-bounds.top)/viewportHeight*2);
    ray.setFromCamera(pointer,camera);
  }
  function hit(event,objects){
    aimRay(event);
    return ray.intersectObjects(objects,false)[0];
  }
  function pageWord(event){
    if(!chapter||!bounds||turn)return null;
    aimRay(event);
    const {origin,direction}=ray.ray;
    if(direction.y>=-.001)return null;
    let plane=HEIGHT,x=0,z=0,distance=0;
    for(let i=0;i<3;i++){
      distance=(plane-origin.y)/direction.y;
      if(distance<0)return null;
      x=origin.x+direction.x*distance;
      z=origin.z+direction.z*distance;
      plane=HEIGHT+verticalRelief(clamp((Math.abs(x)-SPINE)/W));
    }
    const across=(Math.abs(x)-SPINE)/W;
    if(across<0||across>1||Math.abs(z)>H*.5)return null;
    const rightPage=x>0,index=spread*2+(rightPage?1:0);
    if(sheetOn&&currentIndex()===index)return {index};
    const localX=(rightPage?across:1-across)*pageWidth,y=(z/H+.5)*pageHeight;
    const rows=printed.get(index)?.rows;
    if(!rows?.length||localX<chapter.margin-6||localX>pageWidth-chapter.margin+6)return {index};
    const leading=Math.round(chapter.font*1.54);
    const centerOf=([word])=>word.y+word.h*.5;
    const line=rows.find((row,i)=>{
      const mid=centerOf(row);
      const top=i?Math.max(mid-leading*.5,(centerOf(rows[i-1])+mid)*.5):mid-leading*.5;
      const bottom=i+1<rows.length?Math.min(mid+leading*.5,(centerOf(rows[i+1])+mid)*.5):mid+leading*.5;
      return y>=top&&y<bottom;
    });
    if(!line)return {index};
    const inside=line.find(({x,w})=>localX>=x&&localX<=x+w);
    if(inside)return {index,...inside};
    const {x:ax,y:ay}=pagePoint(index,0,0),{x:bx,y:by}=pagePoint(index,pageWidth,0);
    const halfTarget=(event.pointerType==="touch"?16:12)*pageWidth/Math.max(1,Math.hypot(bx-ax,by-ay));
    const first=line[0], last=line.at(-1);
    if(localX<first.x-halfTarget||localX>last.x+last.w+halfTarget)return {index};
    const nearest=line.reduce((best,word)=>{
      const distance=({x,w})=>Math.max(x-localX,localX-x-w,0);
      return distance(word)<distance(best)?word:best;
    },first);
    return {index,...nearest};
  }
  function paperCorner(event) {
    for(const direction of [1,-1]){
      const spreadAfter=spread+direction;
      if(spreadAfter<0||spreadAfter*2>=pages.length)continue;
      const position=new THREE.Vector3(direction*(W+SPINE)*.991,HEIGHT+.006,H*.478).project(camera);
      const x=bounds.left+(position.x+1)*viewportWidth*.5;
      const y=bounds.top+(1-position.y)*viewportHeight*.5;
      if(Math.hypot(x-event.clientX,y-event.clientY)<54)return direction;
    }
    return 0;
  }
  function dragProjection(direction){
    const v=.978, strip=W/turningGeometry.userData.columns;
    const table=[];
    for(let i=0;i<=100;i++){
      const p=i/100, angle=p*Math.PI, lift=Math.sin(angle);
      const lead=Math.sin(Math.PI*clamp(p*1.26));
      let x=0,y=0;
      for(const step of turningGeometry.userData.steps.slice(1)){
        const local=angle+lift*(v-.37)*step.lag+lead*step.curl;
        x+=Math.cos(local)*strip;y+=Math.sin(local)*strip;
      }
      projected.set(direction*(x+SPINE*Math.cos(angle)),HEIGHT+.007+Math.max(-.004,y)+verticalRelief(1)+.009*lift,
        (v-.5)*H+.060*lift*(v-.28)).project(camera);
      const offset=-direction*(1+projected.x)*viewportWidth*.5;
      table.push(Math.max(table.at(-1)??offset,offset));
    }
    projected.set(0,HEIGHT,0).project(camera);
    const spine=-direction*(1+projected.x)*viewportWidth*.5;
    return {table,spine};
  }
  function dragFraction(start,event){
    const {table,spine}=start.projection;
    const pull=(start.x-event.clientX)*start.corner;
    const grip=12*(1-clamp((pull-12)/32));
    const target=Math.min(table.at(-1),Math.max(table[0],table[0]+pull-grip));
    let i=table.findIndex((x)=>x>=target);
    if(i<0)i=100;
    const previous=table[Math.max(0,i-1)], step=table[i]-previous;
    const ratio=step>0?(target-previous)/step:0;
    const threshold=table.findIndex((x)=>x>=spine);
    let platform=table.findIndex((x)=>x>table[0]+4)/100;
    platform=Math.max(0,platform);
    return {progress:Math.max(Math.max(0,i-1+ratio)/100,platform*clamp((pull-12)/32)),threshold:threshold/100};
  }
  let drag=null,pinch=null;
  const touches=new Map();
  function touchMetrics(){
    const [a,b]=touches.values();
    return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,span:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  canvas.addEventListener("pointerdown",(event)=>{
    if(event.button!==0||!running||!bounds||takingBook||turn||movingPage)return;
    if(event.pointerType==="touch"){
      touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
      canvas.setPointerCapture(event.pointerId);
      if(touches.size>1){
        if(touches.size===2)pinch={...touchMetrics(),angle:{...angle}};
        drag=null;paintPhrase();
        return;
      }
    }
    if(drag)return;
    const textDrag=selectingPhrase||(!choosingSentence&&!reviewOn&&!sheetOn&&!event.shiftKey&&event.pointerType!=="touch");
    const phraseKey=view!=="shelf"&&textDrag&&!hit(event,[dictPage])?pageWord(event)?.key:"";
    drag={x:event.clientX,y:event.clientY,id:event.pointerId,corner:!sheetOn&&!selectingPhrase&&view!=="shelf"&&paperCorner(event),
      angle:{...angle},pan:event.shiftKey,phraseKey,phraseEnd:phraseKey};
    if(phraseKey&&selectingPhrase)paintPhrase(phraseKey,phraseKey);
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove",(event)=>{
    if(!running||!bounds)return;
    if(touches.has(event.pointerId)){
      touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(pinch&&touches.size>=2){
        const now=touchMetrics();
        adjustView({x:pinch.angle.x+(pinch.x-now.x)*.008,z:pinch.angle.z+(pinch.y-now.y)*.008,
          zoom:pinch.angle.zoom*pinch.span/Math.max(12,now.span)});
        return;
      }
    }
    if(!drag){
      if(view==="shelf")canvas.style.cursor=hit(event,shelfBooks.filter(entry=>entry.group.visible).map(entry=>entry.face))?"pointer":"default";
      else if(turn||takingBook)canvas.style.cursor="default";
      else {
        const hitWord=pageWord(event);
        const word=hitWord?.key||"";
        const hovered=hitWord?.sentence||"";
        const inScope=paragraphScope===null||hitWord?.paragraph===paragraphScope;
        const highlighted=inScope?hovered:"";
        if(choosingSentence&&highlighted!==hoveredSentence){
          hoveredSentence=highlighted;
          redrawHighlights();
        }
        const cursor=paperCorner(event)?"grab":((!reviewOn&&hit(event,[dictPage]))||word?"pointer":locked?"default":"grab");
        if(canvas.style.cursor!==cursor)canvas.style.cursor=cursor;
      }
      return;
    }
    if(event.pointerId!==drag.id)return;
    if(drag.phraseKey){
      const end=pageWord(event)?.key;
      if(end&&end.split(":")[0]===drag.phraseKey.split(":")[0]&&end!==drag.phraseEnd){
        drag.phraseEnd=end;paintPhrase(drag.phraseKey,end);
      }
      return;
    }
    const dx=drag.x-event.clientX;
    const dy=drag.y-event.clientY;
    const pull=dx*drag.corner;
    if(drag.active||(drag.corner&&pull>12&&!drag.moved&&!reduceMotion.matches)){
      if(!turn){
        drag.projection=dragProjection(drag.corner);
        if(!beginTurn(drag.corner,true))return;
      }
      drag.active=true;
      const {progress,threshold}=dragFraction(drag,event);
      drag.threshold=threshold;
      const now=performance.now();
      drag.motion=(drag.motion||[]).filter((sample)=>sample.time>=now-85);
      drag.motion.push({x:event.clientX,time:now});
      canvas.style.cursor="grabbing";
      turnProgress(progress);
      return;
    }
    if(Math.hypot(dx,dy)<6||drag.corner)return;
    const start=drag.angle;
    const change=drag.pan?{x:start.x+dx*.008,z:start.z+dy*.008}:
      {yaw:start.yaw+dx*.004,pitch:start.pitch+dy*.003};
    if(adjustView(change)){drag.moved=true;canvas.style.cursor="grabbing";}
  });
  canvas.addEventListener("pointerup",(event)=>{
    touches.delete(event.pointerId);
    if(pinch&&touches.size<2){pinch=null;draw();schedulePrints();}
    if(event.pointerId!==drag?.id)return;
    const start=drag;drag=null;canvas.style.cursor="default";
    if(start.moved){draw();schedulePrints();}
    if(start.phraseKey&&(selectingPhrase||start.phraseEnd!==start.phraseKey)){
      paintPhrase();
      if(start.phraseEnd!==start.phraseKey)onSpan(start.phraseKey,start.phraseEnd);
      return;
    }
    if(start.active){
      const now=performance.now(), sample=start.motion?.find(({time})=>now-time<=85);
      const speed=sample?(sample.x-event.clientX)*start.corner/Math.max(20,now-sample.time):0;
      const {progress,threshold}=dragFraction(start,event);
      turnProgress(progress);
      const crossed=threshold>=0&&progress>=threshold;
      land(crossed||progress>.09&&speed>viewportWidth*.00030);
      return;
    }
    if(start.moved||Math.hypot(event.clientX-start.x,event.clientY-start.y)>12)return;
    if(start.corner&&flip(start.corner))return;
    if(view==="shelf"){
      const choice=hit(event,shelfBooks.filter(entry=>entry.group.visible).flatMap(entry=>entry.group.children));
      if(choice)takeBook(choice.object.userData.bookId);
      return;
    }
    if(reviewOn)return;
    if(hit(event,[dictPage])){onWord(null,"dictionary");return;}
    const word=pageWord(event);
    if(!word)return;
    if(!locked&&!sheetOn&&(word.index%2?"right":"left")!==side)focus(word.index%2?"right":"left",word.index%2===1);
    if(word.key)onWord(word.key,"lookup");
  });
  canvas.addEventListener("pointercancel",(event)=>{
    touches.delete(event.pointerId);
    if(touches.size<2)pinch=null;
    if(drag?.active&&turn)land(false);
    drag=null;paintPhrase();
    draw();
  });
  canvas.addEventListener("dblclick",(event)=>{
    if(!running||reviewOn||selectingPhrase||turn||takingBook||view==="shelf"||hit(event,[dictPage]))return;
    const word=pageWord(event);
    if(word?.key)onWord(word.key,"mark");
  });
  canvas.addEventListener("wheel",(event)=>{
    if(!running||locked||view==="shelf"||turn||takingBook)return;
    const units=event.deltaMode===1?16:event.deltaMode===2?viewportHeight:1;
    if(zoom(Math.exp(Math.max(-.28,Math.min(.28,event.deltaY*units*.00165)))))event.preventDefault();
  },{passive:false});

  function desiredTextureSize(){
    if(!viewportHeight||!viewportWidth)return pageHeight;
    const pose=poseFor(side);
    const rotation=poseQuaternion(pose);
    measureCamera.position.copy(pose.goal);measureCamera.quaternion.copy(rotation);
    measureCamera.aspect=camera.aspect;measureCamera.updateProjectionMatrix();measureCamera.updateMatrixWorld();
    const scale=viewportHeight*.5*Math.min(deviceRatio,Math.sqrt(12_000_000/(viewportWidth*viewportHeight)));
    const page=currentIndex();
    const height=[0,pageWidth].reduce((total,x)=>{
      const top=pageTop.set(...paperCoordinates(page,x,0)).project(measureCamera).y;
      const bottom=projected.set(...paperCoordinates(page,x,pageHeight)).project(measureCamera).y;
      return total+Math.abs(top-bottom)*.5;
    },0);
    return Math.min(3072,renderer.capabilities.maxTextureSize,Math.max(512,Math.ceil(height*scale)));
  }
  function schedulePrints(){
    clearTimeout(textureTimer);
    cancelIdle(idleWork);
    if(!running||!chapter||view==="shelf")return;
    textureTimer=setTimeout(()=>{
      if(!running||!chapter||turn||movingPage||animation.camera||drag?.moved||pinch)return;
      const desired=desiredTextureSize();
      const dictionary=dictionaryMetrics();
      if(Math.abs(dictionary.cssScale-detailScale)>detailScale*.04||Math.abs(dictionary.height-detailPrintSize)>detailPrintSize*.08){
        setDetail(detailInfo,false,true);
      }
      if(Math.abs(desired-textureSize)>textureSize*.1){
        textureSize=desired;
        mountPages();
        layoutDirty=highlightsDirty=true;draw();
      }
      idleWork=nextFrame(()=>{
        if(!running||!chapter||turn||view==="shelf"||movingPage||animation.camera||drag?.moved||pinch)return;
        const first=Math.max(0,spread*2-2), last=Math.min(pages.length,spread*2+4);
        for(let index=first;index<last;index++)renderer.initTexture(paperTexture(index).map);
        if(!warmed&&pages.length>2){
          warmed=true;
          const target=new THREE.WebGLRenderTarget(1,1);
          const previous=renderer.getRenderTarget();
          const map=paperTexture(Math.min(pages.length-1,spread*2+1)).map;
          for(const leaf of [turnFront,turnBack]){
            leaf.material.map=map;leaf.visible=true;
          }
          leafSurface(turningGeometry,.35,1,W,H,HEIGHT+.007,SPINE);
          turningBackGeometry.setAttribute("position",turningGeometry.getAttribute("position"));
          turningBackGeometry.setAttribute("normal",turningGeometry.getAttribute("normal"));
          turningBackGeometry.boundingSphere=turningGeometry.boundingSphere;
          try {
            // The screen and an offscreen render target use different output shader variants.
            for(const forward of [true,false]){
              turnFront.material.side=forward?THREE.FrontSide:THREE.BackSide;
              turnBack.material.side=forward?THREE.BackSide:THREE.FrontSide;
              turnFront.material.needsUpdate=turnBack.material.needsUpdate=true;
              renderer.compile(scene,camera);
              renderer.setRenderTarget(target);renderer.shadowMap.needsUpdate=true;
              renderer.render(scene,camera);
              renderer.setRenderTarget(previous);
            }
          } finally {
            renderer.setRenderTarget(previous);target.dispose();
            turnFront.visible=turnBack.visible=false;
            shadowDirty=true;
          }
        }
      });
    },200);
  }
  function applyPixelBudget(motion){
    if(!viewportWidth||!viewportHeight)return;
    const cap=motion?1.45:deviceRatio;
    const budget=motion?2_200_000:12_000_000;
    const ratio=Math.min(deviceRatio,cap,Math.sqrt(budget/(viewportWidth*viewportHeight)));
    if(Math.abs(ratio-pixelRatio)<.012)return;
    pixelRatio=ratio;
    renderer.setPixelRatio(ratio);
  }
  function size() {
    if(!running)return;
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    bounds=rect;
    const ratio=window.devicePixelRatio||1;
    if(viewportWidth===rect.width&&viewportHeight===rect.height&&deviceRatio===ratio)return;
    deviceRatio=ratio;
    viewportWidth=rect.width;
    viewportHeight=rect.height;
    applyPixelBudget(previousMotion);
    renderer.setSize(viewportWidth,viewportHeight,false);
    camera.aspect=viewportWidth/viewportHeight;
    parked.x=1.25-.18*clamp((1.42-camera.aspect)/.25);
    camera.updateProjectionMatrix();
    layoutDirty=true;
    if(!takingBook&&!turn&&!movingPage)moveView(view,130);
    schedulePrints();
    draw();
  }
  window.addEventListener("resize",size,{passive:true});
  canvas.addEventListener("webglcontextrestored",()=>{
    warmed=false;
    shadowDirty=layoutDirty=highlightsDirty=true;
    schedulePrints();
    draw();
  });

  return {
    show(){running=true;size();draw();},
    hide(){
      running=false;cancelAnimationFrame(frame);frame=0;
      clearTimeout(textureTimer);cancelIdle(idleWork);movingPage=false;queuedTurn=null;
      arrival?.();arrival=null;
      if(transientBook){scene.remove(transientBook.prop);transientBook.geometry.dispose();transientBook=null;}
      for(const prop of book.children.filter((child)=>child.userData.roomOpening)){
        book.remove(prop);
        prop.children[0].geometry.dispose();
      }
      animation={};drag=null;pinch=null;touches.clear();takingBook=false;book.visible=true;dictFlip.visible=false;
      left.visible=true;
      restRibbon();
      shadowDirty=highlightsDirty=true;
      if(turn){turn=null;turnFront.visible=turnBack.visible=false;mountPages();}
    },
    openChapter,focus,step,seek,flip,openShelf,takeBook,renderShelf,setDetail,markSet,select,currentAnchor,wordRects,readablePage,
    setReview,highlightReview,sentenceMode,zoom,
    requestLayout(){layoutDirty=true;draw();},
    pageDetail(direction){showDetailPage(detailIndex+direction);},
    detailText(){return (detailPages[detailIndex]||[]).map(({text})=>text);},
    cancelDrag(){
      if(!drag?.active||!turn)return false;
      drag=null;canvas.style.cursor="default";land(false);
      return true;
    },
    setSheet(value){if(sheetOn!==value){sheetOn=value;mountPages();}},
    phraseMode(value){selectingPhrase=value;paintPhrase();},
    setLocked(value){locked=value;},
    resetView(){return adjustView({yaw:0,pitch:0,zoom:1,x:0,z:0},true);},
    backToDesk(){if(!takingBook)focus(side);},
  };
}
