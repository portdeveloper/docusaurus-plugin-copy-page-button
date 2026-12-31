const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
const DOCUMENT_NODE = 9;
const DOCUMENT_FRAGMENT_NODE = 11;

const SELECTORS_TO_REMOVE = [
  ".theme-edit-this-page",
  ".theme-last-updated",
  ".pagination-nav",
  ".theme-doc-breadcrumbs",
  ".theme-doc-footer",
  "button",
  ".copy-code-button",
  ".buttonGroup",
  ".clean-btn",
  ".theme-code-block-title",
  ".line-number",
  "script",
  "style",
  "noscript",
  "template",
  "svg",
  "[hidden]",
  ".hash-link",
  '[role="tablist"]',
  "#copy-page-button-container",
  "[data-copy-page-button-container]",
  "[data-copy-page-button-dropdown]",
];

// <html> classes Docusaurus (ThemeClassNames.page) sets on pages that list
// several blog posts. These pages have one <article> per post, so "the page"
// isn't a single document: extraction would grab only the first post.
const LISTING_PAGE_CLASSES = [
  "blog-list-page",
  "blog-tags-list-page",
  "blog-tags-post-list-page",
  "blog-authors-list-page",
  "blog-authors-posts-page",
];

// Build-time check on emitted HTML: a listing-page class on <html>.
const isListingPageHtml = (html) => {
  const htmlTag = /<html\b[^>]*>/i.exec(html);
  const classMatch = htmlTag && /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(htmlTag[0]);
  const classes = classMatch ? (classMatch[1] || classMatch[2] || classMatch[3] || "").split(/\s+/) : [];
  return classes.some((name) => LISTING_PAGE_CLASSES.includes(name));
};

const RAW_TEXT_TAGS = new Set(["script", "style", "textarea", "title"]);
const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const cleanText = (text = "") => {
  return text
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\u00A0/g, " ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00e2\u20ac\u2039/g, "")
    .replace(/\s+/g, " ")
    .trim();
};

const NAMED_HTML_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
  copy: "©",
  reg: "®",
  trade: "™",
  rarr: "→",
  larr: "←",
  times: "×",
};

const decodeHtmlEntities = (value = "") => {
  return String(value).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, code) => {
    const lowerCode = code.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(NAMED_HTML_ENTITIES, lowerCode)) {
      return NAMED_HTML_ENTITIES[lowerCode];
    }

    if (lowerCode.startsWith("#x")) {
      const codePoint = parseInt(lowerCode.slice(2), 16);
      try {
        return Number.isNaN(codePoint)
          ? entity
          : String.fromCodePoint(codePoint);
      } catch (error) {
        return entity;
      }
    }
    if (lowerCode.startsWith("#")) {
      const codePoint = parseInt(lowerCode.slice(1), 10);
      try {
        return Number.isNaN(codePoint)
          ? entity
          : String.fromCodePoint(codePoint);
      } catch (error) {
        return entity;
      }
    }
    return entity;
  });
};

const appendTextNode = (parent, data) => {
  if (!data) return;
  parent.children.push({
    type: "text",
    data: decodeHtmlEntities(data),
    parent,
  });
};

const parseAttributes = (source = "") => {
  const attrs = {};
  const attrPattern =
    /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;

  while ((match = attrPattern.exec(source))) {
    attrs[match[1]] = decodeHtmlEntities(
      match[2] ?? match[3] ?? match[4] ?? ""
    );
  }

  return attrs;
};

const parseTag = (source) => {
  const match = source.match(/^<\/?\s*([a-zA-Z][\w:-]*)\s*([\s\S]*?)\/?\s*>$/);
  if (!match) return null;

  const tagName = match[1].toLowerCase();
  const attrSource = match[2] || "";
  return {
    tagName,
    attrs: parseAttributes(attrSource),
    selfClosing: /\/\s*>$/.test(source) || VOID_TAGS.has(tagName),
  };
};

const P_CLOSING_TAGS = new Set([
  "address", "article", "aside", "blockquote", "details", "div", "dl",
  "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3",
  "h4", "h5", "h6", "header", "hr", "main", "nav", "ol", "p", "pre",
  "section", "table", "ul",
]);

