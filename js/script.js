window.App = window.App || {};

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ===== 1. PAGE TRANSITION & BFCACHE SAFETY ===== */
const initPageTransition = () => {
    const markLoaded = () => {
        document.body.classList.remove('is-leaving');
        document.body.classList.add('loaded');
    };

    if (document.readyState === 'complete') {
        markLoaded();
    } else {
        window.requestAnimationFrame(markLoaded);
        window.addEventListener('load', markLoaded, { once: true });
    }

    // Mencegah overlay macet saat pengguna kembali via tombol Back browser (bfcache)
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) markLoaded();
    });

    document.addEventListener('click', (event) => {
        const link = event.target.closest('a[href]');
        if (
            !link ||
            prefersReducedMotion ||
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            link.target === '_blank' ||
            link.hasAttribute('download')
        ) return;

        const rawHref = link.getAttribute('href');
        if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) return;

        const destination = new URL(link.href, window.location.href);
        const isDifferentPage =
            destination.origin === window.location.origin &&
            destination.pathname !== window.location.pathname;

        if (!isDifferentPage) return;

        const overlay = document.getElementById('page-transition');
        if (!overlay) return;

        event.preventDefault();
        document.body.classList.add('is-leaving');
        window.setTimeout(() => {
            window.location.assign(destination.href);
        }, 380);
    });
};

/* ===== 2. SMOOTH SCROLL (LENIS), FRAME COORDINATOR & INTERNAL ANCHORS ===== */
window.App.scrollSubscribers = new Set();
window.App.frameSubscribers = new Set();
window.App.getScrollY = () => (
    window.App.lenis && typeof window.App.lenis.scroll === 'number'
        ? window.App.lenis.scroll
        : window.scrollY
);
window.App.getScrollVelocity = () => (
    window.App.lenis && Number.isFinite(window.App.lenis.velocity)
        ? window.App.lenis.velocity
        : 0
);
window.App.onScrollSync = (fn) => {
    window.App.scrollSubscribers.add(fn);
    return () => window.App.scrollSubscribers.delete(fn);
};
window.App.onFrameSync = (fn) => {
    window.App.frameSubscribers.add(fn);
    return () => window.App.frameSubscribers.delete(fn);
};

const initSmoothScroll = () => {
    const notifyScroll = (scrollY, velocity = 0, force = false) => {
        window.App.scrollSubscribers.forEach((fn) => fn(scrollY, velocity, force));
    };

    window.App.emitScrollNow = (force = true) => {
        notifyScroll(window.App.getScrollY(), window.App.getScrollVelocity(), force);
    };

    if (!prefersReducedMotion && typeof Lenis !== 'undefined') {
        const lenis = new Lenis({
            duration: 1.15,
            easing: (time) => Math.min(1, 1.001 - Math.pow(2, -10 * time)),
            smoothWheel: true
        });

        window.App.lenis = lenis;
        let lastY = lenis.scroll || window.scrollY;

        const raf = (time) => {
            lenis.raf(time);
            const currentY = window.App.getScrollY();
            const velocity = window.App.getScrollVelocity();

            if (Math.abs(currentY - lastY) > 0.04) {
                lastY = currentY;
                notifyScroll(currentY, velocity, false);
            }

            window.App.frameSubscribers.forEach((fn) => fn(currentY, velocity, time));
            window.requestAnimationFrame(raf);
        };

        window.requestAnimationFrame(raf);
    } else {
        let ticking = false;
        let lastY = window.scrollY;

        const runFallback = () => {
            ticking = false;
            const currentY = window.scrollY;
            const velocity = currentY - lastY;
            lastY = currentY;
            notifyScroll(currentY, velocity, false);
            window.App.frameSubscribers.forEach((fn) => fn(currentY, velocity, performance.now()));
        };

        window.addEventListener('scroll', () => {
            if (!ticking) {
                ticking = true;
                window.requestAnimationFrame(runFallback);
            }
        }, { passive: true });
    }

    document.addEventListener('click', (event) => {
        const anchor = event.target.closest('a[href^="#"]');
        if (!anchor) return;

        const targetId = anchor.getAttribute('href');
        if (!targetId || targetId === '#') return;

        const targetEl = document.querySelector(targetId);
        if (!targetEl) return;

        event.preventDefault();
        if (window.App.lenis) {
            window.App.lenis.scrollTo(targetEl, { offset: -72 });
        } else {
            targetEl.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
        }
    });
};

