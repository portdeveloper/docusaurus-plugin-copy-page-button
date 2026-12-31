const test = require("node:test");
const assert = require("node:assert/strict");

const {
  convertToMarkdown,
  extractPageMarkdownFromHtml,
  getMarkdownRouteUrl,
  toMarkdownPathname,
} = require("../src/htmlToMarkdown.js");

const wrapArticle = (body) => `<!DOCTYPE html>
<html>
  <body>
    <div class="main-wrapper">
      <main>
        <article>
          <h1>Guide</h1>
          ${body}
        </article>
      </main>
    </div>
  </body>
</html>`;

test("renders valid GFM tables with header separator, trailing pipes, alignment, and escaped pipes", () => {
  const html = `
    <table>
      <thead>
        <tr>
          <th align="left">Option</th>
          <th align="center">Type</th>
          <th style="text-align: right">Default</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><code>placement</code></td>
          <td><code>"auto" | "toc"</code></td>
          <td><code>"auto"</code></td>
        </tr>
        <tr>
          <td><code>labels</code></td>
          <td>object</td>
          <td><code>{}</code></td>
        </tr>
      </tbody>
    </table>
  `;

  const md = convertToMarkdown(html);
  assert.equal(
    md,
    [
      "| Option | Type | Default |",
      "| :--- | :---: | ---: |",
      '| `placement` | `"auto" \\| "toc"` | `"auto"` |',
      "| `labels` | object | `{}` |",
    ].join("\n")
  );
});

test("strips script, style, noscript, template, svg, hash-link, and self container", () => {
  const html = wrapArticle(`
    <div id="copy-page-button-container"><div data-copy-page-button-container="">Copy page</div></div>
    <script type="application/ld+json">{"@type":"TechArticle"}</script>
    <style>.foo { color: red; }</style>
    <noscript>Enable JavaScript</noscript>
    <template><p>Hidden template</p></template>
    <h2>Install<a class="hash-link" href="#install" aria-label="Direct link">#</a></h2>
    <p>Run the command below.<svg><title>Icon</title><path d="M0 0"/></svg></p>
  `);

  const md = extractPageMarkdownFromHtml(html, "https://example.com/guide");
  assert.equal(
    md,
    [
      "# Guide",
      "",
      "URL: https://example.com/guide",
      "",
      "## Install",
      "",
      "Run the command below.",
    ].join("\n")
  );
});

test("ignores inactive Docusaurus tab panels and tablist headers", () => {
  const html = wrapArticle(`
    <div class="tabs-container">
      <ul role="tablist" class="tabs">
        <li role="tab" aria-selected="true">npm</li>
        <li role="tab" aria-selected="false">yarn</li>
        <li role="tab" aria-selected="false">pnpm</li>
      </ul>
      <div>
        <div role="tabpanel"><pre><code class="language-bash">npm install foo</code></pre></div>
        <div role="tabpanel" hidden=""><pre><code class="language-bash">yarn add foo</code></pre></div>
        <div role="tabpanel" hidden><pre><code class="language-bash">pnpm add foo</code></pre></div>
      </div>
    </div>
  `);

  const md = extractPageMarkdownFromHtml(html, "https://example.com/guide");
  assert.ok(md.includes("npm install foo"), "expected active tab content");
  assert.ok(!md.includes("yarn add foo"), "expected hidden yarn tab to be excluded");
  assert.ok(!md.includes("pnpm add foo"), "expected hidden pnpm tab to be excluded");
  assert.ok(!md.includes("- yarn"), "expected tablist headers to be excluded");
});

test("renders nested ordered and unordered lists without duplicating child items", () => {
  const html = `
    <ol>
      <li>First step
        <ul>
          <li>Sub bullet A</li>
          <li>Sub bullet B</li>
        </ul>
      </li>
      <li>Second step
        <ol start="3">
          <li>Numbered sub</li>
        </ol>
      </li>
    </ol>
  `;

  const md = convertToMarkdown(html);
  assert.equal(
    md,
    [
      "1. First step",
      "   - Sub bullet A",
      "   - Sub bullet B",
      "2. Second step",
      "   3. Numbered sub",
    ].join("\n")
  );
});

test("preserves complex code languages, numeric lines, and escapes nested backtick fences", () => {
  const cppHtml = `
    <div class="language-c++ codeBlockContainer_abc">
      <div class="codeBlockContent_def">
        <pre><code>int main() { return 0; }</code></pre>
      </div>
    </div>
  `;
  assert.equal(
    convertToMarkdown(cppHtml),
    "```c++\nint main() { return 0; }\n```"
  );

  const numericLinesHtml = `<pre><code class="language-http">404 Not Found\n200 OK</code></pre>`;
  assert.equal(
    convertToMarkdown(numericLinesHtml),
    "```http\n404 Not Found\n200 OK\n```"
  );

  const markdownFenceHtml =
    '<pre><code class="language-markdown">```js\nconsole.log(1)\n```</code></pre>';
  assert.equal(
    convertToMarkdown(markdownFenceHtml),
    "````markdown\n```js\nconsole.log(1)\n```\n````"
  );

  const inlineBacktick = "<p>Use <code>`foo`</code> here.</p>";
  assert.equal(convertToMarkdown(inlineBacktick), "Use `` `foo` `` here.");
});

