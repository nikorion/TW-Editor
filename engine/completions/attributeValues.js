// Completion of the value of an attribute, between its quotes: <$link to="Ho…
// The values come from the wiki (titles, fields, variables, classes…) or from
// the code of the widget: its default for the attribute and the values it is
// compared with (mode === "block", case "popup":…).

import { inWikitext, tagOpenedAt } from "../extensions/wikitextEditing.js";
import { matches, widgetCode } from "./widgetAttributes.js";

const escape = (s) => s.replace(/[$.*+?^(){}[\]|\\]/g, "\\$&");
const unique = (list) => [...new Set(list)];

// Values of an attribute read from the code of its widget
const codeValues = {};
function valuesInCode(widget, attribute) {
  const key = widget + " " + attribute;
  if (codeValues[key]) return codeValues[key];
  const code = widgetCode()[widget];
  if (!code) return (codeValues[key] = []);
  // the default: a string, or an expression with one level of parentheses
  const call = `getAttribute\\(\\s*["']${escape(attribute)}["']\\s*(?:,\\s*(?:"([^"]*)"\\s*|'([^']*)'\\s*|[^()]*(?:\\([^()]*\\)[^()]*)*))?\\)`;
  const literal = `(?:"([^"\\n]*)"|'([^'\\n]*)')`;
  const found = [];
  const add = (re, ...groups) => {
    for (const g of groups) found.push(...matches(new RegExp(re, "g"), code, g));
  };
  // its default, and what it is compared with right away
  add(call, 1, 2);
  add(`${call}\\s*[!=]==?\\s*${literal}`, 3, 4);
  // the variable it is kept in, and what that is compared with
  for (const v of unique(
    matches(new RegExp(`([\\w$.]+)\\s*=\\s*(?:[\\w$]+\\.)?${call}`, "g"), code),
  )) {
    const name = `(?:^|[^\\w$.])${escape(v)}(?![\\w$])`;
    add(`${name}\\s*[!=]==?\\s*${literal}`, 1, 2);
    add(`${literal}\\s*[!=]==?\\s*${escape(v)}(?![\\w$.])`, 1, 2);
    // the cases of a switch on it
    const sw = new RegExp(`switch\\s*\\(\\s*${escape(v)}\\s*\\)\\s*\\{`, "g");
    for (let m; (m = sw.exec(code));) {
      let depth = 1;
      let i = sw.lastIndex;
      while (depth && i < code.length) {
        if (code[i] === "{") depth++;
        else if (code[i] === "}") depth--;
        i++;
      }
      const block = code.slice(sw.lastIndex, i);
      found.push(...matches(new RegExp(`case\\s*${literal}\\s*:`, "g"), block, 1));
      found.push(...matches(new RegExp(`case\\s*${literal}\\s*:`, "g"), block, 2));
    }
  }
  const values = unique(found.filter((v) => v && v.length <= 40));
  if (values.indexOf("yes") >= 0 || values.indexOf("no") >= 0) values.push("yes", "no");
  return (codeValues[key] = unique(values));
}

