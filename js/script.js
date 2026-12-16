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

/* ===== 2. SMOOTH SCROLL (LENIS) & INTERNAL ANCHORS ===== */
const initSmoothScroll = () => {
    if (!prefersReducedMotion && typeof Lenis !== 'undefined') {
        const lenis = new Lenis({
            duration: 1.15,
            easing: (time) => Math.min(1, 1.001 - Math.pow(2, -10 * time)),
            smoothWheel: true
        });

        window.App.lenis = lenis;

        const raf = (time) => {
            lenis.raf(time);
            window.requestAnimationFrame(raf);
        };

        window.requestAnimationFrame(raf);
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

    const updateOnScroll = () => {
        const scrollY = window.scrollY;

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
    window.addEventListener('scroll', updateOnScroll, { passive: true });
    window.addEventListener('resize', updateOnScroll, { passive: true });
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
    window.addEventListener('scroll', updateTimeline, { passive: true });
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
    };

    buttons.forEach((button) => {
        button.addEventListener('click', () => {
            applyFilter(button.dataset.workFilter);
        });
    });
};

/* ===== 9. SUBTLE DECORATIVE PARALLAX (DESKTOP ONLY) ===== */
const initSubtleParallax = () => {
    if (prefersReducedMotion) return;

    const elements = [...document.querySelectorAll('[data-parallax]')];
    if (!elements.length) return;

    let ticking = false;

    const updateParallax = () => {
        ticking = false;
        if (window.innerWidth < 960) {
            elements.forEach((el) => {
                el.style.transform = '';
            });
            return;
        }

        const viewportCenter = window.innerHeight / 2;
        elements.forEach((el) => {
            const strength = Number(el.dataset.parallax) || 10;
            const rect = el.getBoundingClientRect();
            const elCenter = rect.top + rect.height / 2;
            const normalized = Math.max(-1, Math.min(1, (elCenter - viewportCenter) / window.innerHeight));
            const offsetY = (normalized * strength).toFixed(2);
            el.style.transform = `translate3d(0, ${offsetY}px, 0)`;
        });
    };

    const requestTick = () => {
        if (!ticking) {
            ticking = true;
            window.requestAnimationFrame(updateParallax);
        }
    };

    updateParallax();
    window.addEventListener('scroll', requestTick, { passive: true });
    window.addEventListener('resize', requestTick, { passive: true });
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
    initSubtleParallax();
});