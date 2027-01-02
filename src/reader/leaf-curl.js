import { capturePrint } from './leaf-print.js';

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

// The paper bends through a semicircle. The flat front, curved section and
// flat reverse always add up to one leaf, even while pulling backwards.
export function foldGeometry(width, page, height, pull) {
  const travel = clamp(pull, 0, 2 * page);
  const radius = Math.min(page * .105, height * .1, travel * .21, (2 * page - travel) * .21);
  const reverse = (travel - Math.PI * radius) / 2;
  const tip = width - travel;
  return { tip, reverse, radius, bend: tip + reverse };
}

// Work in the direction of travel and mirror the whole surface for the
// left-hand leaf. Keep the crease between the spine and the outer margin.
// The paper edge passes through (tip, grip * height) for every angle.
export function foldPose(width, page, height, pull, grip, drift) {
  const fold = foldGeometry(width, page, height, pull);
  const edge = fold.bend + fold.radius;
  const lift = fold.radius / Math.min(page * .105, height * .1);
  const slope = clamp((.5 - grip) * .62 + drift * 1.45, -.32, .32);
  const room = Math.min(width - edge, edge - (width - page));
  const limit = Math.max(0, room / height);
  const tilt = clamp(slope * lift * Math.min(1, width / height), -limit, limit);
  const rise = clamp(tilt * (edge - fold.tip), -height * .16, height * .16);
  return { ...fold, edge, lift, tilt, rise };
}

// Move one-for-one once the page has caught up to the grip. A swipe
// starting inside the margin should not instantly fold a half-page.
export function pullDistance(distance, inset, width) {
  const movement = Math.max(0, distance - 12);
  const t = Math.min(1, movement / Math.min(105, width * .26));
  return Math.min(width, movement + (inset + 12) * t * t * (3 - 2 * t));
}

// Distance still determines whether a swipe commits. Velocity only
// shortens the remaining animation, and a pause drops the flick bonus.
export function settleDuration(complete, progress, speed, paused) {
  const remaining = complete ? 1 - progress : progress;
  if (remaining <= 0) return 0;
  if (!complete) return 110 + 60 * remaining;
  const flick = paused ? 0 : clamp(speed / 1.5, 0, 1);
  return 80 + remaining * (185 - 70 * flick);
}

function reversePrint(print, side, page, width, height, scale, paper, wash) {
  const back = document.createElement('canvas');
  back.width = Math.ceil(page * scale);
  back.height = Math.ceil(height * scale);
  const ctx = back.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, page, height);
  if (wash) {
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, page, height);
  }
  const source = print.first + (side > 0 ? width - page : 0);
  const destination = print.next + (side > 0 ? 0 : width - page);
  const index = Math.round(destination * 2 / width);
  const printed = print.runs.slice(index, index + Math.round(2 * page / width)).some(Boolean);
  function imprint(x, flipped, alpha) {
    ctx.save();
    if (flipped) {
      ctx.translate(page, 0);
      ctx.scale(-1, 1);
    }
    ctx.globalAlpha = alpha;
    ctx.drawImage(print.ink, x * scale, 0, page * scale, height * scale, 0, 0, page, height);
    ctx.restore();
  }
  // A faint reversed impression of the front shows through the stock.
  // At a chapter boundary there may be no adjacent column in the live frame.
  imprint(source, side > 0, printed ? .045 : .22);
  if (printed) imprint(destination, side < 0, page === width ? .87 : .96);
  return back;
}

// Feather the shadow around both free corners. A rectangular gradient
// alone would end in a hard line across the text below a lifted corner.
function castShadow(ctx, height, extent, shade, lift) {
  const shadow = opacity => 'rgba(18,11,3,' + opacity * lift + ')';
  const cast = ctx.createLinearGradient(-shade, 0, 0, 0);
  cast.addColorStop(0, shadow(0));
  cast.addColorStop(.72, shadow(.14));
  cast.addColorStop(1, shadow(.29));
  ctx.fillStyle = cast;
  ctx.fillRect(-shade, 0, shade, height);
  for (const y of [0, height]) {
    const sign = y ? 1 : -1;
    ctx.save();
    ctx.translate(0, y);
    ctx.scale(1, sign * .44);
    const corner = ctx.createRadialGradient(0, 0, 0, 0, 0, shade);
    corner.addColorStop(0, shadow(.29));
    corner.addColorStop(.28, shadow(.14));
    corner.addColorStop(1, shadow(0));
    ctx.fillStyle = corner;
    ctx.fillRect(-shade, 0, shade, shade);
    // Stretch the other quadrant along the curved margin. Extending it
    // under the paper also covers the small gap below the bowed edge.
    ctx.scale(extent / shade, 1);
    ctx.fillRect(0, -shade * .25, shade, shade * 1.25);
    ctx.restore();
  }
}

