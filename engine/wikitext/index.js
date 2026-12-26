import { LanguageSupport } from "@codemirror/language";
import { filterLanguage, headingFold, wikitextLanguage } from "./wikitext.js";

export { wikitextTags, wikitextTree, WikitextParser } from "./wikitext.js";

// WikiText as TiddlyWiki parses it (see wikitext.js), without nested languages
export const tiddlywikiLanguage = wikitextLanguage();

// A filter on its own, for a ```tw-filter block
export const tiddlywikiFilterLanguage = filterLanguage();

// codeParser: parser of the code in ``` and $$$ blocks, <style>, <script> and
// style attributes; stylesheet: the text outside WikiText is CSS
export function tiddlywiki(config = {}) {
  const language =
    config.codeParser || config.stylesheet ? wikitextLanguage(config) : tiddlywikiLanguage;
  return new LanguageSupport(language, [headingFold]);
}
