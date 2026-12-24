const PREFIX = "$:/plugins/nikorion/editor/language/";
const FALLBACK = "en-GB";

const currentLanguage = () =>
  ($tw.wiki.getTiddlerText("$:/language") || "").split("/").pop() || FALLBACK;

/** A text of src/editor/language, in the language of the wiki, else in English. {name} is replaced
    by the parameter of that name. Read when it is shown, never when a module loads: the language
    can change while the wiki is open. */
export function lingo(key, parameters = {}) {
  const text =
    $tw.wiki.getTiddlerText(`${PREFIX}${currentLanguage()}/${key}`) ??
    $tw.wiki.getTiddlerText(`${PREFIX}${FALLBACK}/${key}`) ??
    key;
  return text.replace(/\{(\w+)\}/g, (all, name) =>
    name in parameters ? String(parameters[name]) : all,
  );
}

/** The texts of CodeMirror itself (search panel, folding…): their English form is their key */
export function phrases() {
  const prefix = `${PREFIX}${currentLanguage()}/Phrases/`;
  const result = {};
  for (const title of $tw.wiki.filterTiddlers(`[all[shadows+tiddlers]prefix[${prefix}]]`))
    result[title.slice(prefix.length)] = $tw.wiki.getTiddlerText(title);
  return result;
}
