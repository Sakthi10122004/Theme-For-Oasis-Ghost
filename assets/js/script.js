// =====================================================================
//  ON-DEMAND GHOST APPS (Portal + Search)
//  PERF: Ghost's Portal script is ~2.5 MB (~550 KB gzipped) and Search is
//  ~130 KB. Ghost normally loads both on every page as `defer` scripts,
//  which also holds back DOMContentLoaded (menu, buttons) until they have
//  downloaded. default.hbs now renders Ghost's exact tags inside an inert
//  <template id="gh-deferred-apps">; they are activated here:
//    - immediately, if the URL needs them (#/portal, #/search, magic-link
//      or Stripe query params),
//    - as soon as the visitor shows intent (hover/focus/touch on a
//      sign-in link, the subscribe form or the search button),
//    - when the URL hash changes to #/portal... or #/search.
//  They are NOT loaded for visitors who never use them (the floating Portal
//  button is off in Ghost settings, so nothing else needs Portal). Loading
//  them at idle time was still counted as Total Blocking Time by PageSpeed.
// =====================================================================
(function () {
  var tpl = document.getElementById('gh-deferred-apps');
  if (!tpl || !tpl.content) return;

  var started = {}, loaded = {};
  function activate(selector, onload) {
    if (started[selector]) { if (onload) onload(); return; }
    var src = tpl.content.querySelector(selector);
    if (!src) return;
    started[selector] = true;
    var s = document.createElement('script');
    for (var i = 0; i < src.attributes.length; i++) {
      s.setAttribute(src.attributes[i].name, src.attributes[i].value);
    }
    s.async = true;
    s.addEventListener('load', function () { loaded[selector] = true; });
    if (onload) s.addEventListener('load', onload);
    document.head.appendChild(s);
  }
  function loadPortal() { activate('script[data-ghost]'); }
  function loadSearch(cb) { activate('script[data-sodo-search]', cb); }

  // 1. URL needs an app right away
  var hash = location.hash, qs = location.search;
  if (hash.indexOf('#/portal') === 0 || /[?&](action|success|token|stripe|uuid|key|giftRedemption)=/.test(qs)) loadPortal();
  if (/^#\/search\/?$/.test(hash)) loadSearch();

  // 2. Subscribe forms: hold an early submit until Portal has attached its
  //    handler (Portal binds with form.addEventListener('submit', ...)).
  Array.prototype.forEach.call(document.querySelectorAll('form[data-members-form]'), function (form) {
    var bound = false, pending = false;
    var native = form.addEventListener;
    form.addEventListener = function (type) {
      native.apply(form, arguments);
      if (type === 'submit' && !bound) {
        bound = true;
        if (pending) { pending = false; setTimeout(function () { form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true })); }, 0); }
      }
    };
    native.call(form, 'submit', function (e) {
      if (bound) return;
      e.preventDefault();          // never fall back to a native GET reload
      e.stopImmediatePropagation();
      if (pending) return;
      pending = true;
      form.classList.add('loading'); // same visual state Portal uses
      loadPortal();
      setTimeout(function () {     // Portal never arrived (offline / blocked CDN)
        if (bound || !pending) return;
        pending = false;
        form.classList.remove('loading');
        form.classList.add('error');
        var err = form.querySelector('[data-members-error]');
        if (err) err.textContent = 'Could not reach the server. Please check your connection and try again.';
      }, 15000);
    });
  });

  // 3. Intent: start downloading before the click lands
  var INTENT = '[data-portal], form[data-members-form], [data-ghost-search], a[href*="#/portal"]';
  function onIntent(e) {
    var t = e.target && e.target.closest && e.target.closest(INTENT);
    if (!t) return;
    if (t.matches('[data-ghost-search]')) loadSearch(); else loadPortal();
  }
  ['pointerover', 'focusin', 'touchstart'].forEach(function (ev) {
    document.addEventListener(ev, onIntent, { capture: true, passive: true });
  });

  // 4. Clicks that land before the app has loaded
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest && e.target.closest('[data-ghost-search], [data-portal], a[href^="#/portal"]');
    if (!t) return;
    if (t.matches('[data-ghost-search]')) {
      if (loaded['script[data-sodo-search]']) return; // Search handles its own clicks once loaded
      e.preventDefault();
      location.hash = '#/search'; // Search opens itself from this hash on start-up
      loadSearch();
    } else if (!loaded['script[data-ghost]']) {
      var href = t.getAttribute('href') || '';
      if (href.indexOf('#/portal') !== 0) {
        e.preventDefault();
        location.hash = '#/portal/' + (t.getAttribute('data-portal') || 'signup');
      } // else: the link itself sets the #/portal hash, which Portal reads on start-up
      loadPortal();
    }
  }, true);

  // Ctrl/Cmd + K before Search has loaded
  document.addEventListener('keydown', function (e) {
    if (e.key === 'k' && (e.metaKey || e.ctrlKey) && !loaded['script[data-sodo-search]']) {
      e.preventDefault();
      location.hash = '#/search';
      loadSearch();
    }
  });

  // 5. Any other way the hash gets set (links to /#/portal/... from menus or
  //    post content, history navigation): the app opens itself from the hash.
  window.addEventListener('hashchange', function () {
    if (location.hash.indexOf('#/portal') === 0) loadPortal();
    else if (/^#\/search\/?$/.test(location.hash)) loadSearch();
  });
})();

