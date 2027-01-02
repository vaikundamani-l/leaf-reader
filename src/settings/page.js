import { loadZip } from '../shared/formats.js';
import { btn, download, el } from '../shared/dom.js';
import { safe, toast } from '../shared/feedback.js';
import { commit, storageSummary } from '../storage/database.js';

async function backupTools() {
  return Promise.all([loadZip(), import('../storage/backup.js')]);
}

export function createSettings({ app, insights, library, render, store, styles }) {
  let deferredInstallPrompt = null;
  let installedHere = false;

  const isInstalledApp = () =>
    installedHere || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (app.view === 'settings') render();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installedHere = true;
    toast('Leaf Reader installed.');
    if (app.view === 'settings') render();
  });

  async function install() {
    if (deferredInstallPrompt) {
      const prompt = deferredInstallPrompt;
      deferredInstallPrompt = null;
      await prompt.prompt();
      await prompt.userChoice;
      render();
      return;
    }
    return /iphone|ipad|ipod/i.test(navigator.userAgent)
      ? 'In Safari, tap Share, then Add to Home Screen.'
      : 'Open your browser menu and choose Install app or Add to Home screen.';
  }

  async function exportLibrary() {
    const epoch = store.epoch;
    const [Zip, { exportBackup }] = await backupTools();
    const blob = await exportBackup(store, new Zip());
    // A private transfer in another tab can finish while the ZIP is being built.
    await commit([['shelf:epoch', epoch]], []);
    download(blob, 'leaf-backup.zip', 'application/zip');
  }

  async function reviewBackup(file) {
    const [Zip, { readBackup, prepareRestore }] = await backupTools();
    let archive;
    try {
      archive = await Zip.loadAsync(file);
    } catch {
      throw Error('Could not open this file. Choose a Leaf Reader ZIP backup.');
    }
    const data = await readBackup(archive);
    const plan = prepareRestore(store, data, archive);
    return {
      summary: plan.summary,
      async restore(includePreferences, signal) {
        await plan.restore(includePreferences, signal);
        styles.resetAppearance();
        render();
      },
    };
  }

  const settings = {
    appearance: styles?.appearance,
    isInstalledApp, install, exportLibrary, reviewBackup,
    estimate: () => storageSummary(navigator.storage),
    persist: async () => Boolean(await navigator.storage?.persist?.()),
  };

  function settingsPage(c, editGoal = insights.goalEditor) {
    c.append(
      el('h1', 'A reader that feels like you.'),
      el('p', 'Simple defaults. Room to make it your own.', 'subtitle')
    );

    const box = el('div', undefined, 'card');
    box.append(
      el('h2', 'Reading preferences'),
      el('p', 'Choose your typeface, page color, and reading rhythm.'),
      btn('Customize appearance', styles.appearance, 'primary')
    );
    c.append(box);

    const localBooks = el('div', undefined, 'card');
    localBooks.append(
      el('h2', 'Offline library'),
      el(
        'p',
        store.books.filter(b => !b.demo).length +
          ' imports · ' +
          store.downloads.size +
          ' saved catalogue books'
      ),
      el(
        'p',
        'Choose Save offline from a book’s ••• menu. Offline copies stay in this browser and can be downloaded again after restoring a backup.'
      ),

      btn('View offline books', library.showOffline),
      btn('Daily goal · ' + store.prefs.goal + ' min', editGoal, 'settings-goal')
    );

    c.append(localBooks);

    const installCard = el('div', undefined, 'card');
    const installed = isInstalledApp();
    installCard.append(
      el('h2', installed ? 'Leaf Reader is installed' : 'Install Leaf Reader'),
      el(
        'p',
        installed
          ? 'You are using Leaf Reader as an app. Your library remains stored on this device.'
          : 'Add Leaf Reader to your home screen or desktop for a full-screen app experience and quicker access.'
      )
    );
    if (!installed) {
      installCard.append(
        btn(
          'Install app',
          safe(async () => {
            const hint = await install();
            if (hint) toast(hint);
          }),
          'primary'
        )
      );
    }
    c.append(installCard);

    const backup = el('div', undefined, 'card');
    backup.append(
      el('h2', 'Your library, safely backed up'),
      el(
        'p',
        'Export your regular books, reading positions, notes, vocabulary and settings. Private Library is excluded. Keep a copy before clearing browser data.'
      ),
      btn(
        'Export full backup',
        safe(async () => {
          toast('Preparing backup…');

          await exportLibrary();
          toast('Backup ready');
        }),
        'primary'
      )
    );

    const file = el('input');
    file.type = 'file';
    file.accept = '.zip';
    file.hidden = true;
    file.onchange = safe(async () => {
      const rawFile = file.files[0];
      if (!rawFile) return;
      file.value = '';
      const plan = await reviewBackup(rawFile);
      if (!confirm('Merge this backup into your library? Existing records will be kept.')) return;
      await plan.restore(true);
      toast('Backup restored');
    });

    backup.append(
      btn('Restore backup', () => file.click()),
      file
    );
    c.append(backup);

    const local = el('div', undefined, 'card');
    local.append(
      el('h2', 'Private by design'),
      el(
        'p',
        'Books and annotations stay in this browser. Translation and dictionary requests require an explicit click. For offline reading, import a local file or choose Save offline before disconnecting.'
      ),
      btn(
        'Request persistent storage',
        safe(async () =>
          toast(
            (await settings.persist())
              ? 'Persistent storage enabled.'
              : 'Your browser manages storage automatically. Keep regular backups.'
          )
        )
      )
    );
    c.append(local);

    const storageCard = el('div', undefined, 'card');
    const status = el('p', 'Checking browser storage…');
    status.setAttribute('role', 'status');
    const refreshStorage = async () => {
      const summary = await settings.estimate();
      const mb = bytes => (bytes / (1024 * 1024)).toFixed(1) + ' MiB';
      status.textContent = summary
        ? mb(summary.usage) + ' used · ' + mb(summary.available) + ' estimated available'
        : 'Storage estimates are unavailable in this browser.';
    };
    storageCard.append(
      el('h2', 'Browser storage'),
      el(
        'p',
        'Approximate usage for this website, including offline caches. Available space is an estimate, not a guarantee.'
      ),
      status,
      btn('Refresh storage estimate', refreshStorage)
    );
    c.append(storageCard);
    refreshStorage();
  }
  return { settingsPage, settings };
}
