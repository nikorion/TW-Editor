import conf from "../config.js";

/** Preview of a tiddler beside the list of completions. Its render field set to false turns it off */
export function renderTid(title) {
  if (!conf.tiddlerPreview() || $tw.wiki.getTiddler(title)?.fields.render === "false") return null;
  const preview = document.createElement("div");
  preview.className = "cm-image-preview";
  if (!$tw.wiki.getTiddlerText(title)) {
    preview.textContent = title;
    return preview;
  }
  try {
    preview.innerHTML = $tw.wiki.renderText(
      "text/html",
      "text/vnd.tiddlywiki",
      '<$transclude $tiddler=<<title>> $mode="block"/>',
      { variables: { title } },
    );
  } catch {
    // Some widgets cannot be rendered outside the page: no preview
    return null;
  }
  return preview;
}
