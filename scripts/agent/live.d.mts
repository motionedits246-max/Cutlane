import type { Asset, Clip, EditRange, Project } from "../../src/model";
import type { BackgroundChoice } from "../../src/background-replacement";
import type { DeliveryExtras, ExportFormat } from "../../src/export-variants";
import type { SearchEntry } from "../../src/editor-search";

export interface LiveExport {
  outPath: string;
  format: ExportFormat;
  quality?: string;
  range?: EditRange;
  bitrate?: number;
  extras?: Partial<DeliveryExtras>;
  width?: number;
  height?: number;
  fps?: number;
}

export interface LiveEditor {
  project: Project;
  status: { home: boolean; mode: string; selection: string[]; busy: string; playhead: number; [field: string]: unknown };
  tools: { name: string }[];
  actions(): SearchEntry[];
  open(path: string): void;
  commit(project: Project): void;
  select(ids?: string[], at?: number): void;
  frame(at: number): Promise<unknown>;
  importMedia(paths: string[]): Promise<string[]>;
  call(name: string, args: Record<string, unknown>): Promise<unknown>;
  cutout(clip: Clip, asset: Asset): string;
  replaceBackground(clip: Clip, asset: Asset, choice: BackgroundChoice, matchLight: boolean): void;
  measure(range?: EditRange): Promise<unknown>;
  cancel(id: string): Promise<void>;
  save(): Promise<unknown>;
  export(args: LiveExport): Promise<unknown>;
}

export function dispatchLive(app: LiveEditor, tool: string, args: Record<string, unknown>): Promise<unknown>;
