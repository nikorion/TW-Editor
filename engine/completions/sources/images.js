const type = "namespace";
const delimiter = "[img[";
// TODO: add /settings to jump setup tiddler
// Without this special label, the position of the cursor would need an apply function of its own, which is less flexible: https://github.com/BurningTreeC/tiddlywiki-codemirror-6/blob/6ed53e8624b12cf2c09187f4f5fdcdd5960889c3/plugins/tiddlywiki-codemirror-6/engine.js#L327-L346C3
function snippets() {
  // $:/core/icon can only be transcluded, the img syntax does not work with it
  //  [all[tiddlers+shadows]tag[$:/tags/Image]!prefix[$:/core]]
  const allImageTiddlers = $tw.wiki.filterTiddlers("[!is[system]is[image]]");

  return allImageTiddlers.map((title) => ({
    label: delimiter + title,
    displayLabel: title,
    type,
    boost: title.startsWith("$") ? 0 : 1,
    info: () => {
      const imagePreview = document.createElement("div");
      imagePreview.className = "cm-image-preview";
      const imageHTML = $tw.wiki.renderTiddler("text/html", title);
      imagePreview.innerHTML = imageHTML;
      return imagePreview;
    },
    apply: (view, completion, from, to) => {
      const doc = view.state.doc;
      let cursorEndPosition = from + (title + delimiter).length;
      const cursorPos = view.state.selection.main.head;

      if (doc.sliceString(cursorPos, cursorPos + 2) === "]]") {
        cursorEndPosition = cursorEndPosition += 2;
      }
      view.dispatch({
        changes: { from, to, insert: delimiter + title },
        selection: {
          anchor: cursorEndPosition,
          head: cursorEndPosition,
        },
      });
    },
  }));
}

export default {
  name: "Images",
  type,
  trigger: () => delimiter,
  completions: snippets,
};
