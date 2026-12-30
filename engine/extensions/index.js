import {
  bracketMatching,
  foldGutter,
  syntaxHighlighting,
  languageDataProp,
} from "@codemirror/language";
import { classHighlighter, tagHighlighter, tags } from "@lezer/highlight";
// Kinds that classHighlighter folds into a wider one (a function into a
// variable, a unit into a keyword…), for themes that tell them apart as
// highlight.js does.
const finerHighlighter = tagHighlighter([
  {
    tag: [tags.function(tags.variableName), tags.function(tags.propertyName)],
    class: "tok-function",
  },
  { tag: tags.self, class: "tok-self" },
  { tag: tags.null, class: "tok-null" },
  { tag: tags.unit, class: "tok-unit" },
  { tag: tags.color, class: "tok-color" },
  { tag: tags.modifier, class: "tok-modifier" },
  { tag: tags.operatorKeyword, class: "tok-opkeyword" },
  { tag: tags.tagName, class: "tok-tagname" },
  { tag: tags.attributeName, class: "tok-attribute" },
  { tag: tags.constant(tags.className), class: "tok-pseudo" },
  // WikiText: markup (the '' of bold, the [[ of a link…), widgets, emphasis
  { tag: tags.processingInstruction, class: "tok-mark" },
  { tag: tags.special(tags.tagName), class: "tok-widget" },
  { tag: tags.strikethrough, class: "tok-strikethrough" },
  { tag: tags.monospace, class: "tok-monospace" },
  { tag: wikitextTags.bullet, class: "tok-meta tok-mark tok-bullet" },
  { tag: wikitextTags.bullet2, class: "tok-meta tok-mark tok-bullet tok-bullet2" },
  { tag: wikitextTags.bullet3, class: "tok-meta tok-mark tok-bullet tok-bullet3" },
  { tag: wikitextTags.listNumber, class: "tok-meta tok-mark tok-list-number" },
  { tag: wikitextTags.underline, class: "tok-underline" },
  { tag: wikitextTags.superscript, class: "tok-superscript" },
  { tag: wikitextTags.subscript, class: "tok-subscript" },
]);
// Names the language of each highlighted token (tok-lang-css…): inside a ```
// block or a <script>, the data-language attribute only names the outer one.
const languageHighlighters = Object.entries({
  javascript: javascriptLanguage,
  css: cssLanguage,
  html: htmlLanguage,
  json: jsonLanguage,
  tiddlywiki: tiddlywikiLanguage,
}).map(([name, language]) => ({
  style: () => `tok-lang-${name}`,
  scope: (type) => type.prop(languageDataProp) === language.data,
}));
import { javascriptLanguage } from "@codemirror/lang-javascript";
import { cssLanguage } from "@codemirror/lang-css";
import { htmlLanguage } from "@codemirror/lang-html";
import { jsonLanguage } from "@codemirror/lang-json";
import { tiddlywikiLanguage, wikitextTags } from "../wikitext/index.js";

import setVimKeymap from "../keymap/vim.js";
import { Compartment, EditorState, Prec } from "@codemirror/state";
import { githubLight } from "@uiw/codemirror-theme-github";
import { completeAnyWord, closeBrackets } from "@codemirror/autocomplete";

import { defaultKeymap, indentWithTab } from "@codemirror/commands";

import {
  keymap,
  highlightActiveLine,
  lineNumbers,
  highlightActiveLineGutter,
  placeholder,
  highlightWhitespace,
  highlightTrailingWhitespace,
  EditorView,
  ViewPlugin,
} from "@codemirror/view";

import { vim } from "@replit/codemirror-vim";
import { oneDark } from "@codemirror/theme-one-dark";
import conf from "../config.js";
import { lingo } from "../lingo.js";
import { wordCount } from "./wordCount.js";
import { readingColours } from "./readingColours.js";

import { isDraft } from "../utils/isDraft.js";
import { cmkeymaps } from "../keymap/index.js";
import { linkHoverPreview } from "./wordhover.js";
import { linkExt } from "./linkExt.js";
import { tidExt } from "./tidExt.js";
import { imgExt } from "./imgExt.js";
import rainbowBracketsWithText from "./tiddlerMarkExt.js";
import highlightNewLine from "./newLine.js";

// Tiddlers that decide which colour theme the editor gets.
const SCHEME_TIDDLERS = [
  "$:/palette",
  "$:/info/browser/darkmode",
  "$:/info/darkmode",
  "$:/config/nikorion/editor/oneDark",
  "$:/config/nikorion/editor/followTheme",
  "$:/theme",
];

// Set by a TiddlyWiki theme whose stylesheet colours the tok-* classes, and
// only while it does (e.g. only for the palettes it knows): the "auto" value of
// "Follow the TiddlyWiki theme" looks for it. Same name as in TW-CodeMirror6, so that a theme made
// for one works with the other.
const TOK_COLOURS_PROPERTY = "--codemirror-6-tok-colours";

// yes / no force the choice; auto (default) follows the theme when it says it
// colours the tokens. The listener runs after TiddlyWiki has refreshed the
// stylesheets, so the property already reflects the new palette or theme.
function followTWTheme() {
  const setting = conf.followTheme();
  if (typeof setting === "boolean") return setting;
  return (
    getComputedStyle(document.documentElement).getPropertyValue(TOK_COLOURS_PROPERTY).trim() !== ""
  );
}

