# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## Unreleased

## 0.10.1 — 2027-01-01

### Changed

- Automated releases now publish via GitHub Actions OIDC npm Trusted Publishing (Node 24 / npm `>= 11.5.1`) with cryptographic npm provenance attestations and no stored npm tokens.

## 0.10.0 — 2027-01-01

### Added

- Temporary visual `"Copied!"` confirmation (checkmark icon, `data-copy-page-copied="true"`, and `aria-live="polite"` status) on copy actions, localizable via `labels.button.copied` and `copyPageButton.button.copied` (#15, #27).
- Configurable and localizable AI prompt via the `prompt` option (`{url}` placeholder or `(pageUrl) => string` on `<CopyPageButton />`) and the `copyPageButton.ai.prompt` translation ID (#23, #34).
- Opt-in split-button mode (`splitButton: true`) for one-click Markdown copy alongside the dropdown chevron toggle, with `labels.button.moreActions` / `copyPageButton.button.moreActions` (#24, #35).
- Zero-dependency `validateOptions` export so invalid plugin configuration surfaces clearly at Docusaurus start/build time (#25, #36).
- `package.json` `exports` map covering `.`, `./react`, `./src/*`, and `./package.json` for modern ESM and TypeScript `moduleResolution: "node16"` / `"nodenext"` (#21, #31).
- `SECURITY.md` vulnerability reporting policy and manual npm provenance release workflow (#19, #30).

### Changed

- Plugin options are now delivered via Docusaurus `contentLoaded` (`actions.setGlobalData`) + `@generated/globalData` instead of an inline `<script>` tag in `<head>`, eliminating CSP `script-src 'unsafe-inline'` violations (#19, #30).

### Fixed

- Markdown extraction now outputs valid GFM tables (with header separator, trailing pipes, alignment, escaped pipes, and HTML5 implicit-closing support for minified Docusaurus HTML), strips `<script>`, `<style>`, `<noscript>`, `<template>`, `<svg>`, hidden `<Tabs>` panels (`[hidden]`), `[role="tablist"]`, `.hash-link`, and self containers, fixes nested `<ul>`/`<ol>` duplication, handles complex code languages (`c++`, `c#`, `objective-c`) and nested backtick fences without stripping numeric lines, and supports Docusaurus 3 `.theme-admonition`, `<hr>`, `<del>`, `<details>/<summary>`, and named HTML entities (#16, #26).
- Keyboard accessibility and browser safety in `CopyPageButton`: `type="button"`, `role="menu"` / `role="menuitem"`, `Escape` to close and restore focus, `ArrowDown`/`ArrowUp`/`Home`/`End` navigation (without double-advancing on open), `aria-hidden` icons, `noopener,noreferrer` on `window.open`, and Blob URL revocation (#17, #28, #37).
- Client injection and CSS cleanup: debounced `resize` and `visibilitychange` listeners, `root = null` reset in `cleanup()`, Strategy 2 sidebar migration under `placement: "auto"`, removed dead locally-hashed `#copy-page-button-container` CSS rules, and un-nested `@media` queries (#18, #29).

## 0.9.0 — 2026-12-28

### Added

- `copy-link` action — copies a link to the current page's Markdown (`.md`) URL to the clipboard. It resolves the same URL the "Open in …" AI actions use (honouring `markdownUrl` / `generateMarkdownRoutes`), so on sites that serve per-page markdown it copies the `.md` link instead of the HTML page URL. Opt-in: it is not part of the default actions, so add `'copy-link'` to `enabledActions` to show it; labels are overridable via `labels.copyLink`. Thanks @azizbecha (#9).

### Removed

- The deprecated `docusaurus-route-update` DOM event listener in `src/client.js` (deprecated in 0.8.6). Docusaurus never dispatches this event, so default setups are unaffected: the button is injected through the `onRouteDidUpdate` client lifecycle. If your site dispatches the event itself as a workaround for #11, the dispatch no longer does anything — drop the workaround and use the default `injectButton: true`.

## 0.8.7 — 2026-11-27

### Fixed

- Blog listing pages (the post list, tags list, tag, and author pages) no longer get a "Copy page" button. It was inserted into the first `<article>` on the page, so Copy returned only that post (on the tags list, only the first letter group), titled "Documentation Page". Single blog posts keep the button and copy the whole post. Listing pages are detected by the `<html>` classes Docusaurus sets on them, re-checked after client-side navigation (#8).
- `generateMarkdownRoutes` no longer writes `.md` files for those listing pages (`/blog.md`, `/blog/tags.md`, `/blog/tags/<tag>.md`, `/blog/authors/<author>.md`), which contained only the first post or tag group. Single posts, docs, and docs category index pages are unchanged.

## 0.8.6 — 2026-11-10

### Fixed

- The auto-injected button now waits for hydration and survives client-side navigation (#11). Injection is driven by Docusaurus's `onRouteDidUpdate` client lifecycle instead of a `DOMContentLoaded` timer, a 100 ms URL poll, and `history.pushState`/`replaceState` patches. Previously the button could be inserted while React was still hydrating (React error #418, button lost for that page load) and usually vanished after navigating to another page. Thanks @willeastcott for the diagnosis.
- The button no longer converts the page to markdown when it mounts. Markdown is now extracted only when an action runs, which removes a full-article clone and conversion from every page view and keeps the content current after client-side navigation. The extraction clone is also built in a detached, inert document so cloned `<img>` elements can't start downloads that bypass `loading="lazy"` (#12). Thanks @germanattanasio.

### Deprecated

- The `docusaurus-route-update` DOM event listener. Docusaurus never dispatches this event; it stays in 0.8.x only so sites that dispatch it themselves as a #11 workaround keep working, and will be removed in 0.9.0. If you added that workaround (importing `src/client.js` with `injectButton: false`), you can drop it and go back to the default `injectButton: true`.

## 0.8.5 — 2026-10-12

### Fixed

- "View as markdown" now opens the blob as `text/plain;charset=utf-8`, so pages with non-ASCII text (CJK, accented characters, emoji) no longer render as mojibake. Thanks @wang1212 (#10).

## 0.8.4 — 2026-07-04

### Changed

- README now leads with an animated demo of the button in action instead of a static screenshot. No code changes.

## 0.8.3 — 2026-06-17

### Fixed

- `generateMarkdownRoutes` now works on sites configured with `trailingSlash: false`. Docusaurus emits flat `<route>.html` files under that setting (instead of the default `<route>/index.html`), which the build-time markdown generator didn't look for — so it silently produced zero `.md` files. It now resolves both layouts.

## 0.8.2 — 2026-06-11

### Fixed

- The actions dropdown now flips upward when there isn't enough room below the button (e.g. when the button is placed near the bottom of the page content, such as in a footer). It measures available viewport space and opens up or down accordingly, so the menu no longer renders off-screen.

## 0.8.1 — 2026-06-05

### Fixed

- Corrected the malformed "Open in Perplexity" icon. The previous SVG path didn't match the Perplexity mark; it now uses the official logo. ([#5](https://github.com/portdeveloper/docusaurus-plugin-copy-page-button/issues/5))

## 0.8.0 — 2026-06-02

### Added

- New `markdownUrl` option to control which URL the "Open in ChatGPT/Claude/…" actions reference, independent of `generateMarkdownRoutes`. Sites that already publish per-page markdown (e.g. an llms.txt setup) can set `markdownUrl: true` to point the AI links at `/path.md` without this plugin generating any files. Accepts `true` / `false`, or a `(pageUrl) => string` function when rendering the React component directly.
- Interaction tracking hooks. A `copy-page-button:action` event now fires on `document` for every dropdown action (`detail: { action, url }`), and the rendered DOM exposes `data-copy-page-button-container`, `data-copy-page-button-trigger`, and `data-copy-page-action="<id>"` attributes for delegated analytics listeners.

### Fixed

- `placement: "auto"` is now deterministic across loads. Previously, if the ToC sidebar hadn't mounted by the first injection attempt, the button could stay stuck in the in-article fallback for the rest of the page's life — and since that timing varied per load, placement looked inconsistent. The button now migrates from the article fallback up into the sidebar as soon as it appears.

## 0.7.0 — 2026-05-26

### Added

- Localization support with two override paths. (1) New `labels` plugin option lets sites pass title/description strings directly in `docusaurus.config.js` — works for any site, including one-site-per-language setups where each site has its own `defaultLocale`. (2) All visible labels and descriptions ("Copy page", "View as Markdown", "Open in ChatGPT", etc.) also go through Docusaurus's `translate()`, so standard multi-locale sites can override them per locale via `i18n/<locale>/code.json`. Default English text is unchanged. See README "Localization" section for the full ID list.

### Fixed

- TypeScript declarations now accept all supported `mcpServer` forms, including URL strings and objects that rely on the default server name.

## 0.6.2 — 2026-05-22

### Fixed

- Dropdown positioning is calculated before the menu first renders, preventing the first interaction from briefly showing the menu in the viewport's top-left corner.

## 0.6.1 — 2026-05-21

### Fixed

- Auto placement no longer injects a copy button into generic custom pages that only expose a `main` element. The no-ToC fallback now targets docs/article containers only.

## 0.6.0 — 2026-05-21

### Added

- Added Perplexity as a first-class AI action.
- Added optional MCP actions for copying MCP server config and opening Cursor or VS Code MCP install links when `mcpServer` is configured.
- Added `placement` option with `auto`, `toc`, and `article` modes.
- Added `injectButton: false` for sites that want to render the React component manually while still using build-time markdown route generation.
- Added a stable `docusaurus-plugin-copy-page-button/react` component entrypoint with TypeScript declarations.
- Added TypeScript declarations for plugin options.

### Fixed

- Auto placement now uses article placement on mobile or when the table of contents is hidden, avoiding invisible buttons inside hidden desktop ToC containers.
- Removed global breadcrumb width overrides from the component stylesheet so manual component usage does not alter host site breadcrumbs.

## 0.5.2 — 2026-05-16

### Fixed

- No-ToC fallback now injects the button inline after the breadcrumbs instead of as a `position: fixed` overlay in the viewport corner. Pages with `hideTableOfContents` or naturally empty TOCs now get the button at the top of the article column.
- Reserve `min-height: 56px` on the sidebar-mode container so the button slot is sized before React mounts, reducing layout shift on first paint.
- Button and dropdown items inherit `--ifm-font-family-base` instead of falling back to the browser's default button font.
- Replaced the chained `setTimeout` polling with a `MutationObserver` on `document.body` so the button appears the moment the TOC or article mounts. Periodic check remains as a safety net.

Reported by @Simek in [facebook/react-native-website#5085](https://github.com/facebook/react-native-website/pull/5085).

## 0.5.1 — 2026-05-15

### Fixed

- ChatGPT button now opens `chatgpt.com` directly instead of relying on the legacy `chat.openai.com` redirect.
- Gemini button now routes to Google's AI Mode (`google.com/search?udm=50`), which actually prefills the prompt — the previous `gemini.google.com/guided-learning?query=` URL silently ignored the query parameter.

## 0.5.0 — 2026-04-30

### Added

- Added optional markdown URL generation for Docusaurus docs pages with `generateMarkdownRoutes`.
