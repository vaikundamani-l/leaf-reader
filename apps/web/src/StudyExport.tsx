import { Download } from 'lucide-react'
import { Popover } from './Popover'

export function StudyExport({onExport}: {onExport: (json: boolean) => void}) {
  return <Popover trigger={<><Download />Export</>} label="Export" name="journal-export">
    {close => <>{[false,true].map(json => <button key={String(json)} onClick={() => {
      close()
      onExport(json)
    }}>{json ? 'JSON (.json)' : 'Markdown (.md)'}</button>)}</>}
  </Popover>
}
