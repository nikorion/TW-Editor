import { LanguageSupport } from "@codemirror/language";
import { headingFold, wikitextLanguage } from "./wikitext.js";

export { wikitextTags, wikitextTree, WikitextParser } from "./wikitext.js";

// WikiText as TiddlyWiki parses it (see wikitext.js), without nested languages
export const tiddlywikiLanguage = wikitextLanguage();

// codeParser: parser of the code in ``` and $$$ blocks, <style>, <script> and
// style attributes; stylesheet: the text outside WikiText is CSS
export function tiddlywiki(config = {}) {
  const language =
    config.codeParser || config.stylesheet ? wikitextLanguage(config) : tiddlywikiLanguage;
  return new LanguageSupport(language, [headingFold]);
}
