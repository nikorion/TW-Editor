// Prose mode of the WikiText editor: the text in the font of the tiddlers,
// headings larger, superscript and subscript raised or lowered, @@…@@ highlighted
// or in its own style, while the code
// in the text (macro calls, widgets and HTML tags, filters, transclusions,
// pragmas, inline code and code blocks) stays in the code font. Code mode is the
// plain editor. Prose by default (setting editorMode); system tiddlers ($:/)
// open in code; the toolbar button "prose / code" switches the tiddler being
// edited, for the session ($:/temp state, never saved).
import { Compartment, Prec } from "@codemirror/state";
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
  // the class or the style of a run (@@.note), of a list item or of a table
  "StyleClass",
  "InlineStyle",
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

// A styled run or block, @@…@@, as the note shows it: highlighted when it names neither a class nor a style, else in
// its own style. Same patterns as the rules styleinline and styleblock of TiddlyWiki. A class does nothing here: its
// rules are written for the tiddlers, and may hide or move the text.
const RUN = /^@@((?:[^.\r\n\s:]+:[^\r\n;]+;)+)?(\.[^\r\n\s]+\s+)?/;
const BLOCK = /^(?:@@(?:[^.\r\n\s:]+:[^\r\n;]+;)*(?:\.[^\r\n\s]+)?\r?\n)+/;
// Only what changes the look of the letters: a position or a width would break the lines of the editor
const LOOK = ["color", "background-color", "font-weight", "font-style", "font-size", "font-variant", "text-decoration-line", "text-transform"];
const highlightMark = Decoration.mark({ class: "cm-tw-highlight" });
const looks = new Map();
function lookOf(styles) {
  if (!looks.has(styles)) {
    const { style } = document.createElement("span");
    style.cssText = styles;
    const kept = LOOK.filter((name) => style.getPropertyValue(name)).map((name) => `${name}: ${style.getPropertyValue(name)};`);
    // a background that reads a variable has no colour of its own yet
    const ground = style.getPropertyValue("background");
    if (ground && !style.getPropertyValue("background-color") && !/url\(/i.test(ground)) kept.push(`background: ${ground};`);
    looks.set(styles, kept.join(" "));
  }
  return looks.get(styles);
}
function styled(doc, node, ranges) {
  const text = doc.sliceString(node.from, node.to);
  const head = BLOCK.exec(text)?.[0];
  if (head && doc.lineAt(node.from).from === node.from) {
    const style = lookOf([...head.matchAll(/^@@((?:[^.\r\n\s:]+:[^\r\n;]+;)+)/gm)].map((m) => m[1]).join(""));
    if (!style) return;
    const line = Decoration.line({ attributes: { style } });
    for (let n = doc.lineAt(node.from + head.length).number; n <= doc.lineAt(node.to).number; n++) {
      const { from, to, text: content } = doc.line(n);
      if (from < node.to && to > from && content !== "@@") ranges.push(line.range(from));
    }
    return;
  }
  const run = RUN.exec(text);
  if (!run) return;
  const from = node.from + run[0].length;
  const to = text.length >= run[0].length + 2 && text.endsWith("@@") ? node.to - 2 : node.to;
  if (to <= from) return;
  const style = run[1] && lookOf(run[1]);
  if (style) ranges.push(Decoration.mark({ attributes: { style } }).range(from, to));
  else if (!run[1] && !run[2]) ranges.push(highlightMark.range(from, to));
}

function decorate(view) {
  const ranges = [];
  const runs = [];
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
      if (node.name === "Style") {
        styled(doc, node, runs);
        return;
      }
      // the address of a link that has a text, not shown in the note
      if (node.name === "Url" && node.node.parent?.name === "Link" && node.from - node.node.parent.from > 5) {
        ranges.push(codeMark.range(node.from, node.to));
        return false;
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
  // The indentation, which only code has, keeps the width of the code font
  for (let line = doc.lineAt(from); ; line = doc.line(line.number + 1)) {
    const indent = /^[ \t]+/.exec(line.text)?.[0].length;
    if (indent) ranges.push(codeMark.range(line.from, line.from + indent));
    if (line.to >= to || line.number === doc.lines) break;
  }
  return { code: Decoration.set(ranges, true), runs: Decoration.set(runs, true) };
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
  {
    provide: (value) => [
      EditorView.decorations.of((view) => view.plugin(value)?.decorations.code ?? Decoration.none),
      // around the tokens, which then inherit its colour
      Prec.lowest(EditorView.decorations.of((view) => view.plugin(value)?.decorations.runs ?? Decoration.none)),
    ],
  },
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
      // @@…@@, in the colours of the reading view; inline code keeps its own ground and colour there too
      "&.cm-tw-prose .cm-tw-highlight": {
        backgroundColor: "var(--tpc-highlight-background)",
        color: "var(--tpc-highlight-foreground)",
      },
      "&.cm-tw-prose .cm-tw-highlight :not(.cm-tw-inline-code, .cm-tw-inline-code *)": { color: "inherit" },
      // the selection is drawn under the text, so under this ground: shown by the text itself here
      "&.cm-tw-prose .cm-tw-highlight::selection, &.cm-tw-prose .cm-tw-highlight ::selection": {
        backgroundColor: "color-mix(in srgb, var(--tpc-primary) 35%, transparent) !important",
      },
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

// The text of a draft, with its button; another text only when its <$edit> has mode="prose", for good.
// The other editors (fields, control panel) stay code
export function proseMode(widget) {
  const draft = widget?.editTitle;
  if (widget?.editField !== "text") return [];
  if (!isDraft(draft)) return widget.getAttribute("mode") === "prose" ? prose() : [];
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
