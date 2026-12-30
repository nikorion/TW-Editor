// WikiText syntax tree for CodeMirror, built from the parse tree of TiddlyWiki
// itself ($tw.wiki.parseText): the editor sees exactly the constructs that
// TiddlyWiki will render, with the parser rules of the wiki (\rules, rules
// disabled in $:/config/WikiParserRules, rules added by plugins).
//
// TiddlyWiki gives the position of each construct and of the text inside it,
// not of its own syntax: what a construct covers and its children do not is
// its markup (the '' of bold, the <% %> of a condition…), tokenised here with
// the same patterns as the rules of core/modules/parsers/wikiparser/rules.

import { NodeSet, NodeType, Parser, Tree, parseMixed } from "@lezer/common";
import { styleTags, tags as t, Tag } from "@lezer/highlight";
import {
  defineLanguageFacet,
  foldNodeProp,
  foldService,
  indentNodeProp,
  Language,
  languageDataProp,
  syntaxTree,
} from "@codemirror/language";

// Kinds without a tag in @lezer/highlight
export const wikitextTags = {
  underline: Tag.define(),
  superscript: Tag.define(),
  subscript: Tag.define(),
  // Marks of the lists: a bullet for each level, and the numbers. Kinds of marks: whoever does not know them (the
  // highlight.js grammar of TW-Highlight-Languages) sees a mark
  bullet: Tag.define(t.processingInstruction),
  bullet2: Tag.define(t.processingInstruction),
  bullet3: Tag.define(t.processingInstruction),
  listNumber: Tag.define(t.processingInstruction),
};

const names = [
  "Document",
  "Mark",
  "Bullet",
  "Bullet2",
  "Bullet3",
  "ListNumber",
  "CommentBlock",
  "Pragma",
  "Definition",
  "PragmaKeyword",
  "PragmaArgument",
  "DefinitionName",
  "ParameterName",
  "Heading",
  "Bold",
  "Italic",
  "Underline",
  "Superscript",
  "Subscript",
  "Strikethrough",
  "InlineCode",
  "CodeBlock",
  "TypedBlock",
  "CodeLanguage",
  "CodeText",
  "List",
  "Quote",
  "Table",
  "TableHeader",
  "Style",
  "StyleClass",
  "Link",
  "LinkTarget",
  "Url",
  "Image",
  "Transclusion",
  "TiddlerTitle",
  "FieldName",
  "IndexName",
  "FilteredTransclusion",
  "Filter",
  "FilterRunPrefix",
  "FilterOperator",
  "FilterParameter",
  "FilterVariable",
  "FilterTextReference",
  "FilterRegExp",
  "FilterTitle",
  "MacroCall",
  "MacroName",
  "ArgumentName",
  "Conditional",
  "ConditionalKeyword",
  "Element",
  "StyleElement",
  "ScriptElement",
  "TagName",
  "WidgetName",
  "AttributeName",
  "AttributeValue",
  "InlineStyle",
  "EmbeddedText",
  "StyleSheet",
  "Variable",
  "Substitution",
  "Entity",
  "Construct",
  // the opening or closing tag of an element, the <%…%> of a condition: the
  // code around their content (prose mode of the editor)
  "Tag",
  // the end of a construct left open (no closing tag, <%endif%> or \end): an
  // error node, so that a new line at the end of the text goes into it
  "Unfinished",
];

// A value, not a statement: the build marks top-level calls as pure, and a
// bare names.forEach() was dropped by the minifier
const T = names.reduce((ids, name, id) => ((ids[name] = id), ids), {});

const values = (record) => (record ? Object.keys(record).map((key) => record[key]) : []);

const wikitextData = defineLanguageFacet({
  commentTokens: { block: { open: "<!--", close: "-->" } },
  // A closing line, reindented as soon as it is typed
  indentOnInput: /^\s*(<\/[^\s>]*>|<%\s*(?:elseif|else|endif)\b[^%]*%>|\\end\b)$/,
});

// ---------- Indentation ----------

// The line that closes a construct, or starts its next branch: it stays at
// the indentation of the construct
const CLOSER = {
  Element: /^\s*<\//,
  StyleElement: /^\s*<\//,
  ScriptElement: /^\s*<\//,
  Conditional: /^\s*<%\s*(elseif|else|endif)\b/,
  Definition: /^\s*\\end\b/,
};

// End of the line that opens the body of a construct before pos (its opening
// tag, an <%if%>, <%elseif%> or <%else%>, the head of a definition), when
// nothing follows it on its line; null when the construct is inline
function openerEnd(cx) {
  const { node, state, pos } = cx;
  let end = null;
  if (node.name === "Definition") {
    end = state.doc.lineAt(node.from).to;
    if (end > pos) return null;
  } else
    for (let c = node.firstChild; c && c.to <= pos; c = c.nextSibling)
      if (c.name === "Tag") end = c.to;
  if (end === null) return null;
  const rest = state.doc.sliceString(end, Math.min(state.doc.lineAt(end).to, pos));
  return /^\s*$/.test(rest) ? end : null;
}

// Whether a line holds only whitespace, or starts with some
const blank = (text) => !/\S/.test(text);

// Whether the body of a construct is indented: as its first line with
// content, if it has one besides the line being indented
function bodyIndented(cx, from, base) {
  const doc = cx.state.doc;
  const here = doc.lineAt(cx.pos);
  const last = doc.lineAt(cx.node.to).number;
  const closer = CLOSER[cx.node.name];
  for (let n = doc.lineAt(from).number + 1; n <= last; n++) {
    const line = doc.line(n);
    // the line being indented: only what precedes a new line break
    const text = n === here.number ? line.text.slice(0, cx.pos - line.from) : line.text;
    if (blank(text)) continue;
    if (closer.test(line.text)) break;
    return cx.lineIndent(line.from, 1) > base;
  }
  return true;
}

// A construct whose body is on its own lines indents it one unit, unless its
// body is already written flush with it; its closing line keeps the
// indentation of its opening one. An inline construct leaves it to the
// construct around it.
const containerIndent = (cx) => {
  const end = openerEnd(cx);
  if (end === null) return cx.continue();
  const base = cx.lineIndent(cx.node.from, 1);
  if (CLOSER[cx.node.name].test(cx.textAfter)) return base;
  return bodyIndented(cx, end, base) ? base + cx.unit : base;
};

// Elsewhere, a new line keeps the indentation of the line before it
const keepIndent = (cx) => cx.lineIndent(cx.pos, -1);

