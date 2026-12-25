import { tiddlywiki, tiddlywikiLanguage } from "./wikitext/index.js";
import completions from "./completions/index.js";
import { html } from "@codemirror/lang-html";
import { json } from "@codemirror/lang-json";
import { css, cssLanguage } from "@codemirror/lang-css";
import conf, { modes } from "./config.js";
import { foldByIndent } from "./extensions/foldByIndent.js";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";

import { javascript } from "@codemirror/lang-javascript";
import { codeLanguage } from "./languages/index.js";

import { Prec } from "@codemirror/state";

import { markdownCheckboxPlugin } from "./extensions/checkTODO.js";
import { proseMode } from "./extensions/proseMode.js";
import { wikitextEditing } from "./extensions/wikitextEditing.js";
import { wikitextLint } from "./extensions/wikitextLint.js";
import { spellcheck } from "./extensions/spellcheck.js";
import widgetAttributes from "./completions/widgetAttributes.js";
import filterOperators from "./completions/filterOperators.js";
import attributeValues from "./completions/attributeValues.js";

const cssStylesParser = cssLanguage.parser.configure({ top: "Styles" });

const dynamicmode = (mode = modes.tiddlywiki, cme, widget, self) => {
  let actionCompletions;

  const options = {
    autocomplete: completions(widget, self),
  };

  // NOTE: the languages of language-data would highlight all markdown code, but add 1 MB to the plugin: only the usual ones are here

  conf.spellcheck() && cme.push(spellcheck(mode, widget));

  switch (mode) {
    case modes.tiddlywiki:
      // NOTE: legacymode is best avoided, it conflicts with some features of cm6

      conf.wikitextMode() &&
        cme.push(
          tiddlywiki({
            // style attributes hold declarations, not a stylesheet
            codeParser: (info) =>
              info === "css-styles" ? cssStylesParser : (codeLanguage(info)?.parser ?? null),
            // a stylesheet tiddler is CSS mixed with WikiText
            stylesheet: $tw.wiki.getTiddler(widget.editTitle)?.hasTag("$:/tags/Stylesheet"),
          }),
        );

      conf.foldByIndent() && cme.push(foldByIndent());
      conf.wikitextMode() && cme.push(proseMode(widget));
      conf.wikitextMode() &&
        cme.push(
          wikitextEditing({
            closeTags: conf.autoCloseTags(),
            lists: conf.listEditing(),
          }),
        );
      conf.wikitextMode() && conf.wikitextLint() && cme.push(wikitextLint());

      actionCompletions = tiddlywikiLanguage.data.of(options);
      conf.widgetAttributeCompletion() &&
        cme.push(Prec.high(tiddlywikiLanguage.data.of({ autocomplete: widgetAttributes(widget) })));
      conf.attributeValueCompletion() &&
        cme.push(Prec.high(tiddlywikiLanguage.data.of({ autocomplete: attributeValues(widget) })));
      conf.filterOperatorCompletion() &&
        cme.push(Prec.high(tiddlywikiLanguage.data.of({ autocomplete: filterOperators() })));

      break;
    case modes.markdown:
    case modes.xmarkdown:
      conf.taskCheckbox() && cme.push(markdownCheckboxPlugin);

      // NOTE: tiddlywikiLanguage was not finished, so only the code blocks of markdown are supported
      cme.push(
        markdown({
          base: markdownLanguage,
          completeHTMLTags: true,
          codeLanguages: codeLanguage,
        }),
      );

      actionCompletions = markdownLanguage.data.of(options);

      break;
    case modes.html:
      cme.push(html({ selfClosingTags: true }));
      break;

    // toggle js boolean value
    case modes.javascript:
      cme.push(javascript());
      break;
    case modes.json:
      cme.push(json());
      break;
    case modes.css:
      cme.push(css());
      break;
    default:
  }

  actionCompletions && cme.push(Prec.high(actionCompletions));
};

export default dynamicmode;