/* ===== 3. STICKY HEADER & GOLD READING PROGRESS ===== */
const initHeaderAndProgress = () => {
    const header = document.getElementById('site-header');
    const progressBar = document.getElementById('scroll-progress');

    const updateOnScroll = (scrollY = window.App.getScrollY()) => {
        if (header) {
            header.classList.toggle('scrolled', scrollY > 24);
        }

        if (progressBar) {
            const docHeight = document.documentElement.scrollHeight - window.innerHeight;
            const progress = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0;
            progressBar.style.transform = `scaleX(${progress})`;
        }
    };

    updateOnScroll();
    window.App.onScrollSync(updateOnScroll);
    window.addEventListener('resize', () => updateOnScroll(), { passive: true });
};

/* ===== 4. ACCESSIBLE MOBILE MENU ===== */
const initMobileMenu = () => {
    const mobileToggle = document.getElementById('mobile-toggle');
    const mobileNav = document.getElementById('mobile-nav');
    if (!mobileToggle || !mobileNav) return;

    const menuLinks = mobileNav.querySelectorAll('a');

    const setMenuOpen = (isOpen, returnFocus = false) => {
        mobileToggle.setAttribute('aria-expanded', String(isOpen));
        mobileToggle.setAttribute(
            'aria-label',
            isOpen ? mobileToggle.dataset.closeLabel : mobileToggle.dataset.openLabel
        );
        mobileNav.classList.toggle('is-open', isOpen);
        mobileNav.setAttribute('aria-hidden', String(!isOpen));
        mobileNav.toggleAttribute('inert', !isOpen);
        document.body.classList.toggle('menu-open', isOpen);

        if (window.App.lenis) {
            if (isOpen) window.App.lenis.stop();
            else window.App.lenis.start();
        }

        if (isOpen && menuLinks.length) menuLinks[0].focus();
        if (!isOpen && returnFocus) mobileToggle.focus();
    };

    mobileToggle.addEventListener('click', () => {
        const isOpen = mobileToggle.getAttribute('aria-expanded') === 'true';
        setMenuOpen(!isOpen);
    });

    mobileNav.addEventListener('click', (event) => {
        if (event.target.closest('a')) setMenuOpen(false);
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && mobileToggle.getAttribute('aria-expanded') === 'true') {
            setMenuOpen(false, true);
        }
    });

    window.addEventListener('resize', () => {
        if (window.innerWidth > 768 && mobileToggle.getAttribute('aria-expanded') === 'true') {
            setMenuOpen(false);
        }
    });
};

/* ===== 5. HERO STAGGER & PORTRAIT FALLBACK ===== */
const initHero = () => {
    const animateHero = () => {
        const staggers = document.querySelectorAll(
            '.hero-section .stagger-element, .works-hero .stagger-element, .journey-hero .stagger-element'
        );
        const blurElements = document.querySelectorAll('.hero-section .blur-element');

        if (prefersReducedMotion) {
            staggers.forEach((el) => el.classList.add('is-visible'));
            blurElements.forEach((el) => el.classList.add('is-visible'));
            return;
        }

        staggers.forEach((element, index) => {
            window.setTimeout(() => element.classList.add('is-visible'), 70 + index * 95);
        });

        blurElements.forEach((element) => {
            window.setTimeout(() => element.classList.add('is-visible'), 180);
        });
    };

    // Fallback rapi jika file foto assets/images/Adnan.png gagal termuat
    document.querySelectorAll('.hero-photo').forEach((portrait) => {
        const showFallback = () => {
            const wrapper = portrait.closest('.photo-wrapper');
            if (wrapper) wrapper.classList.add('has-fallback');
        };

        portrait.addEventListener('error', showFallback, { once: true });
        if (portrait.complete && portrait.naturalWidth === 0) showFallback();
    });

    if (document.readyState === 'complete') animateHero();
    else {
        window.addEventListener('load', animateHero, { once: true });
        // Pengaman jika aset eksternal lambat agar hero tetap tampil
        window.setTimeout(animateHero, 450);
    }
};

/* ===== 6. SCROLL REVEAL ===== */
const initScrollReveal = () => {
    const revealElements = document.querySelectorAll('.scroll-reveal');
    if (!revealElements.length) return;

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
        revealElements.forEach((el) => el.classList.add('is-visible'));
        return;
    }

    const observer = new IntersectionObserver((entries, obs) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
        });
    }, {
        rootMargin: '0px 0px -6% 0px',
        threshold: 0.08
    });

    revealElements.forEach((el) => observer.observe(el));
};

