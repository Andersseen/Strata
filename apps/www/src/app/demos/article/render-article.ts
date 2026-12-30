import { Marked } from "marked";
import Prism from "prismjs";

// CommonJS: Node reads its members from the default export only.
const { highlight, languages } = Prism;

const escape = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const marked = new Marked({
  renderer: {
    code({ text, lang }) {
      const grammar = lang === "js" ? languages["javascript"] : undefined;
      const code = grammar ? highlight(text, grammar, "javascript") : escape(text);

      return `<pre tabindex="0"><code>${code}</code></pre>`;
    },
  },
});

/** Markdown to HTML with highlighted code: the work one page does on the server and the other ships. */
export function renderArticle(markdown: string): string {
  return marked.parse(markdown, { async: false });
}