// Is the active palette dark? A palette for both schemes ("light dark", e.g. an
// "Auto" palette that follows the system) is dark only while the browser is:
// $:/info/browser/darkmode (TiddlyWiki 5.4+, live), else $:/info/darkmode (older
// versions). In light mode it gets the light theme, like a light palette.
function isDarkMode() {
  const fields = $tw.wiki.getTiddler($tw.wiki.getTiddlerText("$:/palette"))?.fields;
  const scheme = String(fields?.["color-scheme"] ?? "").split(/\s+/);
  const browserDark =
    ($tw.wiki.getTiddlerText("$:/info/browser/darkmode") ??
      $tw.wiki.getTiddlerText("$:/info/darkmode")) === "yes";
  return scheme.includes("dark") && (!scheme.includes("light") || browserDark);
}

// "Follow the TiddlyWiki theme": no colour theme at all, the TiddlyWiki theme
// colours the tok-* classes; only the light/dark flag of CodeMirror's base theme
// (cursor, selection…) follows the palette. Otherwise One Dark or GitHub Light.
function themeKey() {
  const dark = isDarkMode();
  if (followTWTheme()) return dark ? "tw-dark" : "tw-light";
  return conf.oneDark() && dark ? "dark" : "light";
}

function colourTheme(key) {
  switch (key) {
    case "tw-light":
      return [EditorView.darkTheme.of(false), readingColours()];
    case "tw-dark":
      return [EditorView.darkTheme.of(true), readingColours()];
    case "dark":
      return oneDark;
    default:
      return githubLight;
  }
}

// Switches an open editor's colour theme when the palette changes, when the
// system does under an "Auto" palette, or when a theme option is changed.
function followColourScheme() {
  const compartment = new Compartment();
  const watcher = ViewPlugin.define((view) => {
    let current = themeKey();
    const onChange = (changes) => {
      if (!SCHEME_TIDDLERS.some((title) => changes[title])) return;
      const now = themeKey();
      if (now === current) return;
      current = now;
      view.dispatch({ effects: compartment.reconfigure(colourTheme(now)) });
    };
    $tw.wiki.addEventListener("change", onChange);
    return {
      destroy: () => $tw.wiki.removeEventListener("change", onChange),
    };
  });
  return [compartment.of(colourTheme(themeKey())), watcher];
}

export default function updateExtensions(cme, widget) {
  // https://github.com/replit/codemirror-vim/issues/119
  // setup vim cursor style
  cme.push(
    Prec.high(
      EditorView.theme({
        ".cm-fat-cursor": {
          borderRadius: "1px",
          background: "lightblue !important",
        },
        "&:not(.cm-focused) .cm-fat-cursor": {
          // outline: 'solid 1px lightblue !important',
          outline: "none !important",
          background: "none !important",
          color: "transparent !important",
        },
      }),
    ),
  );

  cme.push(followColourScheme());

  // Stable class names on the highlighted tokens (tok-keyword, tok-string,
  // tok-heading…), next to the generated ones of the colour theme, so that a
  // TiddlyWiki theme can colour the syntax from its own stylesheet.
  cme.push(syntaxHighlighting(classHighlighter));
  cme.push(syntaxHighlighting(finerHighlighter));
  languageHighlighters.forEach((highlighter) => cme.push(syntaxHighlighting(highlighter)));

  if (isDraft(widget?.editTitle)) {
    conf.linkPreview() && cme.push(linkHoverPreview);
    conf.wordCount() && cme.push(wordCount());
    conf.lineNumbers() && cme.push(lineNumbers());

    conf.linkIcons() && cme.push(linkExt, tidExt, imgExt);
    conf.highlightNewLine() && cme.push(highlightNewLine);
    cme.push(rainbowBracketsWithText());

    conf.lineNumbers() &&
      conf.foldGutter() &&
      cme.push(
        foldGutter({
          // closedText: '▶',
          // openText: '▼'
        }),
      );

    conf.highlightActiveLine() && cme.push(highlightActiveLineGutter(), highlightActiveLine());
    cme.push(placeholder(String(conf.placeholder()) || lingo("Placeholder")));
    conf.wordCompletion() &&
      cme.push(EditorState.languageData.of(() => [{ autocomplete: completeAnyWord }]));
  }

  if (conf.keymap() === "vim") {
    setVimKeymap(widget);
    cme.push(Prec.high(vim())); // NOTE: not support new Comparement usage
  }
  cme.push(keymap.of([...defaultKeymap]));

  // NOTE: the indent tab comes last, so its precedence is low: prec raises it
  cme.push(Prec.high(cmkeymaps(widget)));

  if (conf.indentWithTab()) {
    cme.push(keymap.of([indentWithTab]));
  }

  conf.highlightTrailingWhitespace() && cme.push(highlightTrailingWhitespace());
  conf.whitespace() && cme.push(highlightWhitespace());
  conf.closeBrackets() && cme.push(closeBrackets());
  conf.bracketMatching() && cme.push(bracketMatching());
}