// ---------- Folding ----------

// Folds a construct from the end of its first line to the end of the line
// before its last one, so that its closing line stays visible.
const foldLines = (node, state) => {
  const first = state.doc.lineAt(node.from);
  const last = state.doc.lineAt(node.to);
  return last.number > first.number + 1
    ? { from: first.to, to: state.doc.line(last.number - 1).to }
    : null;
};

const headingLevel = (state, node) =>
  /^!{0,6}/.exec(state.doc.sliceString(node.from, node.from + 6))[0].length;

// A heading folds its section: up to the next heading of the same or a higher
// level, the next branch or the closing tag of the construct around it, or
// the end of the text
export const headingFold = /* @__PURE__ */ foldService.of((state, lineStart, lineEnd) => {
  let heading = syntaxTree(state).resolveInner(lineEnd, -1);
  while (heading && heading.name !== "Heading") heading = heading.parent;
  if (!heading || heading.from < lineStart) return null;
  const level = headingLevel(state, heading);
  let to = heading.parent ? heading.parent.to : state.doc.length;
  for (let s = heading.nextSibling; s; s = s.nextSibling)
    if (s.name === "Tag" || (s.name === "Heading" && headingLevel(state, s) <= level)) {
      to = s.from;
      break;
    }
  const text = state.doc.sliceString(lineEnd, to);
  to = lineEnd + text.replace(/\s+$/, "").length;
  return to > lineEnd ? { from: lineEnd, to } : null;
});

export const wikitextNodeSet = new NodeSet(
  names.map((name, id) =>
    NodeType.define({
      id,
      name,
      top: id === 0,
      error: name === "Unfinished",
      props: id === 0 ? [[languageDataProp, wikitextData]] : [],
    }),
  ),
).extend(
  styleTags({
    Mark: t.processingInstruction,
    Bullet: wikitextTags.bullet,
    Bullet2: wikitextTags.bullet2,
    Bullet3: wikitextTags.bullet3,
    ListNumber: wikitextTags.listNumber,
    CommentBlock: t.blockComment,
    "PragmaKeyword ConditionalKeyword": t.keyword,
    PragmaArgument: t.atom,
    DefinitionName: t.definition(t.macroName),
    ParameterName: t.definition(t.variableName),
    "Heading/...": t.heading,
    "Bold/... TableHeader/...": t.strong,
    "Italic/...": t.emphasis,
    "Underline/...": wikitextTags.underline,
    "Superscript/...": wikitextTags.superscript,
    "Subscript/...": wikitextTags.subscript,
    "Strikethrough/...": t.strikethrough,
    "InlineCode/...": t.monospace,
    CodeLanguage: t.labelName,
    StyleClass: t.className,
    "Link/... LinkTarget TiddlerTitle FilterTextReference": t.link,
    Url: t.url,
    "FieldName IndexName": t.propertyName,
    FilterRunPrefix: t.operatorKeyword,
    FilterOperator: t.function(t.variableName),
    "FilterParameter FilterTitle AttributeValue": t.string,
    FilterRegExp: t.special(t.string),
    FilterVariable: t.variableName,
    MacroName: t.macroName,
    "ArgumentName AttributeName": t.attributeName,
    TagName: t.tagName,
    WidgetName: t.special(t.tagName),
    "Variable Substitution": t.special(t.variableName),
    Entity: t.atom,
  }),
);

// The same nodes, with what the editor alone needs. Apart, so that a build
// that only colours text (the WikiText grammar of TW-Highlight-Languages)
// leaves the folding and the indentation out.
const editorNodeSet = /* @__PURE__ */ wikitextNodeSet.extend(
  /* @__PURE__ */ foldNodeProp.add({
    "Definition CodeBlock TypedBlock CommentBlock Element StyleElement ScriptElement Conditional Quote Style":
      foldLines,
  }),
  /* @__PURE__ */ indentNodeProp.add({
    Document: keepIndent,
    "Element StyleElement ScriptElement Conditional Definition": containerIndent,
  }),
);

// HTML elements without content nor closing tag (<br>, <img>…)
const VOID_ELEMENTS = () => (typeof $tw !== "undefined" && $tw.config?.htmlVoidElements) || [];

// Attributes whose value is a filter
const FILTER_ATTRIBUTE = /^\$?(filter|subfilter|names|values|fields)$/;

// Parses with the wiki of the page; no tree outside TiddlyWiki or on error.
function parseWikitext(text) {
  if (typeof $tw === "undefined" || !$tw.wiki) return [];
  try {
    return $tw.wiki.parseText("text/vnd.tiddlywiki", text).tree || [];
  } catch (e) {
    return [];
  }
}

// Moves a parse tree by offset (a definition body is parsed on its own)
function shift(nodes, offset, seen = new Set()) {
  for (const node of nodes) {
    for (const item of [node, ...values(node.attributes), ...(node.orderedAttributes || [])]) {
      if (seen.has(item)) continue;
      seen.add(item);
      if (item.start !== undefined) item.start += offset;
      if (item.end !== undefined) item.end += offset;
    }
    shift(node.children || [], offset, seen);
  }
}

// The nodes with a position, those without one replaced by their children
function positioned(nodes) {
  const out = [];
  for (const node of nodes) {
    if (node.start !== undefined && node.end !== undefined) out.push(node);
    else out.push(...positioned(node.children || []));
  }
  return out;
}

// Descendants that start at or after end, outside the range of their parent
function beyond(nodes, end) {
  const out = [];
  for (const node of nodes) {
    if (node.start !== undefined && node.end !== undefined && node.start >= end) out.push(node);
    else out.push(...beyond(node.children || [], end));
  }
  return out;
}

class Builder {
  buffer = [];
  stack = [];
  pos = 0;
  // Plain text is CSS or JavaScript (content of <style>, a stylesheet)
  embedded = false;
  // $param$ and $(variable)$ are substituted (body of a \define)
  substitutions = false;
  // Inside a """…""" value: what it leaves open may be closed by another one
  quoted = false;

  constructor(text, stylesheet) {
    this.text = text;
    this.stylesheet = stylesheet;
  }

  fits(from, to) {
    const limit = this.stack.length ? this.stack[this.stack.length - 1].to : this.text.length;
    return from >= this.pos && to > from && to <= limit;
  }

  leaf(type, from, to) {
    if (!this.fits(from, to)) return;
    this.buffer.push(type, from, to, 4);
    this.pos = to;
  }

