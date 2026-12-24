// Completion of the attributes of a widget, in its opening tag: <$list fil…
// The attributes of a JavaScript widget are read from its code (what it asks
// with getAttribute), those of a \widget from its parameters.

import { inWikitext, tagOpenedAt } from "../extensions/wikitextEditing.js";

const ATTRIBUTE = /(?:getAttribute|hasAttribute)\(\s*["']([^"']+)["']/g;
const REQUIRE = /require\(\s*["']([^"']+)["']\s*\)/g;

const moduleSource = (title) => {
  const definition = $tw.modules.titles[title]?.definition;
  return typeof definition === "string" ? definition : definition ? String(definition) : "";
};

export const matches = (re, text, group = 1) => {
  const found = [];
  re.lastIndex = 0;
  for (let m; (m = re.exec(text));) if (m[group] !== undefined) found.push(m[group]);
  return found;
};

// Code of the JavaScript widgets, by widget name ($list…): read once
let jsCode = null;
export function widgetCode() {
  if (jsCode) return jsCode;
  jsCode = {};
  $tw.modules.forEachModuleOfType("widget", (title, exports) => {
    // with the modules it requires, but other widgets (the editor factory of
    // $edit-text, not the base widget)
    let code = moduleSource(title);
    for (const path of matches(REQUIRE, code)) {
      // resolvePath takes a title for a path relative to its folder
      const required = path[0] === "." ? $tw.utils.resolvePath(path, title) : path;
      if ($tw.modules.titles[required]?.moduleType !== "widget") code += moduleSource(required);
    }
    for (const name of Object.keys(exports)) jsCode["$" + name] = code;
  });
  return jsCode;
}

// Attributes of the JavaScript widgets, by widget name
let jsWidgets = null;
function jsWidgetAttributes() {
  if (jsWidgets) return jsWidgets;
  jsWidgets = {};
  const code = widgetCode();
  for (const name of Object.keys(code))
    jsWidgets[name] = [...new Set(matches(ATTRIBUTE, code[name]))];
  return jsWidgets;
}

// Parameter names of a definition: a, b:"default", c
const parameterNames = (list) =>
  list
    .split(/,/)
    .map((p) => p.trim().split(/[\s:]/)[0])
    .filter(Boolean);

// Attributes of a widget, a procedure or macro (the parameters of the one
// that $transclude or $macrocall calls)
function attributesOf(name, text, widget) {
  // defined in the tiddler itself
  const local = new RegExp(
    `\\\\(?:widget|procedure|define|function)\\s+${name.replace(/[$.*+?^(){}[\]|\\]/g, "\\$&")}\\s*\\(([^)]*)\\)`,
  ).exec(text);
  if (local) return parameterNames(local[1]);
  // defined globally
  const info = widget?.getVariableInfo?.(name);
  if (info?.params?.length) return info.params.map((p) => p.name);
  return [];
}

export default (widget) => (context) => {
  const { state, pos } = context;
  const before = state.doc.sliceString(Math.max(0, pos - 3000), pos);
  const word = /(^|\s)([$\w.:-]*)$/.exec(before);
  if (!word) return null;
  const tag = tagOpenedAt(before.slice(0, before.length - word[2].length));
  if (!tag || tag.name[0] !== "$" || !inWikitext(state, pos)) return null;
  if (!word[2] && !context.explicit && !/\s$/.test(before)) return null;

  const text = state.doc.toString();
  const tagText = before.slice(tag.start);
  let names = jsWidgetAttributes()[tag.name] || attributesOf(tag.name, text, widget);
  // the parameters of what $transclude or $macrocall calls
  const called = /\s\$?(?:variable|name)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'>]+))/.exec(tagText);
  if (called && (tag.name === "$transclude" || tag.name === "$macrocall"))
    names = names.concat(attributesOf(called[1] || called[2] || called[3], text, widget));
  // not those already given
  const given = new Set(matches(/\s([$\w.:-]+)\s*=/g, tagText));
  const options = [...new Set(names)]
    .filter((n) => !given.has(n))
    .map((label) => ({
      label,
      type: "property",
      detail: tag.name,
      boost: 99,
      apply: (view, _c, from, to) => {
        const hasValue = view.state.doc.sliceString(to, to + 1) === "=";
        const insert = hasValue ? label : `${label}=""`;
        view.dispatch({
          changes: { from, to, insert },
          selection: { anchor: from + label.length + (hasValue ? 1 : 2) },
        });
      },
    }));
  if (!options.length) return null;
  return { from: pos - word[2].length, options, validFor: /^[$\w.:-]*$/ };
};