// INDEX PAGE JS

(function () {
  var btn = document.getElementById('adminResponsesBtn');
  if (!btn) return;
  // PERF / best practice: this admin-session check is only needed for a hidden
  // button inside the "Get started" modal. For normal visitors it returns 403,
  // which shows up as a console error in PageSpeed — so only run it the first
  // time someone opens the modal.
  var checked = false;
  document.addEventListener('click', function (e) {
    if (checked || !(e.target.closest && e.target.closest('.js-get-started'))) return;
    checked = true;
  fetch('/ghost/api/admin/users/me/', {
    method: 'GET',
    credentials: 'include',
    headers: { 'Accept': 'application/json' }
  }).then(function (r) {
    if (r.status === 200) btn.style.display = 'inline-flex';
  }).catch(function () { /* not an admin, button stays hidden */ });
  });
})();

// Critical JavaScript (loads immediately)

(function () {
  // =====================================================
  //  GHOST NATIVE ANNOUNCEMENT BAR DETECTION
  //  Dynamically measures the bar height and sets the
  //  CSS variable so header + content offset correctly.
  // =====================================================
  (function initAnnouncementPopup() {
    // =====================================================
    //  ANNOUNCEMENT POPUP
    //  Intercepts Ghost's native .gh-announcement-bar,
    //  hides it, and shows a branded popup modal instead.
    //  Shown once per session via sessionStorage.
    // =====================================================

    var SESSION_KEY = 'oasis_announcement_seen';

    function getBarText(bar) {
      // Ghost puts the message in .gh-announcement-bar-content or as direct text
      var inner = bar.querySelector('.gh-announcement-bar-content');
      return (inner ? inner.innerHTML : bar.innerHTML).trim();
    }

    function showPopup(bar) {
      // Hide the native bar immediately (before paint if possible)
      bar.style.setProperty('display', 'none', 'important');

      // Don't show again this session
      if (sessionStorage.getItem(SESSION_KEY)) return;

      var msg = getBarText(bar);
      if (!msg) return; // Nothing to display

      var popup = document.getElementById('announcementPopup');
      var body = document.getElementById('announcementPopupBody');
      var backdrop = document.getElementById('announcementPopupBackdrop');
      var closeBtn = document.getElementById('announcementPopupClose');
      var dismissBtn = document.getElementById('announcementPopupDismiss');

      if (!popup || !body) return;

      body.innerHTML = msg;
      popup.classList.add('active');
      popup.removeAttribute('inert');
      if (backdrop) backdrop.classList.add('active');
      document.body.classList.add('announcement-popup-open');

      function closePopup() {
        // Move focus away before hiding so no descendant is focused while inert
        if (popup.contains(document.activeElement)) {
          document.activeElement.blur();
        }
        popup.classList.remove('active');
        popup.setAttribute('inert', '');
        if (backdrop) backdrop.classList.remove('active');
        document.body.classList.remove('announcement-popup-open');
        sessionStorage.setItem(SESSION_KEY, '1');
      }

      if (closeBtn) closeBtn.addEventListener('click', closePopup);
      if (dismissBtn) dismissBtn.addEventListener('click', closePopup);
      if (backdrop) backdrop.addEventListener('click', closePopup);

      document.addEventListener('keydown', function onKey(e) {
        if (e.key === 'Escape') {
          closePopup();
          document.removeEventListener('keydown', onKey);
        }
      });
    }

    function hideNativeBar(bar) {
      bar.style.setProperty('display', 'none', 'important');
    }

    // Check if bar already exists (cached DOM / pre-rendered)
    var existing = document.querySelector('.gh-announcement-bar');
    if (existing) { showPopup(existing); }

    // Watch for Ghost to inject it dynamically.
    // PERF: the observer is disconnected as soon as the bar is found, or a few
    // seconds after page load (it used to watch every DOM change forever).
    var barObserver = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var node = added[j];
          if (node.nodeType === 1) {
            if (node.classList && node.classList.contains('gh-announcement-bar')) {
              barObserver.disconnect(); showPopup(node); return;
            }
            var inner = node.querySelector && node.querySelector('.gh-announcement-bar');
            if (inner) { barObserver.disconnect(); showPopup(inner); return; }
          }
        }
      }
    });
    if (!existing) {
      barObserver.observe(document.documentElement, { childList: true, subtree: true });
      var stopWatching = function () { setTimeout(function () { barObserver.disconnect(); }, 8000); };
      if (document.readyState === 'complete') stopWatching();
      else window.addEventListener('load', stopWatching);
    }
  })();

  // Lazy load images with Intersection Observer
  if ('IntersectionObserver' in window) {
    const lazyImages = [].slice.call(document.querySelectorAll('img.lazy-load'));

    let lazyImageObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          let lazyImage = entry.target;
          // If image hasn't loaded yet, trigger load
          if (!lazyImage.complete) {
            lazyImage.classList.add('lazy-loaded');
          }
          lazyImageObserver.unobserve(lazyImage);
        }
      });
    }, {
      rootMargin: '50px 0px',
      threshold: 0.01
    });

    lazyImages.forEach(function (lazyImage) {
      lazyImageObserver.observe(lazyImage);
    });
  }

  // Basic counter animation (optimized)
  const counters = document.querySelectorAll(".count");
  if (counters.length) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const counter = entry.target;
          const target = +counter.getAttribute("data-target") || 0;
          if (target > 0) {
            animateCounter(counter, target);
          }
          observer.unobserve(counter);
        }
      });
    }, { threshold: 0.5 });

    counters.forEach(counter => observer.observe(counter));

    function animateCounter(element, target) {
      let count = 0;
      const increment = target / 50; // Faster animation
      const duration = 1000; // 1 second
      const stepTime = Math.max(16, duration / 50); // ~60fps

      const timer = setInterval(() => {
        count += increment;
        if (count >= target) {
          count = target;
          clearInterval(timer);
        }
        element.textContent = Math.floor(count);
      }, stepTime);
    }
  }

  // ── Global broken-image handler ─────────────────────────────────────────
  // Registered synchronously (before images load) so no failure is missed.
  // Matches the blog page placeholder style: muted bg + red circle icon.
  (function () {
    function applyPlaceholder(img) {
      if (img.dataset.brokenHandled) return;
      img.dataset.brokenHandled = '1';

      // Use naturalWidth/Height if available, else the rendered size, else fallback
      var w = img.naturalWidth || img.offsetWidth || img.width || 400;
      var h = img.naturalHeight || img.offsetHeight || img.height || 300;
      if (w < 1) w = 400;
      if (h < 1) h = 300;

      // Build an SVG that looks like the blog placeholder:
      // muted background + centred red circle — same as .blog-card-image.placeholder
      var svgContent =
        '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '">' +
        '<rect width="100%" height="100%" fill="#ebe9de"/>' +
        '<circle cx="50%" cy="50%" r="15%" fill="#fd635a" opacity="0.4"/>' +
        '</svg>';

      // Swap src — the <img> stays in the DOM so layout is unchanged
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgContent);

      // Ensure it still fills its container properly
      img.style.objectFit = 'cover';
      img.removeAttribute('srcset');
    }

    // (A) Live listener — catches every img error as it happens
    document.addEventListener('error', function (e) {
      if (e.target && e.target.tagName === 'IMG') {
        applyPlaceholder(e.target);
      }
    }, true);

    // (B) Sweep — catches images that already errored before JS ran
    document.addEventListener('DOMContentLoaded', function () {
      document.querySelectorAll('img').forEach(function (img) {
        if (img.complete && img.naturalWidth === 0 && img.src && img.src !== window.location.href) {
          applyPlaceholder(img);
        }
      });
    });
  })();
})();

