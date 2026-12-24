// Checks of WikiText, kept to what is almost always a mistake: a tag, <%if%>
// or definition left open, a $parameter$ in a body that does not substitute
// it, and a misspelt filter operator.
import { lingo } from "../lingo.js";
import { linter } from "@codemirror/lint";

import { syntaxTree } from "@codemirror/language";

import { inWikitext } from "./wikitextEditing.js";

const child = (node, name) => {
  for (let c = node.firstChild; c; c = c.nextSibling) if (c.name === name) return c;
  return null;
};

// HTML elements that hold content. TiddlyWiki takes any <name> for an
// element, as in a \define whose body is a filter ([<variable>get[text]]):
// only widgets and these are checked.
const HTML_ELEMENTS = new Set(
  (
    "a abbr address article aside audio b bdi bdo blockquote body button canvas " +
    "caption cite code colgroup data datalist dd del details dfn dialog div dl dt " +
    "em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header " +
    "hgroup html i iframe ins kbd label legend li main map mark menu meter nav " +
    "noscript object ol optgroup option output p picture pre progress q rp rt " +
    "ruby s samp script section select slot small span strong style sub summary " +
    "sup svg table tbody td template textarea tfoot th thead time title tr u ul " +
    "var video"
  ).split(" "),
);

// A construct left open: its Unfinished node marks where it ends
function unfinished(state, node) {
  const parent = node.parent;
  if (!parent) return null;
  const text = (n) => state.sliceDoc(n.from, n.to);
  const opening = child(parent, "Tag");
  switch (parent.name) {
    case "Element":
    case "StyleElement":
    case "ScriptElement": {
      if (!opening) return null;
      const name = child(opening, "WidgetName") || child(opening, "TagName");
      const tag = name ? text(name) : "";
      if (tag[0] !== "$" && !HTML_ELEMENTS.has(tag.toLowerCase())) return null;
      return {
        from: opening.from,
        to: opening.to,
        severity: "warning",
        message: lingo("Lint/Tag", { tag }),
      };
    }
    case "Conditional":
      if (!opening) return null;
      return {
        from: opening.from,
        to: opening.to,
        severity: "warning",
        message: lingo("Lint/If"),
      };
    case "Definition": {
      const name = child(parent, "DefinitionName");
      const keyword = child(parent, "PragmaKeyword");
      if (!keyword) return null;
      return {
        from: parent.from,
        to: name ? name.to : keyword.to,
        severity: "warning",
        message: lingo("Lint/Definition", { keyword: text(keyword) }),
      };
    }
    default:
      return null;
  }
}

// $param$ is only replaced in the body of a \define. A $(variable)$ is left
// alone: the text of a \procedure may be a template for the substitute
// operator, which replaces it.
function substitutions(state, diagnostics) {
  const tree = syntaxTree(state);
  const text = state.doc.toString();
  const re = /\$([\w\-]+)\$/g;
  for (let m; (m = re.exec(text));) {
    const from = m.index;
    const to = from + m[0].length;
    const name = m[1];
    if (!inWikitext(state, from + 1)) continue;
    let definition = null;
    for (let n = tree.resolveInner(from + 1, -1); n; n = n.parent)
      if (n.name === "Definition") {
        definition = n;
        break;
      }
    if (!definition) continue;
    const keyword = /^\\(\w+)/.exec(state.sliceDoc(definition.from, definition.from + 12));
    if (!keyword || keyword[1] === "define") continue;
    diagnostics.push({
      from,
      to,
      severity: "warning",
      message: lingo("Lint/Parameter", { parameter: m[0], keyword: "\\" + keyword[1], name }),
      actions: [
        {
          name: lingo("Lint/Write", { text: `<<${name}>>` }),
          apply: (view, from, to) =>
            view.dispatch({ changes: { from, to, insert: `<<${name}>>` } }),
        },
      ],
    });
  }
}

// Edit distance between two names, or more than max
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

// TiddlyWiki reads an unknown operator as a field name ([caption[x]] is
// [field:caption[x]]), and one with a dot as a function. A field that no
// tiddler has yet is still a field: an operator is marked only when it looks
// like a misspelt one (tagg for tag), and is no field of the wiki.
function operators(state, diagnostics) {
  let known = null;
  let fields = null;
  syntaxTree(state).iterate({
    enter: (n) => {
      if (n.name !== "FilterOperator") return;
      const text = state.sliceDoc(n.from, n.to);
      const name = text.replace(/^!/, "").split(":")[0];
      // $param$ of a \define, replaced before the filter is read
      if (!name || name.includes(".") || name.includes("$")) return;
      known ??= Object.keys($tw.wiki.getFilterOperators());
      if (known.includes(name)) return;
      const max = name.length <= 5 ? 1 : 2;
      let best = "";
      let bestDistance = max + 1;
      for (const op of known) {
        const d = distance(name, op, max);
        if (d < bestDistance) [best, bestDistance] = [op, d];
      }
      if (!best) return;
      fields ??= new Set($tw.wiki.filterTiddlers("[all[tiddlers+shadows]fields[]]"));
      if (fields.has(name)) return;
      const from = n.from + (text[0] === "!" ? 1 : 0);
      diagnostics.push({
        from,
        to: from + name.length,
        severity: "warning",
        message: lingo("Lint/Operator", { name, best }),
        actions: [
          {
            name: lingo("Lint/Write", { text: best }),
            apply: (view, from, to) => view.dispatch({ changes: { from, to, insert: best } }),
          },
        ],
      });
    },
  });
}

export const wikitextLint = () =>
  linter((view) => {
    const { state } = view;
    const diagnostics = [];
    syntaxTree(state).iterate({
      enter: (n) => {
        if (n.name !== "Unfinished") return;
        const d = unfinished(state, n.node);
        if (d) diagnostics.push(d);
      },
    });
    substitutions(state, diagnostics);
    operators(state, diagnostics);
    return diagnostics;
  });
