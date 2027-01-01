export const defaultPreferences = {
  goal: 20,
  list: false,
  sort: 'recent',
  font: 'Georgia',
  swipes: 'both',
  motion: 'curl',
  localFont: '',
  size: 19,
  line: 1.7,
  width: 850,
  theme: 'paper',
  flow: 'paginated',
  spread: 'none',
  target: 'ta',
  weight: 400,
  letter: 0,
  word: 0,
  paragraph: 1,
  align: 'left',
  margin: 20,
};

export const fonts = ['Georgia', 'Arial', 'Times New Roman', 'serif', 'sans-serif', 'Tamil serif', 'Tamil sans'];
export const validFont = name => typeof name === 'string' && /^[\p{L}\p{M}\p{N} _-]{1,64}$/u.test(name);
export function fontStack({font, localFont}) {
  if (validFont(localFont)) return '"' + localFont + '", serif';
  if (font === 'Tamil serif') return '"Noto Serif Tamil", "Tamil MN", Latha, serif';
  if (font === 'Tamil sans') return '"Noto Sans Tamil", "Tamil Sangam MN", Latha, sans-serif';
  return fonts.includes(font) ? font : 'Georgia';
}

export const palettes = {
  mist: ['#e5f0ec', '#203d38'],
  light: ['#ffffff', '#263d31'],
  paper: ['#f7f8f4', '#263d31'],
  sepia: ['#f4ead5', '#4b3b27'],
  dark: ['#202622', '#dce4da'],
  oled: ['#000000', '#eeeeee'],
};

export const langs = {
  ta: 'Tamil',
  en: 'English',
  hi: 'Hindi',
  ml: 'Malayalam',
  te: 'Telugu',
  kn: 'Kannada',
  fr: 'French',
  es: 'Spanish',
  de: 'German',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Chinese',
};

export function restorePreferences(prefs, restored = {}) {
  if (!restored || typeof restored !== 'object') return;
  const ranges = {
    goal: [1, 240],
    size: [12, 32],
    line: [1.2, 2.4],
    width: [360, 1100],
    weight: [300, 700],
    letter: [0, 3],
    word: [0, 8],
    paragraph: [0, 3],
    margin: [8, 70],
  };
  for (const [key, [min, max]] of Object.entries(ranges)) {
    const value = restored[key];
    if (typeof value === 'number' && Number.isFinite(value)) prefs[key] = Math.max(min, Math.min(max, value));
  }
  if (typeof restored.list === 'boolean') prefs.list = restored.list;
  if (Number.isFinite(restored.goal)) prefs.goal = Math.round(prefs.goal);
  if (restored.localFont === '' || validFont(restored.localFont)) prefs.localFont = restored.localFont;
  const allowed = {
    sort: ['recent', 'title', 'author', 'progress', 'opened'],
    font: fonts,
    swipes: ['both', 'horizontal', 'off'],
    motion: ['curl', 'turn', 'slide', 'fade', 'none'],
    target: Object.keys(langs),
    spread: ['none', 'auto'],
    align: ['left', 'justify', 'center'],
    theme: [...Object.keys(palettes), 'custom'],
    flow: ['paginated', 'scrolled-doc'],
  };
  for (const [key, values] of Object.entries(allowed)) {
    if (values.includes(restored[key])) prefs[key] = restored[key];
  }
  for (const key of ['customBg', 'customFg']) {
    if (typeof restored[key] === 'string' && /^#[0-9a-f]{6}$/i.test(restored[key])) prefs[key] = restored[key];
  }
}
