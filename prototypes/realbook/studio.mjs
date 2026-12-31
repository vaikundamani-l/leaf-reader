import { chapters, pages, pad, readProgress, releaseTurn } from './edition.mjs';
import { mix, clamp } from './model.mjs';
import { cloth, papers, pageTexture } from './print.mjs';
import { mobileView } from './mobile.mjs';
import { renderer } from './renderer.mjs';

const icons = {
  book:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
  cube:'M12 2L21 7V17L12 22L3 17V7ZM3 7L12 12L21 7M12 12V22',
  help:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2Q12 12.5 12 14M12 17v.2',
  settings:'M3 6H9M13 6H21M3 18H12M16 18H21M3 12H5M9 12H21M13 6a2 2 0 1 1-4 0a2 2 0 1 1 4 0M9 12a2 2 0 1 1-4 0a2 2 0 1 1 4 0M16 18a2 2 0 1 1-4 0a2 2 0 1 1 4 0',
  full:'M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15',
  front:'M5 3h14v18H5zM8 3v18M11 8h5M12 11h3',
  spine:'M9 3h6v18H9zM9 7h6M9 17h6',
  back:'M5 3h14v18H5zM16 3v18M8 17h5',
  rotate:'M5 16C-2 11 5 7 12 7C25 7 25 17 11 17M14 13l-4 4l4 4M12 3V10',
  reset:'M4 11a8.5 8.5 0 1 1 2 7M4 5v6h6',
  prev:'M15 5l-7 7l7 7',next:'M9 5l7 7l-7 7',minus:'M5 12h14',plus:'M5 12h14M12 5v14',
  closeBook:'M19 17H7a2 2 0 0 0 0 4h12M5 19V5q0-2 2-2h12v14M17 17v4M9 3v14',
  x:'M5 5l14 14M5 19L19 5'
};
const $=id=>document.getElementById(id);
for(const button of document.querySelectorAll('[data-icon]')) {
  button.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[button.dataset.icon]+'"/></svg>');
  if(button.ariaLabel) button.title=button.ariaLabel;
}
const scene=$('scene'), panel=$('panel'), reader=$('reader');
const key='leaf-prototype:quiet-wild:v1';
let saved;
try { saved=localStorage.getItem(key); } catch { /* Private browsing */ }
const prefs=readProgress(saved);
const persist=()=>{ try {localStorage.setItem(key, JSON.stringify(prefs));} catch { /* Session only */ } };
const home=open=>({
  yaw:open?0:.42, pitch:open?-.085:-.24, roll:open?0:-.13,
  zoom:1,panX:0,panY:0,open:Number(open)
});
const pose={...home(prefs.open),turn:null,lamp:0};
const points=new Map();
const classic=()=>prefs.mode==='classic';
const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
const touch=matchMedia('(pointer:coarse)');
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
let draw, frame, gesture, projection, animation, toastTimer, orbit=false, fontScale=1;
function toast(message) {
  $('status').textContent=message;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('status').textContent='',3600);
}
function pageRange() {
  const first=prefs.spread*2+1;
  return pad(first)+'–'+pad(first+1);
}
function label() {
  return pageRange()+' / '+pages;
}
function renderText() {
  const [title,place,quote,...text]=chapters[prefs.spread];
  const article=reader.querySelector('article');
  article.replaceChildren();
  const node=(tag,value)=>{
    const el=document.createElement(tag);
    el.textContent=value;
    article.append(el);
    return el;
  };
  node('small','Chapter '+pad(prefs.spread+1)+' · '+place);
  node('h1',title);
  const image=node('img','');
  image.alt='';
  const crop=document.createElement('canvas');
  crop.width=766;
  crop.height=524;
  crop.getContext('2d').drawImage(pageTexture(2*prefs.spread,prefs.paper),129,454,766,524,0,0,766,524);
  image.src=crop.toDataURL();
  node('blockquote',quote);
  for(const paragraph of text)node('p',paragraph);
  reader.scrollTop=0;
}
function controls() {
  const flat=classic(), opened=flat||prefs.open;
  document.body.dataset.desk=prefs.desk;
  document.body.classList.toggle('opened',opened);
  document.body.classList.toggle('flat',flat);
  reader.hidden=!flat;
  $('stage').hidden=flat;
  $('open').hidden=opened;
  for(const id of ['contents','prev','next'])$(id).hidden=!opened;
  $('views').hidden=opened;
  $('close').hidden=flat||!opened;
  $('orbit').parentNode.hidden=flat;
  pressed($('orbit'),orbit||!opened);
  pressed($('classic'),flat);
  pressed($('three'),!flat);
  $('prev').disabled=prefs.spread===0;
  $('next').disabled=prefs.spread===chapters.length-1;
  const range=document.createElement('span');
  range.textContent=pageRange();
  $('contents').replaceChildren(range,' / '+pages);
  $('contents').ariaLabel='Pages '+label()+'. Choose a chapter';
  scene.ariaLabel=opened?'The Quiet Wild, '+chapters[prefs.spread][0]+', pages '+label():'The Quiet Wild, interactive hardback';
  const zoom=flat?fontScale:pose.zoom;
  $('minus').disabled=zoom<=(flat?.75:.65);
  $('plus').disabled=zoom>=(flat?2:3);
  $('zoom').textContent=Math.round(zoom*100)+'%';
  reader.firstElementChild.style.fontSize=1.35*fontScale+'rem';
  reader.firstElementChild.style.background=papers[prefs.paper];
  const turnHint=pose.zoom>1.05?'Drag to pan · Tap an edge to turn':'Drag or tap a page to turn';
  $('hint').textContent=flat?'Use + and − to change text size':
    !opened||orbit?'Drag to rotate  ·  '+(touch.matches?'Pinch':'Scroll')+' to zoom':turnHint+'  ·  '+(touch.matches?'Pinch':'Scroll')+' to zoom';
}
function fallback() {
  animation=gesture=null;
  points.clear();
  prefs.mode='classic';
  phoneView.leave();
  $('three').disabled=true;
  $('three').title='WebGL 2 is unavailable';
  renderText();
  controls();
  toast('3D is unavailable here. You can keep reading in Classic.');
}
function paint() {
  frame=0;
  if(classic())return;
  try {
    draw??=renderer(scene,$('ground'));
    projection=draw({...prefs,...pose});
  } catch(error) {
    console.warn(error.message);
    fallback();
  }
}
function requestPaint(){
  if(!frame&&!classic()&&!animation) frame=requestAnimationFrame(paint);
}
function sync() {
  persist();
  controls();
  if(classic())renderText();
  else requestPaint();
}
scene.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback();});
scene.addEventListener('webglcontextrestored',()=>{
  draw=null;
  $('three').disabled=false;
  $('three').title='Return to 3D';
});
new ResizeObserver(requestPaint).observe(scene);

