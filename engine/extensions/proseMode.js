// Prose mode of the WikiText editor: the text in the font of the tiddlers,
// headings larger, superscript and subscript raised or lowered, while the code
// in the text (macro calls, widgets and HTML tags, filters, transclusions,
// pragmas, inline code and code blocks) stays in the code font. Code mode is the
// plain editor. Prose by default (setting editorMode); system tiddlers ($:/)
// open in code; the toolbar button "prose / code" switches the tiddler being
// edited, for the session ($:/temp state, never saved).
import { Compartment } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import conf from "../config.js";

import { isDraft } from "../utils/isDraft.js";

export const MODE_STATE_PREFIX = "$:/temp/nikorion/editor/mode/";
const MODE_CONFIG = "$:/config/nikorion/editor/editorMode";

// Constructs of the WikiText tree (engine/wikitext) that are code inside the
// prose. Tag is the opening or closing tag of an element or widget and the
// <%…%> of a condition, not the text between them.
export const CODE_NODES = new Set([
  "Tag",
  "MacroCall",
  "Transclusion",
  "FilteredTransclusion",
  "InlineCode",
  "CodeBlock",
  "TypedBlock",
  "StyleElement",
  "ScriptElement",
  "Definition",
  "Pragma",
  "Variable",
  "Substitution",
  "Image",
  "Entity",
]);

// The mode of a draft: the one chosen with the button, else code for a system
// tiddler, else the setting
export function editorMode(draftTitle) {
  const chosen = $tw.wiki.getTiddlerText(MODE_STATE_PREFIX + draftTitle);
  if (chosen === "prose" || chosen === "code") return chosen;
  const fields = $tw.wiki.getTiddler(draftTitle)?.fields;
  const title = String(fields?.["draft.title"] ?? fields?.["draft.of"] ?? "");
  if (title.startsWith("$:/")) return "code";
  return conf.editorMode() === "code" ? "code" : "prose";
}

const codeMark = Decoration.mark({ class: "cm-tw-code" });
// Inline code of the text: a class of its own, so that a theme can give it the
// look it has in the tiddler shown
const inlineCodeMark = Decoration.mark({ class: "cm-tw-code cm-tw-inline-code" });
const headingLines = [1, 2, 3, 4, 5, 6].map((level) =>
  Decoration.line({ class: `cm-tw-heading cm-tw-heading${level}` }),
);

function decorate(view) {
  const ranges = [];
  const { doc } = view.state;
  const { from, to } = view.viewport;
  syntaxTree(view.state).iterate({
    from,
    to,
    enter(node) {
      if (node.name === "Heading") {
        let level = 0;
        while (level < 6 && doc.sliceString(node.from + level, node.from + level + 1) === "!")
          level++;
        if (level) ranges.push(headingLines[level - 1].range(doc.lineAt(node.from).from));
        return;
      }
      if (CODE_NODES.has(node.name)) {
        if (node.to > node.from) {
          const mark = node.name === "InlineCode" ? inlineCodeMark : codeMark;
          ranges.push(mark.range(node.from, node.to));
        }
        return false;
      }
    },
  });
  return Decoration.set(ranges, true);
}

const proseDecorations = ViewPlugin.fromClass(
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

// Fonts read when the editor opens: the font of the tiddlers (setting of the
// Vanilla theme, which other themes set too), the code font of the editor
function prose() {
  const textFont =
    $tw.wiki.getTiddlerText("$:/themes/tiddlywiki/vanilla/settings/fontfamily")?.trim() ||
    "inherit";
  const codeFont =
    $tw.wiki.getTiddlerText("$:/themes/tiddlywiki/vanilla/settings/editorfontfamily")?.trim() ||
    conf.fontFamily() ||
    "monospace";
  return [
    EditorView.editorAttributes.of({ class: "cm-tw-prose" }),
    proseDecorations,
    EditorView.theme({
      "&.cm-tw-prose .cm-line": { fontFamily: textFont },
      "&.cm-tw-prose .cm-tw-code": { fontFamily: codeFont },
      "&.cm-tw-prose .cm-tw-heading": { fontWeight: "600" },
      "&.cm-tw-prose .cm-tw-heading1": { fontSize: "1.5em" },
      "&.cm-tw-prose .cm-tw-heading2": { fontSize: "1.35em" },
      "&.cm-tw-prose .cm-tw-heading3": { fontSize: "1.2em" },
      "&.cm-tw-prose .cm-tw-heading4": { fontSize: "1.1em" },
      "&.cm-tw-prose .cm-tw-heading5": { fontSize: "1.05em" },
      // a shift that leaves the height of the line alone
      "&.cm-tw-prose :is(.tok-superscript, .tok-subscript)": {
        position: "relative",
        fontSize: "0.85em",
      },
      "&.cm-tw-prose .tok-superscript": { top: "-0.35em" },
      "&.cm-tw-prose .tok-subscript": { top: "0.25em" },
    }),
  ];
}

// For the text of a draft only: other editors (fields, control panel) stay code
export function proseMode(widget) {
  const draft = widget?.editTitle;
  if (widget?.editField !== "text" || !isDraft(draft)) return [];
  const compartment = new Compartment();
  const extension = (mode) => (mode === "prose" ? prose() : []);
  const watcher = ViewPlugin.define((view) => {
    let current = editorMode(draft);
    const onChange = (changes) => {
      if (!changes[MODE_STATE_PREFIX + draft] && !changes[MODE_CONFIG]) return;
      const now = editorMode(draft);
      if (now === current) return;
      current = now;
      view.dispatch({ effects: compartment.reconfigure(extension(now)) });
    };
    $tw.wiki.addEventListener("change", onChange);
    return { destroy: () => $tw.wiki.removeEventListener("change", onChange) };
  });
  return [compartment.of(extension(editorMode(draft))), watcher];
}