  // The end of a construct left open
  unfinished(at) {
    if (this.quoted) return;
    const limit = this.stack.length ? this.stack[this.stack.length - 1].to : this.text.length;
    if (at < this.pos || at > limit) return;
    this.buffer.push(T.Unfinished, at, at, 4);
    this.pos = at;
  }

  node(type, from, to, inner) {
    if (!this.fits(from, to)) return;
    const index = this.buffer.length;
    this.stack.push({ to, index });
    this.pos = from;
    inner();
    this.stack.pop();
    this.buffer.push(type, from, to, this.buffer.length - index + 4);
    this.pos = to;
  }

  // ---------- Sequences of TiddlyWiki nodes ----------

  build() {
    const tree = parseWikitext(this.text);
    const top = () => this.sequence(tree, 0, this.text.length, this.marks);
    if (this.stylesheet) {
      this.embedded = true;
      this.node(T.StyleSheet, 0, this.text.length, top);
    } else top();
  }

  sequence(nodes, from, to, gap) {
    let pos = from;
    // In the order of the text: TiddlyWiki puts the caption of a table first, wherever its row is
    const queue = positioned(nodes).sort((a, b) => a.start - b.start);
    for (let k = 0; k < queue.length; k++) {
      const node = queue[k];
      const start = node.rule === "typedblock" ? this.typedStart(node.start) : node.start;
      const end = Math.min(node.end, to);
      if (start < pos) continue;
      if (start >= to) break;
      if (start > pos) gap(pos, start);
      this.construct(node, end);
      pos = Math.max(pos, end);
      // Children after the node itself (a pragma holds the rest of the text,
      // a list item its sublist): they come next
      const after = beyond(node.children || [], end);
      if (after.length) {
        const rest = queue.splice(k + 1).concat(after);
        rest.sort((a, b) => a.start - b.start);
        queue.push(...rest);
      }
    }
    if (pos < to) gap(pos, to);
  }

  // Children of a node within its own range
  inside(node, type, end, gap = this.marks, from = node.start) {
    this.node(type, node.start, end, () => this.sequence(node.children || [], from, end, gap));
  }

