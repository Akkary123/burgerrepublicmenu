/* Burger Republic — Kitchen & Grill
   Small, dependency-free behaviour layer. Each feature is an isolated init. */
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const PHOTO_DIR = 'assets/img/photos/';

  /* ---------- Page entrance ---------- */
  function initEntrance() {
    requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-loaded')));
    $$('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));
  }

  /* ---------- Navigation ---------- */
  function initNav() {
    const nav = $('[data-nav]');
    if (!nav) return;
    const alwaysSolid = nav.classList.contains('is-solid'); // inner pages have no hero
    const onScroll = () => nav.classList.toggle('is-solid', alwaysSolid || scrollY > 24);
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });

    // Active link follows the section in view
    const links = $$('[data-navlink]');
    if (!links.length) return;
    const map = new Map(links.map((a) => [a.dataset.navlink, a]));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        links.forEach((a) => a.classList.remove('is-active'));
        map.get(e.target.id)?.classList.add('is-active');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    map.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  }

  /* ---------- Mobile menu ---------- */
  function initMobileMenu() {
    const btn = $('[data-menu-toggle]');
    const menu = $('[data-mobile-menu]');
    if (!btn || !menu) return;
    const label = $('.sr-only', btn);
    let closeTimer;

    const set = (open) => {
      clearTimeout(closeTimer);
      btn.setAttribute('aria-expanded', String(open));
      label.textContent = open ? 'Close menu' : 'Open menu';
      document.body.classList.toggle('menu-open', open);
      if (open) {
        menu.hidden = false;
        requestAnimationFrame(() => menu.classList.add('is-open'));
        setTimeout(() => $('a', menu)?.focus({ preventScroll: true }), 300);
      } else {
        menu.classList.remove('is-open');
        closeTimer = setTimeout(() => (menu.hidden = true), 500);
      }
    };
    btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
    $$('a', menu).forEach((a) => a.addEventListener('click', () => set(false)));
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { set(false); btn.focus(); }
    });
    matchMedia('(min-width: 1025px)').addEventListener('change', (e) => e.matches && set(false));
  }

  /* ---------- Hero video ----------
     - fades in once it is actually playing (poster stays black-on-black until then)
     - dips to black at the loop point so the restart never "cuts"
     - pauses off-screen; honours reduced-motion / Save-Data; user toggle */
  function initHeroVideo() {
    const hero = $('.hero');
    const video = $('[data-hero-video]');
    const toggle = $('[data-video-toggle]');
    if (!hero || !video) return;

    const saveData = navigator.connection && navigator.connection.saveData;
    let userPaused = false;
    let inView = true;
    let raf = 0;

    const ready = () => hero.classList.add('is-ready');
    const setToggle = (paused) => {
      if (!toggle) return;
      toggle.classList.toggle('is-paused', paused);
      toggle.setAttribute('aria-label', paused ? 'Play background animation' : 'Pause background animation');
    };

    const tryPlay = () => {
      const p = video.play();
      if (p && p.catch) p.catch(() => { setToggle(true); ready(); }); // autoplay blocked: poster stays
    };

    // Loop dip: opacity follows the distance to the loop seam
    const FADE_OUT = 0.75, FADE_IN = 0.45;
    const tick = () => {
      const d = video.duration;
      if (d && !video.paused) {
        const t = video.currentTime;
        let o = 1;
        if (d - t < FADE_OUT) o = Math.max(0, (d - t) / FADE_OUT);
        else if (t < FADE_IN) o = t / FADE_IN;
        video.style.opacity = o.toFixed(3);
      }
      raf = requestAnimationFrame(tick);
    };
    const startTick = () => { if (!raf && !reducedMotion) raf = requestAnimationFrame(tick); };
    const stopTick = () => { cancelAnimationFrame(raf); raf = 0; };

    video.addEventListener('playing', () => { ready(); setToggle(false); startTick(); }, { once: false });
    video.addEventListener('pause', () => { stopTick(); video.style.opacity = 1; });

    if (reducedMotion || saveData) {
      video.removeAttribute('autoplay');
      video.pause();
      video.poster = 'assets/img/hero-poster-logo.jpg'; // a still of the final brand frame
      setToggle(true);
      userPaused = true;
      ready();
    } else {
      if (video.readyState >= 3 && !video.paused) ready();
      tryPlay();
      setTimeout(ready, 2600); // never leave the hero empty on slow networks
    }

    toggle?.addEventListener('click', () => {
      if (video.paused) { userPaused = false; tryPlay(); }
      else { userPaused = true; video.pause(); setToggle(true); }
    });

    // Pause when the hero is off-screen (saves battery/CPU)
    new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      if (!inView) video.pause();
      else if (!userPaused) tryPlay();
    }, { threshold: 0.02 }).observe(hero);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) video.pause();
      else if (inView && !userPaused) tryPlay();
    });
  }

  /* ---------- Scroll effects: hero fade/parallax + [data-parallax] ---------- */
  function initScrollFx() {
    if (reducedMotion) return;
    const hero = $('.hero');
    const media = $('[data-hero-media]');
    const content = $('.hero__content');
    const items = $$('[data-parallax]').map((el) => ({ el, f: parseFloat(el.dataset.parallax) || 0 }));
    let ticking = false;

    const update = () => {
      ticking = false;
      const vh = innerHeight;
      if (hero && scrollY < vh * 1.2) {
        const p = Math.min(1, scrollY / (hero.offsetHeight || vh));
        media && (media.style.transform = `translate3d(0, ${scrollY * 0.22}px, 0) scale(${1 + p * 0.04})`);
        media && media.style.setProperty('--veil', (p * 0.85).toFixed(3));
        if (content) {
          content.style.transform = `translate3d(0, ${scrollY * 0.12}px, 0)`;
          content.style.opacity = String(Math.max(0, 1 - p * 1.5));
        }
      }
      const small = innerWidth <= 768; // stacked layouts: keep elements where they are
      for (const { el, f } of items) {
        if (small) { el.style.transform = ''; continue; }
        const r = el.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) continue;
        const offset = r.top + r.height / 2 - vh / 2;
        el.style.transform = `translate3d(0, ${(offset * f).toFixed(1)}px, 0)`;
      }
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    update();
  }

  /* ---------- Reveal on scroll ---------- */
  function initReveal() {
    // Geometry-based rather than IntersectionObserver: clip-path reveals start
    // with zero visible area, which observers never report as intersecting.
    let pending = $$('.reveal, .reveal-img');
    if (reducedMotion) { pending.forEach((el) => el.classList.add('is-in')); return; }
    let ticking = false;
    const check = () => {
      ticking = false;
      const line = innerHeight * 0.9;
      pending = pending.filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < line && r.bottom > 0) { el.classList.add('is-in'); return false; }
        if (r.bottom <= 0) { el.classList.add('is-in'); return false; } // jumped past it
        return true;
      });
      if (!pending.length) { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); }
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(check); } };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    check();
  }

  /* ---------- Photos ----------
     Each frame names the file it expects (data-photo). Drop a file with that
     name into assets/img/photos/ and it replaces the placeholder automatically. */
  const photoCache = new Map();
  const probe = (name) => {
    if (!photoCache.has(name)) {
      photoCache.set(name, new Promise((res) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => res(img.src);
        img.onerror = () => res(null);
        img.src = PHOTO_DIR + name;
      }));
    }
    return photoCache.get(name);
  };

  function initPhotos() {
    const frames = $$('[data-photo]');
    const load = (fig) => probe(fig.dataset.photo).then((src) => {
      if (!src) return;
      const img = document.createElement('img');
      img.src = src; img.alt = fig.querySelector('figcaption')?.textContent.trim() || '';
      img.decoding = 'async';
      fig.prepend(img);
      fig.classList.add('has-photo');
    });
    if (!('IntersectionObserver' in window)) return frames.forEach(load);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { load(e.target); io.unobserve(e.target); } });
    }, { rootMargin: '600px 0px' });
    frames.forEach((f) => io.observe(f));
  }

  /* ---------- Menu index: accordion + cursor preview ---------- */
  function initMenu() {
    const index = $('[data-menu-index]');
    if (!index) return;

    $$('.menu-row', index).forEach((row) => {
      const btn = $('.menu-row__head', row);
      const body = $('.menu-row__body', row);
      let t;
      btn.addEventListener('click', () => {
        const open = btn.getAttribute('aria-expanded') !== 'true';
        clearTimeout(t);
        btn.setAttribute('aria-expanded', String(open));
        if (open) {
          body.hidden = false;
          requestAnimationFrame(() => requestAnimationFrame(() => row.classList.add('is-open')));
        } else {
          row.classList.remove('is-open');
          t = setTimeout(() => (body.hidden = true), reducedMotion ? 0 : 700);
        }
      });
    });

    const preview = $('[data-menu-preview]');
    if (!preview || !finePointer) return;
    const img = $('.menu-preview__img', preview);
    let x = 0, y = 0, cx = 0, cy = 0, raf = 0, active = false;

    const loop = () => {
      cx += (x - cx) * 0.14; cy += (y - cy) * 0.14;
      preview.style.transform = `translate3d(${cx + 28}px, ${cy - 160}px, 0) rotate(${((x - cx) * 0.03).toFixed(2)}deg)`;
      raf = active || Math.abs(x - cx) > 0.5 ? requestAnimationFrame(loop) : 0;
    };
    index.addEventListener('pointermove', (e) => {
      x = e.clientX; y = e.clientY;
      if (!active) { cx = x; cy = y; }
      if (!raf) raf = requestAnimationFrame(loop);
    });
    $$('.menu-row', index).forEach((row) => {
      const head = $('.menu-row__head', row);
      head.addEventListener('pointerenter', () => {
        active = true;
        const name = $('.menu-row__name', row).textContent;
        const file = row.dataset.preview;
        img.dataset.label = name; img.dataset.file = file;
        img.style.backgroundImage = ''; img.classList.remove('has-photo');
        probe(file).then((src) => {
          if (src && img.dataset.file === file) { img.style.backgroundImage = `url("${src}")`; img.classList.add('has-photo'); }
        });
        preview.classList.add('is-visible');
      });
      head.addEventListener('pointerleave', () => { active = false; preview.classList.remove('is-visible'); });
    });
  }

  /* ---------- Placeholder links (e.g. directions before the Maps URL exists) ---------- */
  function initPlaceholderLinks() {
    $$('[aria-disabled="true"]').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));
  }

  initEntrance();
  initNav();
  initMobileMenu();
  initHeroVideo();
  initScrollFx();
  initReveal();
  initPhotos();
  initMenu();
  initPlaceholderLinks();
})();
