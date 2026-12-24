import { EditorView } from "@codemirror/view";
import conf from "../config.js";

/** Font and size of the text: those of the settings, else the font of the theme */
export default function () {
  const font =
    conf.fontFamily() ||
    $tw.wiki.getTiddlerText("$:/themes/tiddlywiki/vanilla/settings/editorfontfamily") ||
    "monospace";
  return EditorView.theme({
    ".cm-scroller": { fontFamily: font },
    ".cm-tooltip-autocomplete > ul": { fontFamily: `${font} !important` },
    "&.cm-editor": { fontSize: String(conf.fontSize()) },
  });
}