function tween(ms,step,done=()=>{}) {
  const duration=reduce.matches||prefs.motion==='instant'?0:prefs.motion==='quick'?ms*.44:ms;
  const token=animation={};
  let start;
  function tick(now) {
    if(animation!==token)return;
    start??=now;
    const p=duration?Math.min(1,(now-start)/duration):1;
    step(p*p*(3-2*p));
    if(p===1){
      animation=null;
      done();
    }
    paint();
    if(animation===token)requestAnimationFrame(tick);
  }
  tick(performance.now());
}
function move(target,ms=510,done) {
  const from={...pose};
  // Approach the closest equivalent angle after free rotation.
  from.yaw=target.yaw+Math.atan2(Math.sin(from.yaw-target.yaw),Math.cos(from.yaw-target.yaw));
  tween(ms,t=>{for(const name in target)pose[name]=mix(from[name],target[name],t);},done);
}
function busy(){return animation||points.size;}
function reset() {
  if(busy())return;
  if(classic())return zoomTo(1);
  orbit=false;
  move(home(prefs.open),420,controls);
}
function openBook(open) {
  if(busy()||classic()||open===prefs.open)return;
  orbit=false;
  if(open)void phoneView.enter();
  move(home(open),940,()=>{
    prefs.open=open;
    sync();
    scene.focus({preventScroll:true});
  });
}
function switchMode(mode) {
  if(points.size)return;
  if(mode==='book')void phoneView.enter();
  else phoneView.leave();
  if(mode===prefs.mode)return;
  animation=null;
  orbit=false;
  prefs.mode=mode;
  prefs.open=true;
  Object.assign(pose,home(true),{turn:null});
  sync();
}
$('classic').onclick=()=>switchMode('classic');
$('three').onclick=()=>switchMode('book');
// Prefer native activation. Chrome can suppress a tap's compatibility click
// immediately after a flick. Give that click time to arrive before falling
// back, so an instant turn cannot redirect it to the new chapter button.
const opener=$('open');
let press,tapTimer;
opener.onclick=()=>{
  clearTimeout(tapTimer);
  openBook(true);
};
opener.onpointerdown=e=>{
  if(e.isPrimary&&e.pointerType==='touch')press=e;
};
opener.onpointercancel=()=>{press=null;};
opener.onpointerup=e=>{
  const start=press;
  press=null;
  if(!start||start.pointerId!==e.pointerId)return;
  if(Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>9)return;
  if(!opener.contains(document.elementFromPoint(e.clientX,e.clientY)))return;
  clearTimeout(tapTimer);
  tapTimer=setTimeout(()=>{
    if(!panel.open&&!opener.hidden)openBook(true);
  },200);
};
$('close').onclick=()=>openBook(false);
$('orbit').onclick=()=>{
  if(busy())return;
  if(!prefs.open||orbit)return reset();
  orbit=true;
  controls();
};
$('reset').onclick=reset;
for(const button of document.querySelectorAll('[data-view]')) {
  button.onclick=()=>{
    if(busy())return;
    const yaw={front:0,spine:Math.PI/2,back:Math.PI}[button.dataset.view];
    move({...home(false),yaw,roll:0,pitch:0},550,controls);
  };
}

