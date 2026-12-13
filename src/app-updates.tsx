import { useCallback, useEffect, useRef, useState } from "react";
import { version } from "../package.json";
import * as io from "./desktop";

const checkInterval = 60 * 60 * 1000;
type Operation = "checking" | "downloading" | "installing";
const message = (error: unknown) => error instanceof Error ? error.message : String(error);

export function useAppUpdates(localOnly: boolean) {
  const [update, setUpdate] = useState<io.AppUpdateStatus | null>(null);
  const [operation, setOperation] = useState<Operation>();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [canPause, setCanPause] = useState(false);
  const [pausing, setPausing] = useState(false);
  const running = useRef<Operation | undefined>(undefined);

  const run = useCallback(async (next: Operation, task: () => Promise<void>) => {
    if (running.current) return;
    running.current = next;
    setOperation(next);
    setError("");
    try {
      await task();
    } catch (failure) {
      setError(message(failure));
    } finally {
      running.current = undefined;
      setOperation(undefined);
      setCanPause(false);
      setPausing(false);
    }
  }, []);

  const check = useCallback(() => {
    if (!io.desktop || localOnly) return;
    void run("checking", async () => {
      setUpdate(await io.checkAppUpdate());
      setChecked(true);
    });
  }, [localOnly, run]);

  useEffect(() => {
    if (!io.desktop || localOnly) return;
    check();
    window.addEventListener("online", check);
    const timer = window.setInterval(check, checkInterval);
    return () => {
      window.removeEventListener("online", check);
      window.clearInterval(timer);
    };
  }, [check, localOnly]);

  function download() {
    if (!update || update.ready || localOnly) return;
    void run("downloading", async () => {
      const result = await io.downloadAppUpdate((status) => {
        setUpdate(status);
        setCanPause(status.downloaded < status.size);
      });
      setUpdate(result.update);
      if (result.error) setError(result.error);
    });
  }

  function pause() {
    if (!canPause || pausing || running.current !== "downloading") return;
    setPausing(true);
    void io.pauseAppUpdate().catch((failure) => {
      setPausing(false);
      setError(message(failure));
    });
  }

  function install(prepare: () => Promise<void>) {
    if (!update?.ready) return;
    void run("installing", async () => {
      await prepare();
      await io.installAppUpdate();
    });
  }

  return { update, operation, checked, error, pausing, canPause, check, download, pause, install };
}

type Updates = ReturnType<typeof useAppUpdates>;
const sizeInMB = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

export function AppUpdateSettings({
  updates, localOnly, install, installBlocked, t,
}: {
  updates: Updates;
  localOnly: boolean;
  install: () => void;
  installBlocked: boolean;
  t: (label: string) => string;
}) {
  const { update, operation, checked, error, pausing, canPause } = updates;
  const downloading = operation === "downloading";
  const status = !io.desktop ? t("Updates are available in Cutlane for Windows.") :
    operation === "checking" ? t("Checking GitHub for updates…") :
    operation === "installing" ? t("Opening Cutlane Setup…") :
    downloading && pausing ? t("Pausing download…") :
    downloading && update && update.downloaded >= update.size ? t("Verifying the installer…") :
    downloading ? t("Downloading update…") :
    update?.ready ? t("Download complete. Cutlane closes when setup opens.") :
    localOnly ? t("Turn off Local-only mode to check for or download updates.") :
    update?.downloaded ? t("Download incomplete. Resume to continue.") :
    update ? t("An update is available.") :
    checked && !error ? t("Cutlane is up to date.") : "";
  return (
    <section className="settings-card" aria-labelledby="app-updates-title">
      <h3 className="settings-card-title" id="app-updates-title">{t("Cutlane updates")}</h3>
      <div className="settings-row">
        <span>{t("Installed version")}</span>
        <strong>{version}</strong>
      </div>
      {update && (
        <div className="settings-row">
          <span>{t("Available version")}</span>
          <strong>{update.version}</strong>
        </div>
      )}
      <div role="status" className="app-update-status">
        {status && <p>{status}</p>}
        {error && <p className="app-update-error">{error}</p>}
        {update?.ready && installBlocked && <p>{t("Finish the running operation before opening setup.")}</p>}
      </div>
      {update && !update.ready && (
        <div className="app-update-progress">
          <progress value={update.downloaded} max={update.size} aria-label={t("Update download progress")} />
          <small>{sizeInMB(update.downloaded)} / {sizeInMB(update.size)}</small>
        </div>
      )}
      {io.desktop && (
        <div className="settings-inline-actions">
          <button type="button" onClick={updates.check} disabled={!!operation || localOnly}>{t("Check for updates")}</button>
          {downloading ? (
            <button type="button" onClick={updates.pause} disabled={!canPause || pausing}>{t("Pause download")}</button>
          ) : update?.ready ? (
            <button type="button" className="primary" onClick={install} disabled={!!operation || installBlocked}>{t("Open setup")}</button>
          ) : update ? (
            <button type="button" className="primary" onClick={updates.download} disabled={!!operation || localOnly}>
              {update.downloaded ? t("Resume download") : t("Download update")}
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}

export function AppUpdatePrompt({ updates, visible, installBlocked, open, t }: {
  updates: Updates;
  visible: boolean;
  installBlocked: boolean;
  open: (action: "download" | "install" | "view") => void;
  t: (label: string) => string;
}) {
  const [dismissed, setDismissed] = useState<string>();
  const { update, operation } = updates;
  if (!visible || !update || dismissed === update.version || operation === "downloading" || operation === "installing") return null;
  const action = !update.ready ? "download" : installBlocked ? "view" : "install";
  const label = action === "view" ? "View update" : action === "install" ? "Open setup" :
    update.downloaded ? "Resume download" : "Download update";
  return (
    <aside className="app-update-prompt" aria-label={t("Cutlane update")}>
      <div role="status">
        <strong>{update.ready ? t("Cutlane update ready") : t("Cutlane update available")}</strong>
        <p>Cutlane {update.version} · {sizeInMB(update.size)}</p>
      </div>
      <div className="settings-inline-actions">
        <button type="button" className="primary" disabled={operation === "checking"} onClick={() => open(action)}>
          {t(label)}
        </button>
        <button type="button" className="subtle" onClick={() => setDismissed(update.version)}>{t("Later")}</button>
      </div>
    </aside>
  );
}
