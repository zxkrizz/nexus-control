import { marked } from "marked";
import hljs from "highlight.js";

marked.use({
  renderer: {
    code(token) {
      const text = typeof token === "string" ? token : token.text;
      const lang = typeof token === "string" ? undefined : token.lang;
      const language = lang && hljs.getLanguage(lang) ? lang : "";
      const highlighted = language
        ? hljs.highlight(text, { language }).value
        : hljs.highlightAuto(text).value;
      return `<pre><code class="hljs">${highlighted}</code></pre>`;
    },
  },
});

export function renderMarkdown(src: string): string {
  return marked.parse(src) as string;
}
