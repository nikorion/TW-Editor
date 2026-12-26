// Completion of filter operators: [ta… gives tag, [tag[x]so… gives sort.
// In the filters of the syntax tree (filter attributes, {{{ }}}, \function
// bodies, <%if %>), or, while their tag or construct is still being typed, in
// what opens one before the cursor.
import { lingo } from "../lingo.js";
import { Completion } from "@codemirror/autocomplete";

import { syntaxTree } from "@codemirror/language";
import { inWikitext } from "../extensions/wikitextEditing.js";

// The opening of a filter that is not closed before the cursor: a filter
// attribute (as in engine/wikitext), {{{, <%if or <%elseif
const OPENING =
  /(?:\s\$?(?:filter|subfilter|names|values|fields)\s*=\s*("""|"|')|(\{\{\{)|(<%\s*(?:if|elseif)\s))/g;

function filterStart(state, pos) {
  for (let n = syntaxTree(state).resolveInner(pos, -1); n; n = n.parent)
    if (n.name === "Filter") return n.from;
  const offset = Math.max(0, pos - 3000);
  const before = state.doc.sliceString(offset, pos);
  let last = null;
  OPENING.lastIndex = 0;
  for (let m; (m = OPENING.exec(before));) last = m;
  if (!last) return null;
  const start = last.index + last[0].length;
  const closer = last[1] || (last[2] ? "}}}" : "%>");
  return before.indexOf(closer, start) < 0 ? offset + start : null;
}

// Where the operator name being typed at the end of a filter starts, if the
// end is in the operator place of a step
function operatorStart(f) {
  const closers = { "[": "]", "{": "}", "<": ">", "(": ")" };
  let i = 0;
  let inRun = false;
  let start = -1;
  while (i < f.length) {
    const c = f[i];
    if (!inRun) {
      if (f.startsWith("[[", i) || c === '"' || c === "'") {
        const close = c === "[" ? "]]" : c;
        const end = f.indexOf(close, i + (c === "[" ? 2 : 1));
        if (end < 0) return null;
        i = end + close.length;
      } else if (c === "[") {
        inRun = true;
        start = ++i;
      } else i++;
      continue;
    }
    if (closers[c]) {
      const end = f.indexOf(closers[c], i + 1);
      if (end < 0) return null;
      i = end + 1;
      start = -1;
    } else if (c === "/") {
      // a regexp operand, up to its unescaped closing /
      const r = /\/(?:\\.|[^/\\])*\/(?:\([^)]*\))?/y;
      r.lastIndex = i;
      const m = r.exec(f);
      if (!m) return null;
      i += m[0].length;
      start = -1;
    } else if (c === "]") {
      inRun = false;
      start = -1;
      i++;
    } else if (c === ",") i++;
    else {
      if (start < 0) start = i;
      i++;
    }
  }
  return inRun && start >= 0 ? start : null;
}

// Functions usable as operators (their name has a dot), in the tiddler and
// in the global definitions
function functionNames(text) {
  const names = new Set();
  const add = (t) => {
    const re = /\\function\s+([^\s(]*\.[^\s(]*)/g;
    for (let m; (m = re.exec(t));) names.add(m[1]);
  };
  add(text);
  for (const title of $tw.wiki.filterTiddlers("[all[shadows+tiddlers]tag[$:/tags/Global]]"))
    add($tw.wiki.getTiddlerText(title) || "");
  return [...names];
}

export default () => (context) => {
  const { state, pos } = context;
  if (!inWikitext(state, pos)) return null;
  const from = filterStart(state, pos);
  if (from === null) return null;
  const filter = state.doc.sliceString(from, pos);
  const start = operatorStart(filter);
  if (start === null) return null;
  let word = filter.slice(start);
  let wordFrom = from + start;
  if (word[0] === "!") {
    word = word.slice(1);
    wordFrom++;
  }
  // a suffix (sort:number) or a mere [ : nothing to complete
  if (word.includes(":") || (!word && !context.explicit)) return null;

  const options = [
    ...Object.keys($tw.wiki.getFilterOperators()).map((label) => ({
      label,
      type: "function",
      detail: lingo("Completion/Operator"),
    })),
    ...functionNames(state.doc.toString()).map((label) => ({
      label,
      type: "function",
      detail: lingo("Completion/Function"),
    })),
  ].map((o) => ({
    ...o,
    boost: 99,
    // with an empty operand, the cursor in it, unless one follows
    apply: (view, _c, a, b) => {
      const next = view.state.doc.sliceString(b, b + 1);
      const operand = /[[{</]/.test(next) ? "" : "[]";
      view.dispatch({
        changes: { from: a, to: b, insert: o.label + operand },
        selection: { anchor: a + o.label.length + (operand ? 1 : 0) },
      });
    },
  }));
  return { from: wordFrom, options, validFor: /^[\w.-]*$/ };
};
