import { duration, periods, readingHistory } from './history.js';
import { $, btn, el, field } from '../shared/dom.js';
import { safe } from '../shared/feedback.js';

export function createInsights({ render, router, store }) {
  let statsPeriod = 'daily';

  function updateGoal() {
    const today = readingHistory(store.sessions).today;
    const goal = $('#daily-goal');
    if (!goal) return;
    const label = Math.floor(today / 60) + ' / ' + store.prefs.goal + ' min';
    goal.setAttribute('aria-label', 'Daily goal, ' + label + '. Open reading insights');
    goal.style.setProperty('--goal', Math.min(100, (today / (store.prefs.goal * 60)) * 100) + '%');
    goal.replaceChildren(el('span', 'Daily goal'), label);
    $('#daily-goal').classList.toggle('achieved', today >= store.prefs.goal * 60);
  }

  function goalEditor() {
    const d = router.dialog('Daily reading goal');
    d.className = 'stack';
    const form = el('form', undefined, 'stack');
    const input = el('input');
    input.type = 'number';
    input.min = 1;
    input.max = 240;
    input.required = true;
    input.value = store.prefs.goal;
    field(form, 'Minutes per day', input);
    const submit = btn('Save goal', null, 'primary');
    submit.type = 'submit';
    form.append(submit);
    form.onsubmit = safe(async e => {
      e.preventDefault();
      store.prefs.goal = input.valueAsNumber;
      await store.save();
      $('#dialog').close();
      render();
    });
    d.append(form);
    input.focus();
  }

  function stats(c) {
    const { total, streak, days, perBook, today } = readingHistory(store.sessions);
    c.append(
      el('h1', 'Reading insights'),
      el('p', 'Read for at least one minute a day to keep your streak.', 'subtitle')
    );
    const goal = el('div', undefined, 'card goal-card');
    const bar = el('progress');
    bar.max = store.prefs.goal * 60;
    bar.value = today;
    bar.setAttribute('aria-label', 'Daily reading goal');
    goal.append(
      el('h2', today >= bar.max ? 'Daily goal reached' : 'Today’s reading'),
      btn('Edit goal', goalEditor),
      bar,
      el('span', duration(today) + ' of ' + store.prefs.goal + ' min')
    );
    c.append(goal);
    const row = el('div', undefined, 'stats');
    for (const [val, label] of [
      [String(store.books.filter(b => !b.demo).length), 'Imported books'],
      [String(store.books.filter(b => b.completed).length), 'Completed'],
      [duration(total), 'Time read'],
      [streak + (streak === 1 ? ' day' : ' days'), 'Current streak'],
    ]) {
      const box = el('div', undefined, 'card');
      box.append(el('strong', val), el('span', label));
      row.append(box);
    }
    c.append(row);
    const tabs = el('div', undefined, 'tabs');
    for (const [key, name] of [
      ['daily', '14 days'],
      ['weekly', '8 weeks'],
      ['monthly', '6 months'],
    ]) {
      const tab = btn(
        name,
        () => {
          statsPeriod = key;
          render();
          $('.tabs .active').focus();
        },
        statsPeriod === key ? 'active' : ''
      );
      tab.setAttribute('aria-pressed', String(statsPeriod === key));
      tabs.append(tab);
    }
    c.append(tabs);
    const rows = periods(days, statsPeriod);
    const max = Math.max(1, ...rows.map(([, seconds]) => seconds));
    const chart = el('div', undefined, 'card history');
    chart.append(el('h2', duration(rows.reduce((n, [, sec]) => n + sec, 0)) + ' this period'));
    for (const [key, seconds] of rows.reverse()) {
      const label = (statsPeriod === 'weekly' ? 'Week of ' : '') + key;
      const line = el('div', undefined, 'chart-bar-row');
      const progress = el('progress');
      progress.max = max;
      progress.value = seconds;
      progress.setAttribute('aria-label', label + ' · ' + duration(seconds));
      line.append(el('span', label), progress, el('strong', duration(seconds)));
      chart.append(line);
    }
    c.append(chart);
    const active = store.books
      .filter(b => perBook.has(b.id))
      .sort((a, b) => perBook.get(b.id) - perBook.get(a.id));
    if (active.length) c.append(el('h2', 'All-time reading by book'));
    for (const b of active) {
      const card = el('div', undefined, 'card');
      card.append(
        el('h3', b.title),
        el('p', duration(perBook.get(b.id)) + ' · ' + Math.round(b.progress || 0) + '% read', 'muted'),
        btn('Open book', () => router.enterReader(b))
      );
      c.append(card);
    }
  }
  return { stats, updateGoal, goalEditor };
}