/* ===== 7. TIMELINE GOLD PROGRESS (JOURNEY PAGE) ===== */
const initTimelineProgress = () => {
    const timelineSection = document.getElementById('journey-timeline');
    const progressLine = document.getElementById('timeline-progress');
    if (!timelineSection || !progressLine) return;

    const items = [...timelineSection.querySelectorAll('.timeline-item')];

    const updateTimeline = () => {
        const rect = timelineSection.getBoundingClientRect();
        const triggerPoint = window.innerHeight * 0.58;
        const total = rect.height;
        const passed = triggerPoint - rect.top;
        const ratio = total > 0 ? Math.min(1, Math.max(0, passed / total)) : 0;

        progressLine.style.transform = `scaleY(${prefersReducedMotion ? 1 : ratio})`;

        items.forEach((item) => {
            const itemTop = item.getBoundingClientRect().top;
            item.classList.toggle('is-active', itemTop <= triggerPoint);
        });
    };

    updateTimeline();
    window.App.onScrollSync(() => updateTimeline());
    window.addEventListener('resize', updateTimeline, { passive: true });
};

/* ===== 8. WORKS CATEGORY FILTER (WORKS PAGE) ===== */
const initWorksFilter = () => {
    const buttons = [...document.querySelectorAll('[data-work-filter]')];
    const cards = [...document.querySelectorAll('#portfolio-grid .portfolio-card')];
    const status = document.getElementById('filter-status');

    if (!buttons.length || !cards.length) return;

    const applyFilter = (category) => {
        let visibleCount = 0;

        cards.forEach((card) => {
            const matches = category === 'all' || card.dataset.category === category;
            if (matches) {
                visibleCount += 1;
                card.hidden = false;
                card.classList.add('is-visible');
                window.requestAnimationFrame(() => {
                    card.classList.remove('is-filtering-out');
                });
            } else {
                card.classList.add('is-filtering-out');
                card.hidden = true;
            }
        });

        buttons.forEach((btn) => {
            const isActive = btn.dataset.workFilter === category;
            btn.classList.toggle('is-active', isActive);
            btn.setAttribute('aria-pressed', String(isActive));
        });

        if (status) {
            status.textContent = `Menampilkan ${visibleCount} dari ${cards.length} karya`;
        }

        if (typeof window.App.refreshParallax === 'function') {
            window.App.refreshParallax();
            window.requestAnimationFrame(() => window.App.refreshParallax());
        } else if (typeof window.App.emitScrollNow === 'function') {
            window.App.emitScrollNow(true);
        }
    };

    buttons.forEach((button) => {
        button.addEventListener('click', () => {
            applyFilter(button.dataset.workFilter);
        });
    });
};

