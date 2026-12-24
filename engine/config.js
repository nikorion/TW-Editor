/** Prefix of the settings; their defaults are in src/editor/default-config.multids */
export const configPrefix = "$:/config/nikorion/editor/";

/** Name of this editor in $:/config/EditorTypeMappings/ */
export const editorType = "nk-editor";

// yes and no become booleans, a number becomes a number, anything else stays a string
function read(name) {
  const value = ($tw.wiki.getTiddlerText(configPrefix + name) ?? "").trim();
  if (value === "yes") return true;
  if (value === "no") return false;
  return /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value;
}

/** The settings: conf.lineNumbers() reads $:/config/nikorion/editor/lineNumbers */
const conf = new Proxy(
  {},
  {
    get: (_, name) => () => read(String(name)),
  },
);

export default conf;

export const modes = {
  tiddlywiki: "text/vnd.tiddlywiki",
  markdown: "text/markdown",
  xmarkdown: "text/x-markdown",
  json: "application/json",
  javascript: "application/javascript",
  css: "text/css",
  plain: "text/plain",
  html: "text/html",
  svg: "image/svg+xml",
};

/** Shows a short message in the corner of the window */
export const notify = (name) => $tw.notifier.display("$:/plugins/nikorion/editor/notify/" + name);

/** Opens or closes the full screen view of a draft */
export function toggleFullscreen(widget) {
  const title = "$:/state/nikorion/editor/fullscreen/" + widget.editTitle;
  $tw.wiki.setText(
    title,
    "text",
    undefined,
    $tw.wiki.getTiddlerText(title) === "yes" ? "no" : "yes",
  );
}
