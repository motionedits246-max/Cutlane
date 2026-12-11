import { Pause, Play, Plus, Search } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { audioPreviewHub, formatAudioTime, useAudioPreviewState } from "./audio-previewer";
import { Select } from "./select";
import { maxStockDuration, stockSounds, stockWav, type Sound } from "./stock-sounds";

function StockSoundRow({
  sound,
  disabled,
  useFit,
  ignoreClick,
  add,
  drag,
}: {
  sound: Sound;
  disabled: boolean;
  useFit: boolean;
  ignoreClick: () => boolean;
  add: () => void;
  drag: (event: PointerEvent<HTMLButtonElement>) => void;
}) {
  const previewId = `stock:${sound.id}`;
  const state = useAudioPreviewState(previewId);
  const urlRef = useRef<string | undefined>(undefined);
  useEffect(() => () => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = undefined;
    }
  }, []);
  const togglePlay = () => {
    if (ignoreClick()) return;
    if (!urlRef.current) {
      urlRef.current = URL.createObjectURL(
        new Blob([stockWav(sound, Math.min(8, sound.duration))], { type: "audio/wav" }),
      );
    }
    audioPreviewHub.toggle(previewId, urlRef.current, 0);
  };
  return (
    <li className={state.playing ? "is-playing" : ""}>
      <button
        type="button"
        className="stock-sound-play"
        aria-label={state.playing ? `Pause ${sound.name}` : `Preview ${sound.name}`}
        onClick={togglePlay}
      >
        {state.playing ? <Pause size={12} /> : <Play size={12} />}
      </button>
      <button
        type="button"
        className="stock-sound-title"
        onPointerDown={(event) => {
          if (!disabled && !useFit) drag(event);
        }}
        onClick={togglePlay}
      >
        <span>{sound.name}</span>
      </button>
      <small>{state.playing ? formatAudioTime(state.currentTime) : `${sound.genre}`}</small>
      <button
        type="button"
        disabled={disabled}
        onClick={add}
        aria-label={`Add ${sound.name}`}
        title={`Add ${sound.name}`}
      >
        <Plus size={14} />
      </button>
    </li>
  );
}

export function StockAudioPanel({ disabled, duration, add, drag, ignoreClick }: {
  disabled: boolean;
  duration: number;
  ignoreClick: () => boolean;
  add: (sound: Sound, seconds?: number) => void;
  drag: (event: PointerEvent<HTMLButtonElement>, sound: Sound) => void;
}) {
  const [kind, setKind] = useState<Sound["kind"]>("effect");
  const [genre, setGenre] = useState("");
  const [mood, setMood] = useState("");
  const [query, setQuery] = useState("");
  const [fit, setFit] = useState(false);
  const sounds = stockSounds.filter((sound) => sound.kind === kind);
  const genres = [...new Set(sounds.map((sound) => sound.genre))];
  const moods = [...new Set(sounds.map((sound) => sound.mood))];
  const rows = sounds.filter((sound) => (!mood || sound.mood === mood) && (!genre || sound.genre === genre) &&
    `${sound.name} ${sound.mood} ${sound.genre}`.toLowerCase().includes(query.trim().toLowerCase()));
  const useFit = kind === "music" && fit && duration > 0 && duration <= maxStockDuration;
  return <section className="stock-audio" aria-label="Audio library">
    <div className="capture-tabs">
      <button aria-pressed={kind === "effect"} onClick={() => { setKind("effect"); setGenre(""); setMood(""); }}>Sound effects</button>
      <button aria-pressed={kind === "music"} onClick={() => { setKind("music"); setGenre(""); setMood(""); }}>Music</button>
    </div>
    <label className="search">
      <Search size={13} />
      <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search library audio" placeholder="Search stock audio..." />
    </label>
    <div className="stock-filters">
      <Select aria-label="Library audio mood" value={mood} onChange={setMood}>
        <option value="">All moods</option>{moods.map((mood) => <option key={mood}>{mood}</option>)}
      </Select>
      <Select aria-label="Library audio genre" value={genre} onChange={setGenre}>
        <option value="">All categories</option>{genres.map((genre) => <option key={genre}>{genre}</option>)}
      </Select>
    </div>
    {kind === "music" && <label className="field-check">
      <input type="checkbox" checked={fit} disabled={duration <= 0 || duration > maxStockDuration}
        onChange={(event) => setFit(event.target.checked)} /> Fit to timeline length
    </label>}
    <ul className="stock-sound-list">
      {rows.map((sound) => (
        <StockSoundRow
          key={sound.id}
          sound={sound}
          disabled={disabled}
          useFit={useFit}
          ignoreClick={ignoreClick}
          add={() => add(sound, useFit ? duration : undefined)}
          drag={(event) => drag(event, sound)}
        />
      ))}
    </ul>
    {!rows.length && <p className="minor-copy">No matching audio.</p>}
  </section>;
}