/* ===== 9. ATMOSPHERIC DEPTH PARALLAX ENGINE ===== */
const initAtmosphericParallax = () => {
    const stageItems = [...document.querySelectorAll('.atmo-item, [data-atmo-depth]')];
    const localItems = [...document.querySelectorAll('[data-parallax], [data-parallax-local]')];

    if (!stageItems.length && !localItems.length) return;

    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    const toNumber = (value, fallback = 0) => {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : fallback;
    };

    if (prefersReducedMotion) {
        stageItems.forEach((el) => {
            if (el.dataset.atmoPhase === 'morning') el.style.opacity = '0.72';
            else if (el.dataset.atmoPhase === 'dusk') el.style.opacity = '0.22';
            else el.style.transform = '';
        });
        localItems.forEach((el) => {
            el.style.transform = '';
        });
        return;
    }

    const stageConfigs = stageItems.map((el) => ({
        el,
        phase: el.dataset.atmoPhase || '',
        depth: toNumber(el.dataset.atmoDepth, 0.12),
        driftX: toNumber(el.dataset.atmoDriftX, 0),
        driftY: toNumber(el.dataset.atmoDriftY, 0),
        rotate: toNumber(el.dataset.atmoRotate, 0),
        scale: toNumber(el.dataset.atmoScale, 0),
        velDir: toNumber(el.dataset.atmoVelDir, 1)
    }));

    const localConfigs = localItems.map((el) => ({
        el,
        strength: toNumber(el.dataset.parallax || el.dataset.parallaxLocal, 10),
        rotate: toNumber(el.dataset.parallaxRotate, 0.8),
        docCenterY: 0
    }));

    const metrics = {
        viewportW: window.innerWidth,
        viewportH: window.innerHeight,
        maxScroll: 1,
        amp: 1,
        allowVelocity: true,
        allowLocal: true
    };

    let currentVel = 0;
    let lastRenderedY = -1;
    let lastRenderedVel = -999;

    const computeAmp = (width) => {
        if (width >= 1024) return 1;
        if (width >= 769) return 0.6;
        return 0.34;
    };

    const render = (scrollY, targetVel, force = false) => {
        currentVel += (clamp(targetVel, -32, 32) - currentVel) * 0.14;
        if (Math.abs(currentVel) < 0.03) currentVel = 0;

        const scrollMoved = Math.abs(scrollY - lastRenderedY) > 0.05;
        const velMoved = Math.abs(currentVel - lastRenderedVel) > 0.04;
        if (!force && !scrollMoved && !velMoved) return;

        lastRenderedY = scrollY;
        lastRenderedVel = currentVel;

        const progress = metrics.maxScroll > 0
            ? clamp(scrollY / metrics.maxScroll, 0, 1)
            : 0;
        const amp = metrics.amp;
        const velFactor = metrics.allowVelocity ? currentVel : 0;

        for (let i = 0; i < stageConfigs.length; i += 1) {
            const item = stageConfigs[i];

            if (item.phase === 'morning') {
                item.el.style.opacity = (0.92 - progress * 0.62).toFixed(3);
                continue;
            }
            if (item.phase === 'dusk') {
                item.el.style.opacity = (progress * 0.85).toFixed(3);
                continue;
            }

            const tx = (item.driftX * progress * amp) + (velFactor * item.depth * item.velDir * 0.32);
            const ty = (item.driftY * progress * amp) + (velFactor * item.depth * -0.95);
            const rot = item.rotate * progress * amp;
            const sc = 1 + (item.scale * progress * amp);

            item.el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
        }

        for (let i = 0; i < localConfigs.length; i += 1) {
            const local = localConfigs[i];
            if (!metrics.allowLocal) {
                local.el.style.transform = '';
                continue;
            }

            const distFromCenter = local.docCenterY - scrollY - metrics.viewportH * 0.5;
            const normalized = clamp(distFromCenter / Math.max(metrics.viewportH, 1), -1, 1);
            const ty = normalized * local.strength * amp * 1.35;
            const tx = normalized * local.strength * 0.24 * amp;
            const rot = normalized * local.rotate * amp;

            local.el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`;
        }
    };

    const measureMetrics = () => {
        const scrollY = window.App.getScrollY();
        metrics.viewportW = window.innerWidth;
        metrics.viewportH = window.innerHeight;
        metrics.maxScroll = Math.max(1, document.documentElement.scrollHeight - metrics.viewportH);
        metrics.amp = computeAmp(metrics.viewportW);
        metrics.allowVelocity = metrics.viewportW >= 1024;
        metrics.allowLocal = metrics.viewportW >= 768;

        for (let i = 0; i < localConfigs.length; i += 1) {
            const local = localConfigs[i];
            const prevTransform = local.el.style.transform;
            local.el.style.transform = '';
            const rect = local.el.getBoundingClientRect();
            local.docCenterY = rect.top + scrollY + rect.height / 2;
            local.el.style.transform = prevTransform;
        }

        render(scrollY, 0, true);
    };

    window.App.refreshParallax = () => {
        measureMetrics();
        if (typeof window.App.emitScrollNow === 'function') {
            window.App.emitScrollNow(true);
        }
    };

    measureMetrics();

    if (window.App.lenis) {
        window.App.onFrameSync((scrollY, velocity) => {
            render(scrollY, velocity, false);
        });
    } else {
        let settlingId = 0;

        const settleVelocity = () => {
            settlingId = 0;
            render(window.App.getScrollY(), 0, false);
            if (Math.abs(currentVel) > 0.04) {
                settlingId = window.requestAnimationFrame(settleVelocity);
            }
        };

        window.App.onScrollSync((scrollY, velocity) => {
            render(scrollY, velocity, true);
            if (!settlingId && metrics.allowVelocity) {
                settlingId = window.requestAnimationFrame(settleVelocity);
            }
        });
    }

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(measureMetrics, 80);
    }, { passive: true });

    window.addEventListener('load', measureMetrics, { once: true });
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(measureMetrics);
    }

    if (typeof ResizeObserver !== 'undefined') {
        let bodyResizeFrame = 0;
        const bodyObserver = new ResizeObserver(() => {
            if (!bodyResizeFrame) {
                bodyResizeFrame = window.requestAnimationFrame(() => {
                    bodyResizeFrame = 0;
                    measureMetrics();
                });
            }
        });
        bodyObserver.observe(document.body);
    }
};

/* ===== BOOTSTRAP ===== */
document.addEventListener('DOMContentLoaded', () => {
    initPageTransition();
    initSmoothScroll();
    initHeaderAndProgress();
    initMobileMenu();
    initHero();
    initScrollReveal();
    initTimelineProgress();
    initWorksFilter();
    initAtmosphericParallax();
});