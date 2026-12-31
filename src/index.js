const fs = require("fs");
const path = require("path");
const { extractPageMarkdownFromHtml, isListingPageHtml } = require("./htmlToMarkdown");

const trimRoutePath = (routePath) => {
  return String(routePath || "")
    .split("?")[0]
    .split("#")[0]
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
};

const stripBaseUrl = (routePath, baseUrl) => {
  const trimmed = trimRoutePath(routePath);
  const base = trimRoutePath(baseUrl);
  if (!base) {
    return trimmed;
  }
  if (trimmed === base) {
    return "";
  }
  if (trimmed.startsWith(`${base}/`)) {
    return trimmed.slice(base.length + 1);
  }
  return trimmed;
};

const getHtmlOutputPath = (outDir, routePath, baseUrl) => {
  const trimmed = stripBaseUrl(routePath, baseUrl);
  if (!trimmed) {
    return path.join(outDir, "index.html");
  }
  if (path.extname(trimmed)) {
    return path.join(outDir, trimmed);
  }
  // Docusaurus emits `<route>/index.html` by default, but `<route>.html`
  // when the site sets `trailingSlash: false`. Prefer whichever exists so
  // markdown generation works under both layouts.
  const nestedPath = path.join(outDir, trimmed, "index.html");
  if (fs.existsSync(nestedPath)) {
    return nestedPath;
  }
  const flatPath = path.join(outDir, `${trimmed}.html`);
  if (fs.existsSync(flatPath)) {
    return flatPath;
  }
  return nestedPath;
};

const getMarkdownOutputPath = (outDir, routePath, baseUrl) => {
  const trimmed = stripBaseUrl(routePath, baseUrl);
  if (!trimmed) {
    return path.join(outDir, "index.md");
  }
  if (path.extname(trimmed)) {
    return path.join(outDir, trimmed.replace(/\.[^/.]+$/, ".md"));
  }
  return path.join(outDir, `${trimmed}.md`);
};

const joinUrlPaths = (...parts) => {
  const joined = parts
    .filter(Boolean)
    .map((part) => String(part).replace(/^\/+|\/+$/g, ""))
    .filter(Boolean)
    .join("/");
  return `/${joined}`;
};

const getPageUrl = (siteConfig = {}, routePath) => {
  const pagePath = joinUrlPaths(
    siteConfig.baseUrl || "/",
    stripBaseUrl(routePath || "/", siteConfig.baseUrl || "/")
  );
  if (!siteConfig.url) {
    return pagePath;
  }
  return new URL(pagePath, siteConfig.url).toString();
};

const getRoutePathFromHtmlPath = (outDir, htmlPath) => {
  const relativePath = path.relative(outDir, htmlPath);
  if (relativePath === "index.html") {
    return "/";
  }
  if (path.basename(relativePath) === "index.html") {
    return `/${path.dirname(relativePath).split(path.sep).join("/")}`;
  }
  return `/${relativePath.split(path.sep).join("/")}`;
};

const getHtmlRoutePaths = (outDir) => {
  const routePaths = [];
  const visit = (directory) => {
    fs.readdirSync(directory, { withFileTypes: true }).forEach((entry) => {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(entryPath);
      } else if (entry.isFile() && entry.name.endsWith(".html")) {
        routePaths.push(getRoutePathFromHtmlPath(outDir, entryPath));
      }
    });
  };

  visit(outDir);
  return routePaths;
};

const VALID_PLACEMENTS = new Set(["auto", "toc", "article"]);
const VALID_ACTIONS = new Set([
  "copy",
  "view",
  "copy-link",
  "chatgpt",
  "claude",
  "perplexity",
  "gemini",
  "mcp-copy",
  "mcp-cursor",
  "mcp-vscode",
]);

