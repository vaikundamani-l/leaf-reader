import { chapters, pad } from './edition.mjs';

export const cloth = {
  spruce: ['#092f31','#184b47','#518276'],
  claret: ['#481a24','#6b2b38','#ae6c65'],
  indigo: ['#18243e','#293d62','#697da2'],
};
export const papers = { ivory: '#f8efdb', white: '#fffef9', antique: '#edd5ab' };
const brass = '#f3ce88';
const ink = '#243a36';

function random(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function plate(width = 1024, height = 1440) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  return ctx;
}

function path(c, points, color, weight = 2, fill = false) {
  c.beginPath();
  for (const [x,y] of points) c.lineTo(x,y);
  if (fill) {
    c.fillStyle = color;
    c.fill();
  } else {
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.stroke();
  }
}

function type(c, text, x, y, font, color, spacing = 0) {
  c.font = font;
  c.fillStyle = color;
  c.letterSpacing = spacing + 'px';
  c.fillText(text, x, y);
  c.letterSpacing = '0px';
}

function star(c,x,y,size,color) {
  c.save();
  c.translate(x,y);
  c.rotate(Math.PI/4);
  c.fillStyle = color;
  c.fillRect(-size/2,-size/2,size,size);
  c.restore();
}

function seal(c, x, y, scale, color) {
  c.save();
  c.translate(x,y);
  c.scale(scale,scale);
  c.strokeStyle = color;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-29,30);
  c.bezierCurveTo(-38,-15,-20,-27,32,-35);
  c.bezierCurveTo(37,10,22,32,-29,30);
  c.moveTo(-39,41);
  c.lineTo(16,-18);
  c.stroke();
  c.restore();
}

// Deterministic engraving. The same coastline is used on paper and the case.
function landscape(c, palette, gold, seed, night = false) {
  const rand = random(seed);
  const [dark,mid,light] = palette;
  const sunX = seed === 1 ? 512 : 320 + rand()*370;
  const sunY = 250;
  c.save();
  c.beginPath();
  c.rect(0,0,1024,700);
  c.clip();
  for (let i=0;i<91;i++) {
    const a = Math.PI*i/90;
    const ray = radius => [sunX+radius*Math.cos(a),sunY-radius*Math.sin(a)];
    path(c,[ray(100),ray(160+rand()*74)],gold, i%3 ? 1.3 : 2.6);
  }
  c.fillStyle = gold;
  c.beginPath();
  c.arc(sunX,sunY,85,0,Math.PI*2);
  c.fill();
  if (night) {
    c.fillStyle = mid;
    c.beginPath();
    c.arc(sunX+30,sunY-25,82,0,Math.PI*2);
    c.fill();
  }
  for (let i=0;i<68;i++) {
    const x = rand()*1024, y = rand()*270;
    if (Math.hypot(x-sunX,y-sunY)>230) star(c,x,y,2+rand()*6,gold);
  }
  for (let i=0;i<4;i++) {
    const x=130+rand()*125, y=78+rand()*100;
    path(c,[[x-14,y-6],[x,y+2],[x+14,y-8]],gold,2.5);
  }

  function tree(x,y,h,color) {
    path(c,[[x,y],[x,y-h]],color,Math.max(1,h/55));
    for (let j=0;j<20;j++) {
      const v=(j+1)/22;
      const yy=y-h+h*v;
      const w=h*(0.014+v*0.15)*(0.6+rand()*0.5);
      for (const side of [-1,1]) {
        path(c,[[x,yy-h*.09],[x+side*w*.7,yy],[x+side*w,yy+h*.035],
          [x+side*w*.38,yy+h*.02],[x,yy+h*.07]],color,0,true);
      }
    }
  }
  for (let level=0;level<4;level++) {
    const line=[];
    let noise=0;
    for (let x=0;x<=1024;x+=4) {
      noise=noise*.87+rand()*13-6;
      const wave=45*Math.sin(x/90+level*2+seed)+17*Math.cos(x/34+seed+level);
      const y=353+level*58 - Math.abs(x-512)*.29 + wave + noise;
      line.push([x,y]);
    }
    const color=[light,mid,dark,mid][level];
    path(c,[...line,[1024,710],[0,710]],color,0,true);
    path(c,line,gold,2);
    c.globalAlpha=.5;
    for (const [x,y] of line) path(c,[[x,y],[x-12-rand()*32,y+10+rand()*44]],gold,.9);
    c.globalAlpha=1;
    if(level===3) for(let i=0;i<line.length;i+=2) {
      const [x,y]=line[i];
      tree(x,y+8,16+rand()*56,dark);
    }
  }
  for(let j=0;j<96;j++) {
    const y=495+j*2.2;
    const center=510+Math.sin(j*.081+seed)*j*.97;
    const w=18+j*2.3+rand()*28;
    path(c,[[center-w,y],[center+w,y]],j%4===0?mid:gold,1.7);
  }
  for(let side of [-1,1]){
    for(let i=0;i<44;i++){
      const x=512+side*(200+rand()*320);
      tree(x,714,85+rand()*250*Math.abs(x-512)/400,dark);
    }
    for(let i=0;i<5;i++){
      const x=512+side*(318+i*43);
      const h=220+rand()*220;
      tree(x+side*5,710,h,gold);
      tree(x,710,h,dark);
    }
  }
  c.restore();
}

