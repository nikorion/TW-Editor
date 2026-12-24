/** Underlines [[xxx]] */
// https://codemirror.net/examples/decoration/
import { EditorView, Decoration } from "@codemirror/view";
import { StateField, StateEffect } from "@codemirror/state";

// State effect addUnderline, which matches [[xx]]
const addUnderline = StateEffect.define({
  map: ({ from, to }, change) => {
    // The whole document
    const text = change.state.sliceDoc(0, change.state.doc.length);

    // Find [[xx]] and extend the range to it
    const regex = /\[\[([^\]]*)\]\]/g;
    let match;
    while ((match = regex.exec(text)) !== null) {
      from = match.index;
      to = from + match[0].length;
    }

    return { from: change.mapPos(from), to: change.mapPos(to) };
  },
});

const underlineMark = Decoration.mark({ class: "cm-underline" });

// State field that holds the underline decorations
const underlineField = StateField.define({
  create() {
    return Decoration.none;
  },
  update(underlines, tr) {
    underlines = underlines.map(tr.changes);
    for (let e of tr.effects)
      if (e.is(addUnderline)) {
        underlines = underlines.update({
          add: [underlineMark.range(e.value.from, e.value.to)],
        });
      }
    return underlines;
  },
  provide: (f) => EditorView.decorations.from(f),
});

// Theme with the style of the underline
const underlineTheme = EditorView.baseTheme({
  ".cm-underline": {
    background: "mediumpurple",
    padding: "0 2px",
    borderRadius: "4px",
    color: "black",
  },
});
// Matches [[xx]] by itself
export function underlineSelectionExt(view) {
  // State effects that add the underline
  const effects = [];
  let match;

  // The whole document
  const text = view.state.doc.toString();

  // Find [[xx]] and underline it
  const regex = /\[\[([^\]]*)\]\]/g;
  while ((match = regex.exec(text)) !== null) {
    effects.push(addUnderline.of({ from: match.index, to: match.index + match[0].length }));
  }

  // No [[xx]]: return false
  if (!effects.length) return false;

  // Add the field and the theme if they are missing
  if (!view.state.field(underlineField, false))
    effects.push(StateEffect.appendConfig.of([underlineField, underlineTheme]));

  // Dispatch the effects, which adds the underline
  view.dispatch({ effects });
  return true;
}
