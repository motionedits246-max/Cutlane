import { TextThemeGuide } from "./text-theme-guide";
import { BookOpen, Clapperboard, Download, FolderOpen, HardDrive, Keyboard, Layers, MousePointer2, Puzzle, RotateCcw, Settings2, Sparkles, Upload } from "lucide-react";
import { usePerformanceProfile, type MotionLevel, type MotionSettings, type TransitionStyle } from "./app-motion";
import { CURSOR_THEMES, type CursorSettings, type CursorSize, type CursorTheme } from "./cursor-themes";
import type { SystemMonitorMode } from "./system-monitor";
import { useRef, useState, type ReactNode } from "react";
import { installLanguagePack, parseLanguagePack, type InterfaceLanguage, type LanguagePack } from "./interface-language";
import { clamp, type Project } from "./model";
import { Select } from "./select";
import { ShortcutEditor, type KeyMap } from "./shortcuts";

export type SettingsTab = "general" | "appearance" | "project" | "cache" | "shortcuts" | "jobs" | "plugins" | "updates" | "xml-guide";

export function SettingsModal({
  initialTab = "general",
  t,
  language,
  chooseLanguage,
  languagePack,
  setLanguagePack,
  onDownloadTemplate,
  editorName,
  onChangeEditorName,
  localOnly,
  changingLocalOnly,
  onToggleLocalOnly,
  interfaceScale,
  setInterfaceScale,
  highContrast,
  setHighContrast,
  motionSettings,
  onChangeMotionSettings,
  cursorSettings,
  onChangeCursorSettings,
  systemMonitorMode,
  onChangeSystemMonitorMode,
  autoProxy,
  onToggleAutoProxy,
  stillLength,
  onChangeStillLength,
  titleLength,
  onChangeTitleLength,
  backupDelay,
  onChangeBackupDelay,
  autoTracks,
  onToggleAutoTracks,
  desktop,
  mediaCacheFolder,
  busy,
  onChooseCacheFolder,
  onResetCacheFolder,
  renderCacheStatus,
  cacheQueued,
  canRenderPreview,
  onRenderPreview,
  project,
  commitProject,
  formats,
  shortcuts,
  onChangeShortcuts,
  jobsContent,
  pluginsContent,
  updatesContent,
  locked = false,
  onNotice,
  onDone,
}: {
  initialTab?: SettingsTab;
  t: (label: string) => string;
  language: InterfaceLanguage;
  chooseLanguage: (lang: InterfaceLanguage) => void;
  languagePack?: LanguagePack;
  setLanguagePack: (pack: LanguagePack) => void;
  onDownloadTemplate: () => void;
  editorName: string;
  onChangeEditorName: (name: string) => void;
  localOnly: boolean;
  changingLocalOnly: boolean;
  onToggleLocalOnly: (enabled: boolean) => Promise<void>;
  interfaceScale: number;
  setInterfaceScale: (scale: number) => void;
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  motionSettings: MotionSettings;
  onChangeMotionSettings: (next: MotionSettings) => void;
  cursorSettings: CursorSettings;
  onChangeCursorSettings: (next: CursorSettings) => void;
  systemMonitorMode: SystemMonitorMode;
  onChangeSystemMonitorMode: (next: SystemMonitorMode) => void;
  autoProxy: boolean;
  onToggleAutoProxy: (enabled: boolean) => void;
  stillLength: number;
  onChangeStillLength: (value: number) => void;
  titleLength: number;
  onChangeTitleLength: (value: number) => void;
  backupDelay: number;
  onChangeBackupDelay: (value: number) => void;
  autoTracks: boolean;
  onToggleAutoTracks: (enabled: boolean) => void;
  desktop: boolean;
  mediaCacheFolder: string;
  busy: boolean;
  onChooseCacheFolder: () => void;
  onResetCacheFolder: () => void;
  renderCacheStatus: string;
  cacheQueued: boolean;
  canRenderPreview: boolean;
  onRenderPreview: () => void;
  project: Project;
  commitProject: (recipe: (p: Project) => Project) => void;
  formats: { name: string; w: number; h: number }[];
  shortcuts: KeyMap;
  onChangeShortcuts: (next: KeyMap) => void;
  jobsContent: ReactNode;
  pluginsContent: ReactNode;
  updatesContent: ReactNode;
  locked?: boolean;
  onNotice: (message: string) => void;
  onDone: () => void;
}) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const perfProfile = usePerformanceProfile();
  const [packName, setPackName] = useState("");
  const packInputRef = useRef<HTMLInputElement>(null);

  const navItems: { id: SettingsTab; label: string; icon: ReactNode }[] = [
    { id: "general", label: t("General"), icon: <Settings2 size={14} /> },
    { id: "appearance", label: t("Appearance"), icon: <Sparkles size={14} /> },
    { id: "project", label: t("Project"), icon: <Clapperboard size={14} /> },
    { id: "cache", label: t("Playback & Cache"), icon: <HardDrive size={14} /> },
    { id: "shortcuts", label: t("Shortcuts"), icon: <Keyboard size={14} /> },
    { id: "jobs", label: t("Jobs"), icon: <Layers size={14} /> },
    { id: "plugins", label: t("Plugins"), icon: <Puzzle size={14} /> },
    { id: "updates", label: t("Updates"), icon: <Download size={14} /> },
    { id: "xml-guide", label: t("XML Guide"), icon: <BookOpen size={14} /> },
  ];

  return (
    <div className="settings-modal-shell">
      <nav className="settings-nav" aria-label="Settings sections">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={activeTab === item.id ? "is-active" : ""}
            aria-current={activeTab === item.id ? "page" : undefined}
            disabled={locked && activeTab !== item.id}
            onClick={() => setActiveTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="settings-panel-body">
        <div className="settings-scroll">
          {activeTab === "updates" && updatesContent}
          {activeTab === "xml-guide" && <TextThemeGuide t={t} />}
          {activeTab === "general" && (
            <div className="settings-cards">
              <div className="settings-card">
                <div className="settings-card-title">{t("Language & Identity")}</div>
                <div className="settings-row">
                  <span>{t("Interface language")}</span>
                  <Select
                    id="editor-language"
                    aria-label={t("Interface language")}
                    value={language}
                    onChange={(value) => chooseLanguage(value as InterfaceLanguage)}
                  >
                    <option value="en">English</option>
                    <option value="hi" lang="hi">हिंदी</option>
                    <option value="ar" lang="ar" dir="rtl">العربية</option>
                    {languagePack && (
                      <option value="custom" lang={languagePack.locale} dir={languagePack.direction}>
                        {languagePack.name}
                      </option>
                    )}
                  </Select>
                </div>
                <div className="settings-row">
                  <span>{t("Language pack")}</span>
                  <div className="settings-inline-actions">
                    <button type="button" onClick={onDownloadTemplate}>
                      Download template
                    </button>
                    <input
                      ref={packInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={async (event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (!file) return;
                        try {
                          if (file.size > 2_000_000) throw new Error("Choose a language pack under 2 MB.");
                          const pack = parseLanguagePack(JSON.parse(await file.text()));
                          installLanguagePack(pack);
                          setLanguagePack(pack);
                          chooseLanguage("custom");
                          setPackName(file.name);
                        } catch (error) {
                          onNotice(String(error));
                        }
                      }}
                    />
                    <button type="button" onClick={() => packInputRef.current?.click()}>
                      <Upload size={13} /> {packName || "Import pack"}
                    </button>
                  </div>
                </div>
                <div className="settings-row">
                  <span>{t("Activity log name")}</span>
                  <input
                    id="editor-activity-name"
                    maxLength={80}
                    placeholder="Local editor"
                    value={editorName}
                    onChange={(event) => onChangeEditorName(event.currentTarget.value)}
                  />
                </div>
              </div>

              <div className="settings-card">
                <div className="settings-card-title">{t("Display & Network")}</div>
                <div className="settings-row">
                  <span>{t("Interface scale")}</span>
                  <Select
                    id="editor-scale"
                    aria-label="Interface scale"
                    value={String(interfaceScale)}
                    onChange={(value) => setInterfaceScale(Number(value))}
                  >
                    {[80, 90, 100, 110, 120, 130].map((scale) => (
                      <option key={scale} value={scale}>{scale}%</option>
                    ))}
                  </Select>
                </div>
                <label className="settings-toggle-row">
                  <div>
                    <strong>{t("High contrast")}</strong>
                    <small>Increase panel edges and label contrast.</small>
                  </div>
                  <input
                    id="editor-contrast"
                    type="checkbox"
                    className="capcut-switch"
                    checked={highContrast}
                    onChange={(event) => setHighContrast(event.currentTarget.checked)}
                  />
                </label>
                <label className="settings-toggle-row">
                  <div>
                    <strong>{t("Local-only mode")}</strong>
                    <small>{t("Block online downloads. Cached presets and installed local AI remain available.")}</small>
                  </div>
                  <input
                    id="editor-local-only"
                    type="checkbox"
                    className="capcut-switch"
                    checked={localOnly}
                    disabled={changingLocalOnly}
                    onChange={(event) => void onToggleLocalOnly(event.currentTarget.checked)}
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === "appearance" && (
            <div className="settings-cards">
              <div className="settings-card">
                <div className="settings-card-title">{t("Animations & Screen Transitions")}</div>
                <div className="settings-row">
                  <span>{t("Motion")}</span>
                  <Select
                    id="editor-motion-level"
                    aria-label="Motion"
                    value={motionSettings.level}
                    onChange={(value) =>
                      onChangeMotionSettings({ ...motionSettings, level: value as MotionLevel })
                    }
                  >
                    <option value="auto">Auto (adapts to system power)</option>
                    <option value="full">Enable (full waves, panels &amp; launch)</option>
                    <option value="subtle">Subtle (short fades only)</option>
                    <option value="off">Disable (instant)</option>
                  </Select>
                </div>
                <div className="settings-row">
                  <span>{t("Transition style")}</span>
                  <Select
                    id="editor-transition-style"
                    aria-label="Transition style"
                    value={motionSettings.transitionStyle}
                    disabled={motionSettings.level === "off"}
                    onChange={(value) =>
                      onChangeMotionSettings({
                        ...motionSettings,
                        transitionStyle: value as TransitionStyle,
                      })
                    }
                  >
                    <option value="water">Water wave</option>
                    <option value="ripple">Ripple</option>
                    <option value="slide">Slide</option>
                    <option value="fade">Fade</option>
                  </Select>
                </div>
                <small className="minor-copy" style={{ display: "block", marginTop: 6 }}>
                  System profile: <strong>{perfProfile.tier.toUpperCase()}</strong> ({perfProfile.reason})
                </small>
              </div>

              <div className="settings-card">
                <div className="settings-card-title">
                  <MousePointer2 size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
                  {t("Mouse pointer")}
                </div>
                <div className="settings-row">
                  <span>{t("Pointer theme")}</span>
                  <Select
                    id="editor-cursor-theme"
                    aria-label="Mouse pointer"
                    value={cursorSettings.theme}
                    onChange={(value) =>
                      onChangeCursorSettings({ ...cursorSettings, theme: value as CursorTheme })
                    }
                  >
                    {CURSOR_THEMES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="settings-row">
                  <span>{t("Pointer size")}</span>
                  <Select
                    id="editor-cursor-size"
                    aria-label="Pointer size"
                    value={cursorSettings.size}
                    disabled={cursorSettings.theme === "system"}
                    onChange={(value) =>
                      onChangeCursorSettings({ ...cursorSettings, size: value as CursorSize })
                    }
                  >
                    <option value="normal">Normal (32px)</option>
                    <option value="large">Large (48px)</option>
                  </Select>
                </div>
              </div>

              <div className="settings-card">
                <div className="settings-card-title">{t("System monitor")}</div>
                <div className="settings-row">
                  <span>{t("Title bar display")}</span>
                  <Select
                    id="editor-system-monitor"
                    aria-label="System monitor"
                    value={systemMonitorMode}
                    onChange={(value) => onChangeSystemMonitorMode(value as SystemMonitorMode)}
                  >
                    <option value="dot">Dot (default)</option>
                    <option value="always">Always show</option>
                    <option value="off">Off</option>
                  </Select>
                </div>
                <small className="minor-copy" style={{ display: "block", marginTop: 6 }}>
                  Dot expands on mouse over without shifting buttons. Off stops polling.
                </small>
              </div>
            </div>
          )}

          {activeTab === "project" && (
            <div className="settings-cards">
              <div className="settings-card">
                <div className="settings-card-title">{t("Active Project")}</div>
                <div className="settings-row">
                  <span>{t("Project name")}</span>
                  <input
                    id="project-name"
                    defaultValue={project.name}
                    onChange={(event) => {
                      const name = event.currentTarget.value;
                      commitProject((p) => ({ ...p, name: name.slice(0, 90) }));
                    }}
                  />
                </div>
                <div className="settings-row">
                  <span>{t("Canvas")}</span>
                  <Select
                    id="project-canvas"
                    value={`${project.width}x${project.height}`}
                    onChange={(value) => {
                      const [width, height] = value.split("x").map(Number);
                      commitProject((p) => ({ ...p, width, height }));
                    }}
                  >
                    {!formats.some((f) => f.w === project.width && f.h === project.height) && (
                      <option value={`${project.width}x${project.height}`}>
                        Custom · {project.width} × {project.height}
                      </option>
                    )}
                    {formats.map((f) => (
                      <option value={`${f.w}x${f.h}`} key={f.name}>{f.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="settings-row">
                  <span>{t("Frame rate")}</span>
                  <Select
                    id="project-frame-rate"
                    value={project.fps}
                    onChange={(value) => {
                      const fps = +value;
                      commitProject((p) => ({ ...p, fps }));
                    }}
                  >
                    {[24, 25, 30, 50, 60].map((fps) => (
                      <option key={fps} value={fps}>{fps} fps</option>
                    ))}
                  </Select>
                </div>
                <label className="settings-toggle-row">
                  <div>
                    <strong>{t("Reduce text motion")}</strong>
                    <small>Prefer simple dissolves over heavy title animation.</small>
                  </div>
                  <input
                    id="project-reduce-text"
                    type="checkbox"
                    className="capcut-switch"
                    checked={!!project.reduceTextMotion}
                    onChange={(event) => {
                      const reduceTextMotion = event.currentTarget.checked;
                      commitProject((p) => ({ ...p, reduceTextMotion }));
                    }}
                  />
                </label>
                <label className="settings-toggle-row">
                  <div>
                    <strong>{t("Reduce clip animation motion")}</strong>
                    <small>Limit camera shake and rapid zoom transitions.</small>
                  </div>
                  <input
                    id="editor-reduce-motion"
                    type="checkbox"
                    className="capcut-switch"
                    checked={!!project.reduceClipMotion}
                    onChange={(event) => {
                      const reduceClipMotion = event.currentTarget.checked;
                      commitProject((p) => ({ ...p, reduceClipMotion }));
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === "cache" && (
            <div className="settings-cards">
              <div className="settings-card">
                <div className="settings-card-title">{t("Editing & Autosave")}</div>
                <div className="settings-row">
                  <span>{t("Default still duration")}</span>
                  <div className="settings-unit-input">
                    <input
                      id="editor-still-duration"
                      key={stillLength}
                      type="number"
                      min={1}
                      max={60}
                      defaultValue={stillLength}
                      onBlur={(event) => onChangeStillLength(clamp(Number(event.target.value) || stillLength, 1, 60))}
                    />
                    <span>sec</span>
                  </div>
                </div>
                <div className="settings-row">
                  <span>{t("Default title duration")}</span>
                  <div className="settings-unit-input">
                    <input
                      id="editor-title-duration"
                      key={titleLength}
                      type="number"
                      min={1}
                      max={60}
                      defaultValue={titleLength}
                      onBlur={(event) => onChangeTitleLength(clamp(Number(event.target.value) || titleLength, 1, 60))}
                    />
                    <span>sec</span>
                  </div>
                </div>
                <div className="settings-row">
                  <span>{t("Autosave after idle")}</span>
                  <Select
                    id="editor-autosave"
                    aria-label="Autosave delay"
                    value={backupDelay}
                    onChange={(value) => onChangeBackupDelay(Number(value))}
                  >
                    <option value={0.35}>Immediately</option>
                    <option value={2}>2 seconds</option>
                    <option value={5}>5 seconds</option>
                    <option value={10}>10 seconds</option>
                    <option value={30}>30 seconds</option>
                  </Select>
                </div>
                <label className="settings-toggle-row">
                  <div>
                    <strong>{t("Auto-generate preview proxies")}</strong>
                    <small>Create preview proxies for high-resolution or high-frame-rate footage.</small>
                  </div>
                  <input
                    id="editor-proxy"
                    type="checkbox"
                    className="capcut-switch"
                    checked={autoProxy}
                    onChange={(event) => onToggleAutoProxy(event.currentTarget.checked)}
                  />
                </label>
                <label className="settings-toggle-row">
                  <div>
                    <strong>{t("Remove vacant tracks after moving clips")}</strong>
                    <small>Automatically clean up empty extra timeline tracks.</small>
                  </div>
                  <input
                    id="editor-auto-tracks"
                    type="checkbox"
                    className="capcut-switch"
                    checked={autoTracks}
                    onChange={(event) => onToggleAutoTracks(event.currentTarget.checked)}
                  />
                </label>
              </div>

              <div className="settings-card">
                <div className="settings-card-title">{t("Render Preview & Media Cache")}</div>
                <div className="settings-row">
                  <span>{t("Preview cache")}</span>
                  <div className="settings-inline-actions">
                    <span className="settings-status-pill">{renderCacheStatus}</span>
                    {desktop && (
                      <button
                        type="button"
                        className="primary"
                        disabled={!canRenderPreview || busy || cacheQueued}
                        onClick={onRenderPreview}
                      >
                        {cacheQueued ? "Rendering…" : "Render preview"}
                      </button>
                    )}
                  </div>
                </div>
                {desktop && (
                  <div className="settings-cache-box">
                    <span className="settings-cache-path" title={mediaCacheFolder}>{mediaCacheFolder || "Default app cache"}</span>
                    <div className="settings-inline-actions">
                      <button id="editor-cache" type="button" disabled={busy} onClick={onChooseCacheFolder}>
                        <FolderOpen size={13} /> {t("Choose folder")}
                      </button>
                      <button id="editor-cache-reset" type="button" disabled={busy} onClick={onResetCacheFolder}>
                        <RotateCcw size={13} /> {t("Use default")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "shortcuts" && (
            <div className="settings-cards">
              <ShortcutEditor keys={shortcuts} change={onChangeShortcuts} />
            </div>
          )}

          {activeTab === "jobs" && (
            <div className="settings-cards">{jobsContent}</div>
          )}

          {activeTab === "plugins" && (
            <div className="settings-cards">{pluginsContent}</div>
          )}
        </div>

        <div className="settings-footer">
          <button type="button" className="primary" disabled={locked} onClick={onDone}>
            {t("Done")}
          </button>
        </div>
      </div>
    </div>
  );
}
