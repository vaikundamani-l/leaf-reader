// Boundary to the native reading controllers. Only ordinary shelf data crosses
// this boundary. Private records stay inside their unlocked reader session.
export interface Book {
  id: string
  title: string
  author: string
  format?: string
  category?: string
  collection?: string
  language?: string
  sourceUrl?: string
  cover?: string
  demo?: boolean
  opened?: number
  added: number
  favorite?: boolean
  completed?: boolean
  later?: boolean
  chapter?: string
  progress?: number
}

export interface Word {
  id: string
  bookId?: string
  book?: string
  word: string
  definition: string
  note?: string
  created?: number
  review?: { due: string; days: number }
}

export type View = 'library' | 'reading' | 'favorites' | 'completed' | 'collections'
  | 'annotations' | 'vocabulary' | 'statistics' | 'settings'
export type Sort = 'recent' | 'opened' | 'title' | 'author' | 'progress'
export interface Runtime {
  app: { view: View }
  store: {
    books: Book[]
    annotations: Array<{ id: string; bookId: string; cfi: string; text: string; note?: string; type?: string; color?: string; created?: number }>
    vocabulary: Word[]
    omitted: string[]
    sessions: Array<{ day: string; seconds: number; bookId: string }>
    prefs: { list: boolean; sort: Sort; goal: number }
    downloads: Set<string>
    save(): Promise<void>
  }
  router: {
    showShelf(view: View, collection?: string): void
    rememberCollection(name: string): void
    dialog(title: string): HTMLElement
    enterReader(book: Book, target?: string): Promise<void>
  }
  imports: { importFiles(files: File[]): Promise<void> }
  web: { show(): void }
  library: {
    revision: number
    selection: { collection: string; filter: string }
    resetFilters(): void
  }
  privateLibrary: { prompt(): void }
  insights: { stats(node: HTMLElement): void }
  settingsPage(node: HTMLElement, editGoal?: () => void): void
  bookMenu(book: Book, assign: (entry: Book) => void): void
  render(): void
}

interface Engine {
  start(options: { draw: (runtime: Runtime) => void; offline: boolean }): Promise<void>
}

export async function boot(draw: (runtime: Runtime) => void) {
  const url = new URL('src/app/runtime.js', document.baseURI)
  const engine: Engine = await import(/* @vite-ignore */ url.href)
  return engine.start({ draw, offline: import.meta.env.PROD })
}

// Keep the existing record identity so that progress and backups see updates.
export async function change<T extends object, K extends keyof T>(
  runtime: Runtime, record: T, key: K, value: T[K],
) {
  const previous = record[key]
  record[key] = value
  runtime.render()
  try {
    await runtime.store.save()
  } catch (error) {
    if (record[key] === value) record[key] = previous
    runtime.render()
    throw error
  }
}
