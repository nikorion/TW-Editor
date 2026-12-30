// Extensions that other plugins bring, as modules of type "nk-editor-extension". Such a module exports
//
//   create(codemirror, widget)   → null, or { extensions, read, write }, all three optional
//     extensions                 extensions of CodeMirror
//     read(text)                 → { text, effects }: what the editor shows for the text of the tiddler
//     write(text, state)         → the text of the tiddler for what the editor shows
//
// codemirror holds the classes of this very editor: a second copy of the packages would not work with it.
import { EditorState, Prec, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, hoverTooltip, showTooltip } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { invertedEffects } from "@codemirror/commands";

const codemirror = {
  Decoration,
  EditorState,
  EditorView,
  Prec,
  StateEffect,
  StateField,
  ViewPlugin,
  WidgetType,
  hoverTooltip,
  invertedEffects,
  showTooltip,
  syntaxTree,
};

export function addOns(widget) {
  const list = [];
  $tw.modules.forEachModuleOfType("nk-editor-extension", (title, module) => {
    const addOn = module.create?.(codemirror, widget);
    if (addOn) list.push(addOn);
  });
  return {
    extensions: list.map((addOn) => addOn.extensions ?? []),
    read(text) {
      const effects = [];
      for (const addOn of list) {
        if (!addOn.read) continue;
        const result = addOn.read(text);
        text = result.text;
        effects.push(...(result.effects ?? []));
      }
      return { text, effects };
    },
    write: (state) =>
      list.reduceRight((text, addOn) => addOn.write?.(text, state) ?? text, state.doc.toString()),
  };
}