// Messages (tm-…) that the core and the plugins send or handle: read once
let messageList = null;
function messages() {
  if (messageList) return messageList;
  let code = "";
  for (const title of Object.keys($tw.modules.titles)) {
    const definition = $tw.modules.titles[title].definition;
    code += typeof definition === "string" ? definition : definition ? String(definition) : "";
  }
  return (messageList = unique(matches(/["'](tm-[\w-]+)["']/g, code)).sort());
}

// Class names of the stylesheets of the page: read again after a while,
// since the theme can change
let classCache = null;
function classNames() {
  if (classCache && Date.now() - classCache.at < 30000) return classCache.names;
  const names = new Set();
  const read = (rules) => {
    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];
      if (rule.selectorText)
        for (const n of matches(/\.(-?[_a-zA-Z][\w-]*)/g, rule.selectorText)) names.add(n);
      if (rule.cssRules) read(rule.cssRules);
    }
  };
  for (let i = 0; i < document.styleSheets.length; i++) {
    try {
      read(document.styleSheets[i].cssRules);
    } catch {
      // a stylesheet of another origin cannot be read
    }
  }
  classCache = { at: Date.now(), names: [...names].sort() };
  return classCache.names;
}

const titles = () => $tw.wiki.filterTiddlers("[all[tiddlers+shadows]!is[draft]sort[]]");
const fields = () => $tw.wiki.filterTiddlers("[all[tiddlers+shadows]fields[]sort[]]");

// Variables, procedures, macros and functions: visible from the editor, and
// defined in the tiddler itself
function variables(text, widget) {
  const local = matches(/^[ \t]*\\(?:define|procedure|function|widget)\s+([^\s(]+)/gm, text);
  const visible = widget ? $tw.wiki.filterTiddlers("[variables[]]", widget) : [];
  return unique(local.concat(visible));
}

const TITLE_ATTRIBUTES = [
  "tiddler",
  "$tiddler",
  "to",
  "$to",
  "template",
  "editTemplate",
  "story",
  "history",
];
const FIELD_ATTRIBUTES = ["field", "$field"];

const option = (label, detail, type, boost = 0) => ({
  label,
  detail,
  type,
  boost,
});

export default (widget) => (context) => {
  const { state, pos } = context;
  const before = state.doc.sliceString(Math.max(0, pos - 3000), pos);
  const value = /\s([$\w.:-]+)\s*=\s*(?:"([^"\n]*)|'([^'\n]*))$/.exec(before);
  if (!value) return null;
  const tag = tagOpenedAt(before.slice(0, value.index + 1));
  if (!tag || !inWikitext(state, pos)) return null;
  const attribute = value[1];
  const quote = value[2] !== undefined ? '"' : "'";
  const typed = value[2] ?? value[3];
  const from = pos - typed.length;
  const isWidget = tag.name[0] === "$";
  const tagText = before.slice(tag.start);

  // class: the last of the names given
  if (attribute === "class") {
    const word = /[\w-]*$/.exec(typed)[0];
    const given = new Set(typed.slice(0, typed.length - word.length).split(/\s+/));
    const options = classNames()
      .filter((n) => !given.has(n))
      .map((n) => option(n, "class", "class"));
    return options.length ? { from: pos - word.length, options, validFor: /^[\w-]*$/ } : null;
  }
  if (!isWidget) return null;

  let options = [];
  const system = /^\$/.test(typed);
  if (TITLE_ATTRIBUTES.indexOf(attribute) >= 0)
    options = titles().map((t) =>
      option(t, "tiddler", "text", !system && t.startsWith("$:/") ? -1 : 0),
    );
  else if (FIELD_ATTRIBUTES.indexOf(attribute) >= 0)
    options = fields().map((f) => option(f, "field", "property"));
  else if (attribute === "index" || attribute === "$index") {
    const tiddler = /\s\$?tiddler\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(tagText);
    const title = tiddler ? (tiddler[1] ?? tiddler[2]) : widget?.getVariable?.("currentTiddler");
    const data = title ? $tw.wiki.getTiddlerDataCached(title, {}) : {};
    options = Object.keys(data || {}).map((i) => option(i, "index", "property"));
  } else if (
    (attribute === "$variable" && tag.name === "$transclude") ||
    (attribute === "$name" && tag.name === "$macrocall")
  )
    options = variables(state.doc.toString(), widget).map((v) => option(v, "variable", "variable"));
  else if (attribute === "message" || attribute === "$message")
    options = messages().map((m) => option(m, "message", "keyword"));
  else if (attribute === "storyview") {
    const views = [];
    $tw.modules.forEachModuleOfType("storyview", (_t, exports) =>
      views.push(...Object.keys(exports)),
    );
    options = views.map((v) => option(v, "storyview", "keyword"));
  } else if (attribute === "deserializer")
    options = Object.keys($tw.Wiki.tiddlerDeserializerModules || {}).map((d) =>
      option(d, "deserializer", "keyword"),
    );
  else if (attribute === "$type")
    options = Object.keys($tw.config.contentTypeInfo).map((t) => option(t, "type", "keyword"));

  // and the values its widget knows
  const known = new Set(options.map((o) => o.label));
  for (const v of valuesInCode(tag.name, attribute))
    if (!known.has(v)) options.push(option(v, tag.name, "enum", 1));
  if (!options.length) return null;

  // close the value, the cursor after the quote
  for (const o of options)
    o.apply = (view, _c, start, end) => {
      const closed = view.state.doc.sliceString(end, end + 1) === quote;
      const insert = o.label + (closed ? "" : quote);
      view.dispatch({
        changes: { from: start, to: end, insert },
        selection: { anchor: start + o.label.length + 1 },
      });
    };
  return { from, options, validFor: /^[^"'\n]*$/ };
};
