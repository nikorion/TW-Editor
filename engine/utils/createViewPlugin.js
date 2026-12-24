import { ViewPlugin } from "@codemirror/view";

export default function createViewPlugin(linkDecorator) {
  return ViewPlugin.fromClass(
    class {
      decorations;
      // Attached to the view
      constructor(view) {
        this.decorations = linkDecorator.createDeco(view);
      }

      update(update) {
        if (update.docChanged || update.viewportChanged) {
          this.decorations = linkDecorator.updateDeco(update, this.decorations);
        }
      }
    },

    { decorations: (v) => v.decorations },
  );
}
