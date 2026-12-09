import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import test from "node:test";

const source=readFileSync(new URL("../prototype-relax-scene.js",import.meta.url),"utf8");
const mesh=runInNewContext(source+"\nmakeRelaxationMesh");

// Each wooden segment has two six-sided rings. A thick start ring with no
// adjoining end ring is the exposed base of a main branch.
function branchBases(vertices) {
  const ends=[], starts=[];
  for (let i=0;i<vertices.length;) {
    if (vertices[i+8]!==0) { i+=30; continue; }
    function centre(offset) {
      const p=[0,0,0];
      for (let face=0;face<6;face++) {
        for (let axis=0;axis<3;axis++) p[axis]+=vertices[i+60*face+offset+axis]/6;
      }
      return p;
    }
    const start=centre(0), end=centre(50);
    const dist=Math.hypot(...start.map((v,k)=>v-vertices[i+k]));
    if (dist>.012) starts.push(start);
    ends.push(end);
    i+=360;
  }
  return starts.filter(start=>!ends.some(end=>Math.hypot(...end.map((v,i)=>v-start[i]))<.0001));
}

function projectsInside([x,y,z],aspect,eyeX,eyeY) {
  const yaw=-eyeX*.235, pitch=-eyeY*.21;
  const localX=x-eyeX, localY=y-eyeY;
  const rotatedX=Math.cos(yaw)*localX-Math.sin(yaw)*z;
  const rotatedZ=Math.sin(yaw)*localX+Math.cos(yaw)*z;
  const depth=Math.sin(pitch)*localY+Math.cos(pitch)*rotatedZ;
  const lens=Math.max(1.57,aspect*.71);
  return depth>0 && Math.abs(rotatedX*lens/aspect)<depth*1.025 &&
    Math.abs((Math.cos(pitch)*localY-Math.sin(pitch)*rotatedZ)*lens)<depth*1.025;
}

for (const scene of ["courtyard","mountain"]) {
  test(scene+" keeps every main branch base outside the camera frame",()=>{
    const roots=branchBases(mesh(scene));
    assert.ok(roots.length>0);
    for (const aspect of [9/19,4/3,16/9,21/9,32/9]) {
      for (const x of [-.62,0,.62]) for (const y of [-.338,0,.338]) {
        for (const root of roots) assert.ok(!projectsInside(root,aspect,x,y),
          "Exposed branch base "+root+" at aspect "+aspect+" and eye "+[x,y]);
      }
    }
  });
}

test("the open sea has no artificial foreground vegetation",()=>{
  assert.equal(mesh("lighthouse").length,0);
});
