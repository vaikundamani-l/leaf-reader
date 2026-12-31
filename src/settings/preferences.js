export const defaultPreferences = {
  goal: 20,
  list: false,
  sort: 'recent',
  font: 'Georgia',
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

export const palettes = {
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
  const allowed = {
    sort: ['recent', 'title', 'author', 'progress', 'opened'],
    font: ['Georgia', 'Arial', 'Times New Roman', 'serif', 'sans-serif'],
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
