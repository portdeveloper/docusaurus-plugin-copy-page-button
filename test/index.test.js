const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const copyPageButtonPlugin = require("../src/index.js");

const PAGE_HTML = `<!DOCTYPE html>
<html>
  <body>
    <div class="main-wrapper">
      <main>
        <article>
          <h1>Hello</h1>
          <p>Some documentation content.</p>
        </article>
      </main>
    </div>
  </body>
</html>`;

const SITE_CONFIG = { baseUrl: "/", url: "https://example.com" };

const makeOutDir = () =>
  fs.mkdtempSync(path.join(os.tmpdir(), "copy-page-button-test-"));

const runPostBuild = (outDir, routePath) => {
  const plugin = copyPageButtonPlugin(
    {},
    { generateMarkdownRoutes: true }
  );
  plugin.postBuild({
    siteConfig: SITE_CONFIG,
    routesPaths: [routePath],
    outDir,
  });
};

test("generates markdown for the default `<route>/index.html` layout", () => {
  const outDir = makeOutDir();
  const htmlPath = path.join(outDir, "guide", "index.html");
  fs.mkdirSync(path.dirname(htmlPath), { recursive: true });
  fs.writeFileSync(htmlPath, PAGE_HTML);

  runPostBuild(outDir, "/guide");

  assert.ok(
    fs.existsSync(path.join(outDir, "guide.md")),
    "expected guide.md to be generated"
  );
});

test("generates markdown for the flat `<route>.html` layout (trailingSlash: false)", () => {
  const outDir = makeOutDir();
  // trailingSlash: false makes Docusaurus emit a flat file, not a directory.
  fs.writeFileSync(path.join(outDir, "guide.html"), PAGE_HTML);

  runPostBuild(outDir, "/guide");

  assert.ok(
    fs.existsSync(path.join(outDir, "guide.md")),
    "expected guide.md to be generated for the flat layout"
  );
});

const blogPage = (htmlClass, articleCount) => `<!DOCTYPE html>
<html class="${htmlClass}">
  <body>
    <div class="main-wrapper">
      <main>
        ${Array.from({ length: articleCount }, (_, i) =>
          `<article><h2><a href="/blog/post-${i}">Post ${i}</a></h2><p>Excerpt ${i}.</p></article>`
        ).join("\n        ")}
      </main>
    </div>
  </body>
</html>`;

const writePage = (outDir, route, html) => {
  const htmlPath = path.join(outDir, route, "index.html");
  fs.mkdirSync(path.dirname(htmlPath), { recursive: true });
  fs.writeFileSync(htmlPath, html);
};

const runPostBuildRoutes = (outDir, routesPaths) => {
  copyPageButtonPlugin({}, { generateMarkdownRoutes: true }).postBuild({
    siteConfig: SITE_CONFIG,
    routesPaths,
    outDir,
  });
};

test("skips blog listing pages but still generates single blog posts", () => {
  const outDir = makeOutDir();
  const listing = {
    "/blog": "blog-wrapper blog-list-page plugin-blog",
    "/blog/tags": "blog-wrapper blog-tags-list-page plugin-blog",
    "/blog/tags/news": "blog-wrapper blog-tags-post-list-page plugin-blog",
    "/blog/authors": "blog-wrapper blog-authors-list-page plugin-blog",
    "/blog/authors/jane": "blog-wrapper blog-authors-posts-page plugin-blog",
  };
  // One article each: the <html> class alone must be enough to skip them
  // (a tag with a single post still renders a listing page).
  Object.entries(listing).forEach(([route, cls]) => writePage(outDir, route, blogPage(cls, 1)));
  writePage(
    outDir,
    "/blog/hello",
    PAGE_HTML.replace("<html>", '<html class="blog-wrapper blog-post-page plugin-blog">')
  );

  runPostBuildRoutes(outDir, [...Object.keys(listing), "/blog/hello"]);

  Object.keys(listing).forEach((route) => {
    assert.ok(!fs.existsSync(path.join(outDir, `${route}.md`)), `expected no ${route}.md`);
  });
  assert.ok(fs.existsSync(path.join(outDir, "blog", "hello.md")), "expected blog/hello.md");
});

test("still generates docs category index pages that render several articles", () => {
  const outDir = makeOutDir();
  // Generated-index pages render each doc card as an <article>; their .md is
  // a useful link list, so only the blog listing classes opt a page out.
  writePage(outDir, "/docs/category/basics", blogPage("docs-wrapper plugin-docs docs-doc-page", 3));

  runPostBuildRoutes(outDir, ["/docs/category/basics"]);

  assert.ok(
    fs.existsSync(path.join(outDir, "docs", "category", "basics.md")),
    "expected docs/category/basics.md"
  );
});

