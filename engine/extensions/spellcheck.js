// Spell checking by the browser. CodeMirror turns it off (spellcheck="false" on
// its content), and with it the extensions that obey this attribute, such as
// LanguageTool. Here it is on for the text of a note, and off again on what is
// not prose: macro calls, widgets, filters, code, addresses.
import { Compartment } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";

import { modes } from "../config.js";
import { isDraft } from "../utils/isDraft.js";
import { CODE_NODES, MODE_STATE_PREFIX, editorMode } from "./proseMode.js";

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

const checked = [EditorView.contentAttributes.of({ spellcheck: "true" }), uncheckedDecorations];

// A system tiddler is mostly code, but may be a text (the readme of a plugin):
// checked in prose mode only, as the prose/code button changes it
function checkedInProse(draft) {
  const compartment = new Compartment();
  const extension = () => (editorMode(draft) === "prose" ? checked : []);
  const watcher = ViewPlugin.define((view) => {
    const onChange = (changes) => {
      if (!changes[MODE_STATE_PREFIX + draft]) return;
      view.dispatch({ effects: compartment.reconfigure(extension()) });
      // Firefox reads the attribute when the editor takes the focus, not when it changes
      if (view.hasFocus) {
        view.contentDOM.blur();
        view.focus();
      }
    };
    $tw.wiki.addEventListener("change", onChange);
    return { destroy: () => $tw.wiki.removeEventListener("change", onChange) };
  });
  return [compartment.of(extension()), watcher];
}

// For the text of a draft only, unless it is a stylesheet
export function spellcheck(mode, widget) {
  const draft = widget?.editTitle;
  if (!PROSE_MODES.has(mode) || widget?.editField !== "text" || !isDraft(draft)) return [];
  const tiddler = $tw.wiki.getTiddler(draft);
  if (tiddler?.hasTag("$:/tags/Stylesheet")) return [];
  const title = String(tiddler?.fields["draft.title"] ?? tiddler?.fields["draft.of"] ?? "");
  return title.startsWith("$:/") ? checkedInProse(draft) : checked;
}
