import { W, H, board, camber, binding, camera, curlRow, mix } from './model.mjs';
import { chapters } from './edition.mjs';
import { coverTexture, spineTexture, pageTexture, cloth, papers } from './print.mjs';

const vertex = `#version 300 es
in vec3 position;
uniform vec2 offset;
in vec2 uv;
out vec3 view;
out vec2 coords;
uniform vec3 projection;
void main(){
  view = position;
  coords = uv;
  gl_Position = vec4(position.xy * projection.xy, -position.z*.2, 1.-position.z/projection.z);
  gl_Position.xy += offset * gl_Position.w;
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 view;
in vec2 coords;
uniform vec3 tint;
uniform sampler2D front;
uniform sampler2D back;
uniform int kind;
uniform float shade;
uniform vec2 shadowEdge;
uniform float layers;
uniform float lamp;
uniform vec3 projection;
out vec4 pixel;
float grain(vec2 p){
  vec3 v=fract(vec3(p.xyx)*.1031);
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z)-.5;
}
void main(){
  vec2 uv=coords;
  vec3 n=normalize(cross(dFdx(view),dFdy(view)));
  vec3 l=normalize(vec3(-.52+lamp,.65,1.05));
  vec3 h=normalize(l+normalize(vec3(0.,0.,projection.z)-view));
  float key=max(0.,dot(n,l));
  float gloss=max(0.,dot(n,h));
  float rough=grain(floor(uv*vec2(720.,1024.)));
  vec3 color=tint;
  float light=.59+.50*key;
  if(kind==1 || kind==2){
    if(kind==1) color=texture(front,uv).rgb;
    float foil=smoothstep(.58,.82,color.r)*smoothstep(.28,.53,color.g);
    float weave=sin(uv.y*5220.)*cos(uv.x*3430.);
    color+=vec3(.065*rough+.012*weave);
    color+=vec3(.065)*pow(gloss,12.)+foil*vec3(.48,.35,.17)*pow(gloss,26.);
    light+=.035;
  } else if(kind==3){
    float pos=uv.y*layers;
    float line=smoothstep(.70,1.,fract(pos));
    float visible=1.-smoothstep(.32,1.05,fwidth(pos));
    color*=.89+visible*(grain(vec2(floor(pos),8.))*.11-line*.19)+rough*.05;
    light+=.05;
  } else if(kind==4 || kind==5){
    bool reverse=kind==5 && !gl_FrontFacing;
    vec2 other=vec2(1.-uv.x,uv.y);
    color=reverse?texture(back,other).rgb:texture(front,uv).rgb;
    float u=kind==5 ? uv.x : (layers<0. ? 1.-uv.x : uv.x);
    float gutter=.36*exp(-u*28.)+.09*exp(-u*7.);
    color*=1.-gutter;
    color+=rough*.032;
    if(kind==5){
      vec3 opposite=reverse?texture(front,uv).rgb:texture(back,other).rgb;
      color=mix(color,opposite,.045);
      light=.72+.36*key+.06*pow(gloss,15.);
    } else {
      float edge=mix(shadowEdge.x,shadowEdge.y,uv.y);
      float penumbra=.06+.1*shade;
      float shadowMask=1.-smoothstep(edge-penumbra,edge+penumbra,u);
      light=.79+.25*key-shade*(.13*exp(-u*3.)+.18*shadowMask);
    }
  } else if(kind==6){
    color*=.92+.12*sin(uv.x*3.14)+.08*rough;
    light+=.18*pow(gloss,20.);
  }
  pixel=vec4(color*light,1.);
}`;

function program(gl) {
  const p=gl.createProgram();
  for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  gl.useProgram(p);
  return p;
}

function shadow(ctx, points, unit, lamp) {
  // Project the actual silhouette onto the table, including the moving cover.
  const cross=([x,y],[u,v],[r,s])=>(u-x)*(s-y)-(v-y)*(r-x);
  points.sort((a,b)=>a[0]-b[0]);
  function chain(list) {
    const part=[];
    for(const p of list) {
      while(part.length>1 && cross(part.at(-2),part.at(-1),p)<=0) part.pop();
      part.push(p);
    }
    return part;
  }
  const hull=chain(points).concat(chain(points.reverse()));
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.save();
  ctx.beginPath();
  for(const [x,y] of hull) ctx.lineTo(x,y);
  ctx.closePath();
  for (const [blur,offset,opacity] of [[.18,.13,.27],[.05,.032,.32],[.014,.01,.28]]) {
    ctx.shadowColor='rgba(32,18,6,'+opacity+')';
    ctx.shadowBlur=blur*unit;
    ctx.shadowOffsetX=offset*unit*(.68-lamp);
    ctx.shadowOffsetY=offset*unit;
    ctx.fillStyle='#271a1280';
    ctx.fill();
  }
  ctx.restore();
}

