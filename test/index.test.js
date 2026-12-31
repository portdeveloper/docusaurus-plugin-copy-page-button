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

test("skips client module and inline script tag when injectButton is false", () => {
  const plugin = copyPageButtonPlugin({}, { injectButton: false });
  assert.deepEqual(plugin.getClientModules(), []);
  assert.deepEqual(plugin.injectHtmlTags(), {});
});

test("escapes script-breaking characters in serialized plugin options", () => {
  const plugin = copyPageButtonPlugin(
    {},
    {
      labels: {
        button: { label: "</script><script>alert(1)</script>\u2028\u2029" },
      },
    }
  );
  const { headTags } = plugin.injectHtmlTags();
  assert.equal(headTags.length, 1);
  assert.ok(!headTags[0].innerHTML.includes("</script>"));
  assert.ok(headTags[0].innerHTML.includes("\\u003c/script>"));
  assert.ok(headTags[0].innerHTML.includes("\\u2028"));
  assert.ok(headTags[0].innerHTML.includes("\\u2029"));
});
