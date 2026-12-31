#!/usr/bin/env node
/*
 * version-check.js - did every changed script get a new ?v= in index.html?
 *
 *   node _dev/version-check.js <folder> [<folder> ...] [--from <commit>]
 *
 * A browser keeps a script it has read once. Without a new ?v= people get the new page with the old
 * script. This compares the scripts and style sheets that <folder>/index.html loads with the public
 * version (origin/main, or --from) and prints the ones that changed but kept their number (MISSED).
 * A new number on an unchanged file does no harm: it is only mentioned (same file).
 * Line endings do not count as a change.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const args = process.argv.slice(2), at = args.indexOf("--from");
const from = at < 0 ? "origin/main" : args.splice(at, 2)[1];
if (!args.length) { console.error("usage: node version-check.js <folder> [<folder> ...] [--from <commit>]"); process.exit(2); }

const lf = text => text.replace(/\r\n/g, "\n");
const loaded = html => new Map([...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^":?#]+\.(?:js|css))(?:\?v=([^"]*))?"/g)].map(m => [m[1], m[2] || "none"]));
let missed = 0;

for (const dir of args) {
  const git = (...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
  const say = [];
  let prefix, before;
  try {
    prefix = git("rev-parse", "--show-prefix").trim();
    before = loaded(git("show", `${from}:${prefix}index.html`));
  } catch { console.log(`${dir}: no ${from} to compare with`); continue; }

  for (const [src, version] of loaded(fs.readFileSync(path.join(dir, "index.html"), "utf8"))) {
    const file = path.posix.join(prefix, src);
    if (file.startsWith("..")) continue; // shared with another tool, in a repository of its own
    let old;
    try { old = lf(git("show", `${from}:${file}`)); } catch { continue; } // a new file
    const changed = old !== lf(fs.readFileSync(path.join(dir, src), "utf8")), same = before.get(src) === version;
    if (changed && same) { say.push(`  MISSED     ${src} changed, still ?v=${version}`); missed++; }
    if (!changed && !same) say.push(`  same file  ${src} ?v=${before.get(src)} -> ${version}`);
  }
  console.log(`${dir}: ${say.length ? "\n" + say.join("\n") : "ok"}`);
}
process.exit(missed ? 1 : 0);
