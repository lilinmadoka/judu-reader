"use strict";

function makeRelaxationMesh(scene) {
  if (scene!=="courtyard" && scene!=="mountain") return new Float32Array(0);
  const vertices = [];
  let seed = {courtyard:493, mountain:829}[scene] || 493;
  const random = () => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed / 4294967296;
  };
  const mix = (a,b,t) => a+(b-a)*t;
  const point = (a,b,t) => a.map((value,index)=>mix(value,b[index],t));
  function vertex(position,color,u,v,material,shade) {
    vertices.push(...position,...color,u,v,material,shade);
  }

  function ring([x,y,z],angle,radius) {
    return Array.from({length:6},(_,i)=>{
      const phase=i*Math.PI/3, radial=Math.cos(phase)*radius;
      return [x-Math.sin(angle)*radial,y+Math.cos(angle)*radial,z+Math.sin(phase)*radius];
    });
  }

  function joinRings(from,to,color) {
    for (let i=0;i<6;i++) {
      const j=(i+1)%6, shade=.65+.34*Math.sin(i*Math.PI/3+.35);
      for (const p of [from[i],from[j],to[j],from[i],to[j],to[i]]) {
        vertex(p,color,0,0,0,shade);
      }
    }
  }

  function stem(from,to,width,color) {
    const angle=Math.atan2(to[1]-from[1],to[0]-from[0]);
    joinRings(ring(from,angle,width),ring(to,angle,width*.39),color);
  }

  // The whole bough, from outside the widest camera frustum to its tip.
  // Use the same centreline for the wood and for every twig attachment.
  function bough(start,bend,end,width,bark) {
    const points=[], rings=[], segments=16;
    for (let i=0;i<=segments;i++) {
      const t=i/segments, a=point(start,bend,t), b=point(bend,end,t);
      const p=point(a,b,t);
      points.push(p);
      rings.push(ring(p,Math.atan2(b[1]-a[1],b[0]-a[0]),width*(1-.94*t)));
      if (i) joinRings(rings[i-1],rings[i],bark);
    }
    return t=>{
      const scaled=t*segments, index=Math.min(Math.floor(scaled),segments-1);
      return point(points[index],points[index+1],scaled-index);
    };
  }

  function leaf(origin,length,width,angle,tilt,color,kind) {
    const axis=[Math.cos(angle),Math.sin(angle)], across=[-axis[1],axis[0]];
    const rows=5, curve=(random()-.32)*length*.49;
    function surface(row,side) {
      const t=row/rows, off=side*width;
      const p=[origin[0]+axis[0]*length*t+across[0]*off,
        origin[1]+axis[1]*length*t+across[1]*off,
        origin[2]+tilt*off+curve*t*t+Math.abs(off)*t*.71];
      return [p,side,t,side===-1 ? .83 : side===1 ? 1.01 : .94];
    }
    function add([p,u,v,shade]) { vertex(p,color,u,v,kind,shade); }
    for (let i=0;i<rows;i++) {
      const a=[surface(i,-1),surface(i,0),surface(i,1)];
      const b=[surface(i+1,-1),surface(i+1,0),surface(i+1,1)];
      for (let k=0;k<2;k++) for (const v of [a[k],a[k+1],b[k+1],a[k],b[k+1],b[k]]) add(v);
    }
  }

  if (scene==="courtyard") {
    const bark=[.20,.164,.098];
    const main=bough([-7.3,-1.28,2.18],[-2.48,1.12,2.43],[.53,1.04,3.68],.085,bark);
    const lower=bough(main(.5625),[-1.96,.37,2.73],[-.78,-.06,3.14],.033,bark);
    const crown=bough(main(.75),[-.70,1.27,3.05],[-.14,1.73,3.44],.024,bark);
    for (const [along,shoots] of [[main,23],[lower,10],[crown,8]]) {
      for (let n=0;n<shoots;n++) {
        const t=.19+.79*(n+random())/shoots, p=along(t), ahead=along(t+.005);
        const heading=Math.atan2(ahead[1]-p[1],ahead[0]-p[0]);
        const angle=heading+(n%2 ? -1 : 1)*(.42+random()*.64);
        const reach=(.15+random()*.25)*(1-.32*t);
        const tip=[p[0]+Math.cos(angle)*reach,p[1]+Math.sin(angle)*reach,p[2]+(random()-.47)*.24];
        stem(p,tip,.011*(1-.40*t),bark);
        const kind=random()>.65 ? 2 : 1;
        const count=2+Math.floor(random()*3), tone=random();
        for (let j=0;j<count;j++) {
          const origin=point(p,tip,(j+1)/count);
          const bearing=angle+(j===count-1 ? 0 : (j%2 ? -1 : 1)*(.56+.48*random()));
          const length=(.14+.20*random())*(1-.22*t);
          leaf(origin,length,length*(.23+.10*random()),bearing,(random()-.5)*1.65,
            [.72+.17*tone,.75+.15*tone,.61+.20*tone],kind);
        }
      }
    }
  } else {
    // One overhanging pine on the left frames the open mountain horizon.
    const bark=[.17,.135,.09];
    const main=bough([-7.4,2.0,2.25],[-2.48,1.43,2.85],[-.73,.64,3.5],.056,bark);
    const forkStart=main(.6875);
    const fork=bough(forkStart,[-1.82,.81,3.04],[-1.28,.32,3.32],.016,bark);
    for (const [along,count] of [[main,66],[fork,19]]) {
      for (let n=0;n<count;n++) {
        const t=.10+.88*(n+random())/count, p=along(t), ahead=along(t+.008);
        const heading=Math.atan2(ahead[1]-p[1],ahead[0]-p[0]);
        const angle=heading+(n%2 ? 1 : -1)*(.39+random()*.90);
        const length=(.21+random()*.47)*(1-.47*t), shade=random();
        leaf(p,length,length*(.13+random()*.13),angle,(random()-.5)*1.5,[.49+shade*.26,.62+shade*.22,.63+shade*.22],3);
      }
    }
  }
  return new Float32Array(vertices);
}
