const pad = (n) => String(n).padStart(2, "0");

/** Snippets that come with the editor. A function: the date is that of the moment. */
export function builtinSnippets() {
  const now = new Date();
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return [
    { title: "date", text: date },
    { title: "time", text: `${date} ${pad(now.getHours())}:${pad(now.getMinutes())}` },
    {
      title: "lorem",
      text: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
    },
  ];
}
