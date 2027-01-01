# Leaf Reader 3.0 alpha

The [React and TypeScript application](apps/web/README.md) is on the `v3-react` branch. See [milestones and next steps](docs/V3_PROGRESS.md) to resume development. The published reader and root commands still use version 2.1.

## Leaf Reader 2.1

Leaf Reader is an installable reader for books, documents, comics, audiobooks and web stories. It runs in your browser without an account or application server. Reading data stays in the browser. Web imports, dictionary lookups and translations contact external services when you choose those tools.

[Open the published reader](https://vaikundamani-l.github.io/leaf-reader/) · [Architecture guide](docs/ARCHITECTURE.md) · [Test results and upgrade notes](docs/VALIDATION.md)

## Import books

Select **Import books → Choose files** for one or more files, or drag them onto the library. Select **Import books → Web Reader** to paste a public article link.

| Format | Reading controls |
| --- | --- |
| EPUB | Choose Classic or RealBook 3D and adjust the page layout and typography. |
| PDF | Swipe at **Fit**, use Previous or Next, jump by page number, zoom up to 4× and save bookmarks. **Search** finds text in searchable PDFs. Scanned images require an existing text layer. |
| TXT | Read automatically paginated text with adjustable typography. Use UTF-8 or UTF-16 with a byte order mark. |
| Markdown | Open .md or .markdown files with headings, images, tables and code blocks. |
| CBZ | Read JPEG, PNG, WebP or GIF pages in numeric filename order. Zoom and pan, save pages or turn on **Manga** to swipe right for the next page. |
| MP3 and M4B | Resume playback, skip 15 seconds, select 0.5× to 3× speed or set a sleep timer. Use unprotected files with a codec your browser supports. |
| Web stories | Save a readable article and follow supported story links inside Leaf Reader. |
| HTML | Open saved .html and .htm pages offline. The importer keeps readable content and removes scripts and interactive forms. |

TXT, Markdown, HTML and web stories become local EPUBs for Classic and 3D reading. Backups contain the converted books. Keep the original documents separately. PDFs, comics and audiobooks use their own controls and retain the original files.

Select local images together with the Markdown or HTML file. Use unique image filenames. Embedded images work offline too. Local imports leave remote images as links. Up to 20 supported images and 8 MB of image data can be saved per document.

The per-file limits are 10 MB for text documents, 100 MB for EPUBs, PDFs and comics, and 250 MB for audio. Device storage and memory may limit large imports.

## Web Reader

1. Choose **Import books → Web Reader**, paste a public article URL and select **Save and read**. Each page becomes a local EPUB with its original address and supported illustrations.
2. If direct loading fails, you can opt into Jina Reader for that site. It receives the full public URL to fetch the page. This choice lasts until the tab reloads or closes. Avoid signed, confidential or login-only links. Use **Use saved HTML instead** with the original address for a local copy. Leave illustrations off for a fully local HTML import.
3. Open **Chapters → Explore** or follow a link in the article. Same-site stories open in the reader and are saved individually. Back returns to the previous position. Other sites present a choice. Files and original-page links can open in the browser after confirmation.
4. Saved pages work offline in Classic and 3D. Loading new pages requires a connection. Script-dependent, restricted or very large pages may fail. The importer keeps supported text and links, ignores active content, and limits images to 20 and 8 MB total. Use it only for pages you may save.

## Private Library

- Open **Book options → Move to Private Library** and set or enter your password. Catalogue books may need a connection for the first move. The book, progress, sessions, notes, bookmarks and associated vocabulary leave the ordinary shelf together. Regular search, reading insights and ZIP exports exclude them.
- Open **My library → Private Library** to unlock, read or move books back. Leaving the private reader or hiding the tab locks it. Linked stories already stored privately can open there. New web imports start in My library.
- Keep your password and original files. There is no password reset or server copy. Clearing site data or losing browser storage deletes private books. To include one in an ordinary backup, move it back first. Existing exports, original files, public catalogue sources and outside browser history are unchanged.
- The browser encrypts the private index and separate book archives with Web Crypto AES-GCM. Password derivation uses PBKDF2-SHA-256 with a random salt and 600,000 iterations. The browser retains book IDs separately to suppress catalogue reappearance and conflicting restores. Anyone with access to an unlocked session or a compromised device may still see private content.

## RealBook 3D

Open a book and tap **3D** in the toolbar or **Open RealBook 3D** under **Aa**. Leaf Reader remembers this choice for that book. Classic stays the default for other books.

- RealBook opens two facing EPUB pages with visible stacks of paper along the sides. The last spread of a section can have a blank page. Swipe to turn. Tapping either edge keeps your place. Tap the center or press Escape to show the toolbar. Choose **Classic** to restore your usual reading width, page layout and scrolling preference.
- RealBook requests fullscreen on phones and follows your device orientation. Portrait and landscape both keep two facing pages.
- In 3D, open **Aa** to choose a spruce, claret or indigo cover and adjust the light. These choices are saved for each book.
- **Paper curl** follows your finger in both Classic and 3D. Drag back to flatten the sheet or release after a swipe to turn. The back shows print from the adjacent EPUB page with faint ink showing through. At an unloaded chapter boundary only the ink from the current page shows through.
- Text selection, links, bookmarks, highlights and read-aloud use the same EPUB and reading location in both modes. A change in screen dimensions can change how text breaks across pages.

## What's new in 2.1

- **Quiet mode** hides the top bar while keeping page turns and an exit available. Select Quiet mode in the reader toolbar, under More on phones, or press Q. Use Escape or Exit quiet to return. Quiet mode ends when the reader closes.
- **Page transitions and swipes** are under Aa. Choose Paper curl (default), Page slide, Fade or Instant under **Swipe effect**. Short drags settle back. Buttons and keys navigate without animating the page. Use both swipe directions, horizontal only, or buttons and keys only. Continuous scroll preserves vertical scrolling. Reduced motion disables transitions.
- **Reading timeline** opens when you select the footer position or press G. Drag to preview a destination and choose Go to commit. The slider works with sections while indexing, then pages or percentages.
- **Mist and Tamil typography** add a muted green theme and Tamil serif and sans-serif stacks. Under Aa → Custom font, enter the name of a font installed on your device. The browser uses a fallback when needed. No fonts are downloaded.
- **Startup and reopening** defer EPUB, ZIP and backup code until needed. One recent archive can be reused in memory. To keep a title available offline, use Save offline.

[2.1 benchmarks and checks](docs/RELEASE-2.1.md)

## What's new in 2.0

- **Bookshelf** opens with 24 books. Search and filters cover the entire library. Use **Show more books** to browse another batch. The featured book controls move through unfinished books, Read later and the remaining shelf in that order.
- **Collections** lets you choose several books, search while keeping your selection, rename a collection or remove the grouping. Each book can belong to one collection. On a phone, open **More → Collections**. To move just one book, use **Book options → Set collection**.
- **In-book search** shows matching passages as they arrive. Press `s` in the reader, enter a phrase and press Enter. Choose **Whole words**, **Match case** or **Current section** to narrow the results. Stop keeps results already found. Select a highlighted result to jump there. The result limit is 300.
- **Appearance and progress** adds a theme switch beside the reading goal. Before the EPUB index is ready, the footer shows your current section. Once ready, the page count represents stable EPUB text locations, which can differ from printed pages and screen turns.
- **Offline use** requires an initial online visit for setup. Import a local EPUB or choose **Save offline** on each catalogue book you need. Opening a catalogue book alone no longer saves a permanent offline copy. The app includes a small starter title. The database and version 1 backup format remain compatible.

## Everyday controls

- **Library** — Search across titles, authors, categories and collections. Press `/` to focus search. Open Filters for language, status, category, collection and sort order. List/grid layout and sorting persist on this device.
- **Read later and Offline** — Open a catalogue book’s ••• menu to add it to Read later or save a local EPUB. The Offline tab lists imports and explicitly saved books. Removing the offline copy keeps the shelf entry, notes and position. Browser storage can be cleared or evicted. After restoring a backup, download catalogue copies again.
- **Reader** — Follow the progress bar, use Compact, Balanced or Large print presets, and expand advanced typography when needed. On phones, the ••• menu contains search, listen, fullscreen where supported and the sleep timer. The timer stops speech without closing the book. Closing the reader cancels the timer. Browser background throttling may delay it.
- **Notebook and Vocabulary** — Filter by book and annotation type, search saved text, export results as Markdown or JSON, and review words with flashcards. Practice results last for the current round.
- **Reading insights** — Set a daily goal from 1 to 240 minutes (default 20). The streak combines all books read for at least one minute per local day. Charts include days without reading, Sunday-based weeks and calendar months. Hidden, loading and idle time are excluded from active reading.

## Features

### 📖 Reading Experience
- **Multi-file EPUB Import**: Drag and drop or file picker import with SHA-256 duplicate detection, zip-slip/zip-bomb protection, and cover extraction.
- **Fast Large Book Engine**: Saved location indexes can be reused on open. First-open time depends on the EPUB and device.
- **Fluid Navigation**: Next/Previous buttons, keyboard shortcuts (`ArrowLeft`/`ArrowRight`, `PageUp`/`PageDown`, `Space`, `g` jump), and mobile swipe gestures.
- **Table of Contents & Bookmarks**: Dynamic TOC with active chapter highlighting, page number ranges, and instant jump.
- **Custom Appearance**: Paper, Light, Sepia, Dark, OLED, and Custom themes with font family, font size, weight, line height, letter spacing, paragraph margins, and alignment controls. Single-page and two-page spread layouts.

### 📝 Highlights, Notes & Vocabulary
- **Passage Highlights**: 6 soothing pastel highlight colors with persistence across chapter reloads.
- **Reflective Notes**: In-app accessible modal for taking and editing notes attached to passages.
- **Vocabulary Builder**: Saved dictionary definitions and translations accessible directly from the sidebar.

### 🗣️ Text-to-Speech (TTS)
- **Voice Selection**: Automatically detects book language and suggests matching voices (including Tamil `ta-IN` and English voices).
- **Speed Controls**: Adjustable speech rate (0.75x, 1.0x, 1.25x, 1.5x, 2.0x).
- **Sentence Chunking**: Sentence-by-sentence reading with sentence preview, previous/next sentence buttons, play/pause, and stop controls. Prevents browser speech freeze bugs.
- **Read Aloud**: Accessible from reader top bar (`🔊`) or selected text popup.

### 🌐 Dictionary & Translation
- **Dictionary Lookup**: Automatic punctuation stripping and clean word definition lookups via dictionaryapi.dev with phonetics and audio pronunciations.
- **In-App Translation**: Instant translation between English, Tamil, and 10 other languages via MyMemory API, with direct fallback to Google Translate.

### 📊 Reading Insights & Analytics
- **Summary Metrics**: Total hours read, books completed, imported book count, and current daily reading streak.
- **Multi-Period Reports**: Daily report (last 14 days), Weekly summary (last 8 weeks), and Monthly overview (last 6 months).
- **Book Breakdown**: Reading time and percentage read per book.

### 🔒 Security & Privacy First
- **Content Security Policy (CSP)**: Restricts script, image and network sources.
- **EPUB Content Sandbox**: The reader disables scripted content and removes scripts, event handlers and embedded frames before rendering chapters.
- **ZIP Slip & Bomb Protection**: Imports and restores check declared archive sizes and entry counts. Restore also checks file paths and record fields.
- **Local-First**: All books, notes, and metrics remain in device IndexedDB.

### 💾 Backup & Restore
- Export and restore regular library books, audio, reading positions, bookmarks, highlights, notes, vocabulary and preferences in a single `.zip` file. The archive limit is 350 MB uncompressed, including metadata. Private books are excluded.

### 📱 Responsive layout and accessibility
- Responsive layout adapting seamlessly from mobile (320px–480px) with bottom thumb navigation to tablets and wide desktop screens.
- Reader tests check contrast on selected text and panels in all default themes.
- Keyboard shortcuts, focus indicators, form labels and navigation landmarks.

### 📲 Installable App
- Install Leaf Reader from **Settings → Install app**, or use the browser's **Install app / Add to Home screen** command.
- Runs in a standalone app window on supported Android, Chrome, Edge, Windows, Linux, and macOS devices.
- On iPhone and iPad, open Leaf Reader in Safari and choose **Share → Add to Home Screen**.
- The app shell works offline once the service worker finishes installing. Imported books and audio remain in local browser storage.

## Project structure

[The architecture guide](docs/ARCHITECTURE.md) maps each feature to its source files and explains storage, offline updates and the release workflow.

| Location | Purpose |
| --- | --- |
| [src/main.js](src/main.js) and [src/app](src/app/) | Application startup, history, dialogs and page rendering |
| [src/library](src/library/), [src/reader](src/reader/) and [src/study](src/study/) | Bookshelf, readers, audio player, annotations and notebook |
| [src/insights](src/insights/) and [src/settings](src/settings/) | Reading activity, goals and preferences |
| [src/storage](src/storage/) and [src/shared](src/shared/) | Local data, backups and common UI helpers |
| [assets](assets/), [icons](icons/), [library](library/) and [vendor](vendor/) | Styles, artwork, app icons, EPUBs and browser libraries |
| [scripts](scripts/), [tests](tests/) and [docs](docs/) | Local server, release tooling, tests and documentation |

## Running locally

Use Node.js 22.13 or later and npm. On a fresh checkout, `npm start`, `npm test` and `npm run stage` install the pinned dependencies and prepare the local PDF.js and Marked files. The first installation needs access to the npm registry. After dependency changes run `npm ci --ignore-scripts --omit=optional`.

```sh
npm start
```

Open [Leaf Reader on localhost](http://127.0.0.1:8080/). HTTPS or localhost is required for service workers and clipboard features.

## Testing and deployment

Set `CHROME_BIN` to the Chrome or Chromium executable if it is outside your path. After changing app files run `npm run sync:offline` and include the updated `sw.js` in your commit.

```sh
npm run test:core      # Unit, integration, catalogue and offline checks
npm run test:browser   # Seven browser suites
npm test               # Both groups
npm run benchmark      # Initial shelf scripts and three opens of the large Tamil EPUB
npm run stage          # Prepare the public site in _site/
```

See [validation notes](docs/VALIDATION.md) for individual test commands. Set the Pages source to **GitHub Actions**. The pull request workflow checks staging and runs the full suite. The [Pages workflow](.github/workflows/pages.yml) tests and deploys pushes to `main`.
