#!/usr/bin/env node
"use strict";

// Builds src/editor/modules/engine.min.js from engine/ and from the packages of CodeMirror. The built file
// is committed: neither the CI nor the users of the plugin need to build it. With --watch, builds it
// again at each change of engine/.

const path = require("path");
const esbuild = require("esbuild");

const ROOT = path.join(__dirname, "..");
const { version } = require(path.join(ROOT, "node_modules", "@codemirror", "view", "package.json"));

const options = {
  absWorkingDir: ROOT,
  entryPoints: ["engine/index.js"],
  outfile: "src/editor/modules/engine.min.js",
  bundle: true,
  minify: true,
  format: "cjs",
  platform: "browser",
  target: "es2020",
  charset: "utf8",
  legalComments: "none",
  // Modules of TiddlyWiki, found when the plugin runs
  external: ["$:/*"],
  logLevel: "info",
  banner: {
    js: [
      "/*\\",
      "title: $:/plugins/nikorion/editor/modules/engine.min.js",
      "type: application/javascript",
      "module-type: library",
      "\\*/",
      `/*! Built from engine/ and CodeMirror 6 (@codemirror/view ${version}), MIT: see the licence tab of the plugin */`,
    ].join("\n"),
  },
};

if (process.argv.includes("--watch")) esbuild.context(options).then((context) => context.watch());
else esbuild.buildSync(options);
