#!/usr/bin/env node
/**
 * Cutlane Headless AI CLI & MCP Bridge
 * Lets coding agents (Pi, Claude Code, Agy, Cline, Codex, etc.) inspect and edit
 * Cutlane .cutlane project files directly from the CLI or MCP --stdio without the GUI.
 *
 * Usage:
 *   node scripts/cutlane-ai-cli.mjs --list-tools
 *   node scripts/cutlane-ai-cli.mjs --project my.cutlane --inspect
 *   node scripts/cutlane-ai-cli.mjs --project my.cutlane --exec color.apply_resolve_tree --args '{"stock":"kodak-2383"}'
 *   node scripts/cutlane-ai-cli.mjs --stdio
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const TOOLS = [
  {
    name: "project.get_state",
    args: "{ projectPath?: string }",
    description: "Inspect timeline, tracks, clips, keyframes, and Resolve grade nodes as JSON.",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string", description: "Path to .cutlane project file" },
      },
    },
  },
  {
    name: "timeline.split_clip",
    args: "{ projectPath?: string, clipId?: string, at: number }",
    description: "Split a clip at timestamp `at` (seconds on timeline).",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" },
        clipId: { type: "string" },
        at: { type: "number" },
      },
      required: ["at"],
    },
  },
  {
    name: "timeline.trim_clip",
    args: "{ projectPath?: string, clipId?: string, start?: number, duration?: number }",
    description: "Trim clip start/duration.",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" },
        clipId: { type: "string" },
        start: { type: "number" },
        duration: { type: "number" },
      },
    },
  },
  {
    name: "timeline.move_clip",
    args: "{ projectPath?: string, clipId?: string, start: number }",
    description: "Move clip start time.",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" },
        clipId: { type: "string" },
        start: { type: "number" },
      },
      required: ["start"],
    },
  },
  {
    name: "timeline.duplicate_clip",
    args: "{ projectPath?: string, clipId?: string }",
    description: "Duplicate clip right after itself.",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" },
        clipId: { type: "string" },
      },
    },
  },
  {
    name: "timeline.delete_clip",
    args: "{ projectPath?: string, clipId?: string }",
    description: "Delete clip by ID (or first clip).",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" },
        clipId: { type: "string" },
      },
    },
  },
  {
    name: "timeline.set_transform",
    args: "{ projectPath?: string, clipId?: string, x?, y?, scale?, rotation?, opacity? }",
    description: "Update clip transform (scale 100 = 100%, opacity 0-100).",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" },
        clipId: { type: "string" },
        x: { type: "number" },
        y: { type: "number" },
        scale: { type: "number" },
        rotation: { type: "number" },
        opacity: { type: "number" },
      },
    },
  },
  {
    name: "timeline.set_speed",
    args: "{ projectPath?: string, clipId?: string, speed: number }",
    description: "Change clip speed (0.25-4).",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" },
        clipId: { type: "string" },
        speed: { type: "number" },
      },
      required: ["speed"],
    },
  },
  {
    name: "timeline.add_text_title",
    args: "{ projectPath?: string, text: string, start?: number, duration?: number, color?: string, fontSize?: number }",
    description: "Add a valid Cutlane text title clip.",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" },
        text: { type: "string" },
        start: { type: "number" },
        duration: { type: "number" },
        color: { type: "string" },
        fontSize: { type: "number" },
      },
      required: ["text"],
    },
  },
  {
    name: "timeline.add_keyframe",
    args: "{ projectPath?: string, clipId?: string, channel: 'x'|'y'|'scale'|'rotation'|'opacity', at: number, value: number }",
    description: "Add keyframe to clip (scale 100 = 100%, opacity 0-100).",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" },
        clipId: { type: "string" },
        channel: { type: "string" },
        at: { type: "number" },
        value: { type: "number" },
      },
      required: ["channel", "at", "value"],
    },
  },
  {
    name: "color.apply_grade",
    args: "{ projectPath?: string, clipId?: string, exposure?, contrast?, pivot?, shadows?, highlights?, temperature?, tint?, saturation? }",
    description: "Append DaVinci primary grade node.",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" },
        clipId: { type: "string" },
        exposure: { type: "number" },
        contrast: { type: "number" },
        pivot: { type: "number" },
        shadows: { type: "number" },
        highlights: { type: "number" },
        temperature: { type: "number" },
        tint: { type: "number" },
        saturation: { type: "number" },
      },
    },
  },
  {
    name: "color.apply_resolve_tree",
    args: "{ projectPath?: string, clipId?: string, stock?: 'kodak-2383'|'cinema-35mm'|'imax-65mm'|'teal-orange'|'slog3-709'|'logc3-709' }",
    description: "Apply 4-node Resolve serial node tree.",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" },
        clipId: { type: "string" },
        stock: { type: "string" },
      },
    },
  },
  {
    name: "audio.set_volume",
    args: "{ projectPath?: string, clipId?: string, volume: number }",
    description: "Set clip audio volume (0-200%, or 0-2 multiplier).",
    inputSchema: {
      type: "object",
      properties: {
        projectPath: { type: "string" },
        clipId: { type: "string" },
        volume: { type: "number" },
      },
      required: ["volume"],
    },
  },
  {
    name: "assets.generate_svg_asset",
    args: "{ prompt: string, outPath: string, width?: number, height?: number }",
    description: "Generate a procedural SVG graphic file via code.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string" },
        outPath: { type: "string" },
        width: { type: "number" },
        height: { type: "number" },
      },
      required: ["prompt", "outPath"],
    },
  },
];

function argValue(flag) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

function envAllowed(name) {
  const val = process.env[name];
  if (val === undefined || val === "") return true;
  return val.toLowerCase() !== "false" && val !== "0";
}

function checkPermission(tool) {
  if (tool === "project.get_state") return null;
  if (tool.startsWith("color.")) {
    return envAllowed("CUTLANE_ALLOW_COLOR")
      ? null
      : "Permission denied: CUTLANE_ALLOW_COLOR is disabled for this agent.";
  }
  if (tool.startsWith("assets.")) {
    return envAllowed("CUTLANE_ALLOW_ASSETS")
      ? null
      : "Permission denied: CUTLANE_ALLOW_ASSETS is disabled for this agent.";
  }
  if (tool.startsWith("export.")) {
    return envAllowed("CUTLANE_ALLOW_EXPORT")
      ? null
      : "Permission denied: CUTLANE_ALLOW_EXPORT is disabled for this agent.";
  }
  return envAllowed("CUTLANE_ALLOW_TIMELINE")
    ? null
    : "Permission denied: CUTLANE_ALLOW_TIMELINE is disabled for this agent.";
}

function normalizeFontSize(args) {
  if (args.fontSize !== undefined) {
    return Math.max(2, Math.min(24, Number(args.fontSize) || 7));
  }
  if (args.size !== undefined) {
    const raw = Number(args.size);
    if (!Number.isFinite(raw)) return 7;
    if (raw > 24) return Math.max(2, Math.min(24, Math.round((raw / 1080) * 100)));
    return Math.max(2, Math.min(24, raw));
  }
  return 7;
}

function normalizeVolumePercent(raw) {
  const num = Number(raw ?? 100);
  if (!Number.isFinite(num)) return 100;
  if (num > 0 && num <= 2) return Math.round(num * 100);
  return Math.max(0, Math.min(200, Math.round(num)));
}

function makeGrade(label, extra = {}) {
  return {
    id: crypto.randomUUID(),
    label,
    enabled: true,
    lift: [0, 0, 0],
    gamma: [1, 1, 1],
    gain: [1, 1, 1],
    exposure: 0,
    contrast: 1,
    pivot: 0.435,
    temperature: 0,
    tint: 0,
    saturation: 1,
    hue: 0,
    curves: { all: [], red: [], green: [], blue: [] },
    ...extra,
  };
}

function executeTool(execTool, args = {}, fallbackProjectPath) {
  const denied = checkPermission(execTool);
  if (denied) {
    return { ok: false, tool: execTool, error: denied };
  }

  // Profiles exported by the desktop app are bound to the saved project the
  // owner selected. Resolve to a concrete path before any input or output.
  const scopedInput = process.env.CUTLANE_PROJECT_PATH?.trim();
  const scope = scopedInput ? fs.realpathSync(path.resolve(scopedInput)) : undefined;
  if (scope && path.extname(scope).toLowerCase() !== ".cutlane") {
    return { ok: false, tool: execTool, error: "A bridge profile must point to a saved .cutlane project." };
  }
  const requestedProject = args.projectPath || fallbackProjectPath;
  if (scope && requestedProject && fs.realpathSync(path.resolve(String(requestedProject))) !== scope) {
    return { ok: false, tool: execTool, error: "This bridge profile is limited to its selected Cutlane project." };
  }

  if (execTool === "assets.generate_svg_asset") {
    let out;
    if (scope) {
      const dir = path.dirname(scope);
      const name = path.basename(String(args.outPath || "")).replace(/\.svg$/i, "").replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 64);
      out = path.join(dir, `${name || "cutlane-ai-asset"}-${crypto.randomUUID().slice(0, 8)}.svg`);
    } else {
      out = path.resolve(String(args.outPath || "cutlane-ai-asset.svg"));
    }
    const w = Math.min(8192, Math.max(16, Number(args.width) || 1920));
    const h = Math.min(8192, Math.max(16, Number(args.height) || 1080));
    const title = String(args.prompt || "CUTLANE STUDIO").replace(/[<>&"]/g, "");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0b1220"/><stop offset="100%" stop-color="#1c3b6a"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <text x="50%" y="50%" text-anchor="middle" fill="#eef2f6" font-family="system-ui,sans-serif" font-size="${Math.round(h * 0.065)}" font-weight="700">${title}</text>
</svg>`;
    fs.writeFileSync(out, svg, scope ? { encoding: "utf8", flag: "wx" } : "utf8");
    return { ok: true, tool: execTool, output: out };
  }

  const projectPath = scope || args.projectPath || fallbackProjectPath;
  if (!projectPath) {
    return { ok: false, tool: execTool, error: "Provide --project <file.cutlane> (or projectPath arg)." };
  }

  const resolved = path.resolve(String(projectPath));
  const doc = JSON.parse(fs.readFileSync(resolved, "utf8"));
  const project = doc.project ?? doc;

  if (execTool === "project.get_state") {
    return {
      ok: true,
      name: project.name,
      fps: project.fps,
      tracks: project.tracks?.length ?? 0,
      assets: project.assets?.length ?? 0,
      clips: (project.clips ?? []).map((c) => ({
        id: c.id,
        label: c.label,
        start: c.start,
        length: c.length,
        scale: c.scale,
        rate: c.rate,
        volume: c.volume,
        keyframes: c.keys?.length ?? 0,
        gradeNodes: (c.grades ?? []).map((g) => g.label || g.id),
      })),
    };
  }

  const targetClip = args.clipId
    ? (project.clips ?? []).find((c) => c.id === args.clipId)
    : (project.clips ?? [])[0];

  let message = "";
  if (execTool === "color.apply_resolve_tree" && targetClip) {
    const stock = String(args.stock || "kodak-2383");
    targetClip.grades = [
      makeGrade("01 Balance / CST"),
      makeGrade("02 Contrast & Pivot", { contrast: 1.12, pivot: 0.44, shadows: -0.04, highlights: -0.04 }),
      makeGrade("03 ColorSlice", { colorBoost: 0.12 }),
      makeGrade(`04 Film: ${stock}`, {
        contrast: 1.18,
        saturation: 1.12,
        filmLook: { stock, blend: 0.85, splitTone: 0.3, halation: 0.25, glow: 0.12, grain: 0.18, vignette: 0.2 },
      }),
    ];
    message = `Applied 4-node Resolve tree (${stock}) to ${targetClip.label}`;
  } else if (execTool === "color.apply_grade" && targetClip) {
    const { projectPath: _p, clipId: _c, ...gradeArgs } = args;
    targetClip.grades = [...(targetClip.grades ?? []), makeGrade("AI CLI Grade", gradeArgs)];
    message = `Appended primary grade node to ${targetClip.label}`;
  } else if (execTool === "timeline.add_keyframe" && targetClip) {
    const rawCh = String(args.channel || "scale");
    const channel = ["x", "y", "scale", "rotation", "opacity"].includes(rawCh) ? rawCh : "scale";
    const at = Math.max(0, Number(args.at ?? 0));
    const defaultVal = channel === "scale" || channel === "opacity" ? 100 : 0;
    const value = Number(args.value ?? defaultVal);
    const existing = [...(targetClip.keys ?? [])];
    const idx = existing.findIndex((k) => Math.abs(k.at - at) < 0.05);
    if (idx >= 0) existing[idx] = { ...existing[idx], [channel]: value };
    else existing.push({ at, [channel]: value });
    existing.sort((a, b) => a.at - b.at);
    targetClip.keys = existing;
    message = `Added ${channel}=${value} keyframe at ${at}s on ${targetClip.label}`;
  } else if (execTool === "timeline.set_transform" && targetClip) {
    for (const k of ["x", "y", "scale", "rotation", "opacity"]) {
      if (args[k] !== undefined) targetClip[k] = Number(args[k]);
    }
    message = `Updated transform on ${targetClip.label}`;
  } else if (execTool === "timeline.set_speed" && targetClip) {
    targetClip.rate = Math.max(0.25, Math.min(4, Number(args.speed ?? args.rate ?? 1)));
    message = `Set speed on ${targetClip.label} to ${targetClip.rate}x`;
  } else if (execTool === "audio.set_volume" && targetClip) {
    targetClip.volume = normalizeVolumePercent(args.volume);
    message = `Set volume on ${targetClip.label} to ${targetClip.volume}%`;
  } else if (execTool === "timeline.move_clip" && targetClip) {
    targetClip.start = Math.max(0, Number(args.start ?? 0));
    message = `Moved ${targetClip.label} to ${targetClip.start}s`;
  } else if (execTool === "timeline.trim_clip" && targetClip) {
    if (args.start !== undefined) targetClip.start = Math.max(0, Number(args.start));
    if (args.duration !== undefined || args.length !== undefined) {
      targetClip.length = Math.max(0.2, Number(args.duration ?? args.length));
    }
    message = `Trimmed ${targetClip.label}`;
  } else if (execTool === "timeline.split_clip" && targetClip) {
    const at = Number(args.at ?? targetClip.start + targetClip.length / 2);
    const offset = at - targetClip.start;
    if (offset <= 0.05 || offset >= targetClip.length - 0.05) {
      return { ok: false, tool: execTool, error: `Split timestamp ${at}s must be strictly inside clip bounds.` };
    }
    const rightLen = targetClip.length - offset;
    const rightClip = {
      ...structuredClone(targetClip),
      id: crypto.randomUUID(),
      start: at,
      source: (targetClip.source ?? 0) + offset * (targetClip.rate ?? 1),
      length: rightLen,
    };
    targetClip.length = offset;
    project.clips.push(rightClip);
    message = `Split ${targetClip.label} at ${at}s`;
  } else if (execTool === "timeline.duplicate_clip" && targetClip) {
    const copy = {
      ...structuredClone(targetClip),
      id: crypto.randomUUID(),
      start: targetClip.start + (targetClip.length ?? 4),
    };
    project.clips.push(copy);
    message = `Duplicated ${targetClip.label}`;
  } else if (execTool === "timeline.delete_clip" && targetClip) {
    project.clips = project.clips.filter((c) => c.id !== targetClip.id);
    message = `Deleted ${targetClip.label}`;
  } else if (execTool === "timeline.add_text_title") {
    const track = project.tracks.find((t) => t.kind === "text") ?? project.tracks.find((t) => t.kind === "video") ?? project.tracks[0];
    if (!track) {
      return { ok: false, tool: execTool, error: "No track available in project." };
    }
    const text = String(args.text || "CUTLANE TITLE");
    const length = Math.max(0.5, Number(args.duration ?? args.length ?? 3.5));
    const start = Math.max(0, Number(args.start ?? 0));
    project.clips.push({
      id: crypto.randomUUID(),
      trackId: track.id,
      label: text.slice(0, 28),
      start,
      source: 0,
      length,
      rate: 1,
      x: Number(args.x ?? 0),
      y: Number(args.y ?? (track.kind === "text" ? 29 : 0)),
      scale: 100,
      rotation: 0,
      opacity: 100,
      volume: 100,
      fit: "contain",
      look: "none",
      effects: [],
      fadeIn: 0,
      fadeOut: 0,
      keys: [],
      text,
      color: String(args.color || "#FFFFFF"),
      fontSize: normalizeFontSize(args),
    });
    message = `Added title "${text}"`;
  } else {
    return { ok: false, tool: execTool, error: `Unsupported tool or missing clip: ${execTool}` };
  }

  fs.writeFileSync(resolved, JSON.stringify(doc, null, 2), "utf8");
  return { ok: true, tool: execTool, message };
}

function runMcpStdioServer(defaultProjectPath) {
  let buffer = Buffer.alloc(0);
  let useContentLengthFraming = false;

  function sendResponse(obj) {
    const payload = JSON.stringify(obj);
    if (useContentLengthFraming) {
      const byteLen = Buffer.byteLength(payload, "utf8");
      process.stdout.write(`Content-Length: ${byteLen}\r\n\r\n${payload}`);
    } else {
      process.stdout.write(`${payload}\n`);
    }
  }

  function handleMessage(msg) {
    if (!msg || typeof msg !== "object") return;
    const { id, method, params } = msg;
    if (method === "notifications/initialized") return;

    if (method === "initialize") {
      sendResponse({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "cutlane-ai-cli", version: "0.29.0" },
        },
      });
      return;
    }

    if (method === "ping") {
      sendResponse({ jsonrpc: "2.0", id, result: {} });
      return;
    }

    if (method === "tools/list") {
      sendResponse({
        jsonrpc: "2.0",
        id,
        result: {
          tools: TOOLS.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
          })),
        },
      });
      return;
    }

    if (method === "tools/call") {
      const toolName = String(params?.name || "");
      const toolArgs = (params?.arguments && typeof params.arguments === "object") ? params.arguments : {};
      let result;
      try {
        result = executeTool(toolName, toolArgs, defaultProjectPath);
      } catch (err) {
        result = { ok: false, tool: toolName, error: err instanceof Error ? err.message : String(err) };
      }
      sendResponse({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          isError: !result.ok,
        },
      });
      return;
    }

    if (id !== undefined) {
      sendResponse({
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    }
  }

  process.stdin.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length > 0) {
      const asText = buffer.toString("utf8");
      if (/^Content-Length:\s*\d+/i.test(asText)) {
        useContentLengthFraming = true;
        const sepIdx = buffer.indexOf("\r\n\r\n");
        if (sepIdx === -1) break;
        const header = buffer.slice(0, sepIdx).toString("utf8");
        const match = header.match(/Content-Length:\s*(\d+)/i);
        if (!match) break;
        const len = Number(match[1]);
        const bodyStart = sepIdx + 4;
        if (buffer.length < bodyStart + len) break;
        const body = buffer.slice(bodyStart, bodyStart + len).toString("utf8");
        buffer = buffer.slice(bodyStart + len);
        try {
          handleMessage(JSON.parse(body));
        } catch {
          // Ignore malformed frame
        }
      } else {
        const nlIdx = buffer.indexOf("\n");
        if (nlIdx === -1) break;
        const line = buffer.slice(0, nlIdx).toString("utf8").trim();
        buffer = buffer.slice(nlIdx + 1);
        if (!line) continue;
        try {
          handleMessage(JSON.parse(line));
        } catch {
          // Ignore malformed line
        }
      }
    }
  });
}

if (process.argv.includes("--stdio")) {
  runMcpStdioServer(argValue("--project"));
} else if (process.argv.includes("--list-tools")) {
  console.log(JSON.stringify({ ok: true, tools: TOOLS.map(({ name, args, description }) => ({ name, args, description })) }, null, 2));
  process.exit(0);
} else {
  const projectPath = argValue("--project");
  const execTool = process.argv.includes("--inspect") ? "project.get_state" : argValue("--exec");
  const rawArgs = argValue("--args") || "{}";
  if (!execTool) {
    console.error(JSON.stringify({ ok: false, error: "Provide --list-tools, --stdio, --inspect, or --exec <tool>" }));
    process.exit(1);
  }
  const args = JSON.parse(rawArgs);
  const result = executeTool(execTool, args, projectPath);
  if (!result.ok) {
    console.error(JSON.stringify(result, null, 2));
    process.exit(1);
  }
  console.log(JSON.stringify(result, null, 2));
}
