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

// Move one-for-one once the page has caught up to the grip. A swipe
// starting inside the margin should not instantly fold a half-page.
export function pullDistance(distance, inset, width) {
  const movement = Math.max(0, distance - 12);
  const t = Math.min(1, movement / Math.min(105, width * .26));
  return Math.min(width, movement + (inset + 12) * t * t * (3 - 2 * t));
}

function reversePrint(print, side, page, width, height, scale, paper) {
  const back = document.createElement('canvas');
  back.width = Math.ceil(page * scale);
  back.height = Math.ceil(height * scale);
  const ctx = back.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, page, height);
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
  imprint(source, side > 0, printed ? .065 : .25);
  if (printed) imprint(destination, side < 0, page === width ? .72 : .94);
  return back;
}

export function createLeaf(mount, side, spread) {
  const { width, height } = mount.getBoundingClientRect();
  if (!width || !height) return null;
  const page = spread ? width / 2 : width;
  // Bound temporary textures even on a high-density tablet.
  const scale = Math.min(window.devicePixelRatio || 1, 2, 2048 / width, 4096 / height,
    Math.sqrt(1400000 / (width * height)));
  const paper = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#f7f8f4';
  const print = capturePrint(mount, side, width, height, scale);
  if (!print) return null;
  const back = reversePrint(print, side, page, width, height, scale, paper);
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
  let pull = 0, grip = .5, slope = 0;

  function paint() {
    ctx.setTransform(scale * side, 0, 0, scale, side > 0 ? 0 : width * scale, 0);
    ctx.clearRect(0, 0, width, height);
    if (pull <= 0) {
      under.style.clipPath = 'inset(100%)';
      return;
    }
    const { tip, reverse, bend, radius } = foldGeometry(width, page, height, pull);
    const lift = radius / Math.min(page * .105, height * .1);
    const tilt = slope * lift;
    const offset = -tilt * height * grip;
    const edge = bend + radius;
    const shade = Math.max(1, radius * 1.55);

    // The two adjacent viewports meet at the middle of the ink canvas.
    const outside = side > 0 ? '100%' : '0%';
    const top = width + side * (edge + offset - 1);
    const bottom = top + side * tilt * height;
    under.style.clipPath = `polygon(${top}px 0, ${outside} 0, ${outside} 100%, ${bottom}px 100%)`;
    ctx.save();
    ctx.transform(1, 0, tilt, 1, offset, 0);
    const shadow = ctx.createLinearGradient(edge, 0, edge + shade, 0);
    shadow.addColorStop(0, 'rgba(24,15,7,' + .28 * lift + ')');
    shadow.addColorStop(1, 'rgba(24,15,7,0)');
    ctx.fillStyle = shadow;
    ctx.fillRect(edge, 0, shade, height);
    ctx.restore();

    ctx.save();
    ctx.transform(1, 0, tilt, 1, tip + offset, 0);
    const extent = reverse + radius;
    const cast = ctx.createLinearGradient(-shade, 0, 0, 0);
    cast.addColorStop(0, 'rgba(0,0,0,0)');
    cast.addColorStop(1, 'rgba(0,0,0,' + .17 * lift + ')');
    ctx.fillStyle = cast;
    ctx.fillRect(-shade, 0, shade, height);

    // Project narrow strips of print around the curved rim. The full-width
    // flat portion is one draw call and the opposite face reads upright.
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, extent, height);
    if (reverse > 0) ctx.drawImage(back, 0, 0, reverse * scale, height * scale, 0, 0, reverse, height);
    const slices = Math.min(24, Math.ceil(radius));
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
      light.addColorStop(0, 'rgba(54,34,16,.16)');
      light.addColorStop(rim * .55, 'rgba(42,26,9,.04)');
      light.addColorStop(rim, 'rgba(255,250,238,.12)');
      light.addColorStop(rim + (1 - rim) * .48, 'rgba(255,250,238,.27)');
      light.addColorStop(1, 'rgba(40,24,8,.36)');
      ctx.globalAlpha = lift;
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, extent, height);
      // The cut edge catches the light near the grip.
      const glint = ctx.createLinearGradient(0, 0, 0, height);
      glint.addColorStop(0, 'rgba(255,251,228,.16)');
      glint.addColorStop(grip, 'rgba(255,251,228,.82)');
      glint.addColorStop(1, 'rgba(255,251,228,.16)');
      ctx.fillStyle = glint;
      ctx.fillRect(0, 0, 1.1, height);
    }
    ctx.restore();
  }

  function move(distance, point) {
    const inset = point?.vertical ? 0 : side > 0 ? width - (point?.x ?? width) : point?.x ?? 0;
    pull = pullDistance(distance, clamp(inset, 0, width), width);
    grip = clamp(((point?.y ?? height * .7) + (point?.dy || 0)) / height, 0, 1);
    slope = clamp((.5 - grip) * .27 + (point?.dy || 0) / height * .12, -.17, .17);
    slope *= Math.min(1, width / height);
    if (!frame) frame = requestAnimationFrame(() => {
      frame = null;
      paint();
    });
  }

  function settle(complete) {
    cancelAnimationFrame(frame);
    const from = pull, target = complete ? 2 * page : 0;
    const duration = complete ? 120 + 225 * (1 - from / (2 * page)) : 150;
    const start = performance.now();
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
