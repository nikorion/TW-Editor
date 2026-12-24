import codeblocks from "./codeblocks.js";
import commands from "./commands.js";
import fields from "./fields.js";
import filetype from "./filetype.js";
import help from "./help.js";
import images from "./images.js";
import macros from "./macros.js";
import snippets from "./snippets.js";
import tags from "./tags.js";
import template from "./template.js";
import tiddlers from "./tiddlers.js";
import tiddlersEmbed from "./tiddlers-embed.js";
import widget from "./widget.js";

/** What a trigger such as [[ or @cmd: proposes. The name and the description of a source are
    Completion/<name>/Name and Completion/<name>/Hint in src/editor/language. */

/** In the order of the list of triggers. A trigger that starts like another one comes first. */
export const sources = [
  tiddlers,
  tiddlersEmbed,
  images,
  macros,
  widget,
  codeblocks,
  tags,
  fields,
  filetype,
  template,
  snippets,
  commands,
  help,
];

export const sourceOf = (word) =>
  sources.find((source) => source.trigger() && word.startsWith(source.trigger()));
