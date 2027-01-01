import { pageMotion } from './paper.js';
import { fonts, fontStack, palettes, validFont } from '../settings/preferences.js';
import { $, btn, el, field, icon, selectControl } from '../shared/dom.js';
import { safe } from '../shared/feedback.js';

export function createAppearance({ router, session, store, realBook }) {
  function updateReadingGestures(contents) {
    const action = realBook.flow() === 'paginated' ? 'pinch-zoom' : 'pan-y pinch-zoom';
    contents.document.documentElement.style.touchAction = action;
    contents.document.body.style.touchAction = action;
  }

  function colorLuminance(hex) {
    const channels = hex
      .slice(1)
      .match(/../g)
      .map(channel => {
        const value = parseInt(channel, 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  }

  let previousTheme;
  $('#theme-toggle').onclick = safe(async () => {
    const dark = document.body.classList.contains('dark');
    const next = previousTheme || (dark ? 'paper' : 'dark');
    previousTheme = store.prefs.theme;
    store.prefs.theme = next;
    applyAppearance();
    await store.save();
  });

  let typeFrame;
  function applyAppearance(remeasure = false) {
    if (realBook.enabled()) realBook.updateBinding();
    const custom = store.prefs.theme === 'custom';
    const [bg, preferredFg] =
      (custom
        ? [store.prefs.customBg || '#f7f8f4', store.prefs.customFg || '#263d31']
        : palettes[store.prefs.theme]) || palettes.paper;
    let fg = preferredFg;
    if (custom) {
      const background = colorLuminance(bg);
      const foreground = colorLuminance(fg);
      const contrast = (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05);
      if (contrast < 4.5) fg = background >= 0.179 ? '#000000' : '#ffffff';
    }
    const dark = custom ? colorLuminance(bg) < 0.179 : ['dark', 'oled'].includes(store.prefs.theme);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    $('meta[name="theme-color"]').content = bg;
    const muted = custom ? fg : dark ? '#a9b7a8' : store.prefs.theme === 'sepia' ? '#705943' : '#556557';
    document.documentElement.style.setProperty('--bg', bg);
    document.documentElement.style.setProperty('--text', fg);
    document.documentElement.style.setProperty('--panel', bg);
    document.documentElement.style.setProperty('--line', dark ? '#3a443c' : '#e5e8df');
    document.documentElement.style.setProperty('--muted', muted);
    document.documentElement.style.setProperty('--soft', dark ? '#344136' : '#eaf0e6');
    document.body.classList.toggle('dark', dark);
    const theme = $('#theme-toggle');
    theme.title = dark ? 'Switch to light theme' : 'Switch to dark theme';
    theme.setAttribute('aria-label', theme.title);
    theme.replaceChildren(icon(dark ? 'sun' : 'moon'));
    const viewer = $('#viewer');
    if (viewer) viewer.style.maxWidth = store.prefs.width + 'px';
    const headingColor = custom
      ? fg
      : dark
        ? store.prefs.theme === 'oled'
          ? '#ffffff'
          : '#f0f5ee'
        : store.prefs.theme === 'sepia'
          ? '#332314'
          : store.prefs.theme === 'light'
            ? '#173e4d'
            : '#234433';
    const linkColor = custom ? fg : dark ? '#8dc58b' : store.prefs.theme === 'sepia' ? '#8a5c2d' : '#2c6d48';
    const cardBg = custom
      ? bg
      : dark
        ? store.prefs.theme === 'oled'
          ? '#141414'
          : '#27312a'
        : store.prefs.theme === 'sepia'
          ? '#ede2cb'
          : store.prefs.theme === 'light'
            ? '#f4f7f8'
            : '#eef3eb';
    const cardBorder = dark
      ? store.prefs.theme === 'oled'
        ? '#333333'
        : '#3f4e43'
      : store.prefs.theme === 'sepia'
        ? '#d8c7ad'
        : '#cdd8da';
    const noticeBg = custom
      ? bg
      : dark
        ? store.prefs.theme === 'oled'
          ? '#231e13'
          : '#2c271b'
        : store.prefs.theme === 'sepia'
          ? '#faedd3'
          : '#fff6db';
    const noticeBorder = '#d49b29';

    session.rendition?.themes.default({
      html: {
        background: bg + ' !important',
        color: fg + ' !important',
      },
      body: {
        background: bg + ' !important',
        color: fg + ' !important',
        'font-family': fontStack(store.prefs) + ' !important',
        'font-size': store.prefs.size + 'px !important',
        'line-height': store.prefs.line + ' !important',
        padding: store.prefs.margin + 'px !important',
        'font-weight': store.prefs.weight + ' !important',
        'letter-spacing': store.prefs.letter + 'px !important',
        'word-spacing': store.prefs.word + 'px !important',
        'text-align': store.prefs.align + ' !important',
      },
      figure: {
        'margin-inline': '0 !important',
        'max-inline-size': '100%',
        'break-inside': 'avoid',
      },
      img: {
        'max-inline-size': '100% !important',
        'object-fit': 'contain',
      },
      'figure img': {
        'block-size': 'auto !important',
      },
      '.verseindex a': {
        display: 'inline-block',
        'min-inline-size': '2em',
        'margin-inline-end': '0.4em',
        'text-align': 'center',
      },
      'h1, h2, h3, h4, h5, h6, dt': {
        color: headingColor + ' !important',
      },
      p: {
        'line-height': store.prefs.line + ' !important',
        'margin-bottom': store.prefs.paragraph + 'em !important',
        color: fg + ' !important',
      },
      a: {
        color: linkColor + ' !important',
        'text-decoration': 'underline !important',
      },
      '.card, .template, .intro-child, .simple-intro, .wordhelp, .covertext, blockquote, pre': {
        background: cardBg + ' !important',
        color: fg + ' !important',
        'border-color': cardBorder + ' !important',
      },
      '.notice': {
        background: noticeBg + ' !important',
        color: fg + ' !important',
        'border-left-color': noticeBorder + ' !important',
      },
      '.meta, small, .pending, .eyebrow, figcaption, .num, .counts, .summary, .old-title, .end': {
        color: muted + ' !important',
      },
      'table, th, td': {
        color: fg + ' !important',
        'border-color': cardBorder + ' !important',
      },
      hr: {
        'border-color': cardBorder + ' !important',
      },
    });
    // CSS columns can grow horizontally without firing a resize event.
    // Refresh the iframe width so next() reaches the same column as the curl.
    const rendition = session.rendition;
    if (remeasure && rendition && realBook.flow() === 'paginated') {
      cancelAnimationFrame(typeFrame);
      typeFrame = requestAnimationFrame(() => {
        if (session.rendition !== rendition || realBook.flow() !== 'paginated') return;
        rendition.views().forEach(view => {
          if (view.displayed && view.contents) view.expand();
        });
        rendition.reportLocation();
      });
    }
  }

  function appearance() {
    const d = router.dialog('Make yourself comfortable');
    d.className = '';
    const sw = el('div', undefined, 'swatches');
    Object.entries(palettes).forEach(([k, [bg, fg]]) => {
      const b = btn(k, () => {
        for (const option of sw.children) option.setAttribute('aria-pressed', String(option === b));
        previousTheme = undefined;
        store.prefs.theme = k;
        applyAppearance();
        store.save();
      });
      b.setAttribute('aria-pressed', String(store.prefs.theme === k));
      b.style.background = bg;
      b.style.color = fg;
      sw.append(b);
    });
    if (session.current) {
      const view = btn(realBook.enabled() ? 'Return to Classic' : 'Open RealBook 3D', () => {
        $('#dialog').close();
        realBook.toggle();
      }, 'realbook-choice');
      d.append(view, el('small', 'RealBook opens two facing pages. Tap the center for controls.', 'muted'));
    }
    d.append(sw);
    if (realBook.enabled()) {
      for (const [key, label, options] of [
        ['binding', 'Book cover', [['spruce', 'Spruce'], ['claret', 'Claret'], ['indigo', 'Indigo']]],
        ['lamp', 'Reading light', [['left', 'From the left'], ['front', 'Even'], ['right', 'From the right']]],
      ]) {
        const current = $('#reader').dataset[key];
        field(d, label, selectControl(label, options, current, value => {
          session.current[key] = value;
          realBook.updateBinding();
          store.save();
        }));
      }
    }
    const presets = el('div', undefined, 'swatches presets');
    for (const [label, size, line, margin] of [
      ['Compact', 16, 1.5, 12],
      ['Balanced', 19, 1.7, 20],
      ['Large print', 24, 1.9, 16],
    ]) {
      presets.append(
        btn(label, () => {
          Object.assign(store.prefs, { size, line, margin });
          applyAppearance(true);
          store.save();
          appearance();
        })
      );
    }
    d.append(el('h3', 'Type presets'), presets);
    const advanced = el('details');
    advanced.append(el('summary', 'Custom font, spacing, alignment and colors'));

    for (const [label, key, min, max, step] of [
      ['Font size', 'size', 12, 32, 1],
      ['Line spacing', 'line', 1.2, 2.4, 0.1],
      ['Reading width', 'width', 360, 1100, 20],
      ['Font weight', 'weight', 300, 700, 100],
      ['Letter spacing', 'letter', 0, 3, 0.1],
      ['Word spacing', 'word', 0, 8, 0.5],
      ['Paragraph spacing', 'paragraph', 0, 3, 0.1],
      ['Page margins', 'margin', 8, 70, 2],
    ]) {
      const i = el('input');
      i.type = 'range';
      i.min = min;
      i.max = max;
      i.step = step;
      i.value = store.prefs[key];
      if (key === 'width' && realBook.enabled()) i.disabled = true;
      const container = key === 'size' || key === 'line' ? d : advanced;
      field(container, label, i);
      const output = el('output', i.value);
      i.parentElement.append(output);
      i.oninput = () => {
        output.value = i.value;
        store.prefs[key] = +i.value;
        applyAppearance(true);
        store.save();
      };
    }

    const f = el('select');
    f.setAttribute('aria-label', 'Typeface');
    fonts.forEach(t => f.append(el('option', t)));
    f.value = store.prefs.font;
    f.onchange = () => {
      store.prefs.localFont = local.value = '';
      store.prefs.font = f.value;
      applyAppearance(true);
      store.save();
    };
    field(d, 'Typeface', f);
    const local = el('input');
    local.maxLength = 64;
    local.placeholder = 'For example, Noto Serif Tamil';
    local.value = store.prefs.localFont;
    local.onchange = () => {
      const name = local.value.trim();
      local.value = name;
      if (name && !validFont(name)) {
        local.value = store.prefs.localFont;
        local.setCustomValidity('Use letters, numbers, spaces, underscores or hyphens.');
        local.reportValidity();
        return;
      }
      store.prefs.localFont = name;
      applyAppearance(true);
      store.save();
    };
    local.oninput = () => local.setCustomValidity('');
    field(advanced, 'Installed font name', local);
    advanced.append(el('small', 'Overrides Typeface. If unavailable, your device uses a fallback. Clear to reset.'));

    const align = el('select');
    ['left', 'justify', 'center'].forEach(t => align.append(el('option', t)));
    align.value = store.prefs.align;
    align.onchange = () => {
      store.prefs.align = align.value;
      applyAppearance(true);
      store.save();
    };
    field(advanced, 'Text alignment', align);

    for (const [key, label, defaultColor] of [
      ['customBg', 'Custom page color', '#f7f8f4'],
      ['customFg', 'Custom text color', '#263d31'],
    ]) {
      const input = el('input');
      input.type = 'color';
      input.value = store.prefs[key] || defaultColor;
      input.oninput = () => {
        store.prefs[key] = input.value;
        previousTheme = undefined;
        store.prefs.theme = 'custom';
        applyAppearance();
        store.save();
      };
      field(advanced, label, input);
    }
    advanced.append(
      el('p', 'Custom text uses black or white when the selected colors have low contrast.', 'muted')
    );

    const mode = el('select');
    for (const [v, t] of [
      ['paginated', 'Pages'],
      ['scrolled-doc', 'Continuous scroll'],
    ]) {
      const o = el('option', t);
      o.value = v;
      mode.append(o);
    }
    mode.value = realBook.flow();
    mode.disabled = realBook.enabled();
    mode.onchange = () => {
      store.prefs.flow = mode.value;
      session.rendition?.flow(store.prefs.flow);
      if (mode.value === 'paginated') session.rendition?.spread(realBook.spread(), realBook.minSpreadWidth());
      for (const contents of session.rendition?.getContents() || []) updateReadingGestures(contents);
      if (session.current?.cfi) session.rendition?.display(session.current.cfi);
      store.save();
    };
    field(d, 'Reading mode', mode);

    const spread = el('select');
    for (const [v, t] of [
      ['none', 'Single page'],
      ['auto', realBook.enabled() ? 'Two facing pages' : 'Automatic two-page spread'],
    ]) {
      const o = el('option', t);
      o.value = v;
      spread.append(o);
    }
    spread.value = realBook.spread();
    spread.disabled = realBook.enabled();
    spread.onchange = () => {
      store.prefs.spread = spread.value;
      session.rendition?.spread(store.prefs.spread);
      store.save();
    };
    field(d, 'Page layout', spread);
    for (const [key, label, choices] of [
      ['motion', 'Swipe effect', [['curl', 'Paper curl'], ['slide', 'Page slide'], ['fade', 'Fade'], ['none', 'Instant']]],
      ['swipes', 'Swipe navigation', [['both', 'Horizontal and vertical'], ['horizontal', 'Horizontal only'], ['off', 'Off']]],
    ]) {
      const selected = key === 'motion' ? pageMotion(session.current, store.prefs) : store.prefs[key];
      field(d, label, selectControl(label, choices, selected, value => {
        if (realBook.enabled() && key === 'motion') {
          session.current.pageMotion = value;
          store.save();
          return;
        }
        store.prefs[key] = value;
        store.save();
      }));
    }
    if (realBook.enabled()) d.append(el('small', 'Switch to Classic to change flow, page layout or reading width.', 'muted'));
    d.append(el('small', 'Taps keep your place. Buttons and keys turn instantly. Reduced motion disables swipe effects.', 'muted'));
    d.append(advanced);
    d.append(el('p', 'Your preferences and reading position are saved automatically.', 'muted'));
  }

  const appearanceBtn = $('#appearance');
  if (appearanceBtn) appearanceBtn.onclick = appearance;

  function resetAppearance() {
    previousTheme = undefined;
    applyAppearance();
  }
  return { applyAppearance, appearance, updateReadingGestures, resetAppearance };
}
