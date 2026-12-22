import { useRef, useEffect } from 'react';
const VARS = ['first_name', 'last_name', 'company_name', 'industry', 'location', 'sender_name'];
export default function RichEditor({ value, onChange, minHeight = 220 }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current && ref.current.innerHTML !== (value || '')) ref.current.innerHTML = value || ''; }, [value]);
  const exec = (cmd, arg) => { ref.current.focus(); document.execCommand(cmd, false, arg); onChange(ref.current.innerHTML); };
  const insert = (v) => { ref.current.focus(); document.execCommand('insertText', false, `{{${v}}}`); onChange(ref.current.innerHTML); };
  const btn = 'btn-ghost !px-2.5 !py-1 text-xs';
  return (
    <div className="rounded-lg border border-ink-300 dark:border-ink-700">
      <div className="flex flex-wrap items-center gap-1 border-b border-ink-200 p-1.5 dark:border-ink-800">
        <button type="button" className={btn} onClick={() => exec('bold')}><b>B</b></button>
        <button type="button" className={btn} onClick={() => exec('italic')}><i>I</i></button>
        <button type="button" className={btn} onClick={() => exec('insertUnorderedList')}>• List</button>
        <button type="button" className={btn} onClick={() => { const u = prompt('Link URL (https://…)'); if (u && /^https?:\/\//i.test(u)) exec('createLink', u); }}>Link</button>
        <select className="input !w-auto !py-1 text-xs" value="" onChange={(e) => e.target.value && insert(e.target.value)} aria-label="Insert variable">
          <option value="">Insert variable…</option>{VARS.map((v) => <option key={v} value={v}>{`{{${v}}}`}</option>)}
        </select>
      </div>
      <div ref={ref} contentEditable suppressContentEditableWarning className="prose-sm max-w-none p-3 text-sm leading-relaxed focus:outline-none" style={{ minHeight }} onInput={() => onChange(ref.current.innerHTML)} />
    </div>
  );
}
