// Book space uses positive y up and positive z toward the reader.
// The hinge is at x=0. All rotations are in radians.
export const W = 1.46, H = 2.06, block = .265, board = .045;
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo,x));
export const mix = (a,b,t) => a+(b-a)*t;

export function binding(open, fraction) {
  const left = block*fraction;
  const right = block-left;
  const zRight = right-block/2;
  const zLeft = mix(zRight,left-block/2,open);
  const cos = Math.cos(Math.PI*(1-open)), sin = Math.sin(Math.PI*(1-open));
  const gap = .008*open;
  // x is measured outward from the spine, z from the top of the stack.
  function side(sign,x,y,z) {
    return sign > 0 ? [gap+x, y, zRight+z]
      : [-gap-x*cos+z*sin, y, zLeft+x*sin+z*cos];
  }
  const center = W*(1-open)/2;
  return {left,right,zRight,zLeft,side,center};
}

export function camber(u) {
  return .038*Math.sin(Math.PI*u) + .026*Math.sin(Math.PI*u*2)*(1-u);
}

// Integrate constant-length strips from the gutter toward the free edge.
// A corner-dependent bend gives a lifted corner a different radius from
// the opposite edge. The moving sheet coincides with either stack at rest.
export function curlRow(progress, v, corner, columns, zRight, zLeft) {
  const lift = Math.sin(Math.PI*progress);
  const twist = (v-.5)*corner*lift;
  let x = .008*Math.cos(Math.PI*progress);
  const y = H*(.5-v);
  // Let the sheet clear the thicker stack before descending to the thinner
  // one. Moving it linearly buries its inner edge during early/late turns.
  const t = clamp((progress-(zRight > zLeft ? .74 : 0))/.26,0,1);
  let z = mix(zRight,zLeft,t*t*(3-2*t))+.003;
  const row = [[x,y,z]];
  for(let i=1;i<=columns;i++) {
    const u=(i-.5)/columns;
    const angle = Math.PI*progress + lift*.94*(2*u-1) + twist*.55*u;
    const dx = W/columns;
    const dz=(camber(i/columns)-camber((i-1)/columns))*Math.cos(Math.PI*progress);
    x+=dx*Math.cos(angle)-dz*Math.sin(angle);
    z+=dx*Math.sin(angle)+dz*Math.cos(angle);
    row.push([x,y+corner*.054*lift*u*u,z]);
  }
  return row;
}

export function camera({yaw,pitch,roll,open,zoom},width,height) {
  const cy=Math.cos(yaw), sy=Math.sin(yaw);
  const cx=Math.cos(pitch), sx=Math.sin(pitch);
  const cr=Math.cos(roll), sr=Math.sin(roll);
  const center=W*(1-open)/2;
  const scale=zoom*Math.min(height/(2.68+.12*open),width/(2.05+open*1.47));
  const distance=mix(7.4,11,open);
  function view([x,y,z]) {
    x-=center;
    const a=cy*x+sy*z, b=cy*z-sy*x;
    const c=cx*y-sx*b;
    return [cr*a-sr*c,sr*a+cr*c,sx*y+cx*b];
  }
  function project(point) {
    const [x,y,z]=view(point);
    const k=scale/(1-z/distance);
    return [width/2+x*k,height/2-y*k,z];
  }
  return {view,project,distance,scale};
}
