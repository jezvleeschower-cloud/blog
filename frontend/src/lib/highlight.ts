// Resaltado de sintaxis para los bloques <pre><code class="language-x"> del contenido.
// Solo se registran lenguajes comunes para mantener el paquete pequeño.
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import python from "highlight.js/lib/languages/python";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";

const langs = { bash, css, javascript, json, python, sql, typescript, xml, yaml };
for (const [name, def] of Object.entries(langs)) hljs.registerLanguage(name, def);
hljs.registerAliases(["html"], { languageName: "xml" });
hljs.registerAliases(["js", "jsx"], { languageName: "javascript" });
hljs.registerAliases(["ts", "tsx"], { languageName: "typescript" });
hljs.registerAliases(["sh", "shell"], { languageName: "bash" });
hljs.registerAliases(["py"], { languageName: "python" });
hljs.configure({ ignoreUnescapedHTML: true });

export function highlightAll(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>("pre code").forEach((el) => {
    if (!el.dataset.highlighted) hljs.highlightElement(el);
  });
}
