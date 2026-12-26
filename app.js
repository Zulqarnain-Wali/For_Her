/* =========================================================================
   FOR-YOU · app.js
   Loads payload from Supabase (?l=slug) or demo, hydrates the page,
   and runs all interactions.
   ========================================================================= */
(function () {
  'use strict';

  const CFG = window.FORYOU_CONFIG;

  /* ---------------------------------------------------------------------
     STATE
     --------------------------------------------------------------------- */
  let payload   = null;      // { herName, yourName, anniversary, letter, photos, audio, theme }
  let slug      = null;      // ?l= value or null (demo)
  let themeKey  = 'a';
  let palette   = ['#FE4365','#FC9D9A','#F9CDAD','#83AF9B','#C8C8A9'];
  let dataReady = false;
  let loaderDone = false;
  let entered   = false;

  /* ---------------------------------------------------------------------
     CONTENT (the fixed poem / cards / timeline)
     --------------------------------------------------------------------- */
  const CONTENT = {
    poem: [
      "I don't know how to say this <em>quietly</em>,",
      "so I built you a place where the words can <b>breathe</b>.",
      "Every colour here was chosen by your name.",
      "Every pause was left for your <b>heartbeat</b>.",
      "__RULE__",
      "There is no ending to this page.",
      "Only a place to come back to,",
      "whenever you forget how <em>loved</em> you are."
    ],
    cards: [
      { title: 'The way you laugh',       back: "It arrives before you do and stays long after you've left the room. I have built entire days around hearing it one more time." },
      { title: 'Your hands',              back: "Small, warm, always finding mine in the dark — as though they'd been looking for them all along." },
      { title: 'The way you listen',      back: "You don't wait for me to finish. You hold the sentence carefully, like it matters. It does. Nobody else holds it like that." },
      { title: 'Your stubbornness',       back: "The same fire that makes you impossible makes you unbreakable. I have never wanted the easier version of you." },
      { title: 'Your eyes at 2am',        back: "Sleepy, honest, holding a version of me that nobody else gets to meet. That's the one I like best." },
      { title: 'Your kindness',           back: "You are gentle with the world in ways it does not deserve. It is the bravest thing I know about anyone." },
      { title: 'Your nonsense',           back: "The jokes only we understand. The songs you butcher. The voices you do. All of it. Every ridiculous bit of it." },
      { title: 'Simply you',              back: "Not the idea of you. Not the best of you. The whole ordinary, extraordinary, everyday you. That's the one I keep." }
    ],
    timeline: [
      { tag: 'the first time',  title: 'A door opened',           text: 'Somewhere inside that first conversation, something opened that I have never once wanted to close.' },
      { tag: 'the first laugh', title: 'Something rearranged itself', text: 'You laughed — properly laughed — and something in my chest shifted into a shape it has kept ever since.' },
      { tag: 'the quiet',       title: 'An hour of silence',      text: "We sat there saying nothing at all, and it was the best conversation I'd had in years." },
      { tag: 'the almost',      title: 'The air between us',      text: 'The days we nearly said it. Thick, patient, humming. I think I loved you most in those pauses.' },
      { tag: 'now',             title: 'And every day after',     text: "Which is every day from here on, for as long as you'll have me. And then a little longer than that." }
    ]
  };

  const THEMES = {
    a: { colors: ['#FE4365','#FC9D9A','#F9CDAD','#83AF9B','#C8C8A9'], glow: '254,67,101' },
    b: { colors: ['#D9CEB2','#99B2B7','#D5DED9','#948C75','#7A6A53'], glow: '153,178,183' },
    c: { colors: ['#69D2E7','#A7DBD8','#F38630','#E0E4CC','#FA6900'], glow: '105,210,231' }
  };

  /* ---------------------------------------------------------------------
     UTILITIES
     --------------------------------------------------------------------- */
  const $  = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const rand  = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const esc   = (s) => {
    const d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  };

  /* ---------------------------------------------------------------------
     SUPABASE
     --------------------------------------------------------------------- */
  let supa = null;
  try {
    if (window.supabase && CFG.supabaseUrl && CFG.supabaseAnonKey) {
      supa = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    }
  } catch (e) {
    console.warn('Supabase init failed:', e);
  }

  /* ---------------------------------------------------------------------
     AUDIO (chimes)
     --------------------------------------------------------------------- */
  let audioCtx = null;
  let soundOn  = true;

  function ensureAudio() {
    if (!audioCtx) {
      try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }

  function chime(freq, dur, vol, type) {
    if (!soundOn) return;
    ensureAudio();
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g   = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.055, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.7));
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + (dur || 0.7) + 0.06);
  }

  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50];
  const randomNote = () => PENTA[Math.floor(Math.random() * PENTA.length)];

  /* ---------------------------------------------------------------------
     TOAST
     --------------------------------------------------------------------- */
  const toastEl = $('#toast');
  let toastTimer = null;
  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms || 2800);
  }

  /* ---------------------------------------------------------------------
     LOADER
     --------------------------------------------------------------------- */
  const loader      = $('#loader');
  const petalGroup  = $('#petalGroup');
  const loaderBar   = $('#loaderBar');
  const loaderPct   = $('#loaderPct');
  const loaderPoem  = $('#loaderPoem');
  const loaderEnter = $('#loaderEnter');

  const PETAL_PATH  = 'M100 100 C 74 88 70 44 100 16 C 130 44 126 88 100 100 Z';
  const PETAL_COUNT = 8;

  (function buildPetals() {
    for (let i = 0; i < PETAL_COUNT; i++) {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('transform', `rotate(${i * (360 / PETAL_COUNT)} 100 100)`);

      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', PETAL_PATH);
      p.setAttribute('class', 'petal');
      p.style.fill = i % 2 === 0 ? 'var(--c1)' : 'var(--c2)';
      p.style.animationDelay = (i * 0.1) + 's';
      g.appendChild(p);

      const vein = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      vein.setAttribute('d', 'M100 96 C 100 74 100 52 100 30');
      vein.setAttribute('class', 'vein');
      vein.style.animationDelay = (1.0 + i * 0.06) + 's';
      g.appendChild(vein);

      petalGroup.appendChild(g);
    }
  })();

  const LOADER_LINES = [
    'somewhere between the stars and your smile…',
    'there exists a language only two hearts speak',
    'i wrote this for you',
    'hold on, my love'
  ];
  let lineIdx = 0;
  function cycleLoaderPoem() {
    loaderPoem.classList.remove('show');
    setTimeout(() => {
      loaderPoem.textContent = LOADER_LINES[lineIdx % LOADER_LINES.length];
      lineIdx++;
      loaderPoem.classList.add('show');
    }, 420);
  }

  let loadPct = 0;
  function startLoader() {
    cycleLoaderPoem();
    const poemInt = setInterval(cycleLoaderPoem, 900);
    const timer = setInterval(() => {
      loadPct += rand(1.2, 4.4);
      if (loadPct >= 100) {
        loadPct = 100;
        clearInterval(timer);
        clearInterval(poemInt);
        setTimeout(() => {
          loaderBar.style.width = '100%';
          loaderPct.textContent = '100';
          loaderDone = true;
          tryShowEnter();
        }, 380);
      }
      loaderBar.style.width = loadPct + '%';
      loaderPct.textContent = Math.floor(loadPct);
    }, 58);
  }

  function tryShowEnter() {
    if (!dataReady || !loaderDone) return;
    loaderPoem.textContent = 'come in';
    loaderPoem.classList.add('show');
    loaderEnter.classList.add('show');
  }

  loaderEnter.addEventListener('click', () => {
    if (!dataReady) return;
    enterSite();
  });

  function enterSite() {
    if (entered) return;
    entered = true;

    ensureAudio();
    chime(659.25, 1.1, 0.07);
    setTimeout(() => chime(987.77, 1.3, 0.05), 130);

    loader.classList.add('is-leaving');
    document.body.classList.add('loaded');

    setTimeout(() => {
      if (loader.parentNode) loader.parentNode.removeChild(loader);
    }, 1500);

    /* start music (we are inside a click handler, so play() is allowed) */
    startMusicOnEnter();

    /* reveal anything already in the viewport */
    setTimeout(() => {
      $$('.reveal').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight * 0.92) el.classList.add('in');
      });
      const poem = $('#poem');
      if (poem) poem.classList.add('in');
    }, 400);
  }

  /* ---------------------------------------------------------------------
     DATA LOADING
     --------------------------------------------------------------------- */
  async function loadPayload() {
    const params = new URLSearchParams(location.search);
    slug = params.get('l') || null;

    if (!slug) {
      payload = Object.assign({}, CFG.demo);
      themeKey = payload.theme || 'a';
      dataReady = true;
      return true;
    }

    if (!supa) {
      showState('Not connected', 'Supabase is not configured. Please check config.js.', '/');
      return false;
    }

    try {
      const { data, error } = await supa
        .from('letters')
        .select('payload')
        .eq('slug', slug)
        .single();

      if (error || !data || !data.payload) {
        showState('This letter could not be found',
                  'The link may be incomplete, or the letter may have been removed.',
                  '/compose');
        return false;
      }

      payload = data.payload;
      themeKey = payload.theme || 'a';
      dataReady = true;

      /* bump views (fire and forget) */
      supa.rpc('bump_views', { p_slug: slug }).then(() => {}, () => {});
      return true;
    } catch (err) {
      console.error(err);
      showState('Something went wrong',
                'Please try again in a moment.',
                '/');
      return false;
    }
  }

  function showState(title, text, href) {
    const state = $('#state');
    const app   = $('#app');
    app.style.display = 'none';
    $('#stateTitle').textContent = title;
    $('#stateText').textContent  = text;
    $('#stateBtn').setAttribute('href', href || '/');
    state.hidden = false;

    /* hide loader */
    if (loader) {
      loader.classList.add('is-leaving');
      setTimeout(() => { if (loader.parentNode) loader.parentNode.removeChild(loader); }, 800);
    }
    document.body.classList.add('loaded');
  }

  /* ---------------------------------------------------------------------
     HYDRATION
     --------------------------------------------------------------------- */
  function applyTheme(key) {
    if (!THEMES[key]) key = 'a';
    themeKey = key;
    palette = THEMES[key].colors;
    document.documentElement.setAttribute('data-theme', key);
    $$('.theme-dot').forEach((d) => d.classList.toggle('active', d.dataset.theme === key));
  }

  function hydrate() {
    /* names */
    const herEl  = $('#herName');
    const yourEl = $('#yourName');
    if (herEl)  herEl.textContent  = payload.herName  || 'you';
    if (yourEl) yourEl.textContent = payload.yourName || 'yours';

    buildPoem();
    buildCards();
    buildTimeline();
    buildGallery();
    setupDaysCounter();
    setupMusic();
    setupReactions();

    applyTheme(themeKey);

    /* observe reveals */
    observeReveals();

    /* cursor, canvas, progress, dots */
    initCursor();
    initCanvas();
    initScrollUI();

    /* secrets */
    initKonami();
    initTypedSecrets();
  }

  /* ---------------------------------------------------------------------
     POEM
     --------------------------------------------------------------------- */
  function buildPoem() {
    const container = $('#poem');
    container.innerHTML = '';
    CONTENT.poem.forEach((line, i) => {
      if (line === '__RULE__') {
        const rule = document.createElement('div');
        rule.className = 'poem__rule';
        container.appendChild(rule);
        return;
      }
      const p = document.createElement('p');
      p.className = 'poem__line';
      p.innerHTML = `<span style="--i:${i}">${line}</span>`;
      container.appendChild(p);
    });
  }

  /* ---------------------------------------------------------------------
     CARDS
     --------------------------------------------------------------------- */
  function buildCards() {
    const container = $('#cards');
    container.innerHTML = '';
    CONTENT.cards.forEach((card, i) => {
      const el = document.createElement('article');
      el.className = 'card reveal';
      el.style.setProperty('--i', i);
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', `Reason ${i + 1}: ${card.title}`);
      el.innerHTML = `
        <div class="card__inner">
          <div class="card__face card__front">
            <span class="card__num">${String(i + 1).padStart(2, '0')}</span>
            <h3 class="card__title">${esc(card.title)}</h3>
            <span class="card__hint">turn me</span>
          </div>
          <div class="card__face card__back">
            <p>${esc(card.back)}</p>
          </div>
        </div>`;
      el.addEventListener('click', () => {
        el.classList.toggle('is-flipped');
        chime(randomNote(), 0.45, 0.035, 'sine');
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          el.classList.toggle('is-flipped');
          chime(randomNote(), 0.45, 0.035, 'sine');
        }
      });
      container.appendChild(el);
    });
  }

  /* ---------------------------------------------------------------------
     TIMELINE
     --------------------------------------------------------------------- */
  function buildTimeline() {
    const container = $('#timeline');
    container.innerHTML = '';
    CONTENT.timeline.forEach((item, i) => {
      const el = document.createElement('div');
      el.className = 'tl reveal';
      el.style.setProperty('--i', i);
      el.innerHTML = `
        <div class="tl__dot"></div>
        <span class="tl__tag">${esc(item.tag)}</span>
        <h3 class="tl__title">${esc(item.title)}</h3>
        <p class="tl__text">${esc(item.text)}</p>`;
      container.appendChild(el);
    });
  }

  /* ---------------------------------------------------------------------
     GALLERY
     --------------------------------------------------------------------- */
  function buildGallery() {
    const photos = Array.isArray(payload.photos) ? payload.photos : [];
    const section = $('#gallerySection');
    if (photos.length === 0) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    const grid = $('#gallery');
    grid.innerHTML = '';
    photos.forEach((photo, i) => {
      if (!photo || !photo.url) return;
      const tilt = (i % 2 === 0 ? -2.2 : 2.2) + rand(-0.6, 0.6);
      const el = document.createElement('div');
      el.className = 'polaroid';
      el.style.setProperty('--tilt', tilt + 'deg');
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', photo.caption || 'Photo');
      el.innerHTML = `
        <div class="polaroid__img">
          <img src="${esc(photo.url)}" alt="${esc(photo.caption || '')}" loading="lazy">
        </div>
        ${photo.caption ? `<div class="polaroid__caption">${esc(photo.caption)}</div>` : ''}`;
      el.addEventListener('click', () => openLightbox(photo));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openLightbox(photo);
        }
      });
      grid.appendChild(el);
    });
  }

  function openLightbox(photo) {
    const lb = $('#lightbox');
    $('#lightboxImg').src = photo.url;
    $('#lightboxImg').alt = photo.caption || '';
    $('#lightboxCaption').textContent = photo.caption || '';
    lb.classList.add('open');
    chime(randomNote(), 0.35, 0.03);
  }

  $('#lightboxClose').addEventListener('click', () => $('#lightbox').classList.remove('open'));
  $('#lightbox').addEventListener('click', (e) => {
    if (e.target.id === 'lightbox') $('#lightbox').classList.remove('open');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') $('#lightbox').classList.remove('open');
  });

  /* ---------------------------------------------------------------------
     DAYS COUNTER
     --------------------------------------------------------------------- */
  function setupDaysCounter() {
    if (!payload.anniversary) return;
    const start = new Date(payload.anniversary);
    if (isNaN(start.getTime())) return;
    const wrap = $('#daysCounter');
    wrap.hidden = false;
    const numEl = $('#daysNum');

    function update() {
      const diff = Date.now() - start.getTime();
      const days = Math.max(0, Math.floor(diff / 86400000));
      numEl.textContent = days.toLocaleString();
    }
    update();
    setInterval(update, 60000);
  }

  /* ---------------------------------------------------------------------
     MUSIC PLAYER
     --------------------------------------------------------------------- */
  const musicEl     = $('#music');
  const musicBtn    = $('#musicBtn');
  const musicAudio  = $('#musicAudio');
  const musicTitle  = $('#musicTitle');
  let musicStarted  = false;

  function setupMusic() {
    if (!payload.audio || !payload.audio.url) {
      musicEl.hidden = true;
      return;
    }
    musicEl.hidden = false;
    musicAudio.src = payload.audio.url;
    musicTitle.textContent = payload.audio.title || 'our song';
    musicEl.classList.add('is-paused');

    musicBtn.addEventListener('click', () => {
      if (musicAudio.paused) {
        musicAudio.play().then(() => musicEl.classList.remove('is-paused')).catch(() => {});
      } else {
        musicAudio.pause();
        musicEl.classList.add('is-paused');
      }
    });
  }

  function startMusicOnEnter() {
    if (!payload.audio || !payload.audio.url) return;
    if (musicStarted) return;
    musicStarted = true;
    musicAudio.volume = 0;
    musicAudio.play().then(() => {
      musicEl.classList.remove('is-paused');
      fadeAudioIn(0, 0.35);
    }).catch(() => {
      musicEl.classList.add('is-paused');
    });
  }

  function fadeAudioIn(from, to) {
    let vol = from;
    function step() {
      vol = Math.min(to, vol + 0.015);
      musicAudio.volume = vol;
      if (vol < to) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* ---------------------------------------------------------------------
     REACTIONS
     --------------------------------------------------------------------- */
  const REACTION_KINDS = [
    { kind: 'heart',   emoji: '♥', label: 'heart' },
    { kind: 'melted',  emoji: '♡', label: 'melted' },
    { kind: 'smiled',  emoji: '☺', label: 'made me smile' }
  ];

  function setupReactions() {
    const container = $('#reactions');
    container.innerHTML = '';
    const initialCounts = (payload.reactions && typeof payload.reactions === 'object') ? payload.reactions : {};

    REACTION_KINDS.forEach((r) => {
      const btn = document.createElement('button');
      btn.className = 'reaction';
      btn.type = 'button';
      btn.dataset.kind = r.kind;
      const count = initialCounts[r.kind] || 0;
      btn.innerHTML = `
        <span class="reaction__emoji" aria-hidden="true">${r.emoji}</span>
        <span>${esc(r.label)}</span>
        <span class="reaction__count" data-count="${esc(r.kind)}">${count}</span>`;
      btn.addEventListener('click', () => sendReaction(r.kind, btn));
      container.appendChild(btn);
    });

    /* reveal reactions when finale scrolls into view */
    const ro = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          container.classList.add('in');
          ro.disconnect();
        }
      });
    }, { threshold: 0.3 });
    ro.observe(container);
  }

  async function sendReaction(kind, btn) {
    btn.classList.add('is-sent');
    const rect = btn.getBoundingClientRect();
    spawnHearts(rect.left + rect.width / 2, rect.top, 8);
    chime(randomNote(), 0.5, 0.04);

    if (!slug || !supa) {
      /* demo mode — increment locally only */
      const el = btn.querySelector('.reaction__count');
      el.textContent = (parseInt(el.textContent) || 0) + 1;
      return;
    }

    try {
      const { data } = await supa.rpc('add_reaction', { p_slug: slug, p_kind: kind });
      if (data && typeof data === 'object') {
        Object.keys(data).forEach((k) => {
          const el = document.querySelector(`.reaction__count[data-count="${k}"]`);
          if (el) el.textContent = data[k];
        });
      }
    } catch (e) {
      /* silent */
    }
  }

  /* ---------------------------------------------------------------------
     REVEAL OBSERVER
     --------------------------------------------------------------------- */
  let revealObs = null;
  function observeReveals() {
    if (revealObs) revealObs.disconnect();
    revealObs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          revealObs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

    $$('.reveal').forEach((el) => revealObs.observe(el));
    $$('.chapter__head').forEach((el) => revealObs.observe(el));
    $$('.timeline').forEach((el) => revealObs.observe(el));
    const poem = $('#poem');
    if (poem) revealObs.observe(poem);
  }

  /* ---------------------------------------------------------------------
     CURSOR
     --------------------------------------------------------------------- */
  const cursorEl  = $('#cursor');
  const cursorDot = $('#cursorDot');
  const isTouch   = matchMedia('(hover:none), (pointer:coarse)').matches;

  function initCursor() {
    if (isTouch) return;

    let mouseX = innerWidth / 2, mouseY = innerHeight / 2;
    let curX = mouseX, curY = mouseY, dotX = mouseX, dotY = mouseY;
    let rot = 0;

    addEventListener('mousemove', (e) => { mouseX = e.clientX; mouseY = e.clientY; }, { passive: true });
    addEventListener('mouseleave', () => { cursorEl.style.opacity = '0'; cursorDot.style.opacity = '0'; });
    addEventListener('mouseenter', () => { cursorEl.style.opacity = '1'; cursorDot.style.opacity = '1'; });

    const trailPool = [];
    for (let i = 0; i < 6; i++) {
      const t = document.createElement('div');
      t.className = 'cursor-trail';
      document.body.appendChild(t);
      trailPool.push({ el: t, x: mouseX, y: mouseY });
    }

    function loop() {
      curX += (mouseX - curX) * 0.16;
      curY += (mouseY - curY) * 0.16;
      dotX += (mouseX - dotX) * 0.42;
      dotY += (mouseY - dotY) * 0.42;
      rot += 0.55;
      cursorEl.style.transform = `translate3d(${curX}px,${curY}px,0) translate(-50%,-50%) rotate(${rot}deg)`;
      cursorDot.style.transform = `translate3d(${dotX}px,${dotY}px,0) translate(-50%,-50%)`;
      for (let i = 0; i < trailPool.length; i++) {
        const p = trailPool[i];
        const target = i === 0 ? { x: dotX, y: dotY } : trailPool[i - 1];
        p.x += (target.x - p.x) * 0.4;
        p.y += (target.y - p.y) * 0.4;
        p.el.style.transform = `translate3d(${p.x}px,${p.y}px,0) translate(-50%,-50%)`;
        p.el.style.opacity = clamp(0.5 - i * 0.08, 0, 1);
      }
      requestAnimationFrame(loop);
    }
    loop();

    const HOVER = 'a, button, .card, .garden__field, .theme-dot, .finale__heart, .polaroid, .envelope__card, .reaction, .music__btn';
    document.addEventListener('mouseover', (e) => {
      if (e.target.closest(HOVER)) {
        cursorEl.classList.add('is-hover');
        cursorDot.classList.add('is-hover');
      }
    });
    document.addEventListener('mouseout', (e) => {
      if (e.target.closest(HOVER)) {
        cursorEl.classList.remove('is-hover');
        cursorDot.classList.remove('is-hover');
      }
    });
  }

  /* ---------------------------------------------------------------------
     BACKGROUND CANVAS
     --------------------------------------------------------------------- */
  const bgCanvas = $('#bg');
  const bgCtx    = bgCanvas.getContext('2d');
  let cw = 0, ch = 0, dpr = 1;
  let bgRunning = true;

  function resizeCanvas() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    cw = innerWidth; ch = innerHeight;
    bgCanvas.width  = cw * dpr;
    bgCanvas.height = ch * dpr;
    bgCanvas.style.width  = cw + 'px';
    bgCanvas.style.height = ch + 'px';
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initCanvas() {
    resizeCanvas();
    addEventListener('resize', resizeCanvas);

    const PETAL_N = innerWidth < 700 ? 18 : 36;
    const petals = [];
    for (let i = 0; i < PETAL_N; i++) {
      petals.push({
        x: rand(0, cw), y: rand(0, ch),
        size: rand(4, 13), rot: rand(0, Math.PI * 2),
        rotSpd: rand(-0.014, 0.014),
        vy: rand(0.14, 0.52), vx: rand(-0.22, 0.22),
        sway: rand(0, Math.PI * 2), swaySpd: rand(0.004, 0.012),
        swayAmp: rand(0.25, 0.9), alpha: rand(0.1, 0.34),
        ci: i % 5, flip: rand(0.6, 1)
      });
    }
    const bokeh = [];
    for (let i = 0; i < 10; i++) {
      bokeh.push({
        x: rand(0, cw), y: rand(0, ch), r: rand(60, 190),
        vx: rand(-0.08, 0.08), vy: rand(-0.06, 0.06),
        alpha: rand(0.02, 0.07), ci: i % 5, pulse: rand(0, Math.PI * 2)
      });
    }
    let time = 0;

    function drawPetal(x, y, size, rot, color, alpha, flip) {
      bgCtx.save();
      bgCtx.translate(x, y);
      bgCtx.rotate(rot);
      bgCtx.scale(1, flip);
      bgCtx.globalAlpha = alpha;
      bgCtx.fillStyle = color;
      bgCtx.beginPath();
      bgCtx.moveTo(0, -size);
      bgCtx.bezierCurveTo(size * 0.95, -size * 0.5, size * 0.62, size * 0.62, 0, size);
      bgCtx.bezierCurveTo(-size * 0.62, size * 0.62, -size * 0.95, -size * 0.5, 0, -size);
      bgCtx.fill();
      bgCtx.restore();
    }

    function hexToRgba(hex, a) {
      const h = hex.replace('#', '');
      return `rgba(${parseInt(h.substr(0,2),16)},${parseInt(h.substr(2,2),16)},${parseInt(h.substr(4,2),16)},${a})`;
    }

    function loop() {
      if (!bgRunning) { requestAnimationFrame(loop); return; }
      time += 1;
      bgCtx.clearRect(0, 0, cw, ch);
      for (let i = 0; i < bokeh.length; i++) {
        const b = bokeh[i];
        b.x += b.vx; b.y += b.vy;
        if (b.x < -b.r) b.x = cw + b.r;
        if (b.x > cw + b.r) b.x = -b.r;
        if (b.y < -b.r) b.y = ch + b.r;
        if (b.y > ch + b.r) b.y = -b.r;
        const pulse = 0.6 + 0.4 * Math.sin(time * 0.006 + b.pulse);
        const grad = bgCtx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        grad.addColorStop(0, hexToRgba(palette[b.ci], b.alpha * pulse));
        grad.addColorStop(1, hexToRgba(palette[b.ci], 0));
        bgCtx.fillStyle = grad;
        bgCtx.beginPath();
        bgCtx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        bgCtx.fill();
      }
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.y += p.vy; p.x += p.vx; p.rot += p.rotSpd; p.sway += p.swaySpd;
        const swayX = Math.sin(p.sway) * p.swayAmp;
        if (p.y > ch + 40) { p.y = -40; p.x = rand(0, cw); }
        if (p.x < -40) p.x = cw + 40;
        if (p.x > cw + 40) p.x = -40;
        drawPetal(p.x + swayX, p.y, p.size, p.rot, palette[p.ci], p.alpha, p.flip * Math.cos(p.sway * 0.7));
      }
      requestAnimationFrame(loop);
    }
    loop();

    /* pause when tab hidden */
    document.addEventListener('visibilitychange', () => {
      bgRunning = !document.hidden;
    });
  }

  /* ---------------------------------------------------------------------
     SCROLL UI
     --------------------------------------------------------------------- */
  function initScrollUI() {
    const progressEl = $('#progress');
    const dotLinks = $$('#dots a');
    const sections = dotLinks.map((a) => {
      const href = a.getAttribute('href');
      return href && href.startsWith('#') ? document.querySelector(href) : null;
    }).filter(Boolean);

    function onScroll() {
      const docH = document.documentElement.scrollHeight - innerHeight;
      const p = docH > 0 ? (scrollY / docH) * 100 : 0;
      progressEl.style.width = p + '%';

      let active = 0;
      const mid = scrollY + innerHeight * 0.42;
      for (let i = 0; i < sections.length; i++) {
        if (sections[i].offsetTop <= mid) active = i;
      }
      dotLinks.forEach((a, i) => a.classList.toggle('active', i === active));
    }
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------------------------------------------------------------------
     ENVELOPE + LETTER TYPEWRITER
     --------------------------------------------------------------------- */
  const envelope     = $('#envelope');
  const envelopeCard = $('#envelopeCard');
  const letterBody   = $('#letterBody');
  const letterPaper  = $('#letterPaper');
  let letterTyped    = false;
  let letterTyping   = false;

  function setupEnvelope() {
    const open = () => {
      if (envelope.classList.contains('is-open')) return;
      envelope.classList.add('is-open');
      chime(783.99, 0.6, 0.05);
      setTimeout(() => typeLetter(), 600);
    };
    envelopeCard.addEventListener('click', open);
    envelopeCard.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });

    /* click the paper to skip typing */
    letterPaper.addEventListener('click', () => {
      if (letterTyping) skipTyping();
    });
  }

  function typeLetter() {
    if (letterTyped || letterTyping) return;
    const text = payload.letter || '';
    if (!text) return;
    letterTyping = true;
    let i = 0;

    function tick() {
      if (!letterTyping) return;
      if (i >= text.length) {
        letterTyped = true;
        letterTyping = false;
        letterBody.classList.add('done');
        return;
      }
      letterBody.textContent += text[i++];
      if (i % 9 === 0) chime(rand(1200, 1700), 0.05, 0.008, 'triangle');
      const ch = text[i - 1];
      let delay = 19;
      if (ch === '.' || ch === '!' || ch === '?') delay = 340;
      else if (ch === ',' || ch === ';') delay = 180;
      else if (ch === '\n') delay = 260;
      setTimeout(tick, delay + Math.random() * 14);
    }
    tick();
  }

  function skipTyping() {
    letterTyping = false;
    letterBody.textContent = payload.letter || '';
    letterTyped = true;
    letterBody.classList.add('done');
  }

  /* ---------------------------------------------------------------------
     GARDEN
     --------------------------------------------------------------------- */
  const gardenField = $('#gardenField');
  const MAX_FLOWERS = 40;
  const flowers = [];

  function makeFlowerSVG() {
    const colors = THEMES[themeKey].colors;
    const c1 = colors[Math.floor(Math.random() * colors.length)];
    const c2 = colors[Math.floor(Math.random() * colors.length)];
    const petals = [];
    for (let i = 0; i < 6; i++) {
      petals.push(`<ellipse cx="30" cy="16" rx="7.5" ry="14" transform="rotate(${i * 60} 30 48)" fill="${c1}" opacity="0.92"/>`);
    }
    return `
      <svg viewBox="0 0 60 100">
        <path class="stem" d="M30 100 C 30 86, 26 70, 30 48"/>
        <path class="leaf" d="M30 76 C 18 72, 14 82, 30 84"/>
        <g class="bloom">${petals.join('')}<circle cx="30" cy="48" r="5.6" fill="${c2}"/></g>
      </svg>`;
  }

  function plantFlower(x, y) {
    if (flowers.length >= MAX_FLOWERS) {
      const old = flowers.shift();
      old.classList.add('is-dying');
      setTimeout(() => { if (old.parentNode) old.parentNode.removeChild(old); }, 1700);
    }
    const el = document.createElement('div');
    el.className = 'flower';
    el.style.left = x + 'px';
    el.style.top  = y + 'px';
    el.style.transform = `translate(-50%,-100%) scale(${rand(0.78, 1.25)}) rotate(${rand(-8, 8)}deg)`;
    el.innerHTML = makeFlowerSVG();
    gardenField.appendChild(el);
    flowers.push(el);
    gardenField.classList.add('has-flower');
    chime(randomNote() * (Math.random() > 0.5 ? 1 : 0.75), 0.7, 0.045, 'sine');
    const rect = gardenField.getBoundingClientRect();
    spawnPetals(rect.left + x, rect.top + y, 3);
  }

  function setupGarden() {
    gardenField.addEventListener('pointerdown', (e) => {
      const rect = gardenField.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x < 10 || x > rect.width - 10) return;
      plantFlower(x, clamp(y, 60, rect.height));
    });

    const gardenObs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          const rect = gardenField.getBoundingClientRect();
          const spots = [
            [rect.width * 0.16, rect.height * 0.82],
            [rect.width * 0.36, rect.height * 0.9],
            [rect.width * 0.62, rect.height * 0.78],
            [rect.width * 0.84, rect.height * 0.9],
            [rect.width * 0.5,  rect.height * 0.62]
          ];
          spots.forEach((s, i) => setTimeout(() => plantFlower(s[0], s[1]), 320 + i * 240));
          gardenObs.disconnect();
        }
      });
    }, { threshold: 0.3 });
    gardenObs.observe(gardenField);
  }

  /* ---------------------------------------------------------------------
     PARTICLE FX
     --------------------------------------------------------------------- */
  const HEART_CHARS = ['♥','❥','❦','✿','❀'];

  function spawnHearts(x, y, count) {
    count = count || 8;
    const cols = THEMES[themeKey].colors;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'fx-heart';
      el.textContent = HEART_CHARS[Math.floor(Math.random() * HEART_CHARS.length)];
      el.style.left = x + 'px';
      el.style.top  = y + 'px';
      el.style.color = cols[Math.floor(Math.random() * 5)];
      el.style.fontSize = rand(14, 30) + 'px';
      el.style.animationDelay = (i * 0.045) + 's';
      el.style.animationDuration = rand(1.2, 2.0) + 's';
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 2300);
    }
  }

  function spawnPetals(x, y, count) {
    count = count || 10;
    const cols = THEMES[themeKey].colors;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'fx-petal';
      const angle = rand(0, Math.PI * 2);
      const dist = rand(50, 180);
      el.style.left = x + 'px';
      el.style.top  = y + 'px';
      el.style.background = cols[Math.floor(Math.random() * 5)];
      el.style.setProperty('--tx', Math.cos(angle) * dist + 'px');
      el.style.setProperty('--ty', (Math.sin(angle) * dist - 40) + 'px');
      el.style.setProperty('--rot', rand(-360, 360) + 'deg');
      el.style.animationDelay = (i * 0.03) + 's';
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 2100);
    }
  }

  /* ---------------------------------------------------------------------
     FINALE + SECRETS
     --------------------------------------------------------------------- */
  function setupFinale() {
    const heart = $('#finaleHeart');
    let clicks = 0;
    heart.addEventListener('click', (e) => {
      clicks++;
      const r = heart.getBoundingClientRect();
      spawnHearts(r.left + r.width / 2, r.top + r.height / 2, 5 + clicks);
      chime(523.25 + clicks * 40, 0.6, 0.05);
      if (clicks === 5) {
        toast("five taps. you really do love me, don't you.");
        spawnPetals(e.clientX, e.clientY, 26);
      }
      if (clicks === 12) {
        toast("twelve. okay. i'm blushing. stop.");
        burstScreen();
      }
    });

    const secretBtn = $('#secretBtn');
    const secretMsg = $('#secretMsg');
    let pressed = false;
    secretBtn.addEventListener('click', () => {
      if (!pressed) {
        pressed = true;
        secretMsg.classList.add('show');
        secretBtn.textContent = 'you pressed it again';
        chime(783.99, 0.9, 0.06);
        setTimeout(() => chime(1046.5, 1.2, 0.05), 140);
        const r = secretBtn.getBoundingClientRect();
        spawnHearts(r.left + r.width / 2, r.top, 14);
        spawnPetals(r.left + r.width / 2, r.top, 16);
      } else {
        const r = secretBtn.getBoundingClientRect();
        spawnHearts(r.left + r.width / 2, r.top, 20);
        spawnPetals(r.left + r.width / 2, r.top, 24);
        chime(randomNote(), 0.7, 0.05);
        toast('okay okay. i love you. stop pressing it. (press it more)');
      }
    });
  }

  function burstScreen() {
    for (let i = 0; i < 46; i++) {
      setTimeout(() => {
        const x = rand(0, innerWidth);
        const y = rand(innerHeight * 0.15, innerHeight * 0.85);
        spawnHearts(x, y, 2);
        spawnPetals(x, y, 2);
      }, i * 26);
    }
  }

  /* ---------------------------------------------------------------------
     KONAMI + TYPED SECRETS
     --------------------------------------------------------------------- */
  function initKonami() {
    const seq = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
    let idx = 0;
    addEventListener('keydown', (e) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === seq[idx]) {
        idx++;
        if (idx === seq.length) {
          idx = 0;
          toast('✦ secret unlocked — you are, and always will be, my favourite person ✦', 5200);
          chime(659.25, 1.2, 0.07);
          setTimeout(() => chime(783.99, 1.2, 0.06), 150);
          setTimeout(() => chime(1046.5, 1.6, 0.06), 300);
          burstScreen();
        }
      } else {
        idx = (key === seq[0]) ? 1 : 0;
      }
    });
  }

  function initTypedSecrets() {
    let buf = '';
    addEventListener('keydown', (e) => {
      if (e.key.length !== 1) return;
      buf += e.key.toLowerCase();
      if (buf.length > 14) buf = buf.slice(-14);

      if (buf.endsWith('love')) {
        buf = '';
        const cx = innerWidth / 2, cy = innerHeight / 2;
        spawnHearts(cx, cy, 16);
        spawnPetals(cx, cy, 20);
        chime(880, 1.0, 0.06);
        toast("love — you said it. it's yours.");
      }
      if (buf.endsWith('always')) {
        buf = '';
        burstScreen();
        toast("always. i'll hold you to that.");
      }
      const herName = (payload && payload.herName) ? payload.herName.toLowerCase() : '';
      if (herName && herName.length > 2 && buf.endsWith(herName)) {
        buf = '';
        burstScreen();
        toast(`${payload.herName} — there you are.`);
      }
    });
  }

  /* ---------------------------------------------------------------------
     THEME SWITCHING + SOUND TOGGLE
     --------------------------------------------------------------------- */
  function setupThemeSwitch() {
    $$('.theme-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        applyTheme(dot.dataset.theme);
        chime(randomNote(), 0.6, 0.04);
        const rect = dot.getBoundingClientRect();
        spawnPetals(rect.left + rect.width / 2, rect.top + rect.height / 2, 8);
        try { localStorage.setItem('loveTheme', dot.dataset.theme); } catch (e) {}
      });
    });
    addEventListener('keydown', (e) => {
      if (e.key === '1') applyTheme('a');
      if (e.key === '2') applyTheme('b');
      if (e.key === '3') applyTheme('c');
    });
  }

  /* ---------------------------------------------------------------------
     DOUBLE CLICK → PETAL BURST
     --------------------------------------------------------------------- */
  function setupDoubleClick() {
    document.addEventListener('dblclick', (e) => {
      if (e.target.closest('.garden__field')) return;
      spawnPetals(e.clientX, e.clientY, 18);
      spawnHearts(e.clientX, e.clientY, 6);
      chime(randomNote(), 0.5, 0.035);
    });
  }

  /* ---------------------------------------------------------------------
     BOOT
     --------------------------------------------------------------------- */
  async function boot() {
    startLoader();
    setupThemeSwitch();
    setupDoubleClick();

    const ok = await loadPayload();
    if (!ok) return;

    /* hydrate DOM (builds poem, cards, timeline, gallery, etc.) */
    hydrate();

    /* setup interactions that need payload */
    setupEnvelope();
    setupGarden();
    setupFinale();

    /* show enter button when both data + loader are ready */
    tryShowEnter();

    /* safety: reveal anything still hidden after 8s */
    setTimeout(() => {
      $$('.reveal').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < innerHeight) el.classList.add('in');
      });
      const poem = $('#poem');
      if (poem) poem.classList.add('in');
    }, 8000);
  }

  /* run when the DOM is ready */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  /* console love letter */
  console.log('%c♥ for you ♥', 'font-size:26px;color:#FE4365;font-family:Georgia,serif;');
  console.log('%cYou found the console. Try: the konami code, typing "love", or pressing 1 / 2 / 3.',
              'font-size:13px;color:#FC9D9A;font-family:Georgia,serif;');
})();