const closeImplicitTags = (stack, tagName) => {
  const closeWhile = (tagsToClose, scopeTags) => {
    while (stack.length > 1) {
      const topName = stack[stack.length - 1].name;
      if (scopeTags && scopeTags.has(topName)) {
        break;
      }
      if (tagsToClose.has(topName)) {
        stack.pop();
      } else {
        break;
      }
    }
  };

  if (tagName === "td" || tagName === "th") {
    closeWhile(new Set(["td", "th"]), new Set(["tr", "table"]));
  } else if (tagName === "tr") {
    closeWhile(new Set(["td", "th", "tr"]), new Set(["thead", "tbody", "tfoot", "table"]));
  } else if (tagName === "thead" || tagName === "tbody" || tagName === "tfoot") {
    closeWhile(new Set(["td", "th", "tr", "thead", "tbody", "tfoot"]), new Set(["table"]));
  } else if (tagName === "li") {
    closeWhile(new Set(["li"]), new Set(["ul", "ol"]));
  } else if (tagName === "dt" || tagName === "dd") {
    closeWhile(new Set(["dt", "dd"]), new Set(["dl"]));
  } else if (P_CLOSING_TAGS.has(tagName)) {
    closeWhile(new Set(["p"]));
  }
};

const parseHtmlToTree = (html) => {
  const root = {
    type: "root",
    children: [],
    parent: null,
  };
  const stack = [root];
  let index = 0;

  while (index < html.length) {
    const openIndex = html.indexOf("<", index);
    if (openIndex === -1) {
      appendTextNode(stack[stack.length - 1], html.slice(index));
      break;
    }

    appendTextNode(stack[stack.length - 1], html.slice(index, openIndex));

    if (html.startsWith("<!--", openIndex)) {
      const closeIndex = html.indexOf("-->", openIndex + 4);
      index = closeIndex === -1 ? html.length : closeIndex + 3;
      continue;
    }

    const closeIndex = html.indexOf(">", openIndex + 1);
    if (closeIndex === -1) {
      appendTextNode(stack[stack.length - 1], html.slice(openIndex));
      break;
    }

    const tagSource = html.slice(openIndex, closeIndex + 1);
    if (/^<\s*[!?]/.test(tagSource)) {
      index = closeIndex + 1;
      continue;
    }

    if (/^<\s*\//.test(tagSource)) {
      const closingTag = tagSource.match(/^<\s*\/\s*([a-zA-Z][\w:-]*)/);
      if (closingTag) {
        const tagName = closingTag[1].toLowerCase();
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].name === tagName) {
            stack.length = i;
            break;
          }
        }
      }
      index = closeIndex + 1;
      continue;
    }

    const parsedTag = parseTag(tagSource);
    if (!parsedTag) {
      appendTextNode(stack[stack.length - 1], tagSource);
      index = closeIndex + 1;
      continue;
    }

    closeImplicitTags(stack, parsedTag.tagName);
    const parent = stack[stack.length - 1];
    const node = {
      type: "tag",
      name: parsedTag.tagName,
      attribs: parsedTag.attrs,
      children: [],
      parent,
    };
    parent.children.push(node);

    if (RAW_TEXT_TAGS.has(parsedTag.tagName)) {
      const closingTag = `</${parsedTag.tagName}>`;
      const rawCloseIndex = html
        .toLowerCase()
        .indexOf(closingTag, closeIndex + 1);
      if (rawCloseIndex === -1) {
        appendTextNode(node, html.slice(closeIndex + 1));
        break;
      }
      appendTextNode(node, html.slice(closeIndex + 1, rawCloseIndex));
      index = rawCloseIndex + closingTag.length;
      continue;
    }

    if (!parsedTag.selfClosing) {
      stack.push(node);
    }
    index = closeIndex + 1;
  }

  return root;
};

const parseHtml = (html) => {
  if (typeof DOMParser !== "undefined") {
    return {
      root: new DOMParser().parseFromString(html, "text/html"),
      context: {},
    };
  }

  return {
    root: parseHtmlToTree(html),
    context: {},
  };
};

const normalizeInput = (input) => {
  if (typeof input === "string") {
    return parseHtml(input);
  }

  return {
    root: input,
    context: {},
  };
};

const isTextNode = (node) => {
  return node?.nodeType === TEXT_NODE || node?.type === "text";
};

const isElementNode = (node) => {
  return node?.nodeType === ELEMENT_NODE || node?.type === "tag";
};

const isContainerNode = (node) => {
  return (
    node?.nodeType === DOCUMENT_NODE ||
    node?.nodeType === DOCUMENT_FRAGMENT_NODE ||
    node?.type === "root"
  );
};

