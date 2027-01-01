import { useRef } from 'react'
import { ChevronDown, FolderOpen, Globe, Plus } from 'lucide-react'
import type { Runtime } from './runtime'
import { Popover } from './Popover'

export function Import({ runtime }: { runtime: Runtime }) {
  const input = useRef<HTMLInputElement>(null)
  return <>
    <Popover label="Import books" name="import-menu"
      trigger={<><Plus size={19} />Import<ChevronDown size={15} /></>}>
      {close => <>
        <button onClick={() => { close(); input.current?.click() }}><FolderOpen />Choose files</button>
        <button onClick={() => { close(); runtime.web.show() }}><Globe />Web Reader</button>
      </>}
    </Popover>
    <input hidden multiple type="file" id="files" ref={input}
      accept=".epub,.pdf,.txt,.md,.markdown,.cbz,.mp3,.m4b,.html,.htm,.png,.jpg,.jpeg,.webp,.gif"
      onChange={event => {
        const files = Array.from(event.target.files ?? [])
        event.target.value = ''
        if (files.length) void runtime.imports.importFiles(files)
      }} />
  </>
}