// UI wiring.
// PERF: this used to run on window 'load', which waits for EVERY image on the
// page — so "Get started", the newsletter button and copy-link did nothing
// until all images finished downloading. script.js is loaded with `defer`, so
// the DOM is already parsed here and it can run immediately.
(function () {
  // Newsletter form handling
  const form = document.querySelector('[data-members-form="subscribe"]');
  const button = form && form.querySelector("button[type='submit']");

  if (form && button) {

    const defaultText = button.textContent;
    const defaultBg = button.style.backgroundColor || "black";
    const defaultColor = button.style.color || "white";

    let resetTimer = null;

    const resetButton = () => {
      button.textContent = defaultText;
      button.disabled = false;
      button.style.backgroundColor = defaultBg;
      button.style.color = defaultColor;
      button.classList.remove("state-checking", "state-success", "state-error");
    };

    // Intercept Ghost's magic-link fetch to detect 429 rate limiting
    const originalFetch = window.fetch;
    window.fetch = function () {
      return originalFetch.apply(this, arguments).then(function (response) {
        if (arguments[0] && String(arguments[0]).indexOf('send-magic-link') !== -1) {
          if (response.status === 429) {
            form._rateLimited = true;
          } else {
            form._rateLimited = false;
          }
        }
        return response;
      });
    };

    const observer = new MutationObserver(() => {
      if (resetTimer) {
        clearTimeout(resetTimer);
        resetTimer = null;
      }

      button.classList.remove("state-checking", "state-success", "state-error");

      if (form.classList.contains("loading")) {
        button.textContent = "Checking...";
        button.disabled = true;
        button.classList.add("state-checking");
        button.style.backgroundColor = "yellow";
        button.style.color = "black";
      }

      else if (form.classList.contains("success")) {
        button.textContent = "Done!";
        button.disabled = true;
        button.classList.add("state-success");
        button.style.backgroundColor = "green";
        button.style.color = "white";

        resetTimer = setTimeout(resetButton, 6000);
      }

      else if (form.classList.contains("error")) {
        button.classList.add("state-error");
        button.style.backgroundColor = "red";
        button.style.color = "white";

        const errorDiv = form.querySelector('[data-members-error]');

        if (form._rateLimited) {
          button.textContent = "Slow down";
          button.disabled = true;
          if (errorDiv) {
             errorDiv.textContent = "Too many attempts. Please wait 10 seconds before trying again.";
          }
          resetTimer = setTimeout(resetButton, 10000);
        } else {
          button.textContent = "Try Again";
          button.disabled = false;
          if (errorDiv && errorDiv.textContent.trim() === "Failed to send magic link email") {
             errorDiv.textContent = "Something went wrong. Please check your email and try again.";
          }
          resetTimer = setTimeout(resetButton, 5000);
        }
      }

      else {
        resetButton();
      }
    });

    observer.observe(form, {
      attributes: true,
      attributeFilter: ["class"]
    });
  }

  // Add smooth scrolling for anchor links
  document.querySelectorAll('a[href^="#"], a[href^="/"]').forEach(anchor => {
    if (anchor.getAttribute('href').startsWith('/')) return;

    anchor.addEventListener('click', function (e) {
      const href = this.getAttribute('href');

      // Skip ghost portal links and bare "#" anchors
      if (href === '#' || href.startsWith('#/portal')) return;

      if (href.startsWith('#') && href.length > 1) {
        e.preventDefault();
        const target = document.querySelector(href);
        if (target) {
          target.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
          });
        }
      }
    });
  });



  // TAG PAGE JS
  // ================================
  //      JS FOR SPECIALISATION FIELD
  // ================================ 

  (function () {
    document.querySelectorAll(".verified-info").forEach(function (box) {
      const raw = (box.dataset.raw || "").trim();
      const match = raw.match(/Specialisation:\s*(.+)/i);
      const value = match ? match[1].trim() : "—";
      const target = box.querySelector(".verified-specialisation");

      if (target) {
        target.innerText = "Specialisation: " + value;
      }
    });
  })();



  const modal = document.getElementById('getStartedModal');
  const triggers = document.querySelectorAll('.js-get-started');
  const closeBtn = modal.querySelector('.gs-close');
  const body = document.body;

  const openModal = () => {
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    body.classList.add('modal-open');
  };

  const closeModal = () => {
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
    body.classList.remove('modal-open');
  };

  triggers.forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      openModal();
    });
  });

  closeBtn.addEventListener('click', closeModal);

  window.addEventListener('click', e => {
    if (e.target === modal) {
      closeModal();
    }
  });

  // ESC to close
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && modal.classList.contains('active')) {
      closeModal();
    }
  });

  // Post Share Copy Link
  const copyLinks = document.querySelectorAll('.copy-link');
  copyLinks.forEach(button => {
    button.addEventListener('click', () => {
      const url = button.dataset.url;
      if (url) {
        navigator.clipboard.writeText(url).then(() => {
          const originalHTML = button.innerHTML;
          button.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
          setTimeout(() => {
            button.innerHTML = originalHTML;
          }, 2000);
        });
      }
    });
  });

})();