const getChildNodes = (node) => {
  return Array.from(node?.childNodes || node?.children || []);
};

const getTagName = (node) => {
  return (node?.tagName || node?.name || "").toLowerCase();
};

const getAttribute = (node, name) => {
  if (!node) return null;
  if (typeof node.getAttribute === "function") {
    return node.getAttribute(name);
  }
  if (node.attribs && Object.prototype.hasOwnProperty.call(node.attribs, name)) {
    return node.attribs[name];
  }
  return null;
};

const getClassName = (node) => {
  const className = node?.className;
  if (typeof className === "string") {
    return className;
  }
  if (typeof className?.baseVal === "string") {
    return className.baseVal;
  }
  return getAttribute(node, "class") || "";
};

const textContentOf = (node) => {
  if (!node) return "";
  if (typeof node.textContent === "string") {
    return node.textContent;
  }
  if (isTextNode(node)) {
    return node.data || "";
  }
  return getChildNodes(node).map(textContentOf).join("");
};

const queryAll = (node, selector, context = {}) => {
  if (!node) return [];
  if (typeof node.querySelectorAll === "function") {
    return Array.from(node.querySelectorAll(selector));
  }
  if (context.$) {
    return context.$(node).find(selector).toArray();
  }
  return queryTree(node, selector);
};

const queryOne = (node, selector, context = {}) => {
  if (!node) return null;
  if (typeof node.querySelector === "function") {
    return node.querySelector(selector);
  }
  if (context.$) {
    return context.$(node).find(selector).get(0) || null;
  }
  return queryTree(node, selector)[0] || null;
};

const matchesSimpleSelector = (node, selector) => {
  if (!isElementNode(node)) return false;

  const idMatch = selector.match(/^([a-zA-Z][\w:-]*)?#([\w-]+)$/);
  if (idMatch) {
    const tagName = idMatch[1];
    const id = idMatch[2];
    if (tagName && getTagName(node) !== tagName.toLowerCase()) {
      return false;
    }
    return getAttribute(node, "id") === id;
  }

  const attrMatch = selector.match(
    /^([a-zA-Z][\w:-]*)?\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]+)))?\]$/
  );
  if (attrMatch) {
    const tagName = attrMatch[1];
    const attrName = attrMatch[2];
    const expectedValue = attrMatch[3] ?? attrMatch[4] ?? attrMatch[5];
    if (tagName && getTagName(node) !== tagName.toLowerCase()) {
      return false;
    }
    const actualValue = getAttribute(node, attrName);
    if (actualValue === null) {
      return false;
    }
    if (expectedValue !== undefined) {
      return actualValue === expectedValue;
    }
    return true;
  }

  const classMatch = selector.match(/^([a-zA-Z][\w:-]*)?\.([\w-]+)$/);
  if (classMatch) {
    const tagName = classMatch[1];
    const className = classMatch[2];
    if (tagName && getTagName(node) !== tagName.toLowerCase()) {
      return false;
    }
    return hasClass(node, className);
  }

  if (selector.startsWith(".")) {
    return hasClass(node, selector.slice(1));
  }

  return getTagName(node) === selector.toLowerCase();
};

const matchesSelectorChain = (node, selector) => {
  const parts = selector.split(/\s+/).filter(Boolean);
  let current = node;

  for (let i = parts.length - 1; i >= 0; i--) {
    if (i === parts.length - 1) {
      if (!matchesSimpleSelector(current, parts[i])) {
        return false;
      }
      current = current.parent;
      continue;
    }

    while (current && !matchesSimpleSelector(current, parts[i])) {
      current = current.parent;
    }
    if (!current) {
      return false;
    }
    current = current.parent;
  }

  return true;
};

const queryTree = (node, selector) => {
  const selectors = selector
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const results = [];

  const visit = (current) => {
    getChildNodes(current).forEach((child) => {
      if (
        isElementNode(child) &&
        selectors.some((item) => matchesSelectorChain(child, item))
      ) {
        results.push(child);
      }
      visit(child);
    });
  };

  visit(node);
  return results;
};

const cloneTree = (node, parent = null) => {
  if (isTextNode(node)) {
    return {
      type: "text",
      data: node.data || "",
      parent,
    };
  }

  const clone = {
    type: node.type,
    name: node.name,
    attribs: { ...(node.attribs || {}) },
    children: [],
    parent,
  };
  clone.children = getChildNodes(node).map((child) => cloneTree(child, clone));
  return clone;
};