  // `code` or ``co`de``: its marks are the runs of backticks at both ends, and
  // nothing inside is markup (the text child of TiddlyWiki has no position, and
  // the marks of the gaps missed the closing run)
  inlineCode(start, end) {
    const ticks = /^`+/.exec(this.text.slice(start, end))?.[0].length ?? 1;
    this.node(T.InlineCode, start, end, () => {
      this.leaf(T.Mark, start, start + ticks);
      if (end - ticks > start + ticks) this.leaf(T.CodeText, start + ticks, end - ticks);
      this.leaf(T.Mark, end - ticks, end);
    });
  }

  // TiddlyWiki starts a $$$ block at its content: back to its first line
  typedStart(start) {
    const line = this.text.lastIndexOf("\n", start - 2) + 1;
    return this.text.startsWith("$$$", line) ? line : start;
  }

  construct(node, end) {
    const start = node.rule === "typedblock" ? this.typedStart(node.start) : node.start;
    switch (node.rule) {
      case "macrodef":
      case "fnprocdef":
        return this.definition(start, end);
      case "import":
      case "parameters":
      case "rules":
      case "whitespace":
      case "parsermode":
        return this.pragma(start, end);
      case "commentblock":
      case "commentinline":
        return this.leaf(T.CommentBlock, start, end);
      case "heading":
        return this.inside(node, T.Heading, end);
      case "bold":
        return this.inside(node, T.Bold, end);
      case "italic":
        return this.inside(node, T.Italic, end);
      case "underscore":
        return this.inside(node, T.Underline, end);
      case "superscript":
        return this.inside(node, T.Superscript, end);
      case "subscript":
        return this.inside(node, T.Subscript, end);
      case "strikethrough":
        return this.inside(node, T.Strikethrough, end);
      case "codeinline":
        return this.inlineCode(start, end);
      case "codeblock":
        // Blocks shown as tabs by TW-Components: one node for all of them
        if (node.type === "codetabs") {
          for (const block of positioned(node.children || []))
            this.codeBlock(block.start, Math.min(block.end, end));
          return;
        }
        return this.codeBlock(start, end);
      case "typedblock":
        return this.typedBlock(start, end);
      case "list":
        return this.inside(node, T.List, end, this.listMarks);
      case "quoteblock":
        return this.inside(node, T.Quote, end);
      case "table":
        return this.inside(node, T.Table, end, this.tableMarks);
      case "styleblock":
      case "styleinline":
        return this.inside(node, T.Style, end, this.styleMarks);
      case "horizrule":
      case "dash":
        return this.marks(start, end);
      case "entity":
        return this.leaf(T.Entity, start, end);
      case "prettylink":
        return this.link(start, end, 2, T.LinkTarget);
      case "prettyextlink":
        return this.link(start, end, 5, T.Url);
      case "extlink":
        if (node.type !== "element") return this.unlinked(start, end);
        return this.leaf(T.Url, start, end);
      case "syslink":
      case "wikilink":
        if (node.type !== "link") return this.unlinked(start, end);
        return this.leaf(T.LinkTarget, start, end);
      case "wikilinkprefix":
        return this.unlinked(start, end);
      case "image":
        return this.image(node, end);
      case "transcludeinline":
      case "transcludeblock":
        return this.transclusion(start, end);
      case "filteredtranscludeinline":
      case "filteredtranscludeblock":
        return this.filteredTransclusion(start, end);
      case "macrocallinline":
      case "macrocallblock":
        return this.macroCall(start, end);
      case "conditional":
        return this.node(T.Conditional, start, end, () => {
          this.sequence(node.children || [], start, end, this.conditionMarks);
          if (!/<%\s*endif\s*%>$/.test(this.text.slice(start, end))) this.unfinished(end);
        });
      case "html":
        return this.element(node, end);
      case "mvvdisplayinline":
        return this.node(T.Variable, start, end, () => {
          this.leaf(T.Mark, start, start + 2);
          this.leaf(T.Mark, end - 2, end);
        });
      case undefined:
      case "parseblock":
      case "hardlinebreaks":
        if (node.type === "text") return this.plain(start, end);
        if (node.tag === "li") return this.sequence(node.children || [], start, end, this.listMarks);
        if (node.tag === "th") return this.inside(node, T.TableHeader, end);
        return this.sequence(node.children || [], start, end, this.marks);
      default:
        // A rule added by a plugin
        if (node.type === "text") return this.plain(start, end);
        return this.inside(node, T.Construct, end);
    }
  }

  // ---------- Text and markup ----------

  plain(from, to) {
    if (this.embedded) return this.leaf(T.EmbeddedText, from, to);
    if (!this.substitutions) return;
    const re = /\$\([^)\s]+\)\$|\$[\w\-]+\$/g;
    re.lastIndex = from;
    for (let m; (m = re.exec(this.text)) && m.index + m[0].length <= to;)
      this.leaf(T.Substitution, m.index, m.index + m[0].length);
  }

  // Text that a ~ keeps from being a link
  unlinked(from, to) {
    if (this.text[from] === "~") this.leaf(T.Mark, from, from + 1);
  }

  // Markup between the children of a construct; a .class after a mark
  marks = (from, to) => {
    const re = /\S+/g;
    re.lastIndex = from;
    for (let m; (m = re.exec(this.text)) && m.index < to;) {
      const start = m.index;
      const end = Math.min(start + m[0].length, to);
      if (this.text[start] === "\\" && (start === 0 || this.text[start - 1] === "\n")) {
        // A pragma that leaves no node (\whitespace, \parsermode)
        const lineEnd = this.lineEnd(start, to);
        this.pragma(start, lineEnd);
        re.lastIndex = lineEnd;
        continue;
      }
      const word = this.text.slice(start, end);
      const cls = /^[^\w\s.]+(?=\.[^\s.])/.exec(word);
      if (cls) {
        this.leaf(T.Mark, start, start + cls[0].length);
        this.leaf(T.StyleClass, start + cls[0].length, end);
      } else this.leaf(T.Mark, start, end);
    }
  };

  // The mark of a list item: its last character is that of its own level (*# is a number in a bullet list)
  listMarks = (from, to) => {
    const mark = /^[*#;:>]+/.exec(this.text.slice(from, to));
    if (mark && (from === 0 || this.text[from - 1] === "\n")) {
      const last = mark[0].at(-1);
      const end = from + mark[0].length;
      if (last === "*") this.leaf([T.Bullet, T.Bullet2, T.Bullet3][Math.min(mark[0].length, 3) - 1], from, end);
      else if (last === "#") this.leaf(T.ListNumber, from, end);
      // A class after the mark: *.done
      const cls = /^\.[^\s]+/.exec(this.text.slice(end, to));
      if (cls && this.pos === end) this.leaf(T.StyleClass, end, end + cls[0].length);
    }
    this.marks(Math.max(from, this.pos), to);
  };

  // Cell separators, merges (<, >, ~), vertical alignment (^ and ,), the
  // h/f/c/k of a row; the class names of a |class|k row
  tableMarks = (from, to) => {
    const re = /[|<>~^,!]+(?:[hfck](?=\s|$))?|[^\s|]+/g;
    re.lastIndex = from;
    for (let m; (m = re.exec(this.text)) && m.index < to;)
      this.leaf(
        /^[|<>~^,!]/.test(m[0]) ? T.Mark : T.StyleClass,
        m.index,
        Math.min(m.index + m[0].length, to),
      );
  };

  // @@ marks, styles and classes of a styled run or block
  styleMarks = (from, to) => {
    const re = /@@|[^@\s]+(?:[ \t]+[^@\s]+)*/g;
    re.lastIndex = from;
    for (let m; (m = re.exec(this.text)) && m.index < to;)
      this.trimmed(
        m[0] === "@@" ? T.Mark : T.StyleClass,
        m.index,
        Math.min(m.index + m[0].length, to),
      );
  };

  // <%if filter%>, <%elseif filter%>, <%else%>, <%endif%>
  conditionMarks = (from, to) => {
    const re = /<%\s*(if|elseif|else|endif)\b([\s\S]*?)%>/g;
    re.lastIndex = from;
    let pos = from;
    for (let m; (m = re.exec(this.text)) && m.index < to;) {
      const start = m.index;
      const word = this.text.indexOf(m[1], start + 2);
      const close = start + m[0].length - 2;
      if (close + 2 > to) break;
      this.marks(pos, start);
      this.node(T.Tag, start, close + 2, () => {
        this.leaf(T.Mark, start, start + 2);
        this.leaf(T.ConditionalKeyword, word, word + m[1].length);
        this.filter(word + m[1].length, close);
        this.leaf(T.Mark, close, close + 2);
      });
      pos = close + 2;
    }
    this.marks(pos, to);
  };

  lineEnd(from, to) {
    const end = this.text.indexOf("\n", from);
    return end < 0 || end > to ? to : end;
  }

  skipSpace(from, to) {
    while (from < to && /\s/.test(this.text[from])) from++;
    return from;
  }

  // A trimmed leaf
  trimmed(type, from, to) {
    from = this.skipSpace(from, to);
    while (to > from && /\s/.test(this.text[to - 1])) to--;
    this.leaf(type, from, to);
  }

  // ---------- Pragmas and definitions ----------

  pragma(from, to) {
    const end = this.lineEnd(from, to);
    const m = /\\([\w-]+)/y;
    m.lastIndex = from;
    const word = m.exec(this.text);
    if (!word) return this.leaf(T.Mark, from, end);
    this.node(T.Pragma, from, end, () => {
      const after = from + word[0].length;
      this.leaf(T.PragmaKeyword, from, after);
      switch (word[1]) {
        case "import":
          return this.filter(after, end);
        case "parameters": {
          const open = this.text.indexOf("(", after);
          const close = this.text.lastIndexOf(")", end);
          if (open < 0 || open > end || close < open) return;
          this.leaf(T.Mark, open, open + 1);
          this.parameters(open + 1, close);
          this.leaf(T.Mark, close, close + 1);
          return;
        }
        case "end":
          return this.trimmed(T.DefinitionName, after, end);
        case "rules": {
          const re = /\S+/g;
          re.lastIndex = after;
          for (let m; (m = re.exec(this.text)) && m.index < end;)
            if (/^(only|except)$/.test(m[0]))
              this.leaf(T.PragmaArgument, m.index, m.index + m[0].length);
          return;
        }
        default:
          return this.trimmed(T.PragmaArgument, after, end);
      }
    });
  }

  // \define, \procedure, \function, \widget
  definition(from, to) {
    const head = /\\(define|procedure|function|widget)[ \t]+([^(\s]+)[ \t]*/y;
    head.lastIndex = from;
    const m = head.exec(this.text);
    if (!m) return this.pragma(from, to);
    this.node(T.Definition, from, to, () => {
      const nameStart = this.text.indexOf(m[2], from + m[1].length + 1);
      this.leaf(T.PragmaKeyword, from, from + m[1].length + 1);
      this.leaf(T.DefinitionName, nameStart, nameStart + m[2].length);
      let pos = from + m[0].length;
      if (this.text[pos] === "(") {
        const close = this.closingParenthesis(pos + 1, to);
        this.leaf(T.Mark, pos, pos + 1);
        this.parameters(pos + 1, close);
        this.leaf(T.Mark, close, close + 1);
        pos = close + 1;
      }
      const lineEnd = this.lineEnd(pos, to);
      let bodyStart = this.skipSpace(pos, lineEnd);
      let bodyEnd = to;
      let open = false;
      if (bodyStart === lineEnd) {
        // On the next lines, up to \end
        bodyStart = Math.min(lineEnd + 1, to);
        const lastLine = this.text.lastIndexOf("\n", to - 1) + 1;
        if (/^\s*\\end\b/.test(this.text.slice(lastLine, to)))
          bodyEnd = Math.max(bodyStart, lastLine);
        else open = true;
      } else bodyEnd = lineEnd;
      if (m[1] === "function") this.filter(bodyStart, bodyEnd);
      else this.body(bodyStart, bodyEnd, m[1] === "define");
      if (bodyEnd < to) this.pragma(this.skipSpace(bodyEnd, to), to);
      if (open) this.unfinished(to);
    });
  }

  closingParenthesis(from, to) {
    for (let i = from; i < to; i++) {
      const c = this.text[i];
      if (c === ")" || c === "\n") return i;
      if (c === '"' || c === "'") {
        const end = this.text.indexOf(c, i + 1);
        if (end < 0) return to;
        i = end;
      }
    }
    return to;
  }

  // Parameters of a definition: name, name:"default", name="default"
  parameters(from, to) {
    const re =
      /\s*([^\s:=,()"']+)(?:\s*([:=])\s*("""[\s\S]*?"""|"[^"]*"|'[^']*'|\[\[[^\]]*\]\]|[^"'\s,)]+))?\s*,?/y;
    re.lastIndex = from;
    for (let m; re.lastIndex < to && (m = re.exec(this.text));) {
      const name = this.text.indexOf(m[1], m.index);
      this.leaf(T.ParameterName, name, name + m[1].length);
      if (m[2]) {
        const sep = this.text.indexOf(m[2], name + m[1].length);
        this.leaf(T.Mark, sep, sep + 1);
        const value = this.text.indexOf(m[3], sep + 1);
        this.leaf(T.AttributeValue, value, value + m[3].length);
      }
    }
  }

  // Body of a definition, parsed as WikiText on its own
  body(from, to, substitutions) {
    if (to <= from) return;
    const tree = parseWikitext(this.text.slice(from, to));
    shift(tree, from);
    const saved = this.substitutions;
    this.substitutions = substitutions;
    this.sequence(tree, from, to, this.marks);
    this.substitutions = saved;
  }

  // ---------- Code ----------

  codeBlock(from, to) {
    // After the language, or at once, what TW-Components reads: attributes, a system, {lines}
    const open = /```(?:([\w./+-]*)([ \t]+[^`\r\n]*)?|([\w-]+=[^`\r\n]+))\r?\n/y;
    open.lastIndex = from;
    const m = open.exec(this.text);
    if (!m) return this.marks(from, to);
    const language = m[1] || "";
    const info = from + 3 + language.length;
    this.fenced(T.CodeBlock, from, to, 3, language, m[0].length, "```", undefined, () =>
      this.codeInfo(info, info + (m[2] || m[3] || "").length),
    );
  }

