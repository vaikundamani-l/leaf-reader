// Fullscreen requires user activation. Enter from a mode/cover tap, never
// on load. The layout also works in embedded browsers without either API.
export function mobileView(button, notify, redraw) {
  const root=document.documentElement;
  const glyph=button.querySelector('path');
  const expand=glyph.getAttribute('d');
  const collapse='M3 9H9V3M15 3V9H21M21 15H15V21M9 21V15H3';
  const portrait=matchMedia('(orientation: portrait)');
  const coarse=matchMedia('(pointer: coarse)');
  const available=()=>coarse.matches&&Math.min(innerWidth,innerHeight)<=900;
  const native=()=>Boolean(document.fullscreenElement);
  let active=null;

  function layout() {
    document.body.classList.toggle('wide',Boolean(active));
    document.body.classList.toggle('turned',Boolean(active)&&portrait.matches);
    button.hidden=!active&&!document.fullscreenEnabled;
    button.setAttribute('aria-pressed',String(Boolean(active)||native()));
    const label=active?'Exit landscape view':native()?'Exit fullscreen':'Fullscreen';
    button.setAttribute('aria-label',label);
    button.title=label;
    glyph.setAttribute('d',active||native()?collapse:expand);
    redraw();
  }
  function unlock() {
    try { screen.orientation?.unlock?.(); } catch { /* No orientation permission */ }
  }
  async function exitNative() {
    try { await document.exitFullscreen(); }
    catch { if(native()) notify('Use your browser controls to exit fullscreen.'); }
  }
  function leave(explicit=false) {
    const session=active;
    active=null;
    if(session?.locking)unlock();
    if(native()&&(session?.owned||explicit))void exitNative();
    layout();
  }
  async function enter() {
    if(active||!available())return;
    const session=active={owned:false,locking:false};
    layout();
    if(!native()&&document.fullscreenEnabled){
      try {
        await root.requestFullscreen({navigationUI:'hide'});
        if(active!==session){
          if(active)active.owned=true;
          else if(native())void exitNative();
          return;
        }
        session.owned=true;
      } catch { /* Keep the viewport-filling layout. */ }
    }
    if(active!==session||!screen.orientation?.lock)return;
    session.locking=true;
    try {
      await screen.orientation.lock('landscape');
      if(!active)unlock();
    } catch {
      session.locking=false;
      // Portrait viewports use the rotated layout until the phone turns.
    }
  }
  async function toggle(book) {
    if(active||native())return leave(true);
    if(book&&available())return enter();
    try { await root.requestFullscreen(); }
    catch { notify('Fullscreen is unavailable in this window.'); }
  }
  document.addEventListener('fullscreenchange',()=>{
    if(!native()&&active)leave();
    else layout();
  });
  portrait.addEventListener('change',layout);
  window.addEventListener('pagehide',()=>leave());
  layout();
  return {enter,leave,toggle,active:()=>Boolean(active)};
}