// A brief filtered noise envelope. Audio is opt-in and created on a user gesture.
let audio;
function rustle() {
  if(!prefs.sound||!window.AudioContext)return;
  try {
    audio??=new AudioContext();
    if(audio.state==='suspended')audio.resume().catch(()=>{});
    const buffer=audio.createBuffer(1,Math.round(.38*audio.sampleRate),audio.sampleRate);
    const samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++){
      const t=i/samples.length;
      samples[i]=(Math.random()-.5)*.13*Math.sin(Math.PI*t)**2*(.8+.2*Math.sin(t*46));
    }
    const source=audio.createBufferSource();
    source.buffer=buffer;
    const filter=audio.createBiquadFilter();
    filter.type='bandpass';
    filter.frequency.setValueAtTime(3100,audio.currentTime);
    filter.frequency.exponentialRampToValueAtTime(680,audio.currentTime+.38);
    source.connect(filter).connect(audio.destination);
    source.start();
  } catch { /* Reading still works if playback is unavailable. */ }
}
function jump(index) {
  if(index<0||index>=chapters.length)return;
  prefs.spread=index;
  sync();
}
function canTurn(dir) {
  const index=prefs.spread+dir;
  return index>=0&&index<chapters.length;
}
function sheet(dir,progress,corner) {
  return {base:prefs.spread+(dir===1?0:-1),p:dir===1?progress:1-progress,corner};
}
function settle(dir,commit=true,progress=0,corner=.85) {
  if(!canTurn(dir))return;
  if(commit)rustle();
  if(classic())return jump(prefs.spread+dir);
  const end=Number(commit);
  tween(180+585*Math.abs(end-progress),t=>{
    pose.turn=sheet(dir,mix(progress,end,t),corner);
  },()=>{
    pose.turn=null;
    if(commit)jump(prefs.spread+dir);
  });
}
function turn(dir) {
  if(busy())return;
  if(!classic()&&!prefs.open)return openBook(true);
  if(!classic()&&orbit) return move(home(true),360,()=>{
    orbit=false;
    controls();
    settle(dir);
  });
  settle(dir);
}
$('prev').onclick=()=>turn(-1);
$('next').onclick=()=>turn(1);

function pan(x,y) {
  const limit=Math.max(0,(pose.zoom-1)*.5);
  pose.panX=clamp(x,-limit,limit);
  pose.panY=clamp(y,-limit,limit);
}
function zoomTo(value) {
  if(classic())fontScale=clamp(value,.75,2);
  else {
    pose.zoom=clamp(value,.65,3);
    pan(pose.panX,pose.panY);
    requestPaint();
  }
  controls();
}
function zoomBy(factor) {
  if(!busy())zoomTo((classic()?fontScale:pose.zoom)*factor);
}
$('plus').onclick=()=>zoomBy(1.2);
$('minus').onclick=()=>zoomBy(1/1.2);
$('zoom').onclick=()=>{if(!busy())zoomTo(1);};
scene.addEventListener('wheel',e=>{
  e.preventDefault();
  zoomBy(Math.exp(-clamp(e.deltaY,-180,180)*.002));
},{passive:false});

