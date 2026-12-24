import { snippetCompletion as snip } from "@codemirror/autocomplete";
import conf from "../../config.js";
import { builtinSnippets } from "./snippetsBuiltin.js";

const type = "text";

// A caption is WikiText, often a call that gives it in the language of the wiki
const snippetName = ({ caption, title }) =>
  (caption && $tw.wiki.renderText("text/plain", "text/vnd.tiddlywiki", caption).trim()) || title;

const renderCodeBlock = (snippet) => {
  if (!conf.snippetPreview()) return null;
  const domNode = document.createElement("div");
  domNode.className = "cm-snippet-preview";

  let renderText = () => {
    const type = "text/vnd.tiddlywiki";
    let oldText = `<$codeblock code="""${snippet.text}""" />`;
    if (conf.snippetSource() && snippet.vanillaTitle) {
      oldText += `\n<footer style="text-align: right;margin-right: 10px">${snippet.vanillaTitle}</footer>`;
    }
    let html = $tw.wiki.renderText("text/html", type, oldText);
    return html;
  };

  domNode.innerHTML = renderText();
  return domNode;
};

function snippets() {
  const userSnippetTiddlers = $tw.wiki.filterTiddlers(
    "[all[shadows+tiddlers]tag[$:/tags/TextEditor/Snippet]] [all[shadows+tiddlers]prefix[$:/snippets/]] [all[shadows+tiddlers]tag[$:/tags/KaTeX/Snippet]] -[is[draft]]",
  );

  const source = userSnippetTiddlers.map((title) => {
    const { caption, text = "" } = $tw.wiki.getTiddler(title)?.fields;

    return {
      vanillaTitle: title,
      title: title.split("/").pop(),
      text: text.trim(),
      caption: caption,
    };
  });

  // Can load modules of snippets (which can be a plugin of their own)
  const snippetModules = $tw.modules.types["snippets"];

  if (snippetModules) {
    const req = Object.getOwnPropertyNames(snippetModules);

    if (req) {
      if ($tw.utils.isArray(req)) {
        req.forEach((item) => {
          source.push(...require(item));
        });
      } else {
        source.push(...require(req));
      }
    }
  }

  source.push(...builtinSnippets());
  const filteredSource = source.filter((item) => item.title && item.text);

  const delimiter = conf.snippetTrigger();
  return filteredSource.map((snippet) => {
    const name = snippetName(snippet);
    return snip(snippet.text, {
      label: delimiter + name,
      displayLabel: name,

      type,

      boost:
        $tw.wiki.isSystemTiddler(snippet.vanillaTitle) ||
        $tw.wiki.isShadowTiddler(snippet.vanillaTitle) ||
        snippet.caption?.startsWith("{")
          ? -99
          : 99,

      info: () => renderCodeBlock(snippet),
    });
  });
}

export default {
  name: "Snippets",
  type,
  trigger: () => conf.snippetTrigger(),
  completions: snippets,
};
