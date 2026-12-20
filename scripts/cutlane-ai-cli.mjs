#!/usr/bin/env node
import fs from "node:fs";
import { parseArgs } from "node:util";
import pkg from "../package.json" with { type: "json" };
import { tools, executeTool } from "./agent/runtime.mjs";

import { launchDesktop, callDesktop } from "./agent/windows.mjs";

function runMcpStdioServer(defaultProjectPath, session) {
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
          serverInfo: { name: "cutlane-ai-cli", version: pkg.version },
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
          tools: tools.map((t) => ({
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
        result = session ? callDesktop(session, toolName, toolArgs) : executeTool(toolName, toolArgs, defaultProjectPath);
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

const usage = `Usage: node scripts/cutlane-ai-cli.mjs
  --list-tools
  --project FILE.cutlane --inspect
  --project FILE.cutlane --exec TOOL [--args JSON | --args-file FILE] [--dry-run] [--output COPY.cutlane]
  --project FILE.cutlane --plan FILE.json [--dry-run] [--output COPY.cutlane]
  --launch-desktop Cutlane.exe --session NEW_DIR [--project FILE.cutlane]
  --session DIR --inspect | --exec TOOL [--args JSON] | --plan FILE.json
  --stdio [--project FILE.cutlane | --session DIR]

Use - for stdin with --args-file or --plan. Edits save in place unless you request a dry run or a new sibling copy.
See .agents/skills/cutlane/SKILL.md for examples.`;

function jsonFile(file) {
  return JSON.parse(fs.readFileSync(file === "-" ? 0 : file, "utf8").replace(/^\uFEFF/, ""));
}

function main() {
  const flag = { type: "boolean" }, value = { type: "string" };
  const { values: options } = parseArgs({ options: {
    session: value, "launch-desktop": value, help: { ...flag, short: "h" }, "list-tools": flag, stdio: flag, inspect: flag, project: value,
    exec: value, args: value, "args-file": value, plan: value, "dry-run": flag, output: value,
  } });
  if (options.help) return console.log(usage);
  const modes = ["list-tools", "stdio", "inspect", "exec", "plan", "launch-desktop"].filter(name => options[name] !== undefined);
  if (modes.length !== 1) throw new Error("Choose one command. See --help.");
  const mode = modes[0];
  if (options.args !== undefined && options["args-file"] !== undefined) throw new Error("Specify one source for arguments.");
  if (mode !== "exec" && (options.args !== undefined || options["args-file"] !== undefined))
    throw new Error("Use --args or --args-file with --exec only.");
  if (!["exec", "plan"].includes(mode) && (options["dry-run"] || options.output !== undefined))
    throw new Error("Use --dry-run or --output with an edit.");
  if (options.output !== undefined && !options.output.trim()) throw new Error("Provide a path for --output.");
  if (mode === "launch-desktop") return launchDesktop(options["launch-desktop"], options.session, options.project);
  if (options.session !== undefined && (!options.session.trim() || options.output || options.project))
    throw new Error("Live mode requires a session directory and uses the open project.");
  if (mode === "stdio") return runMcpStdioServer(options.project, options.session);
  if (mode === "list-tools") return console.log(JSON.stringify({ ok: true, tools }, null, 2));

  const tool = mode === "inspect" ? "project.get_state" : mode === "plan" ? "project.apply_edits" : options.exec;
  const args = mode === "plan" ? jsonFile(options.plan) :
    options["args-file"] !== undefined ? jsonFile(options["args-file"]) : JSON.parse(options.args ?? "{}");
  if (options["dry-run"]) args.dryRun = true;
  const result = options.session ? callDesktop(options.session, tool, args) : executeTool(tool, args, options.project, options.output);
  console.log(JSON.stringify(result, null, 2));
}

try {
  main();
} catch (error) {
  console.error(JSON.stringify({ ok: false, error: error.message }));
  process.exitCode = 1;
}