function pair() {
  const [a,b]=[...points.values()];
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y))};
}
function localPoint(e) {
  const rect=scene.getBoundingClientRect();
  // Invert the quarter turn used when the OS keeps a portrait screen.
  if(document.body.classList.contains('turned')){
    return {x:e.clientY-rect.top,y:rect.right-e.clientX};
  }
  return {x:e.clientX-rect.left,y:e.clientY-rect.top};
}
scene.addEventListener('pointerdown',e=>{
  if(animation||!projection||e.button!==0||points.size>=2)return;
  scene.setPointerCapture(e.pointerId);
  const {x,y}=localPoint(e);
  points.set(e.pointerId,{x,y});
  if(points.size===2){
    pose.turn=null;
    gesture={kind:'pinch',...pair(),start:{...pose}};
    requestPaint();
    return;
  }
  const [cx,cy]=projection.center;
  const dir=x>cx?1:-1;
  const width=Math.max(Math.abs(projection.reach),scene.clientWidth*.12);
  const kind=orbit||!prefs.open?'rotate':pose.zoom>1.05||e.shiftKey?'pan':'turn';
  gesture={kind,x,y,dir,width,start:{...pose},moved:false,
    time:e.timeStamp,progress:0,velocity:0,corner:clamp((y-cy)/projection.unit,-1,1)};
});
scene.addEventListener('pointermove',e=>{
  const g=gesture;
  if(!points.has(e.pointerId)||!g)return;
  const {x,y}=localPoint(e);
  points.set(e.pointerId,{x,y});
  if(g.kind==='pinch') {
    const now=pair();
    pose.yaw=g.start.yaw+(now.x-g.x)*.009;
    pose.pitch=clamp(g.start.pitch+(now.y-g.y)*.008,-1.35,1.35);
    if(prefs.open&&Math.abs(pose.yaw)>.45)orbit=true;
    zoomTo(g.start.zoom*now.d/g.d);
    return;
  }
  const dx=x-g.x,dy=y-g.y;
  if(!g.moved&&Math.hypot(dx,dy)<5)return;
  g.moved=true;
  if(g.kind==='rotate') {
    pose.yaw=g.start.yaw+dx*Math.PI/Math.min(scene.clientWidth*.72,480);
    pose.pitch=clamp(g.start.pitch+dy*.009,-1.4,1.4);
  } else if(g.kind==='pan') {
    pan(g.start.panX+dx/scene.clientWidth,g.start.panY+dy/scene.clientHeight);
  } else if(canTurn(g.dir)){
    const progress=clamp(-g.dir*dx/(1.65*g.width),0,1);
    g.velocity=(progress-g.progress)*1000/Math.max(8,e.timeStamp-g.time);
    g.time=e.timeStamp;
    g.progress=progress;
    if(prefs.motion!=='instant'&&!reduce.matches)pose.turn=sheet(g.dir,progress,g.corner);
  }
  requestPaint();
});
function release(e) {
  if(!points.delete(e.pointerId)||!gesture)return;
  const g=gesture;
  gesture=null;
  if(g.kind==='pinch')return;
  const cancelled=e.type!=='pointerup';
  if(!g.moved){
    if(cancelled)return;
    if(!prefs.open)openBook(true);
    else if(!orbit)turn(g.dir);
  } else if(g.kind==='turn'&&canTurn(g.dir)){
    const velocity=e.timeStamp-g.time<105?g.velocity:0;
    const commit=!cancelled&&releaseTurn(g.progress,velocity);
    settle(g.dir,commit,g.progress,g.corner);
  }
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])scene.addEventListener(type,release);