test("renders Docusaurus 3 admonitions, blockquotes, hr, del, details, and named entities", () => {
  const html = `
    <div class="theme-admonition theme-admonition-tip admonition_xJq3 alert alert--success">
      <div class="admonitionHeading_Gvgb"><span><svg><path/></svg></span>tip</div>
      <div class="admonitionContent_BuS1"><p>First line.</p><p>Second line &mdash; fast &rarr; clean.</p></div>
    </div>
    <div class="theme-admonition theme-admonition-warning alert alert--warning">
      <div class="admonitionHeading_Gvgb">Heads up</div>
      <div class="admonitionContent_BuS1"><p>Watch out.</p></div>
    </div>
    <hr />
    <p><del>old</del> new</p>
    <details>
      <summary>More info</summary>
      <p>Expanded details.</p>
    </details>
  `;

  const md = convertToMarkdown(html);
  assert.ok(md.includes("> **TIP**: First line.\n>\n> Second line — fast → clean."));
  assert.ok(md.includes("> **WARNING (Heads up)**: Watch out."));
  assert.ok(md.includes("\n---\n"));
  assert.ok(md.includes("~~old~~ new"));
  assert.ok(md.includes("**More info**\n\nExpanded details."));
});

test("handles minified HTML with omitted optional closing tags (th, td, tr, thead, tbody, li, p)", () => {
  const minified =
    '<table><thead><tr><th style=text-align:left>Option<th style=text-align:center>Type<th style=text-align:right>Default<tbody><tr><td><code>placement</code><td><code>"auto" | "toc"</code><td><code>"auto"</code><tr><td><code>labels</code><td>object<td><code>{}</code></table>' +
    "<ul><li>Alpha<li>Beta</ul><p>First<p>Second";

  const md = convertToMarkdown(minified);
  assert.equal(
    md,
    [
      "| Option | Type | Default |",
      "| :--- | :---: | ---: |",
      '| `placement` | `"auto" \\| "toc"` | `"auto"` |',
      "| `labels` | object | `{}` |",
      "",
      "- Alpha",
      "- Beta",
      "",
      "First",
      "",
      "Second",
    ].join("\n")
  );
});

test("decodes numeric and hex HTML entities, converts links/images, and skips empty emphasis", () => {
  const html = `
    <p>&#169; 2026 &#x2192; &#x1F680; <strong></strong><em> </em></p>
    <p><a href="https://docusaurus.io">Docusaurus</a> and <a href="#local">Local</a></p>
    <p><img src="/img/logo.png" alt="Logo" /><img alt="No src" /></p>
  `;

  const md = convertToMarkdown(html);
  assert.equal(
    md,
    [
      "© 2026 → 🚀",
      "",
      "[Docusaurus](https://docusaurus.io) and Local",
      "",
      "![Logo](/img/logo.png)",
    ].join("\n")
  );
});

test("extracts code from Prism token-line spans, data-code, and filters line-number divs", () => {
  const prismHtml = `
    <pre class="prism-code language-tsx">
      <code>
        <span class="token-line">const a = 1;</span>
        <span class="token-line">const b = 2;</span>
      </code>
    </pre>
  `;
  assert.equal(
    convertToMarkdown(prismHtml),
    "```tsx\nconst a = 1;\nconst b = 2;\n```"
  );

  const dataCodeHtml =
    '<pre><code class="language-sh" data-code="echo hi">ignored</code></pre>';
  assert.equal(convertToMarkdown(dataCodeHtml), "```sh\necho hi\n```");

  const lineNumberDivHtml = `
    <pre><code class="language-js">
      <div class="codeLineNumber_1">1</div>
      <div>console.log("ok");</div>
    </code></pre>
  `;
  assert.equal(
    convertToMarkdown(lineNumberDivHtml),
    '```js\nconsole.log("ok");\n```'
  );
});

test("derives markdown route URLs cleanly", () => {
  assert.equal(toMarkdownPathname("/"), "/index.md");
  assert.equal(toMarkdownPathname("/docs/intro/"), "/docs/intro.md");
  assert.equal(toMarkdownPathname("/docs/intro.html"), "/docs/intro.md");
  assert.equal(toMarkdownPathname("/docs/intro.md"), "/docs/intro.md");
  assert.equal(
    getMarkdownRouteUrl("https://docs.example.com/guide/?foo=1#bar"),
    "https://docs.example.com/guide.md"
  );
});
