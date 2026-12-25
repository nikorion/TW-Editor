// Spell checking by the browser. CodeMirror turns it off (spellcheck="false" on
// its content), and with it the extensions that obey this attribute, such as
// LanguageTool. Here it is on for the text of a note, and off again on what is
// not prose: macro calls, widgets, filters, code, addresses.
import { Decoration, EditorView, ViewPlugin } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";

import { modes } from "../config.js";
import { isDraft } from "../utils/isDraft.js";
import { CODE_NODES } from "./proseMode.js";

// The other types are code
const PROSE_MODES = new Set([modes.tiddlywiki, modes.markdown, modes.xmarkdown, modes.plain]);

const UNCHECKED_NODES = new Set([
  // WikiText
  ...CODE_NODES,
  "Url",
  "StyleClass",
  // Markdown, and the HTML inside it
  "FencedCode",
  "URL",
  "Autolink",
  "HTMLTag",
  "OpenTag",
  "CloseTag",
  "SelfClosingTag",
  "MismatchedCloseTag",
  "ScriptText",
  "StyleText",
]);

const uncheckedMark = Decoration.mark({ attributes: { spellcheck: "false" } });

function decorate(view) {
  const ranges = [];
  const { from, to } = view.viewport;
  syntaxTree(view.state).iterate({
    from,
    to,
    enter(node) {
      if (!UNCHECKED_NODES.has(node.name)) return;
      if (node.to > node.from) ranges.push(uncheckedMark.range(node.from, node.to));
      return false;
    },
  });
  return Decoration.set(ranges, true);
}

const uncheckedDecorations = ViewPlugin.fromClass(
  class {
    decorations;
    constructor(view) {
      this.decorations = decorate(view);
    }
    update(update) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        syntaxTree(update.startState) !== syntaxTree(update.state)
      )
        this.decorations = decorate(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

// For the text of a draft only, unless it is a system tiddler or a stylesheet,
// which are code
export function spellcheck(mode, widget) {
  const draft = widget?.editTitle;
  if (!PROSE_MODES.has(mode) || widget?.editField !== "text" || !isDraft(draft)) return [];
  const tiddler = $tw.wiki.getTiddler(draft);
  const title = String(tiddler?.fields["draft.title"] ?? tiddler?.fields["draft.of"] ?? "");
  if (title.startsWith("$:/") || tiddler?.hasTag("$:/tags/Stylesheet")) return [];
  return [EditorView.contentAttributes.of({ spellcheck: "true" }), uncheckedDecorations];
}
