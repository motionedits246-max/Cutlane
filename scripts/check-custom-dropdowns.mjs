import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const violations = [];
function scan(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const url = new URL(entry.name + (entry.isDirectory() ? "/" : ""), dir);
    if (entry.isDirectory()) {
      scan(url);
    } else if (entry.name.endsWith(".tsx")) {
      const path = fileURLToPath(url);
      const file = ts.createSourceFile(path, readFileSync(url, "utf8"), ts.ScriptTarget.Latest, true);
      function visit(node) {
        if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
          ts.isIdentifier(node.tagName) && node.tagName.text === "select") {
          const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
          violations.push(`${path}:${line + 1}`);
        }
        ts.forEachChild(node, visit);
      }
      visit(file);
    }
  }
}
scan(new URL("../src/", import.meta.url));
assert.deepEqual(violations, [], "Use Cutlane's shared Select instead of native dropdowns.");
console.log("All editor dropdowns use Cutlane's custom menus.");