// Clone a live DOM node into a detached, inert document. A plain
// `cloneNode(true)` stays owned by the live document, so every cloned <img>
// starts downloading immediately and `loading="lazy"` is ignored (#12).
// Documents from `createHTMLDocument` have no browsing context, so nothing
// imported into them fetches resources.
const cloneDomNode = (node) => {
  const ownerDocument = node.ownerDocument;
  const implementation = ownerDocument && ownerDocument.implementation;
  if (implementation && typeof implementation.createHTMLDocument === "function") {
    try {
      const inertDocument = implementation.createHTMLDocument("");
      return inertDocument.importNode(node, true);
    } catch (error) {
      // Fall through to a plain clone.
    }
  }
  return node.cloneNode(true);
};

const cloneNode = (node, context = {}) => {
  if (!node) return null;
  if (typeof node.cloneNode === "function") {
    return cloneDomNode(node);
  }
  if (context.$) {
    return context.$(node).clone().get(0) || null;
  }
  return cloneTree(node);
};

const removeNode = (node, context = {}) => {
  if (!node) return;
  if (typeof node.remove === "function") {
    node.remove();
    return;
  }
  if (context.$) {
    context.$(node).remove();
    return;
  }
  const siblings = node.parent?.children;
  if (Array.isArray(siblings)) {
    const index = siblings.indexOf(node);
    if (index !== -1) {
      siblings.splice(index, 1);
    }
  }
};

const hasClass = (node, className) => {
  if (node?.classList?.contains(className)) {
    return true;
  }
  return getClassName(node).split(/\s+/).includes(className);
};

const hasUserSelectNone = (node) => {
  if (node?.style?.userSelect === "none") {
    return true;
  }
  return /(?:^|;)\s*user-select\s*:\s*none\s*(?:;|$)/i.test(
    getAttribute(node, "style") || ""
  );
};

const joinChildren = (childResults) => {
  let children = "";
  for (let i = 0; i < childResults.length; i++) {
    const current = childResults[i];
    const previous = i > 0 ? childResults[i - 1] : "";

    if (current) {
      if (
        previous &&
        !previous.match(/[\s\n]$/) &&
        !current.match(/^[\s\n]/) &&
        previous.trim() &&
        current.trim()
      ) {
        children += " ";
      }
      children += current;
    }
  }

  return children;
};

const IGNORED_TAGS = new Set([
  "script",
  "style",
  "noscript",
  "template",
  "svg",
]);

const ADMONITION_ALERT_TYPES = {
  secondary: "note",
  success: "tip",
  info: "info",
  warning: "caution",
  danger: "danger",
};

const formatInlineCode = (value) => {
  const cleaned = value
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\u00A0/g, " ")
    .trim();
  if (!cleaned) return "";
  const backtickRuns = cleaned.match(/`+/g);
  const fenceLen = backtickRuns
    ? Math.max(...backtickRuns.map((run) => run.length)) + 1
    : 1;
  const fence = "`".repeat(fenceLen);
  const needsPadding =
    fenceLen > 1 && (cleaned.startsWith("`") || cleaned.endsWith("`"));
  return needsPadding ? `${fence} ${cleaned} ${fence}` : `${fence}${cleaned}${fence}`;
};

