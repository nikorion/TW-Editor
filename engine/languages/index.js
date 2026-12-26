import { StreamLanguage } from "@codemirror/language";
import { tiddlywikiFilterLanguage, tiddlywikiLanguage } from "../wikitext/index.js";
import { htmlLanguage } from "@codemirror/lang-html";
import { jsonLanguage } from "@codemirror/lang-json";
import { cssLanguage } from "@codemirror/lang-css";
import { markdownLanguage } from "@codemirror/lang-markdown";
import { javascriptLanguage } from "@codemirror/lang-javascript";
import { vueLanguage } from "@codemirror/lang-vue";
import { shader } from "@codemirror/legacy-modes/mode/clike";
import { nginx } from "@codemirror/legacy-modes/mode/nginx";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import { apacheLanguage } from "./apache.js";
import { autoitLanguage } from "./autoit.js";
import { batchLanguage } from "./batch.js";

const glslLanguage = StreamLanguage.define(shader);
const latexLanguage = StreamLanguage.define(stex);
const nginxLanguage = StreamLanguage.define(nginx);
const powershellLanguage = StreamLanguage.define(powerShell);
const shellLanguage = StreamLanguage.define(shell);

// Language of a ``` block, from the name written after the backticks: the names
// highlight.js knows, so that a block is coloured in the editor as in the wiki.
export function codeLanguage(info) {
  switch (info.toLowerCase()) {
    case "vue":
      return vueLanguage;
    case "javascript":
    case "js":
    case "ts":
    case "typescript":
    case "tsx":
    case "jsx":
    case "application/javascript":
      return javascriptLanguage;
    case "css":
    case "text/css":
      return cssLanguage;
    case "html":
    case "xml":
    case "text/html":
      return htmlLanguage;
    case "json":
    case "application/json":
      return jsonLanguage;
    case "markdown":
    case "md":
    case "text/markdown":
    case "text/x-markdown":
      return markdownLanguage;
    case "tiddlywiki":
    case "wikitext":
    case "tid":
    case "tw":
    case "wiki":
    case "text/vnd.tiddlywiki":
    case "text/x-tiddlywiki":
      return tiddlywikiLanguage;
    case "tw-filter":
    case "filter":
      return tiddlywikiFilterLanguage;
    case "powershell":
    case "pwsh":
    case "ps":
    case "ps1":
      return powershellLanguage;
    case "bash":
    case "sh":
    case "zsh":
    case "shell":
      return shellLanguage;
    case "dos":
    case "bat":
    case "cmd":
      return batchLanguage;
    case "glsl":
      return glslLanguage;
    case "autoit":
      return autoitLanguage;
    case "latex":
    case "tex":
      return latexLanguage;
    case "nginx":
    case "nginxconf":
      return nginxLanguage;
    case "apache":
    case "apacheconf":
      return apacheLanguage;
    default:
      return null;
  }
}
