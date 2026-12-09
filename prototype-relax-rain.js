"use strict";

const relaxRainVertex = `
attribute vec2 aCorner;
attribute vec4 aDrop;
attribute vec2 aStyle;
uniform float uTime;
varying vec2 vPoint;
varying float vLife;
varying float vTrail;
varying float vSize;
void main() {
  float path = aDrop.y + uTime * aDrop.z;
  float cycle=fract(path);
  // A pinned bead detaches, accelerates, then drains off the pane.
  float pinned=.13+.44*fract(aStyle.y*.618+floor(path)*.417);
  float travel=mix(pinned,1.0,smoothstep(.39,.99,cycle));
  float y=mix(aDrop.y,travel,aStyle.x);
  float x = fract(aDrop.x + floor(path) * .383);
  x = (x - .5) * 2.7 + sin(y * 16.0 + aStyle.y) * .008;
  float size = aDrop.w;
  vec2 centre = vec2(x,1.18-y*2.36);
  vec2 offset = aCorner * size * vec2(1.0,-1.0);
  vLife = mix(1.0,smoothstep(.0,.09,cycle)*(1.0-smoothstep(.95,1.0,cycle)),aStyle.x);
  vPoint = aCorner;
  vTrail = aStyle.x*smoothstep(.40,.59,cycle);
  vSize = size;
  gl_Position = relaxProject(vec3(centre + offset,1.0));
}`;

const relaxRainFragment = `
uniform sampler2D uColour;
uniform vec2 uSize;
varying vec2 vPoint;
varying float vLife;
varying float vTrail;
varying float vSize;
void main() {
  vec2 p = vPoint * vec2(1.0+.14*vPoint.y,.83);
  float d = length(p);
  float dome = sqrt(max(0.0,1.0-d*d));
  float drop = 1.0-smoothstep(.8,1.06,d);
  float line = 1.0-smoothstep(.074,.24,abs(vPoint.x - .078*sin(vPoint.y*1.2)));
  float trail = line * smoothstep(-7.4,-1.0,vPoint.y) * (1.0-smoothstep(-1.6,-.27,vPoint.y)) * vTrail;
  float alpha = clamp(vLife*(drop*.97 + trail*.48),0.0,.97);
  if (alpha < .002) discard;
  vec2 uv = gl_FragCoord.xy/uSize;
  vec2 shift = vec2(p.x,-p.y) * vSize * (.15+.68*dome) * vec2(uSize.y/uSize.x,1.0);
  vec2 aspect=vec2(uSize.y/uSize.x,1.0);
  vec3 colour=texture2D(uColour,uv-shift*drop*2.7+vec2(.001*trail,0.0)).rgb;
  vec3 incident=texture2D(uColour,uv+vec2(-.020,.038)*aspect).rgb;
  float illumination=dot(max(colour,incident),vec3(.2126,.7152,.0722));
  float top = max(0.0,-p.x*.37-p.y*.81);
  float light = (1.0-smoothstep(.07,.26,length((p-vec2(-.31,-.52))*vec2(1.0,1.4))))*drop;
  float lip = smoothstep(.64,.99,d)*top*drop;
  float shadow = smoothstep(.52,1.02,d)*max(0.0,p.x*.60+p.y*.56)*drop;
  colour*=1.025-shadow*.42;
  colour+=mix(incident,vec3(1.0,.97,.91),.28)*smoothstep(.10,.74,illumination)*
          (light*.65+lip*.34+trail*.06);
  gl_FragColor = vec4(colour,alpha);
}`;

function makeRelaxationRain() {
  const vertices = [];
  let seed = 183545;
  const random = () => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i=0;i<290;i++) {
    const runs=i<14, size=runs ? .0061+random()*.0083 : .0024+Math.pow(random(),1.9)*.0082;
    const drop=[(i%25 + random())/25,random(),runs ? .018+random()*.027 : 0,size];
    const top=runs ? -8 : -1.4;
    for (const corner of [[-1.4,top],[1.4,top],[-1.4,1.6],[-1.4,1.6],[1.4,top],[1.4,1.6]]) {
      vertices.push(...corner,...drop,Number(runs),i);
    }
  }
  return new Float32Array(vertices);
}
