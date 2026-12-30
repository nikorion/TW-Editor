# TW-Editor

**English** · [Français](README.fr.md)

![Status](https://img.shields.io/badge/status-experimental-orange)
![TiddlyWiki](https://img.shields.io/badge/TiddlyWiki-%E2%89%A55.4.0-blue)

A TiddlyWiki plugin that replaces the text editor with CodeMirror 6: coloured WikiText, a prose mode, completion, several cursors, search and checks while writing. The interface is in English and in French.

## Overview

- **Prose or code**: a WikiText tiddler looks almost as it will once saved, with larger headings and the font of the text. Only code keeps the code font: macros, widgets, HTML tags, filters, classes and styles.
- **WikiText read as TiddlyWiki reads it**: the colours come from an analysis of the syntax, code blocks and nested filters included.
- **Completion**: links, images, macros, widgets with their attributes and values, filter operators, tags, fields, snippets.
- **Help while writing**: closing tags, list items, folding of sections, warnings on a tag left open or on a misspelt filter operator.
- **Any theme, any palette**: the editor uses the colours of the palette of the wiki. A theme can also colour the syntax itself.

The `readme` tab of the plugin explains how to use it; its settings are in the control panel, Settings tab.

## Installation

**Live demo**: [nikorion.github.io/TW-Editor](https://nikorion.github.io/TW-Editor/), to try the plugin before installing it.

**From the nikorion plugin library** (TiddlyWiki then offers each new version as an update):

1. On [nikorion.github.io/TW-Plugin-Library](https://nikorion.github.io/TW-Plugin-Library/), drag the **nikorion plugin library** button onto your wiki (once per wiki).
2. Open *Control Panel → Plugins → Get more plugins → Open plugin library*, choose the nikorion tab and install **Editor**.

**By hand**: download [`TW-Editor-Plugin.json`](https://nikorion.github.io/TW-Editor/TW-Editor-Plugin.json) and drag it onto your wiki, then reload the page.

It requires TiddlyWiki 5.4.0 or later.

> [!WARNING]
> Do not keep two CodeMirror editors in the same wiki: they would compete for the same tiddlers. Remove the other one first, for example that of oeyoews or that of BurningTreeC.

## Development

Clone [tw-dev](https://github.com/nikorion/tw-dev) next to this repository: `pnpm dev` runs it.

```sh
pnpm install
pnpm engine         # src/editor/modules/engine.min.js, from engine/
pnpm engine:watch   # the same, at each change
pnpm dev            # dev wiki with hot reload; the URL is printed on start
pnpm build          # dist/TW-Editor-Plugin.json and docs/ (demo wiki)
```

`pnpm build` alone needs `TIDDLYWIKI_PLUGIN_PATH`: point it to a folder where `nikorion/editor` leads to `src/editor`.

The dev wiki takes the Folio theme from the local sources of [TW-Themes](https://github.com/nikorion/TW-Themes). The demo does not hold it: it loads the published theme when it opens (`demo/online-theme.tid`), and opens with Vanilla if it cannot.

### Where things are

| Folder | Content |
|---|---|
| `engine/` | JavaScript of the editor, as modules |
| `engine/wikitext/` | Analysis of WikiText |
| `src/editor/` | The plugin, as TiddlyWiki loads it |
| `src/editor/language/` | Texts, one folder per language |
| `wiki/` | Dev wiki and demo |

CodeMirror comes as dozens of npm packages, and TiddlyWiki cannot load them one by one. `scripts/build-engine.cjs` gathers them with `engine/` into a single file. That file is committed: the plugin can be built without it being made again. After a change in `engine/`, run `pnpm engine` and commit both.

### Adding a setting

1. Give its default value in `src/editor/default-config.multids`.
2. Add its name to a group in `src/editor/settings/groups.multids`.
3. If it is not a switch, say so in `src/editor/settings/controls.multids`: `text`, or the list of its choices.
4. Write its `Caption` and its `Hint` in `settings.multids`, in each language.
5. Read it in `engine/` with `conf.<name>()`. `typingPause` is the exception: `src/editor/modules/typing-pause.js` reads it, for it acts on all the text fields of the wiki.

### Adding a language

Copy `src/editor/language/fr-FR/` under the code of the language and translate its files. A text that is missing is shown in English. `phrases.multids` holds the texts of CodeMirror itself, whose names are the English texts.

### Extending the editor from another plugin

A module of type `nk-editor-extension` adds extensions of CodeMirror, and can show a text other than the one the tiddler holds. The head of `engine/extensions/addOns.js` describes what it exports; `src/dev-lingo/modules/editor.js`, in [tw-dev](https://github.com/nikorion/tw-dev), is an example.

### Colouring the syntax from a theme

The editor gives each piece of code a stable class: `tok-keyword`, `tok-heading`, `tok-lang-css`… A theme that styles these classes sets the CSS variable `--codemirror-6-tok-colours` on `:root`. The editor then loads neither One Dark nor GitHub Light.

### Updating CodeMirror

The versions of the packages are fixed in `package.json`. Update them together, run `pnpm engine`, then try the editor: several copies of `@codemirror/state` or `@codemirror/view` would break it, hence the `overrides` of `pnpm-workspace.yaml`.

## Credits

This editor owes its existence to two people, warmly thanked here:

- **oeyoews** wrote the [TiddlyWiki CodeMirror 6 plugin](https://github.com/oeyoews/tiddlywiki-codemirror-6) from which this one is built. A large part of the code in `engine/` is still theirs.
- **BurningTreeC** (Simon Huber) wrote the [first CodeMirror 6 plugin for TiddlyWiki](https://github.com/BurningTreeC/tiddlywiki-codemirror-6), from which that of oeyoews was born, then a [second one](https://github.com/BurningTreeC/tiddlywiki-codemirror-parser), which inspired part of the help with WikiText.

Thanks also to Marijn Haverbeke for [CodeMirror](https://codemirror.net). Developed with assistance from Anthropic Claude for code, review and documentation.

## License

MIT License: see `LICENSE`, which keeps the notices of oeyoews and of Simon Huber. The libraries included are listed in the `license` tab of the plugin.
