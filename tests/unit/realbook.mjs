import assert from 'node:assert/strict';
import { binding, block, board, W, camber, curlRow, camera } from '../../prototypes/realbook/model.mjs';
import { chapters, releaseTurn, readProgress } from '../../prototypes/realbook/edition.mjs';

assert.equal(readProgress('{').spread,0);
assert.equal(readProgress('{"spread":999}').spread,chapters.length-1);
assert.equal(readProgress('{"cover":"bad"}').cover,'spruce');
assert.equal(releaseTurn(.2,.1),false);
assert.equal(releaseTurn(.2,1.3),true);
assert.equal(releaseTurn(.6,-1.4),false);
assert.equal(releaseTurn(.6,0),true);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6);
for(let i=0;i<chapters.length;i++) {
  const ratio=(i+.5)/chapters.length;
  const closed=binding(0,ratio);
  near(closed.left+closed.right,block);
  near(closed.side(-1,W,0,-closed.left-board)[2],block/2+board);
  near(closed.side(1,W,0,0)[2],closed.side(-1,W,0,0)[2]);
  const {zRight,zLeft}=binding(1,ratio);
  for(const p of [0,.25,.5,.75,1]) {
    const row=curlRow(p,.9,1,50,zRight,zLeft);
    for(let j=1;j<row.length;j++){
      const [x,y,z]=row[j];
      const [a,b,c]=row[j-1];
      const length=Math.hypot(x-a,y-b,z-c);
      assert.ok(Math.abs(length-W/50)<.004);
      if(p===0 || p===1) {
        near(z,(p?zLeft:zRight)+.003+camber(j/50));
        near(x,(p?-1:1)*(.008+W*j/50));
      }
    }
  }
}
// Sample the full sweep on each spread, including unequal stack heights.
// The free corners must clear the paper on either side of the hinge.
const view=camera({yaw:0,pitch:-.085,roll:0,open:1,zoom:1},1040,595);
for(let base=0;base<chapters.length-1;base++) {
  for(let step=0;step<=100;step++) {
    const progress=step/100;
    const {zRight,zLeft}=binding(1,(base+.5+progress)/chapters.length);
    for(const v of [0,.5,1]) {
      for(const point of curlRow(progress,v,1,64,zRight,zLeft)) {
        const [x,,z]=point;
        const [left,topPx]=view.project(point);
        assert.ok(left>0&&left<1040&&topPx>0&&topPx<595,'Sheet cropped in the reading view');
        if(Math.abs(x)<.008)continue;
        const top=(x>0?zRight:zLeft)+camber((Math.abs(x)-.008)/W);
        assert.ok(z>top,'Turning sheet intersects a stack');
      }
    }
  }
}
console.log('PASS binding, sheet clearance and length, settled positions, gesture thresholds and resume bounds');
