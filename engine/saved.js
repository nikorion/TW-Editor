// Was the text saved into its tiddler (Ctrl-S, or :w of Vim) since the last change?
const STATE = "$:/state/nikorion/editor/saved";

export const isSaved = () => $tw.wiki.getTiddlerText(STATE) === "yes";

export function setSaved(saved) {
  if (isSaved() !== saved) $tw.wiki.setText(STATE, "text", undefined, saved ? "yes" : "no");
}

/** Writes the text of a draft into the tiddler it is the draft of; the draft stays open */
export function saveDraft(draftTitle, text) {
  const title = $tw.wiki.getTiddler(draftTitle)?.fields["draft.title"];
  if (!title) return false;
  $tw.wiki.setText(title, "text", undefined, text);
  return true;
}