export function coverTexture(fabric, back = false) {
  const c=plate(), palette=cloth[fabric];
  const [dark,mid]=palette;
  const shade=c.createLinearGradient(0,0,730,1440);
  shade.addColorStop(0,mid);
  shade.addColorStop(1,dark);
  c.fillStyle=shade;
  c.fillRect(0,0,1024,1440);
  c.save();
  c.beginPath();
  c.rect(62,62,900,1316);
  c.clip();
  if (!back) {
    c.save();
    c.translate(0,554);
    landscape(c,palette,brass,1);
    c.restore();
    type(c,'A FIELD JOURNAL',512,173,'bold 27px Georgia,serif',brass,9);
    type(c,'The Quiet',512,354,'159px Georgia,serif','#ffe0a3');
    type(c,'Wild',504,524,'italic 202px Georgia,serif','#ffe0a3');
    type(c,'LEAF EDITIONS',512,1334,'bold 26px Georgia,serif',brass,9);
    path(c,[[72,1255],[952,1255]],brass,2);
  } else {
    seal(c,512,676,2.2,brass);
    type(c,'LEAF EDITIONS',512,863,'bold 25px Georgia,serif',brass,8);
    for(let i=0;i<3;i++)star(c,481+i*31,926,9,brass);
  }
  c.restore();
  for(const n of [44,60]){
    c.strokeStyle=brass;
    c.lineWidth=n===44?3:1.6;
    c.strokeRect(n,n,1024-2*n,1440-2*n);
  }
  for (const x of [60,964]) for(const y of [60,1380]) {
    star(c,x,y,20,brass);
    star(c,x+(x<512?25:-25),y+(y<720?25:-25),9,brass);
  }
  const g=c.createLinearGradient(0,0,80,0);
  g.addColorStop(0,'#ffffff22');
  g.addColorStop(.34,'#00000065');
  g.addColorStop(.5,'#ffffff18');
  g.addColorStop(1,'#ffffff00');
  c.fillStyle=g;
  c.fillRect(0,0,80,1440);
  return c.canvas;
}

export function spineTexture(fabric) {
  const c=plate(256,1440);
  c.fillStyle=cloth[fabric][0];
  c.fillRect(0,0,256,1440);
  for(const y of [70,83,220,228,1212,1220,1357,1370]) path(c,[[0,y],[256,y]],brass,4);
  seal(c,128,151,.95,brass);
  star(c,128,1288,24,brass);
  c.translate(128,720);
  c.rotate(Math.PI/2);
  type(c,'THE QUIET WILD',0,20,'62px Georgia,serif',brass,10);
  return c.canvas;
}

export function pageTexture(index, paper) {
  const c=plate(), chapter=Math.floor(index/2);
  const [title,place,quote,...paragraphs]=chapters[chapter];
  c.fillStyle=papers[paper];
  c.fillRect(0,0,1024,1440);
  const accent='#885728';
  type(c,index%2 ? place.toUpperCase() : 'THE QUIET WILD',512,103,'bold 24px Georgia,serif',accent,6);
  path(c,[[106,137],[918,137]],'#af9062',1.5);
  type(c,pad(index+1),512,1356,'32px Georgia,serif',accent);
  function wrap(str, start, width, lineHeight, style, center) {
    c.textAlign=center?'center':'left';
    c.font=style;
    let line='', y=start;
    for(const word of str.split(' ')){
      const next=line?line+' '+word:word;
      if (line && c.measureText(next).width>width) {
        type(c,line,center?512:121,y,style,ink);
        y+=lineHeight;
        line=word;
      } else line=next;
    }
    type(c,line,center?512:121,y,style,ink);
    c.textAlign='center';
    return y+lineHeight;
  }
  if(index%2===0) {
    type(c,'CHAPTER  '+pad(chapter+1),512,262,'bold 26px Georgia,serif',accent,5);
    type(c,title,512,388,'80px Georgia,serif',ink);
    c.save();
    c.translate(129,454);
    c.scale(.748,.748);
    landscape(c,[ink,'#5a756d','#97ab93'],'#bd8b47',chapter+2,chapter===5||chapter===6);
    c.restore();
    wrap(quote,1090,717,54,'italic 42px Georgia,serif',true);
  } else {
    let y=284;
    for(const paragraph of paragraphs) y=wrap(paragraph,y,772,61,'45px Georgia,serif',false)+45;
    seal(c,512,1231,.76,accent);
  }
  return c.canvas;
}
