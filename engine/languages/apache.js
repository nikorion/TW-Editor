import { StreamLanguage } from "@codemirror/language";
import { simpleMode } from "@codemirror/legacy-modes/mode/simple-mode";

const values = [
  { regex: /"(?:[^"\\]|\\.)*"?/, token: "string" },
  { regex: /[%$]\{[^}]*\}|[$%]\d/, token: "variable" },
  {
    regex: /(?:on|off|all|none|any|granted|denied|valid-user)(?![\w-])/i,
    token: "atom",
  },
  { regex: /\d+(?:\.\d+)*(?![\w-])/, token: "number" },
  { regex: /[\w./:-]+/, token: null },
];

// Apache configuration files: no published CodeMirror mode exists.
export const apacheLanguage = StreamLanguage.define(
  simpleMode({
    start: [
      { regex: /\s*#.*/, sol: true, token: "comment" },
      { regex: /\s*<\/?\w+/, sol: true, token: "tag", next: "section" },
      { regex: /\s*[a-z]\w*/i, sol: true, token: "keyword" },
      ...values,
    ],
    section: [{ regex: />/, token: "tag", next: "start" }, ...values],
    languageData: { name: "apache", commentTokens: { line: "#" } },
  }),
);
