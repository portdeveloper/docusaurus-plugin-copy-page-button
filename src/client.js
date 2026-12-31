import React from "react";
import { createRoot } from "react-dom/client";
import CopyPageButton from "./CopyPageButton";
import ExecutionEnvironment from '@docusaurus/ExecutionEnvironment';
import globalData from '@generated/globalData';
import { LISTING_PAGE_CLASSES } from "./htmlToMarkdown";

// Docusaurus calls this client-module lifecycle from a layout effect after
// every route commit. The first call (previousLocation === null) happens once
// hydration has committed, so injecting from here never mutates server-
// rendered DOM React is still hydrating (#11). Assigned below in the browser.
let routeDidUpdate = null;

export function onRouteDidUpdate(args) {
  if (routeDidUpdate) {
    routeDidUpdate(args);
  }
}

// Only run in browser environment
if (ExecutionEnvironment.canUseDOM) {
  let root = null;
  let initialized = false;
  let recheckInterval = null;
  let migrationInterval = null;
  let injectionAttempts = 0;

  const getPluginOptions = () => {
    const pluginData = globalData && globalData["copy-page-button-plugin"];
    const globalOptions =
      (pluginData && pluginData.default) ||
      (pluginData && Object.values(pluginData)[0]) ||
      null;
    const windowOptions =
      typeof window !== "undefined" && window.__COPY_PAGE_BUTTON_OPTIONS__;
    return globalOptions || windowOptions || {};
  };

  const getPlacement = () => getPluginOptions().placement || "auto";

  // Blog list/tag/author pages show several posts, each in its own <article>;
  // a button there would copy only the first post, so those pages get none.
  // Docusaurus marks them with <html> classes (ThemeClassNames.page).
  const isListingPage = () => {
    const classList = document.documentElement.classList;
    return LISTING_PAGE_CLASSES.some((name) => classList.contains(name));
  };

  const isVisible = (element) => {
    if (!element) {
      return false;
    }
    const style = window.getComputedStyle(element);
    return (
      element.offsetWidth > 0 &&
      element.offsetHeight > 0 &&
      style.display !== "none" &&
      style.visibility !== "hidden"
    );
  };

  const shouldUseArticlePlacement = (sidebar) => {
    const placement = getPlacement();
    if (placement === "article") {
      return true;
    }
    if (placement === "toc") {
      return false;
    }
    return !sidebar || !isVisible(sidebar) || window.innerWidth <= 996;
  };

  // Find the ToC sidebar element using all known selectors.
  const findSidebar = () =>
    document.querySelector(".theme-doc-toc-desktop") ||
    document.querySelector(".table-of-contents") ||
    document.querySelector('[class*="tableOfContents"]') ||
    document.querySelector('[class*="toc"]');

  // Find docs/article content for the no-ToC fallback. Avoid generic `main`
  // so custom pages do not get a copy button just because auto injection is on.
  const findArticleContent = () =>
    document.querySelector("article") ||
    document.querySelector(".theme-doc-markdown") ||
    document.querySelector(".markdown") ||
    document.querySelector('[class*="docItemContainer"]');

  // Fallback injection for pages without TOC.
  // Inject the button inline at the top of the article (right after the
  // breadcrumbs if present, otherwise as the article's first child). Keeps the
  // button in normal document flow — fixed-viewport placement is brittle
  // because it overlaps navbars/edit-this-page widgets.
  const injectToFallbackLocation = () => {
    if (isListingPage()) {
      cleanup();
      return;
    }

    // Prefer the actual <article> element since that's where breadcrumbs/h1 live.
    const articleContent = findArticleContent();

    if (!articleContent) {
      return; // No suitable container found
    }

    let container = document.getElementById("copy-page-button-container");
    if (container && articleContent.contains(container)) {
      return; // Already properly attached
    }

    if (container) {
      cleanup();
    }

    container = document.createElement("div");
    container.id = "copy-page-button-container";
    container.dataset.fallback = "true";

    const pluginOptions = getPluginOptions();
    const customStyles = pluginOptions.customStyles || {};
    const buttonStyles = customStyles.button?.style || {};

    // If the user explicitly set positioning props on the button config, honor them.
    const positioningProps = ['position', 'top', 'right', 'bottom', 'left', 'zIndex', 'transform'];
    let hasCustomPositioning = false;
    positioningProps.forEach(prop => {
      if (buttonStyles[prop] !== undefined) {
        container.style[prop] = buttonStyles[prop];
        hasCustomPositioning = true;
      }
    });

    // Default fallback: inline, right-aligned within the article column. Sits
    // in the normal flow above the H1 so it doesn't fight with anything else.
    if (!hasCustomPositioning) {
      container.style.display = 'flex';
      container.style.justifyContent = 'flex-end';
      container.style.margin = '0 0 12px 0';
    }

    const containerStyles = customStyles.container?.style || {};
    Object.assign(container.style, containerStyles);

    // Place after breadcrumbs if present (typical Docusaurus docs layout), otherwise prepend.
    const breadcrumbs = articleContent.querySelector(".theme-doc-breadcrumbs");
    if (breadcrumbs && breadcrumbs.parentElement === articleContent) {
      breadcrumbs.insertAdjacentElement("afterend", container);
    } else {
      articleContent.insertBefore(container, articleContent.firstChild);
    }

    if (root) {
      try {
        root.unmount();
      } catch (e) {
        // Silent cleanup
      }
    }
    root = createRoot(container);

    const renderOptions = getPluginOptions();
    root.render(React.createElement(CopyPageButton, {
      customStyles: renderOptions.customStyles,
      enabledActions: renderOptions.enabledActions,
      generateMarkdownRoutes: renderOptions.generateMarkdownRoutes,
      markdownUrl: renderOptions.markdownUrl,
      mcpServer: renderOptions.mcpServer,
      labels: renderOptions.labels
    }));
  };

  // Fast injection for navigation (when sidebar already exists)
  const fastInjectCopyPageButton = () => {
    if (isListingPage()) {
      cleanup();
      return;
    }

    const sidebar = findSidebar();

    if (!sidebar && getPlacement() === "toc") {
      return;
    }

    if (shouldUseArticlePlacement(sidebar)) {
      // If no visible sidebar, try fallback injection to the article content area.
      injectToFallbackLocation();
      return;
    }

    let container = document.getElementById("copy-page-button-container");
    if (container && sidebar.contains(container)) {
      return; // Already properly attached
    }

    if (container) {
      cleanup();
    }

    container = document.createElement("div");
    container.id = "copy-page-button-container";

    // Apply custom positioning styles to the container if provided
    const pluginOptions = getPluginOptions();
    const customStyles = pluginOptions.customStyles || {};
    const buttonStyles = customStyles.button?.style || {};
    
    // Check if button config has positioning styles that should be applied to container
    const positioningProps = ['position', 'top', 'right', 'bottom', 'left', 'zIndex', 'transform'];
    positioningProps.forEach(prop => {
      if (buttonStyles[prop] !== undefined) {
        container.style[prop] = buttonStyles[prop];
      }
    });
    
    // Also apply container-specific styles
    const containerStyles = customStyles.container?.style || {};
    Object.assign(container.style, containerStyles);

    sidebar.insertBefore(container, sidebar.firstChild);

    if (root) {
      try {
        root.unmount();
      } catch (e) {
        // Silent cleanup
      }
    }
    root = createRoot(container);

    const renderOptions = getPluginOptions();
    root.render(React.createElement(CopyPageButton, {
      customStyles: renderOptions.customStyles,
      enabledActions: renderOptions.enabledActions,
      generateMarkdownRoutes: renderOptions.generateMarkdownRoutes,
      markdownUrl: renderOptions.markdownUrl,
      mcpServer: renderOptions.mcpServer,
      labels: renderOptions.labels
    }));
  };

  // Reliable injection for page refresh/initial load (when DOM might not be ready)
  const reliableInjectCopyPageButton = () => {
    if (isListingPage()) {
      cleanup();
      return;
    }

    injectionAttempts++;
    
    const sidebar = findSidebar();

    if (!sidebar && getPlacement() === "toc") {
      if (injectionAttempts < 30) {
        setTimeout(reliableInjectCopyPageButton, 100);
      }
      return;
    }

    if (shouldUseArticlePlacement(sidebar)) {
      // Try fallback injection to the article content area.
      const articleContent = findArticleContent();
        
      if (articleContent) {
        injectToFallbackLocation();
        injectionAttempts = 0; // Reset counter on success
        return;
      } else if (injectionAttempts < 30) { // Try for 3 seconds max
        setTimeout(reliableInjectCopyPageButton, 100);
      }
      return;
    }

    let container = document.getElementById("copy-page-button-container");
    if (container && sidebar.contains(container)) {
      injectionAttempts = 0; // Reset counter on success
      return; // Already properly attached
    }

    if (container) {
      cleanup();
    }

    container = document.createElement("div");
    container.id = "copy-page-button-container";

    // Apply custom positioning styles to the container if provided
    const pluginOptions = getPluginOptions();
    const customStyles = pluginOptions.customStyles || {};
    const buttonStyles = customStyles.button?.style || {};
    
    // Check if button config has positioning styles that should be applied to container
    const positioningProps = ['position', 'top', 'right', 'bottom', 'left', 'zIndex', 'transform'];
    positioningProps.forEach(prop => {
      if (buttonStyles[prop] !== undefined) {
        container.style[prop] = buttonStyles[prop];
      }
    });
    
    // Also apply container-specific styles
    const containerStyles = customStyles.container?.style || {};
    Object.assign(container.style, containerStyles);

    sidebar.insertBefore(container, sidebar.firstChild);

    if (root) {
      try {
        root.unmount();
      } catch (e) {
        // Silent cleanup
      }
    }
    root = createRoot(container);

    const renderOptions = getPluginOptions();
    root.render(React.createElement(CopyPageButton, {
      customStyles: renderOptions.customStyles,
      enabledActions: renderOptions.enabledActions,
      generateMarkdownRoutes: renderOptions.generateMarkdownRoutes,
      markdownUrl: renderOptions.markdownUrl,
      mcpServer: renderOptions.mcpServer,
      labels: renderOptions.labels
    }));

    // Reset injection attempts on successful injection
    injectionAttempts = 0;
    
    // Clear any existing recheck interval since button is now injected
    if (recheckInterval) {
      clearInterval(recheckInterval);
      recheckInterval = null;
    }
  };

  const cleanup = () => {
    const container = document.getElementById("copy-page-button-container");
    if (container) {
      if (root) {
        try {
          root.unmount();
        } catch (e) {
          // Silent cleanup
        }
        root = null;
      }
      container.remove();
    }
  };

  // Fast route change handler (navigation within SPA)
  const handleRouteChange = () => {
    if (isListingPage()) {
      cleanup();
      return;
    }

    // Check if button is properly attached before cleaning up
    const container = document.getElementById("copy-page-button-container");
    const sidebar = findSidebar();
    
    // Check if button is attached to sidebar or fallback location
    const articleContent = findArticleContent();
    
    const shouldUseArticle = shouldUseArticlePlacement(sidebar);
    const buttonProperlyAttached = container && (
      shouldUseArticle
        ? articleContent && articleContent.contains(container)
        : sidebar && sidebar.contains(container)
    );
    
    // Only cleanup and re-inject if button is not properly attached
    if (!buttonProperlyAttached) {
      cleanup();

      // Clear any existing recheck interval
      if (recheckInterval) {
        clearInterval(recheckInterval);
        recheckInterval = null;
      }

      // Drop any pending fallback->sidebar migration from the previous route.
      if (migrationInterval) {
        clearInterval(migrationInterval);
        migrationInterval = null;
      }
      
      // Use fast injection for navigation since DOM is already stable
      if (window.innerWidth <= 996) {
        // Mobile/tablet: small delay for sidebar re-rendering
        setTimeout(fastInjectCopyPageButton, 50);
      } else {
        // Desktop: immediate injection
        fastInjectCopyPageButton();
      }
    }
  };

  // Migrate an `auto`-placement button from the in-article fallback up into the
  // ToC sidebar once the sidebar mounts and becomes visible. This is what makes
  // auto placement deterministic across loads: regardless of whether the
  // sidebar was ready at first paint, the button ends up in the same spot.
  const watchForSidebarMigration = () => {
    if (migrationInterval) {
      clearInterval(migrationInterval);
    }

    let ticks = 0;
    const maxTicks = 30; // ~15s, matching the other injection safety nets

    migrationInterval = setInterval(() => {
      ticks++;

      const container = document.getElementById("copy-page-button-container");
      const stillInFallback = container && container.dataset.fallback === "true";

      // Nothing left to migrate (button moved, removed, or route changed).
      if (!stillInFallback) {
        clearInterval(migrationInterval);
        migrationInterval = null;
        return;
      }

      // Once a visible desktop ToC exists, re-run injection — it now resolves to
      // the sidebar and cleanly moves the button out of the article.
      if (!shouldUseArticlePlacement(findSidebar())) {
        reliableInjectCopyPageButton();
        clearInterval(migrationInterval);
        migrationInterval = null;
        return;
      }

      if (ticks >= maxTicks) {
        clearInterval(migrationInterval);
        migrationInterval = null;
      }
    }, 500);
  };

  let mountObserver = null;

  // Reliable initialization for page refresh/initial load.
  // Uses MutationObserver as the primary detection mechanism — fires the
  // moment the ToC or article mounts, without waiting for a setTimeout poll
  // cycle. Falls back to periodic polling as a safety net for edge cases
  // where the observer misses the event (e.g. async theme hydration).
  const initializeButton = () => {
    injectionAttempts = 0;

    const stopMountObserver = () => {
      if (mountObserver) {
        mountObserver.disconnect();
        mountObserver = null;
      }
    };

    const tryInject = () => {
      const sidebar = findSidebar();
      const articleContent = findArticleContent();
      if (!sidebar && !articleContent) {
        return false;
      }
      reliableInjectCopyPageButton();
      return true;
    };

    const maybeWatchForSidebarMigration = () => {
      const placedContainer = document.getElementById("copy-page-button-container");
      const landedInFallback =
        placedContainer && placedContainer.dataset.fallback === "true";
      if (landedInFallback && getPlacement() === "auto") {
        watchForSidebarMigration();
      }
    };

    // Strategy 1: synchronous attempt if DOM is already there.
    if (tryInject()) {
      // Under `auto` placement, a first attempt can land in the in-article
      // fallback simply because the ToC sidebar hasn't mounted (or isn't yet
      // measured as visible) this early in hydration. If we stopped here, the
      // button would be stuck inline for the rest of the page's life — and
      // since the timing varies per load, that's exactly the "inconsistent
      // placement" maintainers see. Hand off to a dedicated watcher that
      // migrates the button up into the sidebar the moment it appears.
      maybeWatchForSidebarMigration();
      return;
    }

    // Strategy 2: MutationObserver watches for the ToC or article to appear.
    // This is the primary mechanism — it fires immediately on mount instead
    // of waiting for the next poll tick.
    stopMountObserver();
    mountObserver = new MutationObserver(() => {
      if (tryInject()) {
        stopMountObserver();
        maybeWatchForSidebarMigration();
      }
    });
    mountObserver.observe(document.body, { childList: true, subtree: true });

    // Strategy 3: backup periodic check. Some Docusaurus hydration patterns
    // (especially with @docusaurus/faster) re-render the ToC after initial
    // mount, which the observer may have already disconnected from.
    startPeriodicCheck();

    // Hard stop after 15s so we don't keep an observer alive forever on
    // pages that genuinely have no article + no ToC (404s, custom layouts).
    setTimeout(stopMountObserver, 15000);
  };

  // Periodic check - only for initial page load issues
  const startPeriodicCheck = () => {
    let recheckCount = 0;
    const maxRechecks = 30; // 15 seconds total - increased for slower loading pages
    
    // Clear any existing interval
    if (recheckInterval) {
      clearInterval(recheckInterval);
    }
    
    recheckInterval = setInterval(() => {
      recheckCount++;
      const container = document.getElementById("copy-page-button-container");
      const sidebar = findSidebar();
      const articleContent = findArticleContent();
      
      const shouldUseArticle = shouldUseArticlePlacement(sidebar);
      const needsInjection = (sidebar || articleContent) && (!container ||
        (shouldUseArticle
          ? (!articleContent || !articleContent.contains(container))
          : (!sidebar || !sidebar.contains(container))));
      
      if (needsInjection) {
        reliableInjectCopyPageButton();
      }
      
      const buttonProperlyAttached = container && (
        shouldUseArticle
          ? articleContent && articleContent.contains(container)
          : sidebar && sidebar.contains(container)
      );
      
      if (recheckCount >= maxRechecks || buttonProperlyAttached) {
        clearInterval(recheckInterval);
        recheckInterval = null;
      }
    }, 500);
  };

  const initializeOnce = () => {
    if (initialized) {
      return;
    }
    initialized = true;
    initializeButton();
  };

  routeDidUpdate = ({ location: nextLocation, previousLocation }) => {
    if (!initialized) {
      initializeOnce();
      return;
    }
    // Hash/query-only changes keep the same page and the same button.
    if (
      previousLocation &&
      nextLocation &&
      nextLocation.pathname === previousLocation.pathname
    ) {
      return;
    }
    // Helmet applies the new page's <html> class in a requestAnimationFrame
    // queued during this same commit, so by our frame the class (used by
    // isListingPage) is current. The class observer below is the safety net.
    requestAnimationFrame(handleRouteChange);
  };

  // Re-check placement whenever the <html> class changes, in case Helmet
  // applies it later than the frame above (e.g. a deferred re-render): adds
  // the button when leaving a listing page, removes it on arriving at one.
  new MutationObserver(() => {
    if (initialized) {
      handleRouteChange();
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

  // Loaded after hydration already finished (e.g. imported lazily from another
  // client module rather than registered by the plugin): there is no first
  // onRouteDidUpdate call left to wait for, so initialize now. Docusaurus sets
  // <html data-has-hydrated="true"> once hydration completes.
  if (document.documentElement.getAttribute("data-has-hydrated") === "true") {
    initializeOnce();
  }

  // Force re-injection on page visibility change (helps with tab switching and refreshes)
  let visibilityTimer = null;
  document.addEventListener('visibilitychange', () => {
    if (initialized && !document.hidden) {
      if (visibilityTimer) {
        clearTimeout(visibilityTimer);
      }
      visibilityTimer = setTimeout(() => {
        visibilityTimer = null;
        const container = document.getElementById("copy-page-button-container");
        const sidebar = findSidebar();
        const articleContent = findArticleContent();
        
        const shouldUseArticle = shouldUseArticlePlacement(sidebar);
        const needsInjection = (sidebar || articleContent) && (!container ||
          (shouldUseArticle
            ? (!articleContent || !articleContent.contains(container))
            : (!sidebar || !sidebar.contains(container))));
        
        if (needsInjection) {
          reliableInjectCopyPageButton();
        }
      }, 200);
    }
  });

  // Handle responsive layout changes (debounced so window dragging doesn't
  // trigger rapid unmount/remount cycles).
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    if (resizeTimer) {
      clearTimeout(resizeTimer);
    }
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      if (!initialized) {
        return; // Never touch the DOM before hydration has committed.
      }
      const container = document.getElementById("copy-page-button-container");
      const sidebar = findSidebar();
      const articleContent = findArticleContent();

      const sidebarVisible = isVisible(sidebar);
      const shouldUseArticle = shouldUseArticlePlacement(sidebar);

      const buttonProperlyAttached = container && (
        shouldUseArticle
          ? articleContent && articleContent.contains(container)
          : sidebar && sidebar.contains(container)
      );

      if ((sidebarVisible || articleContent) && !buttonProperlyAttached) {
        cleanup();
        fastInjectCopyPageButton(); // Use fast injection for resize
      } else if (!sidebarVisible && !articleContent && buttonProperlyAttached) {
        cleanup();
      }
    }, 300);
  });
}
