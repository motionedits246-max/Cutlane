import { AlertTriangle, FolderOpen, RefreshCw } from "lucide-react";
import { useRef, useState } from "react";
import type { Asset, Project } from "./model";

export type PendingProjectOpen = {
  project: Project;
  path: string | null;
  didSave: boolean;
  history: unknown;
  revision?: string;
  draftSlotId?: string;
  missingAssetIds: string[];
};

/** Pre-open project missing-media table dialog allowing per-asset Replace, Relink Folder, or Open Anyway. */
export function MissingMediaOpenDialog({
  pending,
  busy,
  desktop,
  onReplaceAsset,
  onRelinkFolder,
  onOpenAnyway,
  onCancel,
}: {
  pending: PendingProjectOpen;
  busy: boolean;
  desktop: boolean;
  onReplaceAsset: (asset: Asset, pickedFile?: File) => Promise<void>;
  onRelinkFolder: () => Promise<void>;
  onOpenAnyway: () => void;
  onCancel: () => void;
}) {
  const missingIdSet = new Set(pending.missingAssetIds);
  const missingAssets = pending.project.assets.filter((asset) => missingIdSet.has(asset.id));
  const [replacingId, setReplacingId] = useState<string>();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pickerTargetRef = useRef<Asset | null>(null);

  async function handleReplaceClick(asset: Asset) {
    if (desktop) {
      setReplacingId(asset.id);
      try {
        await onReplaceAsset(asset);
      } finally {
        setReplacingId(undefined);
      }
      return;
    }
    pickerTargetRef.current = asset;
    if (fileInputRef.current) {
      fileInputRef.current.accept =
        asset.kind === "audio" ? "audio/*" : asset.kind === "image" ? "image/*" : "video/*";
      fileInputRef.current.click();
    }
  }

  return (
    <div className="missing-media-dialog">
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={async (event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          const asset = pickerTargetRef.current;
          pickerTargetRef.current = null;
          if (!file || !asset) return;
          setReplacingId(asset.id);
          try {
            await onReplaceAsset(asset, file);
          } finally {
            setReplacingId(undefined);
          }
        }}
      />

      <div className="missing-media-banner">
        <AlertTriangle size={18} />
        <div>
          <strong>
            {missingAssets.length} missing media {missingAssets.length === 1 ? "item" : "items"} in &ldquo;{pending.project.name}&rdquo;
          </strong>
          <small>Verify or replace each missing file below before opening, or open the project anyway.</small>
        </div>
      </div>

      <div className="missing-media-table-wrap">
        <table className="missing-media-table">
          <thead>
            <tr>
              <th>Media Name</th>
              <th>Type</th>
              <th>Location</th>
              <th>Clips</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {pending.project.assets
              .filter((asset) => missingIdSet.has(asset.id) || replacingId === asset.id)
              .map((asset) => {
                const clipCount = pending.project.clips.filter((c) => c.assetId === asset.id).length;
                const stillMissing = missingIdSet.has(asset.id);
                return (
                  <tr key={asset.id}>
                    <td>
                      <strong title={asset.name}>{asset.name}</strong>
                    </td>
                    <td>
                      <span className="missing-kind-pill">{asset.kind}</span>
                    </td>
                    <td className="missing-path-cell" title={asset.path}>
                      {asset.path}
                    </td>
                    <td>{clipCount}</td>
                    <td>
                      <button
                        type="button"
                        className={stillMissing ? "primary" : "subtle"}
                        disabled={busy || replacingId === asset.id}
                        onClick={() => void handleReplaceClick(asset)}
                      >
                        <RefreshCw size={12} /> {replacingId === asset.id ? "Replacing…" : "Replace"}
                      </button>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      <div className="missing-media-footer">
        {desktop && (
          <button type="button" disabled={busy || !!replacingId} onClick={() => void onRelinkFolder()}>
            <FolderOpen size={14} /> Relink folder
          </button>
        )}
        <div className="spacer" />
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="primary" disabled={busy} onClick={onOpenAnyway}>
          {missingAssets.length ? "Open project anyway" : "Open project"}
        </button>
      </div>
    </div>
  );
}
