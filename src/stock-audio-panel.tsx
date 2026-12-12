import { ChevronDown, ChevronUp, Pause, Play, Plus, Search } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { audioPreviewHub, formatAudioTime, useAudioPreviewState } from "./audio-previewer";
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
  const [musicOpen, setMusicOpen] = useState(true);
  const [fxOpen, setFxOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [fit, setFit] = useState(false);
  const effectSounds = stockSounds.filter((sound) => sound.kind === "effect");
  const musicSounds = stockSounds.filter((sound) => sound.kind === "music");
  const effectGenres = [...new Set(effectSounds.map((sound) => sound.genre))];
  const musicGenres = [...new Set(musicSounds.map((sound) => sound.genre))];
  const sounds = stockSounds.filter((sound) => sound.kind === kind);
  const moods = [...new Set(sounds.map((sound) => sound.mood))];
  const rows = sounds.filter((sound) => (!mood || sound.mood === mood) && (!genre || sound.genre === genre) &&
    `${sound.name} ${sound.mood} ${sound.genre}`.toLowerCase().includes(query.trim().toLowerCase()));
  const useFit = kind === "music" && fit && duration > 0 && duration <= maxStockDuration;

  return (
    <section className="stock-audio capcut-split-catalog" aria-label="Audio library">
      <aside className="panel-section-nav" aria-label="Audio categories">
        <button
          type="button"
          className={`panel-nav-pill is-group${kind === "music" ? " is-active" : ""}`}
          aria-pressed={kind === "music"}
          onClick={() => { setKind("music"); setMusicOpen((v) => kind === "music" ? !v : true); setGenre(""); setMood(""); }}
        >
          <span>Music</span>
          {musicOpen && kind === "music" ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
        {kind === "music" && musicOpen && (
          <div className="panel-nav-list">
            <button type="button" className={`panel-nav-item${!genre ? " is-active" : ""}`} onClick={() => setGenre("")}>
              All music
            </button>
            {musicGenres.map((item) => (
              <button key={item} type="button" className={`panel-nav-item${genre === item ? " is-active" : ""}`} onClick={() => setGenre(item)}>
                {item}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className={`panel-nav-pill is-group${kind === "effect" ? " is-active" : ""}`}
          aria-pressed={kind === "effect"}
          onClick={() => { setKind("effect"); setFxOpen((v) => kind === "effect" ? !v : true); setGenre(""); setMood(""); }}
        >
          <span>Sound effects</span>
          {fxOpen && kind === "effect" ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
        {kind === "effect" && fxOpen && (
          <div className="panel-nav-list">
            <button type="button" className={`panel-nav-item${!genre ? " is-active" : ""}`} onClick={() => setGenre("")}>
              All effects
            </button>
            {effectGenres.map((item) => (
              <button key={item} type="button" className={`panel-nav-item${genre === item ? " is-active" : ""}`} onClick={() => setGenre(item)}>
                {item}
              </button>
            ))}
          </div>
        )}
      </aside>
      <div className="panel-section-main">
        <label className="search">
          <Search size={13} />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search library audio" placeholder="Search stock audio..." />
        </label>
        <div className="audio-mood-strip" role="group" aria-label="Audio mood">
          <button type="button" className={!mood ? "is-active" : ""} onClick={() => setMood("")}>All</button>
          {moods.map((item) => (
            <button key={item} type="button" className={mood === item ? "is-active" : ""} onClick={() => setMood(mood === item ? "" : item)}>
              {item}
            </button>
          ))}
        </div>
        {kind === "music" && (
          <label className="field-check">
            <input type="checkbox" checked={fit} disabled={duration <= 0 || duration > maxStockDuration}
              onChange={(event) => setFit(event.target.checked)} /> Fit to timeline length
          </label>
        )}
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
      </div>
    </section>
  );
}
