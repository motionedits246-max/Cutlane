import { Search } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { Select } from "./select";

export type SearchEntry = {
  id: string;
  label: string;
  category: string;
  detail?: string;
  keywords?: string;
  run: () => void;
};

export function EditorSearch({ entries, index = false }: { entries: SearchEntry[]; index?: boolean }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [highlight, setHighlight] = useState(0);
  const listId = useId();
  const categories = [...new Set(entries.map(({ category }) => category))];
  const results = useMemo(() => {
    const text = query.toLocaleLowerCase().trim();
    const tokens = text.split(/\s+/).filter(Boolean);
    const matched = entries.filter((item) => {
      if (category && item.category !== category) return false;
      const haystack = `${item.label} ${item.category} ${item.detail ?? ""} ${item.keywords ?? ""}`.toLocaleLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
    if (text && !index) matched.sort((a, b) =>
      Number(b.label.toLocaleLowerCase().startsWith(text)) - Number(a.label.toLocaleLowerCase().startsWith(text)));
    return matched;
  }, [entries, query, category, index]);
  const rows = results.slice(0, 100);
  const active = Math.min(highlight, Math.max(0, rows.length - 1));

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  return <div className="editor-search">
    <div className="editor-search-controls">
      <label className="search">
        <Search size={15} />
        <input autoFocus role="combobox" aria-label={index ? "Search timeline" : "Search commands"}
          aria-controls={listId} aria-expanded={true} aria-autocomplete="list"
          aria-activedescendant={rows.length ? `${listId}-${active}` : undefined}
          placeholder={index ? "Search clips, captions, effects or markers…" : "Search commands, clips or presets…"}
          value={query} onChange={(event) => { setQuery(event.currentTarget.value); setHighlight(0); }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || !rows.length) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setHighlight((active + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
            } else if (event.key === "Enter") {
              event.preventDefault();
              rows[active].run();
            }
          }} />
      </label>
      {index && <Select aria-label="Timeline entry type" value={category} onChange={(next) => { setCategory(next); setHighlight(0); }}>
        <option value="">All entries</option>
        {categories.map((name) => <option key={name}>{name}</option>)}
      </Select>}
    </div>
    <div role="listbox" aria-label={index ? "Timeline results" : "Command results"} className="editor-search-results" id={listId}>
      {rows.map((item, i) => <button key={item.id} id={`${listId}-${i}`} role="option"
        aria-selected={i === active} tabIndex={-1} onMouseMove={() => setHighlight(i)} onClick={item.run}>
        <span title={item.label}>{item.label}</span><small>{item.category}</small>{item.detail && <kbd>{item.detail}</kbd>}
      </button>)}
      {!rows.length && <p className="minor-copy">{query ? "No matches." : "No entries in this timeline."}</p>}
    </div>
    {results.length > rows.length && <small className="minor-copy">Showing {rows.length} of {results.length}. Search to narrow results.</small>}
  </div>;
}
