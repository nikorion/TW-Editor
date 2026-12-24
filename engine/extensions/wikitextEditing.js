// Editing helpers for WikiText: closing tags typed for you, and lists that
// continue on Enter and change level with Tab, Shift-Tab and Backspace.
import { Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { getIndentUnit, indentString, syntaxTree } from "@codemirror/language";
import { completionStatus } from "@codemirror/autocomplete";

// Constructs whose text is not WikiText
const NOT_WIKITEXT = new Set([
  "CodeBlock",
  "TypedBlock",
  "InlineCode",
  "CommentBlock",
  "StyleElement",
  "ScriptElement",
  "StyleSheet",
]);

export function inWikitext(state, pos) {
  for (let n = syntaxTree(state).resolveInner(pos, -1); n; n = n.parent)
    if (NOT_WIKITEXT.has(n.name)) return false;
  return true;
}

// ---------- Closing tags ----------

// The attributes of a tag from p to the end of s, the tag still open there:
// skips quoted values, [[…]], {{…}}, <<…>> and `…`; false if the tag ends
// before, or s ends inside a value
function openUpToEnd(s, p) {
  const pairs = [
    ['"""', '"""'],
    ['"', '"'],
    ["'", "'"],
    ["[[", "]]"],
    ["{{", "}}"],
    ["<<", ">>"],
    ["`", "`"],
  ];
  while (p < s.length) {
    if (s[p] === ">") return false;
    const pair = pairs.find(([open]) => s.startsWith(open, p));
    if (pair) {
      const close = s.indexOf(pair[1], p + pair[0].length);
      if (close < 0) return false;
      p = close + pair[1].length;
    } else p++;
  }
  return !s.endsWith("/");
}

// The tag still open at the end of s (its name, where it starts), that a >
// typed there would close
export function tagOpenedAt(s) {
  const name = /<([$a-zA-Z][^\s/>"'=]*)/y;
  // lastIndexOf from -1 would find a < at 0 again
  for (let i = s.lastIndexOf("<"); i >= 0; i = i ? s.lastIndexOf("<", i - 1) : -1) {
    if (s[i - 1] === "<") continue;
    name.lastIndex = i;
    const m = name.exec(s);
    if (m && openUpToEnd(s, i + m[0].length)) return { name: m[1], start: i };
  }
  return null;
}

const escape = (s) => s.replace(/[$.*+?^(){}[\]|\\]/g, "\\$&");

// Whether the text after an opening has a closing left without its opening
function closedAfter(text, open, close) {
  const re = new RegExp(`${open.source}|(${close.source})`, "g");
  let depth = 0;
  for (let m; (m = re.exec(text));) {
    if (m[m.length - 1] === undefined) depth++;
    else if (depth-- === 0) return true;
  }
  return false;
}

const voidElements = () => (typeof $tw !== "undefined" && $tw.config?.htmlVoidElements) || [];

const closeTags = EditorView.inputHandler.of((view, from, to, text) => {
  if (text !== ">" || view.composing || view.state.readOnly) return false;
  const { state } = view;
  if (!state.selection.main.empty || !inWikitext(state, from)) return false;
  const before = state.doc.sliceString(Math.max(0, from - 3000), from);
  const after = state.doc.sliceString(to, to + 20000);
  let closing = null;
  if (/<%\s*if\b[^%]*%$/.test(before)) {
    if (!closedAfter(after, /<%\s*if\b/, /<%\s*endif\s*%>/)) closing = "<%endif%>";
  } else {
    const tag = tagOpenedAt(before)?.name;
    if (
      tag &&
      voidElements().indexOf(tag.toLowerCase()) < 0 &&
      !closedAfter(after, new RegExp(`<${escape(tag)}(?=[\\s>/])`), new RegExp(`</${escape(tag)}>`))
    )
      closing = `</${tag}>`;
  }
  if (!closing) return false;
  view.dispatch(
    state.update({
      changes: { from, to, insert: ">" + closing },
      selection: { anchor: from + 1 },
      userEvent: "input.type",
    }),
  );
  return true;
});

// Enter between an opening and its closing (<$list>|</$list>): the closing
// goes to its own line, the cursor to an indented line between them
const splitTag = ({ state, dispatch }) => {
  const { main } = state.selection;
  if (state.selection.ranges.length > 1 || !main.empty) return false;
  const pos = main.head;
  const line = state.doc.lineAt(pos);
  const before = line.text.slice(0, pos - line.from);
  const after = line.text.slice(pos - line.from);
  if (!/>$/.test(before) || !/^(<\/|<%\s*(else|elseif|endif)\b)/.test(after)) return false;
  if (!inWikitext(state, pos)) return false;
  const base = /^\s*/.exec(line.text)[0];
  const column = base.replace(/\t/g, " ".repeat(state.tabSize)).length;
  const body = indentString(state, column + getIndentUnit(state));
  const insert = `\n${body}\n${base}`;
  dispatch(
    state.update({
      changes: { from: pos, insert },
      selection: { anchor: pos + 1 + body.length },
      scrollIntoView: true,
      userEvent: "input",
    }),
  );
  return true;
};

// ---------- Lists ----------

// Indentation, marker (*, #, ;, :, > and their combinations) and spacing of a
// list line
const LIST = /^(\s*)([*#;:>]+)(\s*)/;

// The list lines of the selection, in WikiText
function listLines(state) {
  const lines = [];
  const seen = new Set();
  for (const r of state.selection.ranges)
    for (let n = state.doc.lineAt(r.from).number; n <= state.doc.lineAt(r.to).number; n++) {
      const line = state.doc.line(n);
      const m = LIST.exec(line.text);
      if (seen.has(n) || !m || !inWikitext(state, line.from + m[1].length + 1)) continue;
      seen.add(n);
      lines.push({ from: line.from, marker: m[2], markerFrom: line.from + m[1].length });
    }
  return lines;
}

// Enter in a list item: a new item at the same level (a ; term is followed by
// a : definition); in an empty item, ends the list
const continueList = ({ state, dispatch }) => {
  const { main } = state.selection;
  if (state.selection.ranges.length > 1 || !main.empty) return false;
  const pos = main.head;
  const line = state.doc.lineAt(pos);
  const m = LIST.exec(line.text);
  if (!m || pos < line.from + m[0].length) return false;
  if (!inWikitext(state, line.from + m[1].length + 1)) return false;
  if (!/\S/.test(line.text.slice(m[0].length))) {
    dispatch(
      state.update({
        changes: { from: line.from, to: line.to, insert: m[1] },
        selection: { anchor: line.from + m[1].length },
        userEvent: "delete",
      }),
    );
    return true;
  }
  const marker = m[2].replace(/;$/, ":");
  const insert = `\n${m[1]}${marker}${m[3] || " "}`;
  dispatch(
    state.update({
      changes: { from: pos, insert },
      selection: { anchor: pos + insert.length },
      scrollIntoView: true,
      userEvent: "input",
    }),
  );
  return true;
};

// Tab: one level deeper, by repeating the last character of the marker
const indentList = ({ state, dispatch }) => {
  const lines = listLines(state);
  if (!lines.length) return false;
  const changes = lines.map((l) => ({
    from: l.markerFrom + l.marker.length,
    insert: l.marker[l.marker.length - 1],
  }));
  dispatch(state.update({ changes, userEvent: "input.indent" }));
  return true;
};

// Shift-Tab: one level up, by removing the last character of the marker
const outdentList = ({ state, dispatch }) => {
  const lines = listLines(state);
  if (!lines.length) return false;
  const changes = lines
    .filter((l) => l.marker.length > 1)
    .map((l) => ({ from: l.markerFrom + l.marker.length - 1, to: l.markerFrom + l.marker.length }));
  if (changes.length) dispatch(state.update({ changes, userEvent: "delete.dedent" }));
  return true;
};

// Backspace just after a marker: one level up; the last level removes the
// marker
const backspaceList = ({ state, dispatch }) => {
  const { main } = state.selection;
  if (state.selection.ranges.length > 1 || !main.empty) return false;
  const pos = main.head;
  const line = state.doc.lineAt(pos);
  const m = /^(\s*)([*#;:>]+)(\s*)$/.exec(line.text.slice(0, pos - line.from));
  if (!m || !inWikitext(state, line.from + m[1].length + 1)) return false;
  const markerEnd = line.from + m[1].length + m[2].length;
  const change =
    m[2].length > 1
      ? { from: markerEnd - 1, to: markerEnd }
      : { from: line.from + m[1].length, to: pos };
  dispatch(state.update({ changes: change, userEvent: "delete.backward" }));
  return true;
};

// ---------- Extension ----------

const unlessCompleting = (command) => (target) =>
  completionStatus(target.state) === "active" ? false : command(target);

export function wikitextEditing(options) {
  const enter = [];
  const extensions = [];
  if (options.closeTags) {
    extensions.push(closeTags);
    enter.push(splitTag);
  }
  if (options.lists) enter.push(continueList);
  const keys = [
    {
      key: "Enter",
      run: (view) =>
        enter.some((c) => unlessCompleting(c)({ state: view.state, dispatch: view.dispatch })),
    },
  ];
  if (options.lists)
    keys.push(
      {
        key: "Tab",
        run: (v) => unlessCompleting(indentList)({ state: v.state, dispatch: v.dispatch }),
      },
      { key: "Shift-Tab", run: (v) => outdentList({ state: v.state, dispatch: v.dispatch }) },
      { key: "Backspace", run: (v) => backspaceList({ state: v.state, dispatch: v.dispatch }) },
    );
  extensions.push(Prec.high(keymap.of(keys)));
  return extensions;
}