export function createLeaf(mount, side, spread) {
  const { width, height } = mount.getBoundingClientRect();
  if (!width || !height) return null;
  const page = spread ? width / 2 : width;
  // Bound temporary textures even on a high-density tablet.
  const scale = Math.min(window.devicePixelRatio || 1, 2, 2048 / width, 4096 / height,
    Math.sqrt(1400000 / (width * height)));
  const style = getComputedStyle(mount);
  const paper = style.getPropertyValue('--bg').trim() || '#f7f8f4';
  const wash = style.getPropertyValue('--paper-wash').trim();
  const dark = document.body.classList.contains('dark');
  const lamp = mount.closest('.realbook')?.dataset.lamp;
  const lit = lamp === (side > 0 ? 'left' : 'right');
  const print = capturePrint(mount, side, width, height, scale);
  if (!print) return null;
  const back = reversePrint(print, side, page, width, height, scale, paper, wash);
  const surface = document.createElement('canvas');
  surface.width = Math.ceil(width * scale);
  surface.height = Math.ceil(height * scale);
  surface.className = 'paper-fold';
  surface.setAttribute('aria-hidden', 'true');
  const ctx = surface.getContext('2d');
  if (!ctx || !back) return null;
  mount.classList.add('curling');
  // Keep the flat page below the binding and the moving leaf above it.
  // Reuse the ink buffer so we only redraw the curl on each frame.
  const under = print.ink;
  under.className = 'paper-under';
  under.setAttribute('aria-hidden', 'true');
  under.style.left = side > 0 ? '-100%' : '0';
  mount.append(under, surface);
  const direction = side > 0 ? 'next' : 'previous';
  document.documentElement.dataset.curl = direction;
  mount.dataset.drag = direction;
  let frame, resolveAnimation;
  let pull = 0, grip = .5, drift = 0;
  let distanceAtMove = 0, elapsed = 0, lastMove = 0, speed = 0;

  function paint() {
    ctx.setTransform(scale * side, 0, 0, scale, side > 0 ? 0 : width * scale, 0);
    ctx.clearRect(0, 0, width, height);
    if (pull <= 0) {
      under.style.clipPath = 'inset(100%)';
      return;
    }
    const { tip, reverse, radius, lift, tilt, rise, edge } = foldPose(width, page, height, pull, grip, drift);
    const offset = -tilt * height * grip;
    const shade = Math.max(1, radius * 1.65);

    // The two adjacent viewports meet at the middle of the ink canvas.
    const outside = side > 0 ? '100%' : '0%';
    const top = width + side * (edge + offset - 1);
    const bottom = top + side * tilt * height;
    under.style.clipPath = `polygon(${top}px 0, ${outside} 0, ${outside} 100%, ${bottom}px 100%)`;
    ctx.save();
    ctx.transform(1, 0, tilt, 1, offset, 0);
    const shadow = ctx.createLinearGradient(edge, 0, edge + shade, 0);
    shadow.addColorStop(0, 'rgba(17,12,6,' + (lit ? .48 : .40) * lift + ')');
    shadow.addColorStop(.16, 'rgba(26,18,10,' + .27 * lift + ')');
    shadow.addColorStop(.56, 'rgba(26,18,10,' + .085 * lift + ')');
    shadow.addColorStop(1, 'rgba(24,15,7,0)');
    ctx.fillStyle = shadow;
    ctx.fillRect(edge, 0, shade, height);
    ctx.restore();

    ctx.save();
    ctx.transform(1, 0, tilt, 1, tip + offset, 0);
    const extent = reverse + radius;
    // The free corner rises with the hand. The curved edge stays in
    // contact with the incoming sheet, including on tall narrow screens.
    ctx.transform(1, -rise / extent, 0, 1, 0, rise);
    if (lift > 0) castShadow(ctx, height, extent, shade, lift);

    // Project narrow strips of print around the curved rim. The full-width
    // flat portion is one draw call and the opposite face reads upright.
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, extent, height);
    if (reverse > 0) ctx.drawImage(back, 0, 0, reverse * scale, height * scale, 0, 0, reverse, height);
    const slices = Math.min(22, Math.ceil(radius * .6));
    for (let i = 0; i < slices; i++) {
      const from = Math.PI * .5 * i / slices, to = Math.PI * .5 * (i + 1) / slices;
      const left = reverse + radius * Math.sin(from);
      const right = reverse + radius * Math.sin(to);
      ctx.drawImage(back, (reverse + radius * from) * scale, 0, radius * (to - from) * scale, height * scale,
        left, 0, right - left + .45, height);
    }
    if (lift > 0) {
      const light = ctx.createLinearGradient(0, 0, extent, 0);
      const rim = reverse / extent;
      light.addColorStop(0, 'rgba(54,34,16,.11)');
      light.addColorStop(rim * .58, 'rgba(42,26,9,.025)');
      light.addColorStop(rim, 'rgba(255,250,238,.06)');
      light.addColorStop(rim + (1 - rim) * (lit ? .32 : .58),
        dark ? 'rgba(209,224,220,.12)' : 'rgba(255,251,236,.34)');
      light.addColorStop(rim + (1 - rim) * .82, 'rgba(68,42,17,.10)');
      light.addColorStop(1, 'rgba(30,19,8,.48)');
      ctx.globalAlpha = lift;
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, extent, height);
      // The cut edge catches the light near the grip.
      const glint = ctx.createLinearGradient(0, 0, 0, height);
      glint.addColorStop(0, 'rgba(255,251,228,.16)');
      glint.addColorStop(grip, dark ? 'rgba(224,238,235,.38)' : 'rgba(255,251,228,.9)');
      glint.addColorStop(1, 'rgba(255,251,228,.16)');
      ctx.fillStyle = glint;
      ctx.fillRect(0, 0, 1.1, height);

      // Bow both margins once after compositing. A curved clip on every
      // individual strip forces expensive repeated antialiasing.
      const bow = Math.min(radius * .32, height * .032, extent * .12);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      ctx.beginPath();
      for (const y of [0, height]) {
        ctx.moveTo(0, y);
        ctx.quadraticCurveTo(extent * .55, y + (y ? -bow : bow), extent, y);
        ctx.closePath();
      }
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(36,22,9,' + .15 * lift + ')';
      ctx.stroke();
    }
    ctx.restore();
  }

  function move(distance, point) {
    const inset = point?.vertical ? 0 : side > 0 ? width - (point?.x ?? width) : point?.x ?? 0;
    pull = pullDistance(distance, clamp(inset, 0, width), width);
    const time = point?.elapsed || 0;
    speed = time > elapsed ? (distance - distanceAtMove) / (time - elapsed) : 0;
    distanceAtMove = distance;
    elapsed = time;
    lastMove = performance.now();
    drift = point?.vertical ? 0 : (point?.dy || 0) / height;
    grip = clamp((point?.y ?? height * .7) / height + drift, 0, 1);
    if (!frame) frame = requestAnimationFrame(() => {
      frame = null;
      paint();
    });
  }

  function settle(complete) {
    cancelAnimationFrame(frame);
    const from = pull, target = complete ? 2 * page : 0;
    const start = performance.now();
    const duration = settleDuration(complete, from / (2 * page), speed, start - lastMove > 85);
    if (!duration) {
      paint();
      return Promise.resolve();
    }
    return new Promise(resolve => {
      resolveAnimation = resolve;
      function tick(now) {
        const t = clamp((now - start) / duration, 0, 1);
        pull = from + (target - from) * (1 - (1 - t) ** 2);
        paint();
        if (t < 1 && surface.isConnected) frame = requestAnimationFrame(tick);
        else resolve();
      }
      frame = requestAnimationFrame(tick);
    });
  }

  function remove() {
    cancelAnimationFrame(frame);
    resolveAnimation?.();
    under.remove();
    surface.remove();
    mount.classList.remove('curling');
    delete mount.dataset.drag;
    delete document.documentElement.dataset.curl;
    print.ink.width = back.width = surface.width = 0;
  }
  return { move, settle, remove };
}
