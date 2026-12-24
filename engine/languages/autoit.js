import { StreamLanguage } from "@codemirror/language";
import { simpleMode } from "@codemirror/legacy-modes/mode/simple-mode";

// AutoIt: no published CodeMirror mode exists.
export const autoitLanguage = StreamLanguage.define(
  simpleMode({
    start: [
      {
        regex: /\s*#(?:cs|comments-start)\b.*/i,
        sol: true,
        token: "comment",
        next: "comment",
      },
      { regex: /;.*/, token: "comment" },
      { regex: /\s*#[\w-]+.*/, sol: true, token: "meta" },
      { regex: /"(?:[^"]|"")*"?|'(?:[^']|'')*'?/, token: "string" },
      { regex: /\$\w+/, token: "variable" },
      { regex: /@\w+/, token: "atom" },
      {
        regex:
          /(?:and|byref|case|const|continuecase|continueloop|default|dim|do|else|elseif|endfunc|endif|endselect|endswitch|endwith|enum|exit|exitloop|false|for|func|global|if|in|local|next|not|null|or|redim|return|select|static|step|switch|then|to|true|until|volatile|wend|while|with)\b/i,
        token: "keyword",
      },
      { regex: /[a-z_]\w*(?=\s*\()/i, token: "builtin" },
      { regex: /0x[\da-f]+\b|\d+(?:\.\d+)?(?:e[+-]?\d+)?\b/i, token: "number" },
      { regex: /[-+*/^&=<>?:]+/, token: "operator" },
      { regex: /\w+/, token: null },
    ],
    comment: [
      {
        regex: /\s*#(?:ce|comments-end)\b.*/i,
        sol: true,
        token: "comment",
        next: "start",
      },
      { regex: /.+/, token: "comment" },
    ],
    languageData: { name: "autoit", commentTokens: { line: ";" } },
  }),
);