const formatCodeFence = (content, language = "") => {
  const backtickRuns = content.match(/`{3,}/g);
  const fenceLen = backtickRuns
    ? Math.max(...backtickRuns.map((run) => run.length)) + 1
    : 3;
  const fence = "`".repeat(fenceLen);
  return `\n${fence}${language}\n${content}\n${fence}\n\n`;
};

const extractCodeLanguage = (codeElement, preElement) => {
  const parent = preElement.parentElement || preElement.parent;
  const grandParent = parent && (parent.parentElement || parent.parent);
  const candidates = [
    getClassName(codeElement),
    getClassName(preElement),
    getClassName(parent),
    getClassName(grandParent),
  ];

  for (const className of candidates) {
    if (!className) continue;
    const match =
      className.match(/language-([\w#+.-]+)/) ||
      className.match(/hljs-([\w#+.-]+)/) ||
      className.match(/prism-([\w#+.-]+)/);
    if (match) {
      return match[1];
    }
  }
  return "";
};

const formatBlockquote = (content) => {
  const trimmed = content.replace(/\n{3,}/g, "\n\n").trim();
  if (!trimmed) return "";
  const quoted = trimmed
    .split("\n")
    .map((line) => (line.trim() ? `> ${line}` : ">"))
    .join("\n");
  return `\n${quoted}\n\n`;
};

const collectTableRows = (tableNode) => {
  const rows = [];
  const visit = (current) => {
    getChildNodes(current).forEach((child) => {
      if (!isElementNode(child)) return;
      const childTag = getTagName(child);
      if (childTag === "tr") {
        rows.push(child);
      } else if (
        childTag === "thead" ||
        childTag === "tbody" ||
        childTag === "tfoot"
      ) {
        visit(child);
      }
    });
  };
  visit(tableNode);
  return rows;
};

const getCellAlignment = (cell) => {
  const align = (getAttribute(cell, "align") || "").toLowerCase();
  if (align === "left") return ":---";
  if (align === "center") return ":---:";
  if (align === "right") return "---:";
  const style = getAttribute(cell, "style") || "";
  const match = style.match(/text-align\s*:\s*(left|center|right)/i);
  if (match) {
    const dir = match[1].toLowerCase();
    if (dir === "left") return ":---";
    if (dir === "center") return ":---:";
    if (dir === "right") return "---:";
  }
  return "---";
};

const formatTableCell = (cell, context) => {
  const content = joinChildren(
    getChildNodes(cell).map((child) => processNode(child, context))
  );
  return content
    .trim()
    .replace(/\n+/g, "<br>")
    .replace(/\|/g, "\\|");
};

const convertTable = (tableNode, context) => {
  const rows = collectTableRows(tableNode);
  if (rows.length === 0) return "";

  const parsedRows = rows
    .map((row) => {
      const cells = getChildNodes(row).filter((child) => {
        if (!isElementNode(child)) return false;
        const childTag = getTagName(child);
        return childTag === "th" || childTag === "td";
      });
      return {
        cells: cells.map((cell) => formatTableCell(cell, context)),
        alignments: cells.map(getCellAlignment),
      };
    })
    .filter((row) => row.cells.length > 0);

  if (parsedRows.length === 0) return "";

  const colCount = Math.max(...parsedRows.map((row) => row.cells.length));
  const pad = (arr, fill) =>
    Array.from({ length: colCount }, (_, i) => arr[i] ?? fill);

  const headerRow = parsedRows[0];
  const headerCells = pad(headerRow.cells, "");
  const separatorCells = pad(headerRow.alignments, "---");
  const bodyRows = parsedRows.slice(1).map((row) => pad(row.cells, ""));

  const formatRow = (cells) => `| ${cells.join(" | ")} |`;
  const lines = [
    formatRow(headerCells),
    formatRow(separatorCells),
    ...bodyRows.map(formatRow),
  ];

  return `\n${lines.join("\n")}\n\n`;
};

const convertList = (listNode, ordered, context, indent = "") => {
  const startAttr = ordered
    ? parseInt(getAttribute(listNode, "start") || "1", 10)
    : 1;
  const start = Number.isNaN(startAttr) ? 1 : startAttr;

  const directItems = getChildNodes(listNode).filter(
    (child) => isElementNode(child) && getTagName(child) === "li"
  );
  if (directItems.length === 0) return "";

  const rendered = directItems
    .map((item, index) => {
      const marker = ordered ? `${start + index}. ` : "- ";
      const childIndent = `${indent}${" ".repeat(marker.length)}`;
      const contentParts = [];
      const nestedLists = [];

      getChildNodes(item).forEach((child) => {
        if (isElementNode(child)) {
          const childTag = getTagName(child);
          if (childTag === "ul" || childTag === "ol") {
            nestedLists.push(
              convertList(child, childTag === "ol", context, childIndent)
            );
            return;
          }
        }
        contentParts.push(processNode(child, context));
      });

      const itemText = joinChildren(contentParts)
        .replace(/\n{2,}/g, "\n")
        .trim();
      const indentedText = itemText
        .split("\n")
        .map((line, i) => (i === 0 ? line : `${childIndent}${line}`))
        .join("\n");

      const nested = nestedLists.filter(Boolean).join("");
      return `${indent}${marker}${indentedText}\n${nested}`;
    })
    .join("");

  return indent === "" ? `\n${rendered}\n` : rendered;
};

const convertPre = (node, context) => {
  const codeElement = queryOne(node, "code", context);
  if (!codeElement) {
    const raw = textContentOf(node)
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\u00A0/g, " ")
      .replace(/^\n+|\n+$/g, "");
    return formatCodeFence(raw);
  }

  const language = extractCodeLanguage(codeElement, node);
  let codeContent = "";

  try {
    const originalContent =
      getAttribute(codeElement, "data-code") ||
      getAttribute(node, "data-code") ||
      getAttribute(codeElement, "data-raw");

    if (originalContent) {
      codeContent = originalContent;
    } else {
      const codeLines = queryAll(
        codeElement,
        "span[data-line], .token-line, .code-line, .highlight-line",
        context
      );
      if (codeLines.length > 0) {
        codeContent = codeLines.map(textContentOf).join("\n");
      } else {
        const codeLineDivs = queryAll(codeElement, "div", context);
        if (codeLineDivs.length > 0) {
          codeContent = codeLineDivs
            .map((lineDiv) => {
              const lineClassName = getClassName(lineDiv);
              if (
                lineClassName.includes("codeLineNumber") ||
                lineClassName.includes("LineNumber") ||
                lineClassName.includes("line-number") ||
                hasUserSelectNone(lineDiv)
              ) {
                return null;
              }
              return textContentOf(lineDiv);
            })
            .filter((line) => line !== null)
            .join("\n");
        } else {
          let rawText = textContentOf(codeElement);
          rawText = rawText.replace(/^Copy$/gm, "");
          rawText = rawText.replace(/^Copied!$/gm, "");
          rawText = rawText.replace(/^\s*Copy to clipboard\s*$/gm, "");

          codeContent = rawText;
        }
      }
    }

    codeContent = codeContent
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\u00A0/g, " ")
      .replace(/^\n+|\n+$/g, "");
  } catch (error) {
    codeContent = textContentOf(codeElement);
  }

  return formatCodeFence(codeContent, language);
};

const convertAdmonition = (node, context) => {
  const classes = getClassName(node).split(/\s+/);
  const themeType = classes
    .find((cls) => cls.startsWith("theme-admonition-"))
    ?.replace("theme-admonition-", "");
  const alertType = classes
    .find((cls) => cls.startsWith("alert--"))
    ?.replace("alert--", "");
  const type =
    themeType ||
    (alertType && ADMONITION_ALERT_TYPES[alertType]) ||
    alertType ||
    "note";

  const headingEl = getChildNodes(node).find(
    (child) =>
      isElementNode(child) && /admonitionHeading/i.test(getClassName(child))
  );
  const headingText = headingEl ? cleanText(textContentOf(headingEl)) : "";
  const bodyNodes = headingEl
    ? getChildNodes(node).filter((child) => child !== headingEl)
    : getChildNodes(node);
  const bodyText = joinChildren(
    bodyNodes.map((child) => processNode(child, context))
  ).trim();

  const label =
    headingText && headingText.toLowerCase() !== type.toLowerCase()
      ? `${type.toUpperCase()} (${headingText})`
      : type.toUpperCase();

  return formatBlockquote(`**${label}**: ${bodyText}`);
};

const processNode = (node, context = {}) => {
  if (isTextNode(node)) {
    return cleanText(textContentOf(node));
  }

  if (isContainerNode(node)) {
    return joinChildren(getChildNodes(node).map((child) => processNode(child, context)));
  }

  if (isElementNode(node)) {
    const tag = getTagName(node);

    if (IGNORED_TAGS.has(tag) || getAttribute(node, "hidden") !== null) {
      return "";
    }

    if (tag === "pre") {
      return convertPre(node, context);
    }

    if (tag === "table") {
      return convertTable(node, context);
    }

    if (tag === "ul") {
      return convertList(node, false, context);
    }

    if (tag === "ol") {
      return convertList(node, true, context);
    }

    if (
      (tag === "div" || tag === "section" || tag === "article") &&
      (hasClass(node, "theme-admonition") || hasClass(node, "admonition"))
    ) {
      return convertAdmonition(node, context);
    }

    const childResults = getChildNodes(node).map((child) =>
      processNode(child, context)
    );
    const children = joinChildren(childResults);

    switch (tag) {
      case "h1":
        return `\n# ${children.trim()}\n\n`;
      case "h2":
        return `\n## ${children.trim()}\n\n`;
      case "h3":
        return `\n### ${children.trim()}\n\n`;
      case "h4":
        return `\n#### ${children.trim()}\n\n`;
      case "h5":
        return `\n##### ${children.trim()}\n\n`;
      case "h6":
        return `\n###### ${children.trim()}\n\n`;
      case "p":
        return children.trim() ? `${children.trim()}\n\n` : "\n";
      case "strong":
      case "b":
        return children.trim() ? `**${children}**` : "";
      case "em":
      case "i":
        return children.trim() ? `*${children}*` : "";
      case "del":
      case "s":
        return children.trim() ? `~~${children}~~` : "";
      case "hr":
        return "\n---\n\n";
      case "code":
        if (getTagName(node.parentElement || node.parent) === "pre") {
          return children;
        }
        return formatInlineCode(children);
      case "li":
        return `- ${children.trim()}\n`;
      case "a": {
        const href = getAttribute(node, "href");
        if (href && !href.startsWith("#") && children.trim()) {
          return `[${children.trim()}](${href})`;
        }
        return children;
      }
      case "br":
        return "\n";
      case "blockquote":
        return formatBlockquote(children);
      case "summary":
        return children.trim() ? `**${children.trim()}**\n\n` : "";
      case "details":
        return `\n${children.trim()}\n\n`;
      case "img": {
        const src = getAttribute(node, "src");
        const alt = getAttribute(node, "alt") || "";
        return src ? `![${alt}](${src})` : "";
      }
      case "div":
      case "section":
      case "article":
        return `${children}\n`;
      default:
        return children;
    }
  }

  return "";
};

const convertToMarkdown = (input) => {
  const { root, context } = normalizeInput(input);
  if (!root) return "";

  return processNode(root, context)
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "")
    .trim();
};

const extractPageMarkdownFromRoot = (
  root,
  pageUrl,
  context = {},
  options = {}
) => {
  const mainContent =
    queryOne(root, "main article", context) ||
    queryOne(root, "main .markdown", context);
  if (options.requireDocContent && !mainContent) {
    return "";
  }

  const targetElement =
    mainContent ||
    queryOne(root, "main", context) ||
    queryOne(root, "article", context) ||
    queryOne(root, ".main-wrapper", context);

  if (!targetElement) return "";

  const clone = cloneNode(targetElement, context);
  if (!clone) return "";

  SELECTORS_TO_REMOVE.forEach((selector) => {
    queryAll(clone, selector, context).forEach((el) => removeNode(el, context));
  });

  const firstH1 = queryOne(clone, "h1", context);
  const title = firstH1 ? cleanText(textContentOf(firstH1)) : "Documentation Page";
  removeNode(firstH1, context);

  const content = convertToMarkdown(clone);
  return `# ${title}\n\nURL: ${pageUrl}\n\n${content}`;
};

const extractPageMarkdownFromDocument = (documentLike, pageUrl) => {
  return extractPageMarkdownFromRoot(documentLike, pageUrl);
};

const extractPageMarkdownFromHtml = (html, pageUrl, options = {}) => {
  const { root, context } = parseHtml(html);
  return extractPageMarkdownFromRoot(root, pageUrl, context, options);
};

const toMarkdownPathname = (pathname) => {
  let normalized = pathname || "/";
  if (normalized.endsWith("/")) {
    normalized = normalized.slice(0, -1);
  }
  if (!normalized) {
    normalized = "/index";
  }
  if (normalized.endsWith(".md")) {
    return normalized;
  }

  const lastSegment = normalized.slice(normalized.lastIndexOf("/") + 1);
  if (lastSegment.includes(".")) {
    return normalized.replace(/\.[^/.]+$/, ".md");
  }
  return `${normalized}.md`;
};

const getMarkdownRouteUrl = (pageUrl) => {
  try {
    const url = new URL(pageUrl);
    url.hash = "";
    url.search = "";
    url.pathname = toMarkdownPathname(url.pathname);
    return url.toString();
  } catch (error) {
    const [withoutHash] = String(pageUrl).split("#");
    const [withoutSearch] = withoutHash.split("?");
    return toMarkdownPathname(withoutSearch);
  }
};

module.exports = {
  LISTING_PAGE_CLASSES,
  SELECTORS_TO_REMOVE,
  isListingPageHtml,
  cleanText,
  convertToMarkdown,
  extractPageMarkdownFromDocument,
  extractPageMarkdownFromHtml,
  getMarkdownRouteUrl,
  toMarkdownPathname,
};