const isPlainObject = (value) =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const validateOptions = ({ options = {} } = {}) => {
  if (!isPlainObject(options)) {
    throw new Error(
      "docusaurus-plugin-copy-page-button: plugin options must be an object."
    );
  }

  const {
    placement,
    enabledActions,
    generateMarkdownRoutes,
    injectButton,
    splitButton,
    markdownUrl,
    prompt,
    mcpServer,
    customStyles,
    labels,
  } = options;

  if (placement !== undefined && !VALID_PLACEMENTS.has(placement)) {
    throw new Error(
      `docusaurus-plugin-copy-page-button: invalid "placement" (${JSON.stringify(
        placement
      )}). Expected one of: ${Array.from(VALID_PLACEMENTS).join(", ")}.`
    );
  }

  if (enabledActions !== undefined) {
    if (!Array.isArray(enabledActions)) {
      throw new Error(
        'docusaurus-plugin-copy-page-button: "enabledActions" must be an array of action IDs.'
      );
    }
    const unknownActions = enabledActions.filter(
      (action) => typeof action !== "string" || !VALID_ACTIONS.has(action)
    );
    if (unknownActions.length > 0) {
      throw new Error(
        `docusaurus-plugin-copy-page-button: unknown "enabledActions" (${unknownActions
          .map((item) => JSON.stringify(item))
          .join(", ")}). Valid actions: ${Array.from(VALID_ACTIONS).join(", ")}.`
      );
    }
  }

  for (const [name, value] of [
    ["generateMarkdownRoutes", generateMarkdownRoutes],
    ["injectButton", injectButton],
    ["splitButton", splitButton],
  ]) {
    if (value !== undefined && typeof value !== "boolean") {
      throw new Error(
        `docusaurus-plugin-copy-page-button: "${name}" must be a boolean.`
      );
    }
  }

  if (
    markdownUrl !== undefined &&
    typeof markdownUrl !== "boolean" &&
    typeof markdownUrl !== "function"
  ) {
    throw new Error(
      'docusaurus-plugin-copy-page-button: "markdownUrl" must be a boolean or function.'
    );
  }

  if (
    prompt !== undefined &&
    typeof prompt !== "string" &&
    typeof prompt !== "function"
  ) {
    throw new Error(
      'docusaurus-plugin-copy-page-button: "prompt" must be a string or function.'
    );
  }

  if (
    mcpServer !== undefined &&
    mcpServer !== null &&
    typeof mcpServer !== "string" &&
    !isPlainObject(mcpServer)
  ) {
    throw new Error(
      'docusaurus-plugin-copy-page-button: "mcpServer" must be a URL string, config object, or null.'
    );
  }

  for (const [name, value] of [
    ["customStyles", customStyles],
    ["labels", labels],
  ]) {
    if (value !== undefined && !isPlainObject(value)) {
      throw new Error(
        `docusaurus-plugin-copy-page-button: "${name}" must be an object.`
      );
    }
  }

  // Docusaurus requires every validated plugin options object to carry an `id`
  // (normally defaulted by Joi's `normalizePluginOptions` to `"default"`).
  return {
    ...options,
    id: options.id ?? "default",
  };
};

function copyPageButtonPlugin(context, options = {}) {
  const {
    customStyles = {},
    enabledActions,
    generateMarkdownRoutes = false,
    markdownUrl,
    injectButton = true,
    placement = 'auto',
    mcpServer = null,
    prompt,
    splitButton = false,
    ...otherOptions
  } = options;

  return {
    name: "copy-page-button-plugin",

    getClientModules() {
      return injectButton ? [path.resolve(__dirname, "./client.js")] : [];
    },

    // Pass options via Docusaurus global data instead of an inline <script>
    // tag so sites enforcing strict CSP (`script-src 'self'`) never hit
    // unsafe-inline violations.
    contentLoaded({ actions }) {
      if (!injectButton) {
        return;
      }
      actions.setGlobalData({
        customStyles,
        enabledActions,
        generateMarkdownRoutes,
        // Functions can't survive JSON serialization across the plugin/client
        // boundary, so auto-injection supports the non-function forms. Render
        // the React component directly for function `markdownUrl` or `prompt`.
        markdownUrl: typeof markdownUrl === "function" ? undefined : markdownUrl,
        placement,
        mcpServer,
        prompt: typeof prompt === "function" ? undefined : prompt,
        splitButton,
        ...otherOptions,
      });
    },

    postBuild({ siteConfig, routesPaths, outDir }) {
      if (!generateMarkdownRoutes) {
        return;
      }

      // Docusaurus content payloads vary by docs plugin/version, so read emitted HTML to match the runtime extractor.
      const routePaths = Array.isArray(routesPaths)
        ? routesPaths
        : getHtmlRoutePaths(outDir);
      const generatedPaths = new Set();
      routePaths.forEach((routePath) => {
        const htmlPath = getHtmlOutputPath(outDir, routePath, siteConfig.baseUrl);
        if (!fs.existsSync(htmlPath)) {
          return;
        }

        const markdownPath = getMarkdownOutputPath(
          outDir,
          routePath,
          siteConfig.baseUrl
        );
        if (generatedPaths.has(markdownPath)) {
          return;
        }

        const html = fs.readFileSync(htmlPath, "utf8");
        // Blog list/tag/author pages hold many posts; a .md of the first one
        // would be wrong, so skip them (single posts still get a .md).
        if (isListingPageHtml(html)) {
          return;
        }

        const markdown = extractPageMarkdownFromHtml(
          html,
          getPageUrl(siteConfig, routePath),
          { requireDocContent: true }
        );
        if (!markdown.trim()) {
          return;
        }

        fs.mkdirSync(path.dirname(markdownPath), { recursive: true });
        fs.writeFileSync(markdownPath, `${markdown.trim()}\n`);
        generatedPaths.add(markdownPath);
      });
    },
  };
}

copyPageButtonPlugin.validateOptions = validateOptions;

module.exports = copyPageButtonPlugin;
