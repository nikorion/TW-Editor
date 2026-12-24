// Colours the pairs of brackets by their depth
// From https://github.com/eriknewland/rainbowbrackets
import { EditorView, Decoration, ViewPlugin } from "@codemirror/view";

// Contrast of 7:1 at least on the backgrounds of GitHub Light and of One Dark
const LIGHT = {
  red: "#a50e1e",
  orange: "#853a00",
  green: "#0b5c1e",
  blue: "#0b3fa8",
  indigo: "#4b1a9e",
  violet: "#8a0f7a",
};
const DARK = {
  red: "#ffb0b0",
  orange: "#ffb870",
  green: "#8fe08f",
  blue: "#9cc4ff",
  indigo: "#ccbdff",
  violet: "#f5a8f0",
};
const COLOURS = Object.keys(LIGHT);
const OPENING = { ")": "(", "]": "[", "}": "{" };

const marks = COLOURS.map((colour) => Decoration.mark({ class: `rainbow-bracket-${colour}` }));

function bracketDecorations(view) {
  const text = view.state.doc.toString();
  const decorations = [];
  const stack = [];
  for (const { 0: char, index } of text.matchAll(/[()[\]{}]/g)) {
    if (!(char in OPENING)) {
      stack.push({ char, index });
      continue;
    }
    const open = stack.pop();
    if (!open || open.char !== OPENING[char]) continue;
    const mark = marks[stack.length % marks.length];
    decorations.push(mark.range(open.index, open.index + 1), mark.range(index, index + 1));
  }
  return Decoration.set(decorations, true);
}

const plugin = ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = bracketDecorations(view);
    }

    update(update) {
      if (update.docChanged) this.decorations = bracketDecorations(update.view);
    }
  },
  { decorations: (value) => value.decorations },
);

const rules = (scope, colours) =>
  Object.entries(colours).map(([name, color]) => [
    `${scope} .rainbow-bracket-${name}, ${scope} .rainbow-bracket-${name} > span`,
    { color },
  ]);

export default function rainbowBrackets() {
  return [
    plugin,
    EditorView.baseTheme(Object.fromEntries([...rules("&light", LIGHT), ...rules("&dark", DARK)])),
  ];
}