  // The rest of the opening line of a code block: attributes (title="file",
  // color=blue, title={{!!file}}…), {2,5-7}, and the name of the system, any
  // words
  codeInfo(from, to) {
    const re =
      /((?:language|system|title|lines|color))([ \t]*=[ \t]*)("[^"]*"|'[^']*'|\{\{\{.*?\}\}\}|\{\{[^}]*\}\}|<<.*?>>|[^\s"'<>`=]+)|\{[\d,\s-]+\}|[^\s{]+|\{/y;
    let system = -1;
    let last = from;
    const flush = () => {
      if (system >= 0) this.leaf(T.PragmaArgument, system, last);
      system = -1;
    };
    for (let pos = from; pos < to;) {
      if (/\s/.test(this.text[pos])) {
        pos++;
        continue;
      }
      re.lastIndex = pos;
      const m = re.exec(this.text);
      const end = Math.min(re.lastIndex, to);
      if (m[1]) {
        flush();
        const value = pos + m[1].length + m[2].length;
        this.leaf(T.AttributeName, pos, pos + m[1].length);
        this.leaf(T.Mark, pos + m[1].length, value);
        const quote = /^["']/.test(m[3]) ? 1 : 0;
        // A language given that way colours the code too
        if (m[1] === "language" && end - value > 2 * quote) {
          if (quote) this.leaf(T.Mark, value, value + 1);
          this.leaf(T.CodeLanguage, value + quote, end - quote);
          if (quote) this.leaf(T.Mark, end - 1, end);
        } else this.leaf(T.AttributeValue, value, end);
      } else if (m[0].length > 1 && m[0][0] === "{") {
        flush();
        this.leaf(T.AttributeValue, pos, end);
      } else {
        if (system < 0) system = pos;
        last = end;
      }
      pos = end;
    }
    flush();
  }

  typedBlock(from, to) {
    const open = /\$\$\$([^ >\r\n]*)(?: *(>) *([^ \r\n]+))?\r?\n/y;
    open.lastIndex = from;
    const m = open.exec(this.text);
    if (!m) return;
    this.fenced(T.TypedBlock, from, to, 3, m[1], m[0].length, "$$$", m[3]);
  }

  // A block of code: mark, language, content, closing mark
  fenced(type, from, to, markLength, language, headLength, closing, renderType, info) {
    this.node(type, from, to, () => {
      this.leaf(T.Mark, from, from + markLength);
      const langEnd = from + markLength + language.length;
      if (language) this.leaf(T.CodeLanguage, from + markLength, langEnd);
      info?.();
      if (renderType) {
        const arrow = this.text.indexOf(">", langEnd);
        this.leaf(T.Mark, arrow, arrow + 1);
        const render = this.text.indexOf(renderType, arrow);
        this.leaf(T.PragmaArgument, render, render + renderType.length);
      }
      const start = from + headLength;
      let end = to;
      while (end > start && /\s/.test(this.text[end - 1])) end--;
      const closed =
        this.text.slice(end - closing.length, end) === closing &&
        (end - closing.length === start || this.text[end - closing.length - 1] === "\n");
      const contentEnd = closed ? end - closing.length : to;
      this.leaf(T.CodeText, start, contentEnd);
      if (closed) this.leaf(T.Mark, contentEnd, end);
    });
  }

  // ---------- Links, images, transclusions ----------

  // [[label|target]], [ext[label|url]]
  link(from, to, openLength, target) {
    this.node(T.Link, from, to, () => {
      this.leaf(T.Mark, from, from + openLength);
      const close = this.text.endsWith("]]", to) ? to - 2 : to;
      const bar = this.text.indexOf("|", from + openLength);
      if (bar >= 0 && bar < close) {
        this.leaf(T.Mark, bar, bar + 1);
        this.trimmed(target, bar + 1, close);
      } else this.trimmed(target, from + openLength, close);
      this.leaf(T.Mark, close, to);
    });
  }

  // [img width=20 class="a" [tooltip|source]]
  image(node, to) {
    const from = node.start;
    this.node(T.Image, from, to, () => {
      this.leaf(T.Mark, from, from + 4);
      let pos = from + 4;
      const record = node.attributes || {};
      const attributes = Object.keys(record)
        .filter((name) => name !== "tooltip" && name !== "source")
        .map((name) => record[name])
        .filter((a) => a.start !== undefined && a.end !== undefined && a.start >= pos)
        .sort((a, b) => a.start - b.start);
      for (const a of attributes) {
        this.attribute(a.start, a.end, false);
        pos = a.end;
      }
      const open = this.text.indexOf("[", pos);
      if (open < 0 || open >= to) return;
      this.leaf(T.Mark, open, open + 1);
      const close = this.text.endsWith("]]", to) ? to - 2 : to;
      const bar = this.text.indexOf("|", open);
      const source = bar >= 0 && bar < close ? bar + 1 : open + 1;
      if (source > open + 1) this.leaf(T.Mark, bar, bar + 1);
      this.trimmed(T.LinkTarget, source, close);
      this.leaf(T.Mark, close, to);
    });
  }

  // {{title!!field##index||template|param|param}}
  transclusion(from, to) {
    this.node(T.Transclusion, from, to, () => {
      this.leaf(T.Mark, from, from + 2);
      let close = this.text.indexOf("}}", from + 2);
      if (close < 0 || close > to) close = to;
      this.reference(from + 2, close);
      this.marks(close, to);
    });
  }

  // title!!field##index||template|param… of a transclusion
  reference(from, to) {
    const bar = this.text.indexOf("|", from);
    const refEnd = bar < 0 || bar > to ? to : bar;
    const field = /!!|##/g;
    field.lastIndex = from;
    const f = field.exec(this.text);
    if (f && f.index < refEnd) {
      this.trimmed(T.TiddlerTitle, from, f.index);
      this.leaf(T.Mark, f.index, f.index + 2);
      this.trimmed(f[0] === "!!" ? T.FieldName : T.IndexName, f.index + 2, refEnd);
    } else this.trimmed(T.TiddlerTitle, from, refEnd);
    this.templateAndParameters(refEnd, to);
  }

  // ||template|param|param
  templateAndParameters(from, to) {
    let pos = from;
    if (this.text.startsWith("||", pos) && pos < to) {
      this.leaf(T.Mark, pos, pos + 2);
      const bar = this.text.indexOf("|", pos + 2);
      const end = bar < 0 || bar > to ? to : bar;
      this.trimmed(T.TiddlerTitle, pos + 2, end);
      pos = end;
    }
    while (pos < to && this.text[pos] === "|") {
      this.leaf(T.Mark, pos, pos + 1);
      const bar = this.text.indexOf("|", pos + 1);
      pos = bar < 0 || bar > to ? to : bar;
    }
  }

  // {{{ filter |tooltip||template }}width:height;}.class
  filteredTransclusion(from, to) {
    this.node(T.FilteredTransclusion, from, to, () => {
      this.leaf(T.Mark, from, from + 3);
      let close = this.text.indexOf("}}", from + 3);
      if (close < 0 || close > to) close = to;
      const bar = this.text.indexOf("|", from + 3);
      const filterEnd = bar < 0 || bar > close ? close : bar;
      this.filter(from + 3, filterEnd);
      if (filterEnd < close && !this.text.startsWith("||", filterEnd)) {
        // |tooltip
        this.leaf(T.Mark, filterEnd, filterEnd + 1);
        const next = this.text.indexOf("||", filterEnd + 1);
        this.templateAndParameters(next < 0 || next > close ? close : next, close);
      } else this.templateAndParameters(filterEnd, close);
      this.leaf(T.Mark, close, Math.min(close + 2, to));
      const brace = this.text.indexOf("}", close + 2);
      if (brace >= 0 && brace < to) {
        this.leaf(T.Mark, brace, brace + 1);
        this.marks(brace + 1, to);
      }
    });
  }

  // ---------- Filters ----------

  filter(from, to) {
    from = this.skipSpace(from, to);
    let end = to;
    while (end > from && /\s/.test(this.text[end - 1])) end--;
    if (end <= from) return;
    this.node(T.Filter, from, end, () => {
      const text = this.text;
      let i = from;
      while (i < end) {
        i = this.skipSpace(i, end);
        if (i >= end) break;
        // Run prefix: + - ~ = => or :name:suffix
        if (text.startsWith("=>", i) && i + 2 < end && !/\s/.test(text[i + 2])) {
          this.leaf(T.FilterRunPrefix, i, i + 2);
          i += 2;
        } else if ("+-~=".includes(text[i]) && i + 1 < end && !/\s/.test(text[i + 1])) {
          this.leaf(T.FilterRunPrefix, i, i + 1);
          i++;
        } else if (text[i] === ":") {
          const m = /:[\w-]+(?::[\w,-]*)*/y;
          m.lastIndex = i;
          const p = m.exec(text);
          if (p) {
            this.leaf(T.FilterRunPrefix, i, i + p[0].length);
            i += p[0].length;
          }
        }
        // [[title]], but not [[title]operator[…]], whose first ] is alone
        const bracket = text.startsWith("[[", i) ? text.indexOf("]", i + 2) : -1;
        const steps = bracket >= 0 && bracket + 1 < end && text[bracket + 1] !== "]";
        if (text.startsWith("[[", i) && !steps) {
          const close = text.indexOf("]]", i + 2);
          const stop = close < 0 || close > end ? end : close;
          this.leaf(T.Mark, i, i + 2);
          this.leaf(T.FilterTitle, i + 2, stop);
          this.leaf(T.Mark, stop, Math.min(stop + 2, end));
          i = stop + 2;
        } else if (text[i] === "[") {
          i = this.filterSteps(i, end);
        } else if (text[i] === '"' || text[i] === "'") {
          const close = text.indexOf(text[i], i + 1);
          const stop = close < 0 || close >= end ? end : close + 1;
          this.leaf(T.FilterTitle, i, stop);
          i = stop;
        } else {
          const m = /[^\s\[\]]+/y;
          m.lastIndex = i;
          const w = m.exec(text);
          const stop = w ? Math.min(i + w[0].length, end) : i + 1;
          if (w) this.leaf(T.FilterTitle, i, stop);
          i = stop;
        }
      }
    });
  }

  // [!operator:suffix[param]<variable>(multi-valued variable){text reference}/regexp/(flags)…]
  filterSteps(from, end) {
    const text = this.text;
    this.leaf(T.Mark, from, from + 1);
    let i = from + 1;
    while (i < end) {
      if (text[i] === "]") {
        this.leaf(T.Mark, i, i + 1);
        return i + 1;
      }
      const op = /!?[^\s\[\]{<(\/]*/y;
      op.lastIndex = i;
      const name = op.exec(text)[0];
      if (name) this.leaf(T.FilterOperator, i, i + name.length);
      i += name.length;
      // Operands, separated by commas
      const before = i;
      let operand = true;
      while (operand && i < end) {
        const c = text[i];
        const closing = c === "[" ? "]" : c === "{" ? "}" : c === "<" ? ">" : c === "(" ? ")" : "";
        if (closing) {
          const close = text.indexOf(closing, i + 1);
          const stop = close < 0 || close >= end ? end : close;
          this.leaf(T.Mark, i, i + 1);
          this.leaf(
            c === "[" ? T.FilterParameter : c === "{" ? T.FilterTextReference : T.FilterVariable,
            i + 1,
            stop,
          );
          this.leaf(T.Mark, stop, Math.min(stop + 1, end));
          i = stop + 1;
        } else if (c === "/") {
          const re = /\/(?:\\.|[^\/\\])*\/(?:\([^)]*\))?/y;
          re.lastIndex = i;
          const r = re.exec(text);
          const stop = r ? Math.min(i + r[0].length, end) : end;
          this.leaf(T.FilterRegExp, i, stop);
          i = stop;
        } else {
          operand = false;
          break;
        }
        if (text[i] === ",") i++;
        else operand = false;
      }
      if (i < end && text[i] !== "]" && !name && i === before) {
        // Not a filter step: leave it plain
        i++;
      }
    }
    return end;
  }

  // ---------- Macro calls, elements, attributes ----------

  // <<name param:"value" name=value>>
  macroCall(from, to) {
    this.node(T.MacroCall, from, to, () => {
      this.leaf(T.Mark, from, from + 2);
      const name = /[^\s>"'=]+/y;
      name.lastIndex = from + 2;
      const n = name.exec(this.text);
      let pos = from + 2;
      if (n) {
        this.leaf(T.MacroName, pos, pos + n[0].length);
        pos += n[0].length;
      }
      const close = this.text.endsWith(">>", to) ? to - 2 : to;
      while (pos < close) {
        const next = this.argument(pos, close, true);
        if (next <= pos) break;
        pos = next;
      }
      this.leaf(T.Mark, close, to);
    });
  }

  // name="value", name:value, or a value alone; returns where it ends
  argument(from, to, call, html = false) {
    let pos = this.skipSpace(from, to);
    if (pos >= to) return to;
    const named = call ? /([^\s>"'=:]+)\s*([:=])\s*/y : /([^\s\/>"'=]+)\s*(?:(=)\s*)?/y;
    named.lastIndex = pos;
    const m = named.exec(this.text);
    let name = "";
    if (m && pos + m[0].length <= to && (m[2] || !call)) {
      name = m[1];
      this.leaf(call ? T.ArgumentName : T.AttributeName, pos, pos + name.length);
      if (m[2]) {
        const sep = this.text.indexOf(m[2], pos + name.length);
        this.leaf(T.Mark, sep, sep + 1);
      }
      pos += m[0].length;
      if (!m[2]) return pos;
    }
    return this.value(pos, to, name, html);
  }

  attribute(from, to, html) {
    this.argument(from, to, false, html);
  }

  // A value: "…", '…', """…""", [[…]], {{…}}, {{{…}}}, <<…>>, `…`, bare
  value(from, to, name, html) {
    const text = this.text;
    const find = (close, start) => {
      const i = text.indexOf(close, start);
      return i < 0 || i + close.length > to ? to : i + close.length;
    };
    for (const [open, close] of [
      ['"""', '"""'],
      ["```", "```"],
      ["{{{", "}}}"],
      ["{{", "}}"],
      ["<<", ">>"],
      ["[[", "]]"],
      ['"', '"'],
      ["'", "'"],
      ["`", "`"],
    ]) {
      if (!text.startsWith(open, from)) continue;
      const end = find(close, from + open.length);
      if (open === "{{{") this.filteredTransclusion(from, end);
      else if (open === "{{") this.transclusion(from, end);
      else if (open === "<<") this.macroCall(from, end);
      else if (open === "`" || open === "```") this.substituted(from, end, open.length);
      else if (FILTER_ATTRIBUTE.test(name) && open !== "[[")
        this.node(T.AttributeValue, from, end, () =>
          this.filter(from + open.length, end - close.length),
        );
      else if (html && name === "style" && open !== "[[")
        this.node(T.AttributeValue, from, end, () =>
          this.leaf(T.InlineStyle, from + open.length, end - close.length),
        );
      else if (open === '"""')
        this.node(T.AttributeValue, from, end, () => {
          const closed = end >= from + 6 && text.endsWith(close, end);
          this.quotedWikitext(from + 3, closed ? end - 3 : end);
        });
      else this.leaf(T.AttributeValue, from, end);
      return end;
    }
    const bare = /[^\s>"'=]+/y;
    bare.lastIndex = from;
    const m = bare.exec(text);
    const end = m ? Math.min(from + m[0].length, to) : from;
    if (FILTER_ATTRIBUTE.test(name))
      this.node(T.AttributeValue, from, end, () => this.filter(from, end));
    else this.leaf(T.AttributeValue, from, end);
    return end;
  }

  // The text of a """…""" value, most often WikiText given to a macro or a widget
  quotedWikitext(from, to) {
    const { embedded, quoted } = this;
    this.embedded = false;
    this.quoted = true;
    this.body(from, to, this.substitutions);
    this.embedded = embedded;
    this.quoted = quoted;
  }

  // `text with $(variable)$ and ${ filter }$`
  substituted(from, to, quote) {
    this.node(T.AttributeValue, from, to, () => {
      const re = /\$\(([^)\s]+)\)\$|\$\{([\s\S]+?)\}\$/g;
      re.lastIndex = from + quote;
      for (let m; (m = re.exec(this.text)) && m.index + m[0].length <= to;) {
        if (m[1]) this.leaf(T.Substitution, m.index, m.index + m[0].length);
        else {
          this.leaf(T.Mark, m.index, m.index + 2);
          this.filter(m.index + 2, m.index + m[0].length - 2);
          this.leaf(T.Mark, m.index + m[0].length - 2, m.index + m[0].length);
        }
      }
    });
  }

  // <tag attributes>content</tag>, <$widget …/>
  element(node, to) {
    const from = node.start;
    const nameMatch = /<([^\s\/>"'=]+)/y;
    nameMatch.lastIndex = from;
    const m = nameMatch.exec(this.text);
    if (!m) return this.inside(node, T.Construct, to);
    const tag = m[1];
    const nameType = tag[0] === "$" ? T.WidgetName : T.TagName;
    const type = tag === "style" ? T.StyleElement : tag === "script" ? T.ScriptElement : T.Element;
    this.node(type, from, to, () => {
      const nameEnd = from + 1 + tag.length;
      const attributes = (node.orderedAttributes || values(node.attributes))
        .filter((a) => a.start !== undefined && a.end !== undefined && a.start >= nameEnd)
        .sort((a, b) => a.start - b.start);
      const pos = attributes.reduce((p, a) => Math.max(p, a.end), nameEnd);
      const open = /\s*(\/?>)/y;
      open.lastIndex = pos;
      const o = open.exec(this.text);
      const openEnd = o ? Math.min(pos + o[0].length, to) : Math.min(pos, to);
      this.node(T.Tag, from, openEnd, () => {
        this.leaf(T.Mark, from, from + 1);
        this.leaf(nameType, from + 1, nameEnd);
        for (const a of attributes) this.attribute(a.start, Math.min(a.end, to), tag[0] !== "$");
        if (o) this.leaf(T.Mark, openEnd - o[1].length, openEnd);
      });
      if (!o || o[1] === "/>") return;
      const closeTag = `</${tag}>`;
      const closeStart = this.text.endsWith(closeTag, to) ? to - closeTag.length : to;
      const saved = this.embedded;
      if (type !== T.Element) this.embedded = true;
      this.sequence(node.children || [], openEnd, closeStart, this.marks);
      this.embedded = saved;
      if (closeStart < to)
        this.node(T.Tag, closeStart, to, () => {
          this.leaf(T.Mark, closeStart, closeStart + 2);
          this.leaf(nameType, closeStart + 2, to - 1);
          this.leaf(T.Mark, to - 1, to);
        });
      else if (VOID_ELEMENTS().indexOf(tag) < 0) this.unfinished(to);
    });
  }
}

// Builds the tree of a text, its positions from its first character
export function wikitextTree(text, stylesheet = false, nodeSet = wikitextNodeSet) {
  const builder = new Builder(text, stylesheet);
  builder.build();
  return Tree.build({
    buffer: builder.buffer,
    nodeSet,
    topID: T.Document,
    length: text.length,
  });
}

// The same for a filter on its own, without the WikiText that holds one: a ```tw-filter block, here and
// in TW-Highlight-Languages
export function filterTree(text, nodeSet = wikitextNodeSet) {
  const builder = new Builder(text, false);
  builder.filter(0, text.length);
  return Tree.build({
    buffer: builder.buffer,
    nodeSet,
    topID: T.Document,
    length: text.length,
  });
}

class WholeParse {
  parsedPos;
  stoppedAt = null;
  from;
  to;

  // build: the tree of a text
  constructor(input, ranges, build) {
    this.input = input;
    this.build = build;
    this.from = ranges[0].from;
    this.to = ranges[ranges.length - 1].to;
    this.parsedPos = this.from;
  }

  advance() {
    const text = this.input.read(this.from, this.to);
    const tree = this.build(text);
    this.parsedPos = this.to;
    return tree;
  }

  stopAt(pos) {
    this.stoppedAt = pos;
  }
}

const languageOf = (node, input) => {
  const lang = node.node.getChild("CodeLanguage");
  return lang ? input.read(lang.from, lang.to).trim().toLowerCase() : "";
};

export class WikitextParser extends Parser {
  wrapper;

  constructor(config = {}) {
    super();
    this.config = config;
    const codeParser = config.codeParser;
    this.wrapper = codeParser
      ? parseMixed((node, input) => {
          let info = "";
          let overlay = "EmbeddedText";
          switch (node.name) {
            case "CodeBlock":
            case "TypedBlock":
              info = languageOf(node, input);
              overlay = "CodeText";
              break;
            case "StyleElement":
            case "StyleSheet":
              info = "css";
              break;
            case "ScriptElement":
              info = "javascript";
              break;
            case "InlineStyle": {
              const parser = codeParser("css-styles");
              return parser ? { parser } : null;
            }
            default:
              return null;
          }
          const parser = info ? codeParser(info) : null;
          return parser ? { parser, overlay: (child) => child.name === overlay } : null;
        })
      : null;
  }

  createParse(input, fragments, ranges) {
    const parse = new WholeParse(input, ranges, (text) =>
      wikitextTree(text, !!this.config.stylesheet, editorNodeSet),
    );
    return this.wrapper ? this.wrapper(parse, input, fragments, ranges) : parse;
  }
}

class FilterParser extends Parser {
  createParse(input, fragments, ranges) {
    return new WholeParse(input, ranges, (text) => filterTree(text, editorNodeSet));
  }
}

// A filter on its own
export function filterLanguage() {
  return new Language(wikitextData, new FilterParser(), [], "tw-filter");
}

// The WikiText language, with the nested languages and options of config
export function wikitextLanguage(config = {}) {
  return new Language(wikitextData, new WikitextParser(config), [], "tiddlywiki");
}
