import { StreamLanguage } from "@codemirror/language";
import { simpleMode } from "@codemirror/legacy-modes/mode/simple-mode";

// Windows batch files: no published CodeMirror mode exists.
export const batchLanguage = StreamLanguage.define(
  simpleMode({
    start: [
      { regex: /\s*@?rem\b.*/i, sol: true, token: "comment" },
      { regex: /\s*::.*/, sol: true, token: "comment" },
      { regex: /&\s*rem\b.*/i, token: "comment" },
      { regex: /\s*:[^\s:]+/, sol: true, token: "labelName" },
      { regex: /"[^"]*"?/, token: "string" },
      { regex: /%%?~?[a-z$:]*[0-9*]|%%~?[\w$:]+/i, token: "variable" },
      { regex: /%[^%\s]+%|![^!\s]+!/, token: "variable" },
      {
        regex:
          /(?:if|else|not|exist|defined|errorlevel|for|in|do|goto|call|exit|equ|neq|lss|leq|gtr|geq|setlocal|endlocal|enabledelayedexpansion|disabledelayedexpansion)(?![\w-])/i,
        token: "keyword",
      },
      {
        regex:
          /(?:assoc|attrib|cd|chcp|chdir|choice|cls|cmd|color|copy|date|del|dir|echo|erase|find|findstr|ftype|mkdir|md|mklink|more|move|net|path|pause|ping|popd|powershell|prompt|pushd|rd|reg|ren|rename|robocopy|rmdir|sc|schtasks|set|setx|shift|shutdown|sort|start|taskkill|tasklist|time|timeout|title|tree|type|ver|where|xcopy)(?![\w-])/i,
        token: "builtin",
      },
      { regex: /(?:nul|con|prn|aux|on|off)(?![\w-])/i, token: "atom" },
      { regex: /\/[a-z?]+(?![\w\\/.])/i, token: "attribute" },
      { regex: /\d+(?![\w-])/, token: "number" },
      { regex: /[&|<>=@^]+/, token: "operator" },
      { regex: /[\w-]+/, token: null },
    ],
    languageData: { name: "batch", commentTokens: { line: "rem" } },
  }),
);