const rgb = color => [1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255);
const wood = 2, edges = 3, printed = 4, turning = 5;
const coverW=W+.04, coverH=H+.075;

export function renderer(canvas, ground) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(!gl) throw Error('WebGL 2 is unavailable');
  const ctx=ground.getContext('2d');
  const prog=program(gl);
  const loc=name=>gl.getUniformLocation(prog,name);
  const uniforms=Object.fromEntries(['tint','kind','layers','shade','shadowEdge','projection','lamp','offset'].map(k=>[k,loc(k)]));
  gl.uniform1i(loc('front'),0);
  gl.uniform1i(loc('back'),1);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0,0,0,0);

  const vbo=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  const data=new Float32Array(65*25*5);
  gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
  for(const [name,count,offset] of [['position',3,0],['uv',2,12]]) {
    const index=gl.getAttribLocation(prog,name);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,count,gl.FLOAT,false,20,offset);
  }
  const indices=new Map();
  function triangles(nx,ny) {
    const key=nx+':'+ny;
    if(!indices.has(key)) {
      const ids=[];
      for(let y=0;y<ny;y++) for(let x=0;x<nx;x++){
        const a=y*(nx+1)+x,b=a+nx+1;
        ids.push(a,b,a+1,a+1,b,b+1);
      }
      const buffer=gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(ids),gl.STATIC_DRAW);
      indices.set(key,buffer);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices.get(key));
    gl.drawElements(gl.TRIANGLES,nx*ny*6,gl.UNSIGNED_SHORT,0);
  }

  const textures=new Map();
  const used=new Set();
  function plate(key,paint) {
    used.add(key);
    if(textures.has(key))return textures.get(key);
    const source=paint();
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    for (const side of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) {
      gl.texParameteri(gl.TEXTURE_2D,side,gl.CLAMP_TO_EDGE);
    }
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.generateMipmap(gl.TEXTURE_2D);
    source.width=source.height=1;
    textures.set(key,texture);
    return texture;
  }
  let cam;
  function surface(nx,ny,point,kind,color,front,back,flip=false,layers=0,shade=0) {
    let i=0;
    for(let y=0;y<=ny;y++) for(let x=0;x<=nx;x++) {
      const u=x/nx, v=y/ny;
      const p=cam.view(point(u,v,x,y));
      data[i++]=p[0];data[i++]=p[1];data[i++]=p[2];
      data[i++]=flip?1-u:u;data[i++]=v;
    }
    gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,i);
    gl.uniform1i(uniforms.kind,kind);
    gl.uniform3fv(uniforms.tint,color);
    gl.uniform1f(uniforms.layers,layers);
    gl.uniform1f(uniforms.shade,shade);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,back||front||fallback);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,front||fallback);
    triangles(nx,ny);
  }

  // Both samplers must be complete, even on solid-colored surfaces.
  const fallback=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,fallback);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));

  function draw(state) {
    const {open,spread,cover,paper,lamp,turn}=state;
    // Backing dimensions use layout space even when CSS rotates the phone UI.
    const rect={width:canvas.clientWidth,height:canvas.clientHeight};
    if(rect.width===0 || !rect.height)return;
    const dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(3500000/(rect.width*rect.height)));
    const w=Math.round(rect.width*dpr), h=Math.round(rect.height*dpr);
    if(canvas.width!==w||canvas.height!==h) {
      canvas.width=ground.width=w;
      canvas.height=ground.height=h;
    }
    gl.viewport(0,0,w,h);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    cam=camera(state,w,h);
    gl.uniform3f(uniforms.projection,2*cam.scale/w,2*cam.scale/h,cam.distance);
    gl.uniform1f(uniforms.lamp,lamp);
    const dx=(state.panX||0)*w, dy=(state.panY||0)*h;
    gl.uniform2f(uniforms.offset,2*dx/w,-2*dy/h);
    const base=turn?turn.base:spread;
    const fraction=(base+.5+(turn?turn.p:0))/chapters.length;
    const {side,left,right,zLeft,zRight}=binding(open,fraction);
    const material=rgb(cloth[cover][0]), edge=rgb(papers[paper]);
    const silhouette=[];
    used.clear();
    const rows=turn&&open>.999 ?
      Array.from({length:25},(_,i)=>curlRow(turn.p,i/24,turn.corner,64,zRight,zLeft)) : null;
    const page=i=>plate(paper+i,()=>pageTexture(i,paper));
    for(const sign of [-1,1]){
      const isLeft=sign<0;
      const depth=isLeft?left:right;
      const at=(x,y,z)=>side(sign,x,y,z);
      const sy=v=>coverH*(.5-v);
      const clothMap=plate(cover+sign,()=>coverTexture(cover,!isLeft));
      const face=(x,y,t)=>at(x,y,-depth-board*t);
      for(const x of [0,coverW])for(const y of [-coverH/2,coverH/2])for(const t of [0,1]) {
        silhouette.push(cam.project(face(x,y,t)));
      }
      surface(1,1,(u,v)=>face(coverW*u,sy(v),1),1,material,clothMap,null,!isLeft);
      surface(1,1,(u,v)=>face(coverW*u,sy(v),0),wood,material);
      for(const j of [0,1]) {
        surface(1,1,(u,v)=>face(coverW*j,sy(u),v),wood,material);
        surface(1,1,(u,v)=>face(coverW*u,sy(j),v),wood,material);
      }
      const height=(u,v)=>mix(open*camber(u),-depth,v);
      for(const j of [-1,1]){
        surface(36,1,(u,v)=>at(W*u,H*j/2,height(u,v)),edges,edge,null,null,false,depth*620);
      }
      surface(1,1,(u,v)=>at(W,H*(.5-u),-depth*v),edges,edge,null,null,false,depth*620);
      if(open>.001) {
        const index=base*2+(isLeft?0:turn?3:1);
        // Project the lifted sheet along the light onto this stack. The
        // boundaries differ at the two corners as the free edge twists.
        const cast=rows?Math.sin(turn.p*Math.PI):0;
        if(rows){
          const top=isLeft?zLeft:zRight;
          const extent=row=>row.reduce((edge,[x,,z])=>{
            const projected=x+Math.max(0,z-top)*(.52-lamp)/1.05;
            return Math.max(edge,sign*projected/W);
          },0);
          gl.uniform2f(uniforms.shadowEdge,extent(rows[0]),extent(rows.at(-1)));
        }
        surface(40,1,(u,v)=>at(W*u,H*(.5-v),height(u,0)),printed,edge,page(index),null,isLeft,sign,cast);
      }
    }

    // Rounded, cloth-bound spine spanning the two hinged boards.
    const a=side(1,0,0,-right-board), b=side(-1,0,0,-left-board);
    const spine=plate(cover+'spine',()=>spineTexture(cover));
    function arc(u,v) {
      const bend=Math.sin(Math.PI*u);
      return [mix(a[0],b[0],u)-bend*.072*(1-open),coverH*(.5-v),
        mix(a[2],b[2],u)-bend*.084*open];
    }
    surface(28,1,arc,1,material,spine);
    for(const end of [0,1]){
      surface(28,1,(u,v)=>{
        const [x,y,z]=arc(u,end);
        return [mix(x,0,v),y,mix(z,(a[2]+b[2])/2,v)];
      },wood,material);
      silhouette.push(cam.project(arc(.5,end)));
    }

    // Cut tail of a silk marker, anchored inside the rear block.
    surface(10,6,(u,v)=>side(1,W*.78+u*.086,-H/2-v*(.205-.038*(1-Math.abs(u*2-1))),
      -right*.54+v*.028+Math.sin(u*4)*.006),6,rgb('#a44725'));

    if(rows) {
      surface(64,24,(_u,_v,x,y)=>rows[y][x],turning,edge,page(2*base+1),page(2*base+2));
    }
    for(const [key,t] of textures) if(!used.has(key)){
      gl.deleteTexture(t);
      textures.delete(key);
    }
    shadow(ctx,silhouette.map(([x,y])=>[x+dx,y+dy]),cam.scale,lamp);
    const project=p=>{
      const [x,y]=cam.project(p);
      return [(x+dx)/dpr,(y+dy)/dpr];
    };
    const start=project(side(1,0,0,0));
    const end=project(side(1,W,0,0));
    return {center:start,reach:end[0]-start[0],unit:cam.scale/dpr};
  }
  return draw;
}
