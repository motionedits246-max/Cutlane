import { Select } from "./select";
import { useState } from "react";
import { createTrack, newClip, type Asset, type Clip, type Project } from "./model";
import { vectorOverlay, type VectorPreset } from "./vector-shapes";

export const thumbnailLayouts = {
  headline: { label: "Centered headline", x: 0, y: 24, size: 9, width: 89, accent: "#f0d299" },
  left: { label: "Left title", x: -23, y: 4, size: 8, width: 49, accent: "#d4e4ff" },
  feature: { label: "Feature card", x: 20, y: -18, size: 8, width: 52, accent: "#e6d5fe" },
};

export type ThumbnailLayout = keyof typeof thumbnailLayouts;
export type ThumbnailOptions = { title: string; sticker: "" | "Arrow" | "Pointer" | "Highlight box"; layouts: ThumbnailLayout[] };

export function thumbnailProjects(project: Project, still: Asset, options: ThumbnailOptions) {
  return options.layouts.map((layout): Project => {
    const spec = thumbnailLayouts[layout];
    const tracks = [createTrack("text"), createTrack("text"), createTrack("text"), createTrack("video")];
    const frame = 1 / 30;
    const headline: Clip = {
      ...newClip(tracks[0], 0), label: "Thumbnail headline", text: options.title, x: spec.x, y: spec.y,
      color: spec.accent, fontSize: spec.size, length: frame, textOutline: true,
      textVisual: { autoFit: { width: spec.width, height: 40 } },
    };
    const backing: Clip = {
      ...newClip(tracks[2], 0), ...vectorOverlay("Rectangle"), label: "Headline box",
      x: spec.x, y: spec.y, color: "#18202d", opacity: 82,
      length: frame, textVisual: { animation: { id: "vector-shape", parameters: {
        shape: "Rectangle", width: spec.width, height: layout === "headline" ? 24 : 48, fill: "Solid", stroke: 0,
      } } },
    };
    const clips: Clip[] = [headline, backing, { ...newClip(tracks[3], 0, still), length: frame, fit: "cover" }];
    if (options.sticker) clips.push({
      ...newClip(tracks[1], 0), ...vectorOverlay(options.sticker as VectorPreset), length: frame,
      x: -spec.x * .9, y: spec.y < 0 ? 20 : -23, scale: 50, color: spec.accent,
      textVisual: { animation: { id: "vector-shape", strength: 0, parameters: {
        shape: options.sticker, width: 40, height: 18, fill: options.sticker === "Highlight box" ? "None" : "Solid",
      } } },
    });
    return { ...project, name: `${project.name} - ${spec.label}`, assets: [still], width: 1280, height: 720, fps: 30,
      tracks, clips, sequences: undefined, rangeIn: undefined, rangeOut: undefined, markers: undefined };
  });
}

export function ThumbnailMaker({ preview, timecode, available, busy, make }: {
  preview?: string; timecode: string; available: boolean; busy: boolean; make: (options: ThumbnailOptions) => void;
}) {
  const [title, setTitle] = useState("");
  const [sticker, setSticker] = useState<ThumbnailOptions["sticker"]>("");
  const [layouts, setLayouts] = useState<ThumbnailLayout[]>(["headline", "left", "feature"]);
  return <div className="editor-form">
    {preview && <img className="grade-still" src={preview} alt="Source preview" />}
    <p className="minor-copy">{available ? `Source frame at ${timecode}` : "Place the playhead over a video or image."}</p>
    <label className="field"><span>Headline</span>
      <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={90} />
    </label>
    <label className="field"><span>Sticker</span>
      <Select aria-label="Thumbnail sticker" value={sticker} onChange={(value) => setSticker(value as ThumbnailOptions["sticker"])}>
        <option value="">None</option><option>Arrow</option><option>Pointer</option><option>Highlight box</option>
      </Select>
    </label>
    <fieldset className="export-variants">
      <legend>PNG layouts</legend>
      {(Object.entries(thumbnailLayouts) as [ThumbnailLayout, typeof thumbnailLayouts[ThumbnailLayout]][]).map(([id, layout]) =>
        <label key={id}><input type="checkbox" checked={layouts.includes(id)} onChange={(event) =>
          setLayouts((items) => event.target.checked ? [...items, id] : items.filter((item) => item !== id))} /> {layout.label}</label>)}
    </fieldset>
    <button type="button" className="primary wide" disabled={!available || busy || !title.trim() || !layouts.length}
      onClick={() => make({ title: title.trim(), sticker, layouts })}>Queue thumbnail PNGs</button>
  </div>;
}
