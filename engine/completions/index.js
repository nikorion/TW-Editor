import { syntaxTree } from "@codemirror/language";
import conf from "../config.js";
import { lingo } from "../lingo.js";

import { sourceOf } from "./sources/index.js";

// "name:value" sets a field of the tiddler; a word with a bracket or a quote is WikiText, not a field
const FIELD = /^@?([^\s:()[\]{}<>'"`“”‘’$]+):([^\s()[\]{}<>'"`“”‘’$]+)$/;

function setField(widget, word, field, value) {
  return {
    label: word,
    displayLabel: lingo("Completion/SetField", { field, value }),
    type: "property",
    apply: (view, _, from, to) => {
      view.dispatch({ changes: { from, to, insert: "" } });
      $tw.wiki.setText(widget.editTitle, field, undefined, value);
    },
  };
}

export default (widget, engine) => (context) => {
  // An input method is composing a character
  if (engine.editor?.composing) return null;
  if (syntaxTree(context.state).resolveInner(context.pos).name === "CommentBlock") return null;

  // The word before the cursor
  const line = context.state.doc.lineAt(context.pos);
  const word = /\S*$/.exec(line.text.slice(0, context.pos - line.from))[0];
  if (!word || word.length < conf.minLength()) return null;

  let options = [];
  const source = sourceOf(word);
  const field = FIELD.exec(word);
  if (source) {
    const section = lingo(`Completion/${source.name}/Name`);
    options = source.completions(widget, engine).map((option) => ({ ...option, section }));
  } else if (field && !/^(https?|ftp|mailto|file)$/.test(field[1])) {
    options = [setField(widget, word, field[1], field[2])];
  }
  if (!options.length) return null;

  return {
    from: context.pos - word.length,
    options,
    // The label starts with the trigger, which the label shown leaves out: so do the letters marked
    getMatch: (completion, matched = []) => {
      const shown = completion.displayLabel;
      const offset =
        shown && completion.label.endsWith(shown) ? completion.label.length - shown.length : 0;
      const ranges = [];
      for (let i = 0; i + 1 < matched.length; i += 2)
        if (matched[i + 1] > offset)
          ranges.push(Math.max(0, matched[i] - offset), matched[i + 1] - offset);
      return ranges;
    },
    validFor: /^[\w$]*$/,
  };
};