test("skips client module and global data when injectButton is false", () => {
  const plugin = copyPageButtonPlugin({}, { injectButton: false });
  assert.deepEqual(plugin.getClientModules(), []);
  let globalDataSet = false;
  plugin.contentLoaded({
    actions: {
      setGlobalData() {
        globalDataSet = true;
      },
    },
  });
  assert.equal(globalDataSet, false);
  assert.equal(plugin.injectHtmlTags, undefined);
});

test("passes serialized plugin options via setGlobalData without inline scripts", () => {
  let captured = null;
  const plugin = copyPageButtonPlugin(
    {},
    {
      placement: "article",
      markdownUrl: (url) => `${url}.md`,
      prompt: "Summarize {url}",
      splitButton: true,
      labels: {
        button: { label: "Copy Markdown" },
      },
    }
  );
  plugin.contentLoaded({
    actions: {
      setGlobalData(data) {
        captured = data;
      },
    },
  });
  assert.equal(plugin.injectHtmlTags, undefined);
  assert.equal(captured.placement, "article");
  assert.equal(captured.markdownUrl, undefined);
  assert.equal(captured.prompt, "Summarize {url}");
  assert.equal(captured.splitButton, true);
  assert.deepEqual(captured.labels, { button: { label: "Copy Markdown" } });
});

test("package.json exports map points to existing entrypoints and type declarations", () => {
  const pkgPath = path.resolve(__dirname, "../package.json");
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  const rootDir = path.dirname(pkgPath);

  assert.ok(pkg.exports["."], "expected root export");
  assert.ok(pkg.exports["./react"], "expected ./react export");
  assert.ok(pkg.exports["./package.json"], "expected ./package.json export");

  for (const target of [
    pkg.exports["."].types,
    pkg.exports["."].default,
    pkg.exports["./react"].types,
    pkg.exports["./react"].default,
  ]) {
    assert.ok(
      fs.existsSync(path.resolve(rootDir, target)),
      `expected export target ${target} to exist`
    );
  }
});

test("postBuild handles custom baseUrl, root index route, and omitted routesPaths", () => {
  const outDir = makeOutDir();
  fs.writeFileSync(path.join(outDir, "index.html"), PAGE_HTML);
  writePage(outDir, "/guide", PAGE_HTML);

  const plugin = copyPageButtonPlugin({}, { generateMarkdownRoutes: true });
  plugin.postBuild({
    siteConfig: { baseUrl: "/docs-site/", url: "https://example.com" },
    routesPaths: undefined,
    outDir,
  });

  const indexMdPath = path.join(outDir, "index.md");
  const guideMdPath = path.join(outDir, "guide.md");
  assert.ok(fs.existsSync(indexMdPath), "expected index.md");
  assert.ok(fs.existsSync(guideMdPath), "expected guide.md");
  assert.ok(
    fs.readFileSync(guideMdPath, "utf8").includes("URL: https://example.com/docs-site/guide"),
    "expected full URL with custom baseUrl"
  );
});

test("postBuild is a no-op when generateMarkdownRoutes is false", () => {
  const outDir = makeOutDir();
  writePage(outDir, "/guide", PAGE_HTML);

  copyPageButtonPlugin({}, { generateMarkdownRoutes: false }).postBuild({
    siteConfig: SITE_CONFIG,
    routesPaths: ["/guide"],
    outDir,
  });

  assert.ok(!fs.existsSync(path.join(outDir, "guide.md")));
});

test("validateOptions accepts valid configs (including Docusaurus plugin id) and rejects typos", () => {
  const valid = {
    id: "default",
    placement: "toc",
    enabledActions: ["copy", "view", "copy-link", "claude"],
    generateMarkdownRoutes: true,
    injectButton: true,
    splitButton: true,
    markdownUrl: true,
    prompt: "Summarize {url}",
    mcpServer: "https://docs.example.com/mcp",
    customStyles: { button: { className: "custom" } },
    labels: { button: { label: "Copy" } },
  };

  assert.deepEqual(
    copyPageButtonPlugin.validateOptions({ options: valid }),
    valid
  );

  // When `id` is omitted, validateOptions must default it to "default" for Docusaurus.
  assert.deepEqual(
    copyPageButtonPlugin.validateOptions({ options: { placement: "article" } }),
    { placement: "article", id: "default" }
  );

  assert.throws(
    () => copyPageButtonPlugin.validateOptions({ options: { placement: "sidebar" } }),
    /invalid "placement"/
  );
  assert.throws(
    () =>
      copyPageButtonPlugin.validateOptions({
        options: { enabledActions: ["copy-page"] },
      }),
    /unknown "enabledActions"/
  );
  assert.throws(
    () => copyPageButtonPlugin.validateOptions({ options: { splitButton: "yes" } }),
    /"splitButton" must be a boolean/
  );
  assert.throws(
    () => copyPageButtonPlugin.validateOptions({ options: { prompt: 123 } }),
    /"prompt" must be a string or function/
  );
  assert.throws(
    () => copyPageButtonPlugin.validateOptions({ options: { mcpServer: 42 } }),
    /"mcpServer" must be a URL string, config object, or null/
  );
});
