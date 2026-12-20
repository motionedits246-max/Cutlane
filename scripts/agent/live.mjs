// Browser-side adapter. All writes go through the active editor and its undo history.
import { checkTool } from "./tools.mjs";
import { executeEdit, inspect } from "./session-edits.mjs";
import { inspectKeys } from "./edits.mjs";

function page(items, { query = "", offset = 0, limit = 60 }) {
  const matches = items.filter(item => JSON.stringify(item).toLowerCase().includes(query.toLowerCase()));
  return { count: matches.length, items: matches.slice(offset, offset + limit),
    nextOffset: offset + limit < matches.length ? offset + limit : null };
}

const controls = new Map();
function listControls(args) {
  controls.clear();
  const rows = [];
  const selector = 'button,input,textarea,select,canvas,summary,[role="button"],[role="option"],[role="slider"],[role="tab"],[tabindex],[contenteditable="true"]';
  for (const element of document.querySelectorAll(selector)) {
    if (!element.getClientRects().length || element.closest('[inert],[aria-hidden="true"]') ||
        element.matches('input[type=password],input[type=file],input[type=hidden]')) continue;
    const label = element.getAttribute("aria-label") || element.title || element.labels?.[0]?.innerText ||
      element.placeholder || element.innerText || element.id || element.className;
    if (/api[ -]?key|password|secret|token/i.test(String(label))) continue;
    const id = crypto.randomUUID();
    const tag = element.tagName.toLowerCase();
    controls.set(id, element);
    rows.push({ id, tag, label: String(label).trim().slice(0, 140), type: element.type || element.role,
      disabled: element.matches(':disabled,[aria-disabled="true"]'), checked: element.checked,
      value: element.matches("select,input[type=number],input[type=range],input[type=color]") ? element.value : undefined,
      options: element.options && [...element.options].map(o => ({ value: o.value, label: o.label })) });
  }
  return page(rows, args);
}

function interact({ id, action, key, value, x = .5, y = .5, endX, endY }) {
  const el = controls.get(id);
  if (!el?.isConnected || !el.getClientRects().length || el.matches(':disabled,[aria-disabled="true"],input[type=password],input[type=file]'))
    throw new Error("Control unavailable. Refresh desktop.list_controls.");
  el.scrollIntoView({ block: "nearest" });
  el.focus();
  const rect = el.getBoundingClientRect();
  const event = (type, px, py, buttons = 0) => {
    const init = { bubbles: true, cancelable: true, clientX: rect.left + px * rect.width,
      clientY: rect.top + py * rect.height, buttons, button: type === "contextmenu" ? 2 : 0 };
    el.dispatchEvent(type.startsWith("pointer") ? new PointerEvent(type, { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true })
      : new MouseEvent(type, init));
  };
  if (action === "change") {
    if (value === undefined) throw new Error("Provide a string value.");
    if (el.matches('input[type=checkbox],input[type=radio]')) {
      if (!["true", "false"].includes(value)) throw new Error("Use true or false.");
      if (el.checked !== (value === "true")) el.click();
    } else {
      // Use the platform setter to notify React's controlled inputs.
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set;
      if (!setter) throw new Error("This control has no editable value.");
      setter.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      el.blur();
    }
  } else if (action === "key") {
    if (!key) throw new Error("Provide a key.");
    for (const type of ["keydown", "keyup"]) el.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }));
  } else if (action === "drag") {
    if (endX === undefined || endY === undefined) throw new Error("Provide endX and endY.");
    event("pointerdown", x, y, 1);
    event("mousedown", x, y, 1);
    for (let i = 1; i <= 8; i++) {
      const px = x + (endX - x) * i / 8, py = y + (endY - y) * i / 8;
      event("pointermove", px, py, 1);
      event("mousemove", px, py, 1);
    }
    event("pointerup", endX, endY);
    event("mouseup", endX, endY);
  } else if (action === "hover") {
    event("pointerover", x, y);
    event("mouseover", x, y);
    event("mousemove", x, y);
  } else if (action !== "focus") {
    event(({ click: "click", doubleClick: "dblclick", contextMenu: "contextmenu" })[action], x, y);
  }
  return { dispatched: action };
}

