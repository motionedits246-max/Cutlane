import { ChevronDown, ChevronUp, FolderOpen } from "lucide-react";
import { useState, type MouseEvent, type PointerEvent } from "react";
import { mediaUrl } from "./desktop";
import type { Payload } from "./drag";
import type { Asset } from "./model";
import { vectorPresets } from "./vector-shapes";

const emoji = [
  ["Party", "🎉"], ["Sparkles", "✨"], ["Fire", "🔥"], ["Heart", "❤️"], ["Star", "⭐"], ["Thumbs up", "👍"],
  ["Laugh", "😂"], ["Surprised", "😮"], ["Eyes", "👀"], ["Light bulb", "💡"], ["Pin", "📍"], ["Music", "🎵"],
  ["Check", "✅"], ["Rocket", "🚀"], ["Camera", "📷"], ["Clap", "👏"],
];

export const stockGifs = [{ id: "sparkle", label: "Sparkle burst" }, { id: "ring", label: "Pulse rings" },
  { id: "pointer", label: "Bouncing pointer" }];
export type Sticker = Extract<Payload, { kind: "sticker" }>;
export const gifPath = (id: string) => `/demo/stickers/${id}.gif`;

export function OverlayLibrary({ assets, query, choose, drag, importMedia }: {
  assets: Asset[]; query: string; choose: (item: Sticker, pointer: boolean) => void; drag: (event: PointerEvent<HTMLButtonElement>, item: Sticker) => void;
  importMedia: () => void;
}) {
  const [section, setSection] = useState<"all" | "yours" | "emoji" | "shapes" | "gif">("all");
  const [groupOpen, setGroupOpen] = useState(true);
  const matches = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase());
  const animated = assets.filter((asset) => (asset.videoCodec === "gif" || /\.gif$/i.test(asset.name)) && matches(asset.name));
  const interact = (source: Sticker["source"], id: string, label: string) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => drag(event, { kind: "sticker", source, id, label }),
    onClick: (event: MouseEvent<HTMLButtonElement>) => choose({ kind: "sticker", source, id, label }, event.detail > 0),
  });
  const showShapes = section === "all" || section === "shapes";
  const showEmoji = section === "all" || section === "emoji";
  const showGif = section === "all" || section === "gif" || section === "yours";

  return (
    <div className="capcut-split-catalog">
      <aside className="panel-section-nav" aria-label="Sticker sections">
        <button
          type="button"
          className={`panel-nav-pill${section === "yours" ? " is-active" : ""}`}
          onClick={() => setSection(section === "yours" ? "all" : "yours")}
        >
          Yours
        </button>
        <button
          type="button"
          className={`panel-nav-pill is-group${groupOpen ? " is-open" : ""}`}
          aria-expanded={groupOpen}
          onClick={() => setGroupOpen((open) => !open)}
        >
          <span>Stickers</span>
          {groupOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
        {groupOpen && (
          <div className="panel-nav-list">
            {([
              ["all", "All stickers"],
              ["emoji", "Emoji"],
              ["shapes", "Shapes"],
              ["gif", "Animated"],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`panel-nav-item${section === key ? " is-active" : ""}`}
                onClick={() => setSection(key)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="panel-nav-action" onClick={importMedia}>
          <FolderOpen size={12} /> Import GIFs
        </button>
      </aside>
      <div className="panel-section-main">
        <div className="editor-form sticker-library">
          {showShapes && (
            <section className="sticker-group">
              <div className="section-label sticker-group-label">Shapes</div>
              <div className="property-tools">
                {Object.keys(vectorPresets).filter(matches).map((name) =>
                  <button type="button" {...interact("shape", name, name)} key={name}>{name}</button>)}
              </div>
            </section>
          )}
          {showEmoji && (
            <section className="sticker-group">
              <div className="section-label sticker-group-label">Emoji</div>
              <div className="sticker-emoji-grid">
                {emoji.filter(([label, glyph]) => matches(`${label} ${glyph}`)).map(([label, glyph]) =>
                  <button type="button" {...interact("emoji", glyph, label)} key={label} title={label} aria-label={`Add ${label} emoji`}>{glyph}</button>)}
              </div>
            </section>
          )}
          {showGif && (
            <section className="sticker-group">
              <div className="section-label sticker-group-label">{section === "yours" ? "Imported GIFs" : "Animated GIFs"}</div>
              <div className="lut-preview-grid">
                {section !== "yours" && stockGifs.filter(({ label }) => matches(label)).map(({ id, label }) =>
                  <button type="button" key={id} {...interact("gif", id, label)}>
                    <img width="84" height="48" src={gifPath(id)} alt="" draggable={false} /><span>{label}</span>
                  </button>)}
                {animated.map((asset) => <button type="button" key={asset.id} {...interact("media", asset.id, asset.name)}>
                  <img width="84" height="48" src={mediaUrl(asset.path)} alt="" draggable={false} />
                  <span>{asset.name}</span>
                </button>)}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
