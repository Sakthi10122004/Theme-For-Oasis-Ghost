document.documentElement.classList.add("js-ready");
(function ($) {
    "use strict";

    /* =============================================================
       DOM LOCK: IMMEDIATE MUTATION OBSERVER
       Intercepts and hides raw [subitem] nodes before paint.
    ============================================================= */
    const hideRawNode = (node) => {
        if (node.nodeType === 1 && node.tagName === 'LI') {
            const text = node.textContent;
            if (text.includes('[subitem]') || text.includes('[has_child]')) {
                node.style.display = 'none';
                node.dataset.ghostLocked = "true";
            }
        }
    };

    document.querySelectorAll('.nebula-nav-horizontal li').forEach(hideRawNode);

    // PERF: kept in a variable so it can be disconnected once the menu is
    // built (it used to watch every DOM change on the page forever).
    const rawNodeObserver = new MutationObserver((mutations) => {
        mutations.forEach((m) => {
            m.addedNodes.forEach((n) => {
                if (n.nodeType === 1) {
                    if (n.tagName === 'LI') hideRawNode(n);
                    if (n.querySelectorAll) n.querySelectorAll('li').forEach(hideRawNode);
                }
            });
        });
    });
    rawNodeObserver.observe(document.documentElement, { childList: true, subtree: true });

    function multiLevel(targetElement = "ul li", mLhasSubmenu = "mL-has-submenu", mLsubmenu = "mL-submenu") {
        let mLparentDetecttext = "[-]";
        let mLchildDetectText = "[--]";
        let mLdomArrayElement = [];
        let mLparentIndex = [];
        let mLparentLen = 0;

        $(`${targetElement} li`).each(function (index, element) {
            if ($(this).text().includes(mLparentDetecttext)) {
                mLparentIndex.push(index);
                mLparentLen++;

                $(this).push(element);
                if (!$(this).hasClass('menu-item-has-children')) {
                    $(this).addClass(mLhasSubmenu);
                }
                $(this).append(`<ul class="${mLsubmenu}"></ul>`);
            }
        });

        let elIndex;
        let lastMlElementText = $(`.${mLhasSubmenu}`).last().text();

        for (let i = 0; i < mLparentLen; i++) {
            elIndex = 0;

            $(`${targetElement} li`).each(function (index, element) {
                let mLsubitem = $(this).text().includes(mLchildDetectText);

                if (mLsubitem) {
                    if (elIndex + 1 >= mLparentIndex[i + 1] + 1) {
                        return false;
                    }

                    if (elIndex <= mLparentIndex[i + 1] || elIndex >= mLparentIndex[mLparentIndex.length - 1]) {
                        if (!mLparentIndex.includes(index)) {
                            mLdomArrayElement.push(element);
                            mLparentIndex.push(index);
                        }
                    }
                }
                elIndex++;
            });

            $(`.${mLhasSubmenu} ul.${mLsubmenu}:eq(${i})`).append(mLdomArrayElement);
            mLdomArrayElement = [];
        }

        let lastMlElementIndex = 0;
        let lastChildIndex = 0,
            lastChildElementText;

        $(`${targetElement} li`).each(function (index, element) {
            let lastMlElement = $(this).text().includes(lastMlElementText);

            if (lastMlElement) {
                if (!$(this).hasClass('mLlastPrentElement')) {
                    $(this).addClass('mLlastPrentElement');
                    lastChildElementText = $(this).parent().children('li').last().text();
                    lastMlElementIndex = index;
                }
            }

            if ($(this).text().includes(lastChildElementText)) {
                lastChildIndex = index;
            }

            if (lastMlElementIndex < index && lastMlElementIndex > 0) {
                $(this).addClass('mLlastChildElements');
                $(".mLlastPrentElement ul").append($(`.mLlastChildElements`));
                if (lastChildIndex == index) {
                    return false;
                }
            }
        });

        remove_text(mLhasSubmenu, mLparentDetecttext);
        remove_text('subitem', mLchildDetectText);
    }

    function remove_text(textClass, replacedText) {
        const mLhasSubmenuEL = $(`.${textClass}`);
        mLhasSubmenuEL.each(function () {
            $(this).css('display', '');
            $(this).find('li').css('display', '');

            if ($(this).find("> a:first").text().includes(replacedText)) {
                let textFull = $(this).find("> a:first").text();
                $(this).find("> a:first").text(textFull.replaceAll(replacedText, ""));
            }
        });
    }

    // Open/close one dropdown and keep aria-expanded in sync.
    function setSubmenu($li, open) {
        $li.toggleClass('open', open);
        $li.children('a, .submenu-toggle').attr('aria-expanded', open ? 'true' : 'false');
    }

    function closeAllSubmenus($except) {
        $('.nebula-nav-horizontal .menu-item-has-children.open').each(function () {
            if (!$except || this !== $except[0]) setSubmenu($(this), false);
        });
    }

    function initMobileMenu() {
        const $hamburger = $('.hamburger');
        const $mobileNav = $('.nebula-nav-horizontal');
        const $body = $('body');

        // 🔥 PREVENT MULTIPLE BINDS
        $hamburger.off('click.mobileMenu');
        $mobileNav.off('click.mobileMenu');
        $(document).off('click.mobileMenu');
        $(document).off('keydown.mobileMenu');
        $(document).off('click.desktopSubmenu');

        if ($hamburger.length && $mobileNav.length) {
            $hamburger.on('click.mobileMenu', function (e) {
                e.stopPropagation();
                $(this).toggleClass('active');
                $mobileNav.toggleClass('active');
                $body.toggleClass('menu-open');
            });

            // ─── INSTANT NAVIGATION: prefetch on touchstart, navigate on touchend ─────
            // Fires 100-200ms BEFORE click registers, so the page starts loading
            // the moment a finger touches the link. Navigation feels instantaneous.
            let _touchMoved = false;
            let _touchStartY = 0;

            $mobileNav.on('touchstart.fastNav', 'a', function (e) {
                const touch = e.originalEvent.touches[0];
                _touchStartY = touch.clientY;
                _touchMoved = false;

                const href = this.href;
                // Only prefetch same-origin internal links
                if (href && href.startsWith(window.location.origin) &&
                    !$(this).parent().hasClass('menu-item-has-children')) {
                    // Prefetch the target page immediately on first touch
                    const existing = document.querySelector(`link[rel="prefetch"][href="${href}"]`);
                    if (!existing) {
                        const prefetch = document.createElement('link');
                        prefetch.rel = 'prefetch';
                        prefetch.href = href;
                        document.head.appendChild(prefetch);
                    }
                }
            });

            $mobileNav.on('touchmove.fastNav', 'a', function (e) {
                // Detect scroll so we don't navigate when user is scrolling
                if (Math.abs(e.originalEvent.touches[0].clientY - _touchStartY) > 8) {
                    _touchMoved = true;
                }
            });

            $mobileNav.on('touchend.fastNav', 'a', function (e) {
                if (_touchMoved) return; // was a scroll, not a tap

                const rawHref = this.getAttribute('href') || '';
                const href = this.href;

                // Skip: hash links, portal links, JS-trigger classes, non-internal, parent items
                if (!href ||
                    rawHref === '#' ||
                    rawHref.startsWith('#') ||
                    rawHref.includes('/portal/') ||
                    this.classList.contains('js-get-started') ||
                    this.classList.contains('js-portal') ||
                    !href.startsWith(window.location.origin) ||
                    $(this).parent().hasClass('menu-item-has-children')) {
                    return; // let default click/Ghost handler take over
                }

                e.preventDefault();
                window.location.href = href;
            });

            $mobileNav.on('click.mobileMenu', 'a', function (e) {
                // Submenu links: navigate immediately
                if ($(this).closest('.ghost-submenu').length) {
                    return true;
                }

                // Parent item with children (e.g. "Resources"): the link opens
                // its own page like any other item. The dropdown is opened by
                // hover (desktop) or the chevron button (mobile).
                // Exception: large touch screens without hover (e.g. iPad in
                // landscape, desktop layout) — first tap opens the dropdown,
                // second tap opens the page.
                if ($(this).parent().hasClass('menu-item-has-children')) {
                    const $parent = $(this).parent();
                    const desktopNoHover = window.matchMedia('(min-width: 1151px) and (hover: none)').matches;
                    if (desktopNoHover && !$parent.hasClass('open')) {
                        e.preventDefault();
                        closeAllSubmenus($parent);
                        setSubmenu($parent, true);
                        return false;
                    }
                    return true;
                }

                if ($(e.target).closest('svg').length > 0) {
                    return;
                }

                return true;
            });

            $(document).on('click.mobileMenu', function (e) {
                if (!$mobileNav.is(e.target) && $mobileNav.has(e.target).length === 0 && !$hamburger.is(e.target)) {
                    $mobileNav.removeClass('active');
                    $hamburger.removeClass('active');
                    $body.removeClass('menu-open');
                }
            });

            $(document).on('keydown.mobileMenu', function (e) {
                if (e.key === 'Escape' && $mobileNav.hasClass('active')) {
                    $mobileNav.removeClass('active');
                    $hamburger.removeClass('active');
                    $body.removeClass('menu-open');
                }
            });
        }

        // ✅ UNIVERSAL: Submenu toggle click handler (works on desktop + mobile)
        $(document).off('click.submenuToggle').on('click.submenuToggle', '.submenu-toggle', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var $parent = $(this).parent();
            var open = !$parent.hasClass('open');

            // Close any other open dropdowns (accordion behaviour)
            closeAllSubmenus($parent);
            setSubmenu($parent, open);
        });

        // DESKTOP: a dropdown opened by click closes again when the pointer leaves
        // (hover itself is handled in CSS). Not on touch-only screens.
        $(document).off('mouseleave.desktopSubmenu')
            .on('mouseleave.desktopSubmenu', '.nebula-nav-horizontal .menu-item-has-children', function () {
                if (window.matchMedia('(min-width: 1151px) and (hover: hover)').matches) {
                    setSubmenu($(this), false);
                }
            });

        // ✅ DESKTOP: Close submenus when clicking outside
        $(document).on('click.desktopSubmenu', function (e) {
            if (!$(e.target).closest('.menu-item-has-children').length) {
                closeAllSubmenus();
            }
        });

        // ✅ ESC to close desktop submenus
        $(document).on('keydown.desktopSubmenu', function (e) {
            if (e.key === 'Escape') {
                closeAllSubmenus();
            }
        });
        // Auto open parent if a child is active
        if ($(window).width() <= 1150) {
            setSubmenu($('.nebula-nav-horizontal li.nav-current').closest('.menu-item-has-children'), true);
        }
    }

    function ghost_dropdown(options) {
        let defultOptions = {
            targetElement: ".nebula-nav-horizontal ul li",
            hasChildrenClasses: "menu-item-has-children",
            hasChildDetectText: "[has_child]",
            hasChildrenIcon: "<svg width='19' height='10' viewBox='0 0 19 10' fill='none' xmlns='http://www.w3.org/2000/svg'><path d='M1.74805 1.52002L9.54883 9.00002L17.3496 1.52002' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/></svg>",
            submenuUlClasses: "ghost-submenu",
            subitemDetectText: "[subitem]",
            subitemLiClasses: "subitem"
        }

        options = {
            ...defultOptions,
            ...options
        }

        let targetElement = options.targetElement;
        let hasChildrenClasses = options.hasChildrenClasses;
        let hasChildDetectText = options.hasChildDetectText;
        let hasChildrenIcon = options.hasChildrenIcon;
        let submenuUlClasses = options.submenuUlClasses;
        let subitemDetectText = options.subitemDetectText;
        let subitemLiClasses = options.subitemLiClasses;

        let parentEl = $(targetElement);
        let childEL = $(targetElement);
        let parentLen = 0;
        let domArrayElement = [];
        let indexPush = [];
        let elIndex = 0;
        let parentIndex = [];

        $(`${targetElement}`).parent().addClass('ghost-dropdown-menu');

        parentEl.each(function (index, element) {
            if ($(this).text().indexOf(hasChildDetectText) >= 0) {
                parentIndex.push(index);
                parentLen++;

                $(this).push(element);
                $(this).addClass(hasChildrenClasses);
                $(this).append(`<ul class='${submenuUlClasses}'></ul>`);
            }
        });



        // ✅ RESTORE ORIGINAL SVG APPEND (DESKTOP SAFE)
        $(`.${hasChildrenClasses}`).append(hasChildrenIcon);

        // ✅ NEW: ADD TOGGLE BUTTON FOR MOBILE
        if ($('.nebula-nav-horizontal').length) {
            $(`.${hasChildrenClasses}`).each(function () {
                $(this).children('a').attr({ 'aria-haspopup': 'true', 'aria-expanded': 'false' });
                if (!$(this).find('.submenu-toggle').length) {
                    $(this).append('<button class="submenu-toggle" aria-label="Toggle Submenu" aria-expanded="false"><svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg></button>');
                }
            });
        }

        for (let i = 0; i < parentLen; i++) {
            elIndex = 0;

            childEL.each(function (index, element) {
                let subitem = $(this).text().includes(subitemDetectText);

                if (subitem) {
                    if (elIndex >= parentIndex[i + 1]) {
                        return false;
                    }

                    if (elIndex <= parentIndex[i + 1] || elIndex >= parentIndex[parentIndex.length - 1]) {
                        if (!indexPush.includes(index)) {
                            $(this).addClass(subitemLiClasses);
                            let st = $(this).children().text();
                            $(this).children().text(st.replaceAll(subitemDetectText, ""));
                            domArrayElement.push(element);
                            indexPush.push(index);
                        }
                    }
                }
                elIndex++;
            });

            $(`.${hasChildrenClasses} ul.${submenuUlClasses}:eq(${i})`).append(domArrayElement);
            domArrayElement = [];
        }
        remove_text(hasChildrenClasses, hasChildDetectText);

        if (options.multi_level) {
            multiLevel();
        }

        // ✅ REMOVED: initMobileDropdown() call
        initMobileMenu();
    }

    function initGhostDropdown() {
        // PERF: the navigation is server-rendered, so it is complete by the time
        // this deferred script runs. This used to poll with setInterval(..., 0)
        // (~250 checks/second) and never stopped if the menu had 3 items or
        // fewer (leaving the mobile menu dead). Initialise once, immediately.
        ghost_dropdown({
            targetElement: ".nebula-nav-horizontal ul li",
            hasChildrenClasses: "menu-item-has-children",
            hasChildDetectText: "[has_child]",
            submenuUlClasses: "ghost-submenu",
            subitemDetectText: "[subitem]",
            subitemLiClasses: "subitem",
            multi_level: true,
            mega_menu: false
        });

        const nav = document.querySelector(".nebula-nav-horizontal");
        if (nav) nav.classList.add("nav-ready");
        document.body.classList.add("header-ready");
        rawNodeObserver.disconnect();
    }

    $(document).ready(function () {
        initGhostDropdown();
    });

}(jQuery));

$(window).on('load pageshow', function () {
    $('body').addClass('loaded');
});

setTimeout(() => {
    $('body').addClass('loaded');
}, 10);