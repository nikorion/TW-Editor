// Is this tiddler a draft? Told by its field, not its title: the title is
// translated ("Draft of 'X'", "Brouillon de « X »"…).
export function isDraft(title) {
  return !!title && !!$tw.wiki.getTiddler(title)?.hasField("draft.of");
}