export async function dispatchLive(app, tool, args) {
  const mode = checkTool(tool, args);
  const { project, status } = app;
  if (mode === "read") return { ...inspect(project), ...status };
  if (tool === "desktop.list_controls") return listControls(args);
  if (tool === "desktop.control") return interact(args);
  if (status.home || status.mode === "Photo") throw new Error("Open a video project in the editor first.");
  if (tool === "desktop.cancel_job") {
    const job = status.jobs?.find(item => item.id === args.id);
    if (!job) throw new Error("Unknown job ID. Refresh --inspect and check jobs[].id.");
    if (job.state !== "running" || job.canCancel === false) throw new Error("Job is not running or cannot be canceled.");
    await app.cancel(args.id);
    return { jobId: args.id, cancellationRequested: true };
  }
  if (status.busy) throw new Error(`Editor busy: ${status.busy}`);
  if (mode === "inspect") return inspectKeys(project, tool, args);
  if (mode === "edit" || mode === "batch") {
    const { dryRun, projectPath, expectedRevision, ...params } = args;
    if (projectPath || expectedRevision) throw new Error("Live edits use the current timeline.");
    const { next, result } = executeEdit(project, tool, params, mode);
    if (!dryRun) app.commit(next);
    return { ...result, dryRun: !!dryRun, state: inspect(next) };
  }
  switch (tool) {
    case "desktop.list_actions":
      return page(app.actions().map(({ run, ...info }) => info), args);
    case "desktop.run_action": {
      const matches = app.actions().filter(entry => entry.id === args.id);
      if (matches.length !== 1) throw new Error("Action unavailable or ambiguous. Refresh desktop.list_actions.");
      await matches[0].run();
      return { dispatched: args.id };
    }
    case "desktop.select":
      if (args.clipIds?.some(id => !project.clips.some(c => c.id === id))) throw new Error("Clip is not on the active timeline.");
      if (args.at !== undefined && (args.at < 0 || args.at > inspect(project).duration)) throw new Error("Invalid timeline position.");
      app.select(args.clipIds, args.at);
      return { selected: args.clipIds, at: args.at };
    case "desktop.list_tools": return { tools: app.tools };
    case "desktop.call_tool":
      if (!app.tools.some(t => t.name === args.name)) throw new Error("Unknown AI Studio tool.");
      return { output: await app.call(args.name, args.args) };
    case "desktop.frame": return { frame: await app.frame(args.at ?? status.playhead) };
    case "desktop.import_media": {
      const assetIds = await app.importMedia(args.paths);
      if (!assetIds.length) throw new Error("No media imported. Check the source paths and formats.");
      return { assetIds };
    }
    case "desktop.measure_loudness": return { report: await app.measure(args.range) };
    case "desktop.save": return app.save();
    case "desktop.export": return app.export(args);
    case "desktop.remove_background":
    case "desktop.replace_background": {
      const item = project.clips.find(c => c.id === args.clipId);
      const asset = project.assets.find(a => a.id === item?.assetId);
      if (!item || !asset || asset.kind === "audio" || !project.tracks.some(t => t.id === item.trackId && t.kind === "video" && !t.locked))
        throw new Error("Choose an unlocked video or image clip.");
      if (status.selection.at(-1) !== item.id) throw new Error("Select this clip using desktop.select first.");
      if (tool === "desktop.remove_background") return { jobId: app.cutout(item, asset) };
      const choice = args.choice;
      if (!["blur", "color", "media"].includes(choice.kind) || (choice.kind === "color" && !/^#[a-f\d]{6}$/i.test(choice.color))
          || (choice.kind === "media" && !project.assets.some(a => a.id === choice.assetId && a.kind !== "audio")))
        throw new Error("Choose blur, color with #RRGGBB, or media with an assetId.");
      app.replaceBackground(item, asset, choice, !!args.matchLight);
      return { dispatched: tool };
    }
    default: throw new Error("Use file mode for this tool.");
  }
}
