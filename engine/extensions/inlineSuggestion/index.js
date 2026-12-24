import { ViewPlugin, Decoration, WidgetType } from "@codemirror/view";
import { StateEffect, StateField } from "@codemirror/state";

// From https://github.com/saminzadeh/codemirror-extension-inline-suggestion, by Shan Aminzadeh (MIT)
/**
 * @param f callback
 * @param wait milliseconds
 * @param abortValue if has abortValue, promise will reject it if
 * @returns Promise
 */
function debouncePromise(fn, wait, abortValue = undefined) {
  let cancel = () => {
    // do nothing
  };
  // type Awaited<T> = T extends PromiseLike<infer U> ? U : T

  const wrapFunc = (...args) => {
    cancel();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(fn(...args)), wait);
      cancel = () => {
        clearTimeout(timer);
        if (abortValue !== undefined) {
          reject(abortValue);
        }
      };
    });
  };
  return wrapFunc;
}

// Current state of the autosuggestion
const InlineSuggestionState = StateField.define({
  create() {
    return { suggestion: null };
  },
  update(__, tr) {
    const inlineSuggestion = tr.effects.find((e) => e.is(InlineSuggestionEffect));
    if (tr.state.doc)
      if (inlineSuggestion && tr.state.doc == inlineSuggestion.value.doc) {
        return { suggestion: inlineSuggestion.value.text };
      }
    return { suggestion: null };
  },
});

const InlineSuggestionEffect = StateEffect.define();

/**
 * Provides a suggestion for the next word
 */
function inlineSuggestionDecoration(view, prefix) {
  const pos = view.state.selection.main.head;
  const widgets = [];
  const w = Decoration.widget({
    widget: new InlineSuggestionWidget(prefix),
    side: 1,
  });
  widgets.push(w.range(pos));
  return Decoration.set(widgets);
}

class InlineSuggestionWidget extends WidgetType {
  suggestion;
  constructor(suggestion) {
    super();
    this.suggestion = suggestion;
  }
  toDOM() {
    const div = document.createElement("span");
    div.style.opacity = "0.4";
    div.className = "cm-inline-suggestion";
    div.textContent = this.suggestion;
    return div;
  }
}

export const fetchSuggestion = (fetchFn) =>
  ViewPlugin.fromClass(
    class Plugin {
      async update(update) {
        const doc = update.state.doc;
        // Only fetch if the document has changed
        if (!update.docChanged) {
          return;
        }
        const result = await fetchFn(update.state);
        update.view.dispatch({
          effects: InlineSuggestionEffect.of({ text: result, doc: doc }),
        });
      }
    },
  );

const renderInlineSuggestionPlugin = ViewPlugin.fromClass(
  class Plugin {
    decorations;
    constructor() {
      // Empty decorations
      this.decorations = Decoration.none;
    }
    update(update) {
      const suggestionText = update.state.field(InlineSuggestionState)?.suggestion;
      if (!suggestionText) {
        this.decorations = Decoration.none;
        return;
      }
      this.decorations = inlineSuggestionDecoration(update.view, suggestionText);
    }
  },
  {
    decorations: (v) => v.decorations,
  },
);

export function inlineSuggestion(options) {
  const { delay = 500 } = options;
  const fetchFn = debouncePromise(options.fetchFn, delay);
  return [InlineSuggestionState, fetchSuggestion(fetchFn), renderInlineSuggestionPlugin];
}
