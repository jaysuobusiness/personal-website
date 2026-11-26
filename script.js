(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const tc = (sec, fps = 24) => {
    const s = Math.floor(sec), f = Math.floor((sec - s) * fps);
    return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(f)}`;
  };
  const mmss = sec => `${Math.floor(sec / 60)}:${pad(Math.floor(sec % 60))}`;

  $('year').textContent = new Date().getFullYear();

  /* ---------- Film leader countdown (once per session) ---------- */
  const leader = $('leader');
  let seen = false;
  try { seen = sessionStorage.getItem('leaderSeen') === '1'; } catch (e) {}
  const endLeader = () => {
    leader.classList.add('done');
    setTimeout(() => leader.remove(), 600);
    try { sessionStorage.setItem('leaderSeen', '1'); } catch (e) {}
  };
  if (reduce || seen) {
    leader.remove();
  } else {
    let n = 3;
    leader.classList.add('run');
    const num = $('leaderNum');
    const iv = setInterval(() => {
      n -= 1;
      if (n <= 0) { clearInterval(iv); endLeader(); return; }
      num.textContent = n;
      leader.classList.remove('run'); void leader.offsetWidth; leader.classList.add('run');
    }, 650);
    $('leaderSkip').addEventListener('click', () => { clearInterval(iv); endLeader(); });
    leader.addEventListener('click', () => { clearInterval(iv); endLeader(); });
  }

  /* ---------- REC timecode ---------- */
  const recTc = $('recTc'), t0 = performance.now();
  (function rec(now) { recTc.textContent = tc((now - t0) / 1000); requestAnimationFrame(rec); })(t0);

  /* ---------- Scroll scrubber: page as a timeline ---------- */
  const fill = $('scrubFill'), pageTc = $('pageTc');
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? scrollY / max : 0;
    fill.style.width = (p * 100) + '%';
    pageTc.textContent = tc(p * 180); // the whole page is a 3-minute reel
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Interactive editor ---------- */
  const DURATION = 60;
  const V1 = [
    { s: 0,  e: 18, k: 'CLIP 01', l: 'THE HOOK',  sub: 'First 3 seconds decide everything', g: 'linear-gradient(135deg,#3b1d5e,#ff3d3d)' },
    { s: 18, e: 31, k: 'CLIP 02', l: 'THE STORY', sub: 'Structure that keeps them watching', g: 'linear-gradient(135deg,#0e3b3a,#22c7b8)' },
    { s: 31, e: 49, k: 'CLIP 03', l: 'B-ROLL',    sub: 'Cutaways that show, not tell',       g: 'linear-gradient(135deg,#1a1a2e,#8b5cf6)' },
    { s: 49, e: 60, k: 'CLIP 04', l: 'PAYOFF',    sub: 'End strong. Drive the next click.',  g: 'linear-gradient(135deg,#f5c542,#ff7a3d)' }
  ];
  const V2 = [
    { s: 5,  e: 13, l: 'TITLE CARD' },
    { s: 33, e: 39, l: 'LOWER THIRD' },
    { s: 52, e: 58, l: 'SUBSCRIBE ↗' }
  ];
  const laneV1 = $('laneV1'), laneV2 = $('laneV2');
  const mkClip = (lane, c, cls, i) => {
    const el = document.createElement('i');
    el.className = 'clip ' + cls;
    el.style.left = (c.s / DURATION * 100) + '%';
    el.style.width = `calc(${(c.e - c.s) / DURATION * 100}% - 3px)`;
    el.title = c.l;
    el.dataset.start = c.s;
    el.innerHTML = `<em>${c.l}</em>`;
    lane.appendChild(el);
    return el;
  };
  const v1Els = V1.map((c, i) => mkClip(laneV1, c, 'c-purple', i));
  V2.forEach((c, i) => mkClip(laneV2, c, 'c-yellow', i));

  const tl = $('timeline'), playhead = $('playhead'), frame = $('frame'), monitor = $('monitor');
  const kicker = $('frameKicker'), label = $('frameLabel'), sub = $('frameSub'), ovTitle = $('overlayTitle');
  const monTc = $('monitorTc'), trTc = $('transportTc'), playBtn = $('tPlay');
  let t = 0, speed = reduce ? 0 : 1, lastClip = -1, lastOv = null, last = performance.now();

  const laneBox = () => laneV1.getBoundingClientRect();
  const render = () => {
    const box = laneBox(), tlBox = tl.getBoundingClientRect();
    playhead.style.left = (box.left - tlBox.left + (t / DURATION) * box.width) + 'px';
    playhead.setAttribute('aria-valuenow', Math.round(t));
    const code = tc(t);
    monTc.textContent = code; trTc.textContent = code;

    const ci = V1.findIndex(c => t >= c.s && t < c.e);
    const idx = ci === -1 ? V1.length - 1 : ci;
    if (idx !== lastClip) {
      const c = V1[idx];
      frame.style.background = c.g;
      kicker.textContent = c.k; label.textContent = c.l; sub.textContent = c.sub;
      v1Els.forEach((el, i) => el.classList.toggle('active', i === idx));
      if (lastClip !== -1 && !reduce) { monitor.classList.remove('cut'); void monitor.offsetWidth; monitor.classList.add('cut'); }
      lastClip = idx;
    }
    const ov = V2.find(c => t >= c.s && t < c.e);
    const ovText = ov ? ov.l : '';
    if (ovText !== lastOv) { ovTitle.textContent = ovText; ovTitle.classList.toggle('show', !!ov); lastOv = ovText; }
    frame.style.setProperty('--zoom', 1 + ((t - V1[idx].s) / (V1[idx].e - V1[idx].s)) * 0.08); // slow push-in
  };
  const setPlayUI = () => {
    const playing = speed !== 0;
    playBtn.textContent = playing ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    $('editor').classList.toggle('playing', playing);
  };
  const loop = now => {
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    if (speed !== 0) {
      t += dt * speed;
      if (t >= DURATION) t = 0;
      if (t < 0) t = 0;
    }
    render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  setPlayUI();

  // Dragging / clicking the timeline scrubs
  let dragging = false, resumeSpeed = 1;
  const seekFromX = x => {
    const box = laneBox();
    t = Math.max(0, Math.min(DURATION - 0.001, ((x - box.left) / box.width) * DURATION));
  };
  tl.addEventListener('pointerdown', e => {
    dragging = true; resumeSpeed = speed; speed = 0;
    tl.setPointerCapture(e.pointerId);
    const clip = e.target.closest('#laneV1 .clip');
    seekFromX(e.clientX);
    if (clip && e.target.closest('.clip')) t = +clip.dataset.start; // click a clip = jump to its in-point
    tl.classList.add('dragging');
  });
  tl.addEventListener('pointermove', e => { if (dragging) seekFromX(e.clientX); });
  const endDrag = () => { if (!dragging) return; dragging = false; speed = resumeSpeed; tl.classList.remove('dragging'); setPlayUI(); };
  tl.addEventListener('pointerup', endDrag);
  tl.addEventListener('pointercancel', endDrag);

  playBtn.addEventListener('click', () => { speed = speed === 0 ? 1 : 0; setPlayUI(); });
  $('tStart').addEventListener('click', () => { t = 0; });
  $('tEnd').addEventListener('click', () => {
    const next = V1.find(c => c.s > t + 0.01);
    t = next ? next.s : 0;
  });

  // NLE keyboard shortcuts when the editor is focused
  $('editor').addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'k') { speed = (k === 'k' || speed !== 0) ? 0 : 1; }
    else if (k === 'l') { speed = speed >= 1 ? Math.min(speed * 2, 8) : 1; }
    else if (k === 'j') { speed = speed <= -1 ? Math.max(speed * 2, -8) : -1; }
    else if (k === 'arrowright') { speed = 0; t = Math.min(DURATION - 0.001, t + (e.shiftKey ? 1 : 1 / 24)); }
    else if (k === 'arrowleft') { speed = 0; t = Math.max(0, t - (e.shiftKey ? 1 : 1 / 24)); }
    else if (k === 'home') { t = 0; }
    else return;
    e.preventDefault(); setPlayUI();
  });

  // Pause autoplay when the editor is off-screen (saves battery)
  let userPaused = false;
  playBtn.addEventListener('click', () => { userPaused = speed === 0; });
  new IntersectionObserver(([en]) => {
    if (reduce || userPaused || dragging) return;
    speed = en.isIntersecting ? (speed || 1) : 0; setPlayUI();
  }).observe($('editor'));

  /* ---------- Reveal on scroll: wipe transitions ---------- */
  const revealEls = document.querySelectorAll('[data-reveal]');
  if (reduce || !('IntersectionObserver' in window)) {
    revealEls.forEach(el => el.classList.add('in'));
  } else {
    const io = new IntersectionObserver(entries => entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    }), { threshold: 0.15 });
    revealEls.forEach((el, i) => { el.style.setProperty('--d', (i % 3) * 90 + 'ms'); io.observe(el); });
  }

  /* ---------- Work: hover-scrub, filters, cursor tag, player ---------- */
  const cards = document.querySelectorAll('.work-card');
  const cursorTag = $('cursorTag');
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  cards.forEach(card => {
    const durEl = card.querySelector('.dur');
    const total = +card.dataset.dur, orig = durEl.textContent;
    card.addEventListener('pointermove', e => {
      const r = card.querySelector('.thumb').getBoundingClientRect();
      const p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      card.style.setProperty('--p', p);
      durEl.textContent = mmss(p * total);
      if (finePointer) { cursorTag.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`; }
    });
    card.addEventListener('pointerenter', () => { if (finePointer) cursorTag.classList.add('show'); });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--p', 0); durEl.textContent = orig; cursorTag.classList.remove('show');
    });
    card.addEventListener('click', () => openPlayer(card.dataset.title, total));
  });

  const filters = document.querySelectorAll('.filter');
  filters.forEach(btn => btn.addEventListener('click', () => {
    filters.forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', b === btn); });
    const f = btn.dataset.filter;
    cards.forEach(c => {
      const show = f === 'all' || c.dataset.cat === f;
      c.hidden = !show;
      if (show && !reduce) { c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); }
    });
  }));

  const player = $('player'), pFill = $('playerFill'), pTc = $('playerTc');
  const pToggle = $('playerToggle'), pBig = $('playerBig');
  let pTotal = 60, pT = 0, pPlaying = false, pRaf = 0, pLast = 0;
  const pRender = () => { pFill.style.width = (pT / pTotal * 100) + '%'; pTc.textContent = `${mmss(pT)} / ${mmss(pTotal)}`; };
  const pTick = now => {
    pT = Math.min(pTotal, pT + (now - pLast) / 1000 * 8); pLast = now; // fast-forward preview
    pRender();
    if (pT >= pTotal) return pSet(false);
    pRaf = requestAnimationFrame(pTick);
  };
  const pSet = on => {
    pPlaying = on; cancelAnimationFrame(pRaf);
    pToggle.textContent = on ? '❚❚' : '▶';
    pToggle.setAttribute('aria-label', on ? 'Pause' : 'Play');
    player.classList.toggle('is-playing', on);
    if (on) { if (pT >= pTotal) pT = 0; pLast = performance.now(); pRaf = requestAnimationFrame(pTick); }
  };
  const openPlayer = (title, total) => {
    $('playerTitle').textContent = title; pTotal = total; pT = 0; pRender(); pSet(false);
    player.showModal();
  };
  pToggle.addEventListener('click', () => pSet(!pPlaying));
  pBig.addEventListener('click', () => pSet(true));
  player.addEventListener('close', () => pSet(false));
  player.addEventListener('click', e => { if (e.target === player) player.close(); }); // click backdrop

  /* ---------- Color grade compare ---------- */
  const scene = `
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3a67"/><stop offset=".55" stop-color="#e2725b"/><stop offset="1" stop-color="#f6c177"/></linearGradient>
        <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e88a5f"/><stop offset="1" stop-color="#1d2b4f"/></linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sky)"/>
      <circle cx="1080" cy="520" r="110" fill="#ffd89a"/>
      <path d="M0 560 L220 380 L380 500 L560 300 L760 520 L900 430 L1100 560 Z" fill="#3a2f4f"/>
      <path d="M700 560 L960 360 L1180 500 L1340 400 L1600 560 Z" fill="#2c2440"/>
      <rect y="560" width="1600" height="340" fill="url(#sea)"/>
      <g fill="#ffd89a" opacity=".55"><rect x="1000" y="590" width="160" height="5"/><rect x="1020" y="620" width="120" height="4"/><rect x="1040" y="650" width="80" height="4"/></g>
      <path d="M180 760 q40 -60 80 0 z" fill="#141022"/><rect x="214" y="640" width="6" height="120" fill="#141022"/>
    </svg>`;
  $('gradeLog').innerHTML = scene;
  $('gradePro').innerHTML = scene;
  const gradeBox = $('grade-box'), gradeRange = $('gradeRange');
  const setGrade = v => gradeBox.style.setProperty('--pos', v + '%');
  gradeRange.addEventListener('input', e => setGrade(e.target.value));
  setGrade(50);

  /* ---------- Render bar for the process ---------- */
  const renderBox = $('render'), rFill = $('renderFill'), rPct = $('renderPct'), rLabel = $('renderLabel');
  const steps = renderBox.querySelectorAll('.process li');
  const runRender = () => {
    if (reduce) { rFill.style.width = '100%'; rPct.textContent = '100%'; rLabel.textContent = 'Export complete ✓'; steps.forEach(s => s.classList.add('on')); return; }
    const start = performance.now(), len = 2600;
    const step = now => {
      const p = Math.min(1, (now - start) / len);
      const eased = 1 - Math.pow(1 - p, 2);
      const pct = Math.round(eased * 100);
      rFill.style.width = pct + '%'; rPct.textContent = pct + '%';
      steps.forEach(s => s.classList.toggle('on', pct >= +s.dataset.at));
      if (p < 1) requestAnimationFrame(step);
      else { rLabel.textContent = 'Export complete ✓'; renderBox.classList.add('complete'); }
    };
    requestAnimationFrame(step);
  };
  new IntersectionObserver(([en], obs) => { if (en.isIntersecting) { runRender(); obs.disconnect(); } }, { threshold: 0.5 }).observe(renderBox);
})();
