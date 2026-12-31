import assert from 'node:assert/strict';
import { binding, block, board, W, camber, curlRow } from '../../prototypes/realbook/model.mjs';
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
console.log('PASS binding, sheet lengths, settled positions, gesture thresholds and resume bounds');
