// Code blocks in the colours of the reading view: the code is analysed by
// highlight.js, the plugin that colours it in the notes, and by TW-Components for
// the words of a shell, when they are there. Two analysers (CodeMirror here,
// highlight.js there) never agree on every word. The parsers of CodeMirror stay
// underneath, for the indentation, the brackets and the completion.
// Only under a theme that colours the classes of highlight.js in the editor.
import { Decoration, EditorView, ViewPlugin } from "@codemirror/view";
import { Prec } from "@codemirror/state";
import { syntaxTree } from "@codemirror/language";

const HIGHLIGHT = "$:/plugins/tiddlywiki/highlight/highlight.js";
const CODE_FRAME = "$:/plugins/nikorion/components/modules/code-frame.js";
// Longer blocks keep the colours of CodeMirror: they are analysed at each key
const LONGEST = 30000;
// Outer classes that stay beside the inner one when both cover the same words, and their name there: a heading
// also has a colour, which would win over that of its marks, so only its weight goes on, under a name of its own
const KEPT = {
  "hljs-meta": "hljs-meta",
  "hljs-strong": "hljs-strong",
  "hljs-emphasis": "hljs-emphasis",
  "hljs-section": "nk-hl-in-section",
  "nk-hl-in-section": "nk-hl-in-section",
};
const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#x27;": "'" };

function load(title) {
  if (!$tw.modules.titles[title]) return null;
  try {
    return $tw.modules.execute(title);
  } catch (e) {
    return null;
  }
}
let library;
function highlighter() {
  if (library === undefined) {
    const module = load(HIGHLIGHT);
    library = module?.getLanguage ? module : (module?.hljs ?? null);
  }
  return library;
}

// [{from, to, class}] of a code, the outer spans first
const cache = new Map();
function spansOf(code, name) {
  const key = `${name}\n${code}`;
  let spans = cache.get(key);
  if (spans) return spans;
  const hljs = highlighter();
  let html = hljs.highlight(code, { language: name, ignoreIllegals: true }).value;
  html = load(CODE_FRAME)?.paintShell?.(html, name) ?? html;
  spans = [];
  const open = [];
  let pos = 0;
  for (const [part] of html.matchAll(/<span class="[^"]*">|<\/span>|&[a-z0-9#]+;|[^<&]+|[<&]/g)) {
    if (part.startsWith("<span")) {
      const span = { from: pos, to: pos, class: part.slice(13, -2) };
      spans.push(span);
      open.push(span);
    } else if (part === "</span>") open.pop().to = pos;
    else pos += (ENTITIES[part] ?? part).length;
  }
  if (pos !== code.length) spans = []; // never colour the wrong words
  // Spans on the same words make one mark: CodeMirror does not keep the order of their nesting.
  // The inner class wins; those of KEPT stay beside it, for they do not only give a colour
  let outer = null;
  spans = spans.filter((span) => {
    if (!outer || outer.from !== span.from || outer.to !== span.to) {
      outer = span;
      return true;
    }
    const kept = outer.class.split(" ").map((name) => KEPT[name]);
    outer.class = [...kept.filter(Boolean), span.class].join(" ");
    return false;
  });
  if (cache.size > 200) cache.clear();
  cache.set(key, spans);
  return spans;
}

const marks = new Map();
function mark(name) {
  if (!marks.has(name)) marks.set(name, Decoration.mark({ class: name }));
  return marks.get(name);
}

function decorate(view) {
  const { doc } = view.state;
  const ranges = [];
  for (const { from, to } of view.visibleRanges)
    syntaxTree(view.state).iterate({
      from,
      to,
      enter(node) {
        if (node.name !== "CodeBlock" && node.name !== "FencedCode") return;
        const first = doc.lineAt(node.from);
        const last = doc.lineAt(node.to);
        const name = /^\s*(?:```|~~~)\s*([^\s{]+)/.exec(first.text)?.[1]?.toLowerCase();
        const end = /^\s*(```|~~~)/.test(last.text) && last.number > first.number ? last.from - 1 : node.to;
        const start = first.to + 1;
        if (!name || end <= start || end - start > LONGEST) return false;
        if (!highlighter()?.getLanguage(name)) return false;
        const block = Decoration.line({ class: `hljs language-${name}` });
        for (let n = first.number + 1; n <= doc.lineAt(end).number; n++) ranges.push(block.range(doc.line(n).from));
        for (const span of spansOf(doc.sliceString(start, end), name))
          for (let at = start + span.from; at < start + span.to;) {
            const stop = Math.min(start + span.to, doc.lineAt(at).to);
            if (stop > at) ranges.push(mark(span.class).range(at, stop));
            at = stop + 1;
          }
        return false;
      },
    });
  return Decoration.set(ranges, true);
}

const plugin = ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = decorate(view);
    }
    update(update) {
      if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state))
        this.decorations = decorate(update.view);
    }
  },
  // around the marks of the parsers of CodeMirror, which the theme makes colourless there
  { provide: (value) => Prec.lowest(EditorView.decorations.of((view) => view.plugin(value)?.decorations ?? Decoration.none)) },
);

export const readingColours = () => plugin;