function dialog(title) {
  $('title').textContent=title;
  $('body').replaceChildren();
  panel.showModal();
}
function add(tag,text='',className='',parent=$('body')) {
  const el=document.createElement(tag);
  el.textContent=text;
  el.className=className;
  parent.append(el);
  return el;
}
$('dismiss').onclick=()=>panel.close();
panel.onclick=e=>{
  if(e.target!==panel)return;
  const {left,top,right,bottom}=panel.getBoundingClientRect();
  if(e.clientX<left||e.clientX>right||e.clientY<top||e.clientY>bottom)panel.close();
};
$('contents').onclick=()=>{
  if(busy())return;
  dialog('The Quiet Wild');
  chapters.forEach(([name],index)=>{
    const button=add('button',name,'chapter');
    const number=add('span',pad(index+1),'',button);
    button.prepend(number);
    if(index===prefs.spread) {
      button.classList.add('current');
      button.setAttribute('aria-current','page');
    }
    button.onclick=()=>{
      panel.close();
      orbit=false;
      Object.assign(pose,home(true));
      jump(index);
    };
  });
};
function choices(title,field,values) {
  add('div',title,'legend');
  const group=add('div','','options');
  group.setAttribute('role','group');
  group.setAttribute('aria-label',title);
  for(const [value,color] of Object.entries(values)){
    const button=add('button',value[0].toUpperCase()+value.slice(1),'',group);
    if(color){
      const dot=add('span','','dot',button);
      dot.style.background=color;
      button.prepend(dot);
    }
    pressed(button,value===prefs[field]);
    button.onclick=()=>{
      prefs[field]=value;
      if(classic()&&field==='paper'){
        const position=reader.scrollTop;
        renderText();
        reader.scrollTop=position;
      }
      for(const item of group.children)pressed(item,item===button);
      controls();
      requestPaint();
      persist();
    };
  }
}
$('settings').onclick=()=>{
  dialog('Reading settings');
  if(!classic())choices('Cover cloth','cover',Object.fromEntries(Object.entries(cloth).map(([k,v])=>[k,v[1]])));
  choices('Paper','paper',papers);
  choices('Desk','desk',{linen:'#e7e3da',sage:'#bdcabf',walnut:'#885732',midnight:'#22292d'});
  if(!classic()){
    add('label','Light direction').htmlFor='lamp';
    const lamp=add('input');
    Object.assign(lamp,{id:'lamp',type:'range',min:-1,max:1,step:.05,value:pose.lamp});
    lamp.oninput=()=>{pose.lamp=lamp.valueAsNumber;requestPaint();};
    choices('Page motion','motion',{system:null,quick:null,instant:null});
    if(reduce.matches)add('p','Reduced motion is active on this device.');
  }
  if(window.AudioContext){
    const row=add('label','Page sounds');
    const sound=add('input','','',row);
    row.prepend(sound);
    sound.type='checkbox';
    sound.checked=prefs.sound;
    sound.onchange=()=>{prefs.sound=sound.checked;persist();rustle();};
  }
};
$('help').onclick=()=>{
  dialog('Reading controls');
  add('p','Drag the cover to rotate the book. Tap it to open. To inspect the open book, switch on Rotate, then tap Rotate again to return to reading.');
  add('p','Drag from either page toward the other. Let go early to cancel or flick to finish. Tap a page to turn it. Tap the page numbers to choose a chapter.');
  add('p','Pinch or scroll to zoom. When enlarged, drag to pan. With two fingers, move together to tilt or rotate.');
  add('p','On a phone, tap RealBook 3D or open the cover for a full landscape view. Tap the fullscreen icon to leave it, or switch to Classic.');
  add('p','Classic uses selectable text. Use + and − to adjust its size. Both modes share your chapter on this device.');
  add('p','Keyboard · Left and right arrows turn pages, R resets the view, C closes the cover, and + or − changes the scale.');
};
const phoneView=mobileView($('full'),toast,requestPaint);
$('full').onclick=()=>phoneView.toggle(!classic());
document.addEventListener('keydown',e=>{
  if(panel.open||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key==='Escape'&&phoneView.active())phoneView.leave();
  const action={
    ArrowLeft:()=>turn(-1), ArrowRight:()=>turn(1),
    '+':()=>zoomBy(1.2),'=':()=>zoomBy(1.2),'-':()=>zoomBy(1/1.2),
    r:reset,c:()=>openBook(false)
  }[e.key];
  if(action){e.preventDefault();action();}
  else if(!classic()&&e.target.tagName!=='BUTTON'&&[' ','Enter'].includes(e.key)){
    e.preventDefault();
    turn(1);
  }
});
controls();
if(classic())renderText();
else paint();
