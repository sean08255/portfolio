(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Page chrome ---------- */

  const root = document.documentElement;
  const themeBtn = $('#theme');
  const paintTheme = () => {
    const dark = root.dataset.theme === 'dark';
    themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    $('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
  };
  // New colors open as a circle from whatever was pressed. Browsers without view transitions just switch.
  const reveal = (from, change) => {
    if (!document.startViewTransition || still.matches) { change(); return Promise.resolve(); }
    const r = from.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const move = document.startViewTransition(change);
    move.ready.then(() => root.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 650, easing: 'cubic-bezier(.35, .1, .2, 1)', pseudoElement: '::view-transition-new(root)' }
    )).catch(() => {});
    return move.finished.catch(() => {});
  };
  themeBtn.addEventListener('click', () => reveal(themeBtn, () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch (e) { /* private mode */ }
    paintTheme();
  }));
  paintTheme();

  const nav = $('#nav'), links = $('#nav-links'), menu = $('#menu');
  const setMenu = open => {
    links.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', open);
    menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    $('use', menu).setAttribute('href', open ? '#i-close' : '#i-menu');
  };
  menu.addEventListener('click', () => setMenu(!links.classList.contains('open')));
  links.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && links.classList.contains('open')) { setMenu(false); menu.focus(); }
  });

  const navLinks = $$('a', links);
  const sections = navLinks.map(a => $(a.getAttribute('href')));
  const contact = $('#contact');
  let project = '', here = '', jumping = 0, settled = false;
  // Keeps the address in step with the section on screen, so a copied link opens the same place.
  const setLink = () => {
    if (!settled || jumping) return;
    const hash = here === 'work' && project ? '#' + project : here && '#' + here;
    if (hash !== location.hash) history.replaceState(history.state, '', hash || location.pathname + location.search);
  };
  const onScroll = () => {
    nav.classList.toggle('stuck', scrollY > 8);
    const line = innerHeight * 0.35;
    let on = -1;
    sections.forEach((s, i) => { if (s.getBoundingClientRect().top <= line) on = i; });
    const end = contact.getBoundingClientRect().top <= line || scrollY + innerHeight >= root.scrollHeight - 4;
    navLinks.forEach((a, i) => a.classList.toggle('on', i === on && !end));
    here = end ? 'contact' : on < 0 ? '' : sections[on].id;
    setLink();
  };
  const landed = () => { clearTimeout(jumping); jumping = 0; onScroll(); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('scrollend', () => { if (jumping) landed(); });
  document.addEventListener('click', e => {
    // A menu click glides past other sections. The link should wait for the one that was asked for.
    if (!e.target.closest('a[href^="#"]')) return;
    clearTimeout(jumping);
    jumping = setTimeout(landed, 1400);
  });
  onScroll();

  const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' });
  const tick = () => $$('[data-clock]').forEach(el => { el.textContent = clock.format(new Date()); });
  tick();
  setInterval(tick, 15000);

  // The belt scrolls by half its width, so it needs exactly two copies of the list.
  const belt = $('#belt');
  $$('li', belt).forEach(li => {
    const copy = li.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    belt.append(copy);
  });
  $('#belt-btn').addEventListener('click', e => {
    const off = belt.parentElement.classList.toggle('off');
    $('use', e.currentTarget).setAttribute('href', off ? '#i-play' : '#i-pause');
    e.currentTarget.setAttribute('aria-label', off ? 'Play the moving list' : 'Pause the moving list');
  });

  /* ---------- Tabs ---------- */

  const selectTab = tab => {
    $$('[role="tab"]', tab.closest('[role="tablist"]')).forEach(t => {
      const on = t === tab;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
  };
  // Picking a project also dresses the whole site in that project's colors.
  const wear = tab => {
    selectTab(tab);
    project = tab.dataset.slug;
    root.dataset.mood = tab.id.slice(2);
    paintTheme();
    dispatchEvent(new Event('mood'));
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    panel.classList.remove('fresh');
    void panel.offsetWidth;
    panel.classList.add('fresh');
  };
  const pick = tab => {
    if (!tab.dataset.slug) { selectTab(tab); return Promise.resolve(); }
    const done = root.dataset.mood === tab.id.slice(2) ? Promise.resolve() : reveal(tab, () => wear(tab));
    project = tab.dataset.slug;
    setLink();
    return done;
  };
  // Below 1020px the project cards take several rows, so a tap also moves down to the project itself.
  const showPanel = tab => {
    if (tab.closest('.case-tabs') && matchMedia('(max-width: 1020px)').matches) document.getElementById(tab.getAttribute('aria-controls')).scrollIntoView();
  };
  $$('[role="tablist"]').forEach(list => {
    const tabs = $$('[role="tab"]', list);
    list.addEventListener('click', e => { const t = e.target.closest('[role="tab"]'); if (!t) return; pick(t).then(() => showPanel(t)); });
    list.addEventListener('keydown', e => {
      const i = tabs.indexOf(document.activeElement);
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (i < 0 || to === undefined) return;
      e.preventDefault();
      const t = tabs[(to + tabs.length) % tabs.length];
      pick(t);
      t.focus();
    });
  });
  $$('[data-open]').forEach(a => a.addEventListener('click', e => {
    const tab = document.getElementById(a.dataset.open);
    wear(tab);
    if (matchMedia('(max-width: 1020px)').matches) { e.preventDefault(); showPanel(tab); }
  }));

  // A link such as /#malapot opens with that project picked.
  const fromLink = () => {
    const tab = $$('.case-tabs [data-slug]').find(t => '#' + t.dataset.slug === location.hash);
    if (!tab) return;
    wear(tab);
    $('#work').scrollIntoView({ behavior: 'instant' });
  };
  addEventListener('hashchange', fromLink);
  const ready = () => { fromLink(); requestAnimationFrame(() => requestAnimationFrame(() => { settled = true; onScroll(); })); };
  if (document.readyState === 'complete') ready(); else addEventListener('load', ready);

  /* ---------- Small signs of life ---------- */

  // The square full stop drops onto each heading as it comes into view.
  const heads = new IntersectionObserver(all => all.forEach(e => { if (e.isIntersecting) { e.target.classList.add('plop'); heads.unobserve(e.target); } }), { threshold: .6 });
  $$('.head').forEach(h => heads.observe(h));

  // The walker from the hero map crosses the window as the page scrolls.
  (() => {
    const me = $('#buddy'), talk = $('.buddy-say', me), foot = $('.foot');
    const lines = { work: 'Pick one. I change shirts too.', games: 'You can play these!', contact: "That's everything. Say hi?" };
    let x = 0, stop = 0, quiet = 0;
    const place = () => {
      const all = root.scrollHeight - innerHeight, room = root.clientWidth - 30;
      const to = Math.round(12 + (room - 24) * Math.min(1, all > 0 ? scrollY / all : 0));
      if (Math.abs(to - x) > 1) {
        me.classList.toggle('left', to < x);
        me.classList.add('walk');
        clearTimeout(stop);
        stop = setTimeout(() => me.classList.remove('walk', 'step', 'left'), 160);
      }
      x = to;
      me.classList.toggle('step', me.classList.contains('walk') && (x / 9 | 0) % 2 === 0);
      me.classList.toggle('flip', x > room / 2);
      // At the end he stands on the shore, clear of the footer links.
      me.style.transform = `translate(${x}px, ${Math.min(0, Math.round(foot.getBoundingClientRect().top - innerHeight))}px)`;
      if (lines[here] && settled) {
        const line = lines[here];
        lines[here] = '';
        talk.textContent = line;
        me.classList.add('talk');
        clearTimeout(quiet);
        quiet = setTimeout(() => me.classList.remove('talk'), 3600);
      }
    };
    $('svg', me).addEventListener('click', () => { me.classList.remove('hop'); void me.offsetWidth; me.classList.add('hop'); });
    addEventListener('scroll', place, { passive: true });
    addEventListener('resize', place);
    place();
  })();

  const phone = $('.phone-live');
  new ResizeObserver(() => { if (phone.clientWidth) phone.style.setProperty('--fit', phone.clientWidth / 375); }).observe(phone);

  /* ---------- Dialogs ---------- */

  $$('[data-dialog]').forEach(b => b.addEventListener('click', () => {
    const d = document.getElementById(b.dataset.dialog);
    d.showModal();
    d.scrollTop = 0;
  }));
  $$('[data-video]').forEach(b => b.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/rt3Yg2qD0CU?autoplay=1&rel=0';
    f.title = 'Sean introduces himself';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    $('#video-box').replaceChildren(f);
    $('#d-video').showModal();
  }));
  $('#d-video').addEventListener('close', () => $('#video-box').replaceChildren());
  $$('dialog').forEach(d => d.addEventListener('click', e => {
    if (e.target === d || e.target.closest('[data-close]')) d.close();
  }));

  /* ---------- Shared route finder (Dijkstra with a binary heap) ---------- */

  function findRoute(size, start, isGoal, neighbours) {
    const dist = new Float64Array(size).fill(Infinity);
    const prev = new Int32Array(size).fill(-1);
    const heap = [[0, start]];
    dist[start] = 0;
    const push = item => {
      let i = heap.push(item) - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[c], heap[i]] = [heap[i], heap[c]];
          i = c;
        }
      }
      return top;
    };
    while (heap.length) {
      const [d, at] = pop();
      if (d > dist[at]) continue;
      if (isGoal(at)) {
        const path = [];
        for (let i = at; i !== -1; i = prev[i]) path.unshift(i);
        return path;
      }
      neighbours(at, (to, cost) => {
        const nd = d + cost;
        if (nd < dist[to]) { dist[to] = nd; prev[to] = at; push([nd, to]); }
      });
    }
    return [start];
  }

  // Runs a draw loop only while the element is on screen.
  function whileVisible(el, frame) {
    let on = false, id = 0;
    const loop = t => { frame(t); id = requestAnimationFrame(loop); };
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting === on) return;
      on = e.isIntersecting;
      if (on && !still.matches) id = requestAnimationFrame(loop);
      else cancelAnimationFrame(id);
      if (on && still.matches) frame(0);
    }).observe(el);
  }

  /* ---------- Hero: pixel town ---------- */

  (() => {
    const cv = $('#route-map'), g = cv.getContext('2d'), status = $('#route-status');
    const W = 16, H = 12, T = 10, STEP = 300;
    const town = [
      '................',
      '.HH..T....HH.T..',
      '.HH.......HH....',
      '......HH......E.',
      '..T...HH........',
      '..........T..HH.',
      '.HH..........HH.',
      '.HH..HH..T......',
      '.....HH.....HH..',
      'E.........T.HH..',
      '...T..HH........',
      '......HH.....T..'
    ].join('');
    const starts = [[4, 0], [15, 11], [8, 5], [1, 11], [9, 0], [4, 5], [11, 11]].map(([x, y]) => y * W + x);
    const wet = new Uint8Array(W * H);
    [[7, 5], [8, 6], [7, 6], [9, 6], [8, 7], [9, 5], [6, 6], [11, 3], [11, 4], [12, 4]].forEach(([x, y]) => { wet[y * W + x] = 1; });
    const open = i => town[i] === '.' || town[i] === 'E';
    const goal = i => town[i] === 'E';

    let turn = 0, path = [], moved = 0, last = 0, rest = 0, rainUntil = 0, cursor = 5 * W + 8, keys = false;

    const route = from => findRoute(W * H, from, goal, (i, visit) => {
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, n = ny * W + nx;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && open(n)) visit(n, wet[n] ? 14 : 1);
      }
    });
    const say = () => {
      const steps = path.length - 1, deep = path.slice(1).filter(i => wet[i]).length;
      status.textContent = deep ? `${steps} steps, ${deep} through water` : `${steps} steps, dry all the way`;
    };
    const begin = () => { path = route(starts[turn++ % starts.length]); moved = 0; rest = 0; say(); };
    const reroute = () => {
      if (rest) return;
      path = moved > 0 && path.length > 1 ? [path[0], ...route(path[1])] : route(path[0]);
      say();
      if (still.matches) draw(0);
    };
    const toggle = i => { if (town[i] === '.') { wet[i] ^= 1; reroute(); } };

    const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    function draw(t) {
      box(0, 0, 160, 120, '#173528');
      for (let i = 0; i < W * H; i++) {
        const x = (i % W) * T, y = ((i / W) | 0) * T;
        if (wet[i]) {
          const p = ((t / 420 + i * 3) | 0) % 4;
          box(x, y, T, T, '#2B6FBE');
          box(x + 1 + p, y + 3, 4, 1, '#8CC4F5');
          box(x + 6 - p, y + 7, 3, 1, '#5B9FE2');
        } else if (town[i] === '.' && (i * 7 + ((i / W) | 0)) % 5 === 0) {
          box(x + 3, y + 6, 1, 1, '#2C5A45');
          box(x + 5, y + 4, 1, 2, '#2C5A45');
        }
        if (town[i] === 'H' && town[i - 1] !== 'H' && town[i - W] !== 'H') {
          box(x + 1, y + 7, 18, 12, '#E9E4CF');
          box(x + 1, y + 17, 18, 2, '#B9B498');
          box(x + 3, y + 2, 14, 2, '#C9543C');
          box(x + 1, y + 4, 18, 2, '#C9543C');
          box(x, y + 6, 20, 2, '#97382A');
          box(x + 8, y + 12, 4, 7, '#5A4030');
          box(x + 3, y + 10, 3, 3, '#2B6FBE');
          box(x + 14, y + 10, 3, 3, '#2B6FBE');
        }
        if (town[i] === 'T') {
          box(x + 4, y + 6, 2, 4, '#7A5637');
          box(x + 2, y + 1, 6, 5, '#3FA066');
          box(x + 1, y + 3, 8, 2, '#3FA066');
          box(x + 3, y + 2, 2, 1, '#7AD6A0');
        }
        if (town[i] === 'E') {
          const up = still.matches || t % 1000 < 500 ? 0 : 1;
          box(x, y, T, T, up ? '#FFE07A' : '#FFC629');
          box(x + 4, y + 2, 2, 6, '#12241E');
          box(x + 2, y + 4, 6, 2, '#12241E');
        }
      }
      for (let k = 1; k < path.length - 1; k++) {
        const i = path[k];
        box((i % W) * T + 4, ((i / W) | 0) * T + 4, 2, 2, '#FFF3C9');
      }
      const a = path[0], b = path[1] ?? a, f = Math.min(moved, 1);
      const px = Math.round(((a % W) * (1 - f) + (b % W) * f) * T), py = Math.round((((a / W) | 0) * (1 - f) + ((b / W) | 0) * f) * T);
      const leg = f > 0 && ((t / 140) | 0) % 2;
      box(px + 3, py + 1, 4, 3, '#F2C49B');
      box(px + 3, py, 4, 2, '#0A0A0A');
      box(px + 2, py + 4, 6, 3, '#F05A3C');
      box(px + 3, py + 7, 2, leg ? 2 : 3, '#F5F6F1');
      box(px + 5, py + 7, 2, leg ? 3 : 2, '#F5F6F1');
      if (t < rainUntil) {
        for (let n = 0; n < 46; n++) box((n * 37 + ((t / 30) | 0) * 1) % 160, (n * 53 + ((t / 9) | 0)) % 120, 1, 4, '#A9D2F7');
      }
      if (keys) {
        g.strokeStyle = '#FFC629';
        g.strokeRect((cursor % W) * T + .5, ((cursor / W) | 0) * T + .5, T - 1, T - 1);
      }
    }

    whileVisible(cv, t => {
      const dt = Math.min(t - last, 100);
      last = t;
      if (!still.matches) {
        if (rest) {
          if (t > rest) begin();
        } else if (path.length > 1) {
          moved += dt / (wet[path[1]] ? STEP * 2 : STEP);
          if (moved >= 1) { path.shift(); moved = 0; }
          if (path.length === 1) { rest = t + 1700; status.textContent = 'Safe at the evacuation center'; }
        }
      }
      draw(t);
    });

    cv.addEventListener('click', e => {
      const r = cv.getBoundingClientRect();
      const x = Math.floor((e.clientX - r.left) / r.width * W), y = Math.floor((e.clientY - r.top) / r.height * H);
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      keys = false;
      cursor = y * W + x;
      toggle(cursor);
    });
    cv.addEventListener('keydown', e => {
      const x = cursor % W, y = (cursor / W) | 0;
      const to = { ArrowRight: [x + 1, y], ArrowLeft: [x - 1, y], ArrowUp: [x, y - 1], ArrowDown: [x, y + 1] }[e.key];
      if (to) cursor = Math.max(0, Math.min(H - 1, to[1])) * W + Math.max(0, Math.min(W - 1, to[0]));
      else if (e.key === 'Enter' || e.key === ' ') toggle(cursor);
      else return;
      e.preventDefault();
      keys = true;
      if (still.matches) draw(0);
    });
    cv.addEventListener('blur', () => { keys = false; });

    $('#rain').addEventListener('click', () => {
      for (let pool = 0; pool < 2; pool++) {
        let x = Math.random() * W | 0, y = Math.random() * H | 0;
        for (let n = 0; n < 9; n++) {
          const i = y * W + x;
          if (town[i] === '.') wet[i] = 1;
          if (Math.random() < .5) x = Math.max(0, Math.min(W - 1, x + (Math.random() < .5 ? 1 : -1)));
          else y = Math.max(0, Math.min(H - 1, y + (Math.random() < .5 ? 1 : -1)));
        }
      }
      rainUntil = last + 1300;
      reroute();
    });
    $('#dry').addEventListener('click', () => { wet.fill(0); rainUntil = 0; reroute(); });

    begin();
    draw(0);
  })();

  /* ---------- EWasBaha: shortest path against safest path ---------- */

  (() => {
    const svg = $('#zone-map'), N = 55, SX = 340 / N, SY = 320 / N;
    const pts = el => el.getAttribute('points').trim().split(/\s+/).map(p => p.split(',').map(Number));
    const inside = (poly, x, y) => {
      let hit = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
      }
      return hit;
    };
    const outline = pts($('[data-outline]', svg));
    const zones = $$('[data-cost]', svg).map(el => ({ poly: pts(el), cost: +el.dataset.cost }));
    const at = i => [(i % N + .5) * SX, (((i / N) | 0) + .5) * SY];
    const cell = (x, y) => Math.max(0, Math.min(N - 1, y / SY | 0)) * N + Math.max(0, Math.min(N - 1, x / SX | 0));
    const cost = new Float64Array(N * N);
    for (let i = 0; i < N * N; i++) {
      const [x, y] = at(i);
      const z = zones.find(q => inside(q.poly, x, y));
      cost[i] = inside(outline, x, y) ? (z ? z.cost : 1) : Infinity;
    }
    const goals = new Set($$('[data-evac]', svg).map(el => cell(...el.dataset.evac.split(',').map(Number))));
    const spots = [[292, 108], [246, 168], [240, 266], [140, 38], [226, 226], [150, 132]];
    let mode = 'safe', spot = 0, start = cell(...spots[0]);

    function show() {
      const path = findRoute(N * N, start, i => goals.has(i), (i, visit) => {
        const x = i % N, y = (i / N) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy, n = ny * N + nx;
          if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= N || ny >= N || cost[n] === Infinity) continue;
          visit(n, Math.hypot(dx, dy) * (mode === 'safe' ? cost[n] : 1));
        }
      });
      const line = path.map(i => at(i).map(v => v.toFixed(1)).join(',')).join(' ');
      $('#zone-path').setAttribute('points', line);
      $('#zone-path-bg').setAttribute('points', line);
      const [x, y] = at(start), dot = $('#zone-start');
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', y);
      const mild = path.filter(i => cost[i] === 5).length, danger = path.filter(i => cost[i] === 14).length;
      const risk = [mild && `${mild} in mild zones`, danger && `${danger} in danger zones`].filter(Boolean).join(' and ');
      $('#zone-readout').textContent = `${mode === 'safe' ? 'Safest' : 'Shortest'} path: ${path.length} cells, ${risk || 'none in a flood zone'}.`;
    }
    $$('[data-mode]').forEach(b => b.addEventListener('click', () => {
      mode = b.dataset.mode;
      $$('[data-mode]').forEach(o => o.setAttribute('aria-pressed', o === b));
      show();
    }));
    $('#map-move').addEventListener('click', () => { start = cell(...spots[++spot % spots.length]); show(); });
    svg.addEventListener('click', e => {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      const c = cell(p.x, p.y);
      if (cost[c] < Infinity) { start = c; show(); }
    });
    show();
  })();

  /* ---------- Batangas Safety Companion demos ---------- */

  (() => {
    const net = $('#net'), card = $('#alert-card');
    const paint = on => {
      net.setAttribute('aria-checked', on);
      $('span', net).textContent = on ? 'Online' : 'Offline';
      card.classList.toggle('off', !on);
      $('.alert-title', card).textContent = on ? 'Taal Volcano: Alert Level 1' : "Can't check alerts right now";
      $('.alert-body', card).textContent = on ? 'Abnormal. Do not enter the Taal Volcano Island.' : 'You are offline, so this information may be out of date. Follow instructions from local authorities.';
      $('.alert-src', card).textContent = on ? 'Sample alert. Source: PHIVOLCS. Updated just now.' : 'Sample alert last checked before you went offline.';
    };
    net.addEventListener('click', () => paint(net.getAttribute('aria-checked') !== 'true'));
    paint(true);

    const phrases = [
      { fil: 'Nasaan po ang pinakamalapit na ospital?', en: 'Where is the nearest hospital?', ko: '가장 가까운 병원이 어디예요?', ja: '一番近い病院はどこですか？', zh: '最近的医院在哪里？', hi: 'सबसे नज़दीकी अस्पताल कहाँ है?' },
      { fil: 'Kailangan ko po ng tulong.', en: 'I need help.', ko: '도움이 필요해요.', ja: '助けが必要です。', zh: '我需要帮助。', hi: 'मुझे मदद चाहिए।' },
      { fil: 'Pakitawagan po ang pulis.', en: 'Please call the police.', ko: '경찰을 불러 주세요.', ja: '警察を呼んでください。', zh: '请叫警察。', hi: 'कृपया पुलिस को बुलाइए।' }
    ];
    let lang = 'en', pick = 0;
    const list = $('#phrases');
    const draw = () => {
      list.replaceChildren(...phrases.map((p, i) => {
        const li = document.createElement('li'), b = document.createElement('button');
        b.type = 'button';
        b.lang = lang === 'zh' ? 'zh-Hans' : lang;
        b.textContent = p[lang];
        b.dataset.i = i;
        b.setAttribute('aria-pressed', i === pick);
        li.append(b);
        return li;
      }));
      $('#say').textContent = phrases[pick].fil;
    };
    list.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      pick = +b.dataset.i;
      draw();
      $$('button', list)[pick].focus();
    });
    $('#langs').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      lang = b.dataset.l;
      $$('button', e.currentTarget).forEach(o => o.setAttribute('aria-pressed', o === b));
      draw();
    });
    draw();
  })();

  /* ---------- Cloud Counter: two counters, one stock ---------- */

  (() => {
    const race = $('#race');
    if (!race) return;
    const START = { Violet: 1, Arctic: 5, Sunset: 3 }, FULL = 6;
    const colour = { Violet: '#845EF7', Arctic: '#22B8CF', Sunset: '#FF922B' };
    const stock = { ...START }, tills = $$('[data-till]', race), log = $('#race-log'), tanks = $('#race-tanks');
    let pick = 'Violet', busy = false;

    for (const name of Object.keys(START)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.flavor = name;
      b.style.setProperty('--c', colour[name]);
      b.innerHTML = '<i aria-hidden="true"></i><span></span><small></small>';
      $('span', b).textContent = name;
      tanks.append(b);
    }
    const left = n => (n ? `${n} left` : 'Sold out');
    const draw = () => $$('button', tanks).forEach(b => {
      const n = stock[b.dataset.flavor];
      b.setAttribute('aria-pressed', b.dataset.flavor === pick);
      b.style.setProperty('--full', n / FULL);
      $('small', b).textContent = left(n);
    });
    const ready = () => tills.forEach(t => { t.textContent = 'Ready'; });

    // The first request to reach the server takes the item. The other one finds the shelf empty.
    function sell(counters) {
      if (busy) return;
      busy = true;
      ready();
      counters.forEach(i => { tills[i].textContent = 'Saving…'; });
      const order = counters.length > 1 && Math.random() < .5 ? [...counters].reverse() : counters;
      setTimeout(() => {
        const sold = order.filter(i => {
          const ok = stock[pick] > 0;
          if (ok) stock[pick]--;
          tills[i].textContent = ok ? 'Sold' : 'Sold out';
          return ok;
        });
        const lost = order.filter(i => !sold.includes(i)), n = i => `Counter ${i + 1}`;
        if (!sold.length) log.textContent = `${pick} is sold out, so nothing was saved. Restock to try again.`;
        else if (lost.length) log.textContent = `${n(sold[0])} was first and got the last ${pick}. ${n(lost[0])} is told it's sold out, and that sale isn't saved.`;
        else log.textContent = `${sold.length > 1 ? 'Both sales went through' : `${n(sold[0])} sold one ${pick}`}. ${stock[pick] ? `${stock[pick]} left on every screen.` : 'It now shows as sold out on every screen.'}`;
        busy = false;
        draw();
      }, still.matches ? 0 : 450);
    }

    tanks.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || busy) return;
      pick = b.dataset.flavor;
      ready();
      log.textContent = `${pick}: ${left(stock[pick]).toLowerCase()}.`;
      draw();
    });
    race.addEventListener('click', e => { const b = e.target.closest('[data-sell]'); if (b) sell([+b.dataset.sell]); });
    $('#race-both').addEventListener('click', () => sell([0, 1]));
    $('#race-refill').addEventListener('click', () => {
      if (busy) return;
      Object.assign(stock, START);
      ready();
      log.textContent = 'Stock is back to where it started.';
      draw();
    });
    draw();
  })();

  /* ---------- Good Side: a walk-in takes the first gap that fits ---------- */

  (() => {
    const box = $('#chairs');
    if (!box) return;
    // Minutes after 1 PM: [start, length]. The afternoon ends at 4 PM.
    const END = 180, BOOKED = { Nilo: [[0, 30], [45, 45], [120, 45]], Jepoy: [[0, 45], [60, 60]], Ria: [[0, 60], [75, 30], [150, 30]] };
    const rows = $('#chairs-rows'), log = $('#chairs-log');
    let day, minutes = 30, newest = null;

    const time = m => `${1 + Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} PM`;
    const fits = (name, at, long) => at + long <= END && day[name].every(b => at + long <= b.at || at >= b.at + b.long);
    const open = long => {
      const list = [];
      for (let at = 0; at < END; at += 15) for (const name of Object.keys(day)) if (fits(name, at, long)) list.push({ name, at });
      return list;
    };
    const cut = () => $('[aria-pressed="true"]', box).firstChild.textContent;

    function draw() {
      rows.replaceChildren(...Object.entries(day).map(([name, list]) => {
        const row = document.createElement('div'), track = document.createElement('div');
        row.className = 'chair-row';
        row.append(name, track);
        const sorted = [...list].sort((a, b) => a.at - b.at);
        track.setAttribute('role', 'img');
        track.setAttribute('aria-label', sorted.map(b => `${b.walk ? 'Walk-in' : 'Booked'} ${time(b.at)} to ${time(b.at + b.long)}`).join(', '));
        track.append(...sorted.map(b => {
          const i = document.createElement('i');
          i.className = `${b.walk ? 'walk' : ''}${b === newest ? ' new' : ''}`;
          i.style.setProperty('--at', b.at);
          i.style.setProperty('--long', b.long);
          return i;
        }));
        return row;
      }));
    }
    function add({ name, at }, long, walk) {
      newest = { at, long, walk };
      day[name].push(newest);
      draw();
    }
    function reset() {
      day = Object.fromEntries(Object.entries(BOOKED).map(([name, list]) => [name, list.map(([at, long]) => ({ at, long }))]));
      newest = null;
      draw();
    }

    $('#chairs-cuts').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      $$('button', e.currentTarget).forEach(x => x.setAttribute('aria-pressed', x === b));
      minutes = +b.dataset.cut;
      const [first] = open(minutes);
      log.textContent = first ? `${cut()}: the first ${minutes}-minute gap is ${time(first.at)} with ${first.name}.` : `${cut()}: no ${minutes}-minute gap left this afternoon.`;
    });
    $('#chairs-walk').addEventListener('click', () => {
      const [first] = open(minutes);
      if (!first) { log.textContent = `No ${minutes}-minute gap is left, so nobody gets squeezed in. Try a shorter service or start over.`; return; }
      add(first, minutes, true);
      log.textContent = `${first.name} is free first. The walk-in gets ${time(first.at)}, and that time disappears from online booking.`;
    });
    $('#chairs-online').addEventListener('click', () => {
      const list = open(30), pick = list[Math.floor(Math.random() * list.length)];
      if (!pick) { log.textContent = 'No haircut fits anymore, so the booking page shows this afternoon as full.'; return; }
      add(pick, 30, false);
      log.textContent = `Someone booked ${pick.name} online for ${time(pick.at)}. Walk-ins will now go around it.`;
    });
    $('#chairs-reset').addEventListener('click', () => { reset(); log.textContent = 'Pick a service, then add a walk-in.'; });
    reset();
  })();

  /* ---------- Same Frame: a small frame maker ---------- */

  (() => {
    const cv = $('#strip');
    if (!cv) return;
    const g = cv.getContext('2d'), W = 360, H = 1080, M = 20, GAP = 8;
    const PW = W - M * 2, PH = Math.round(PW * 2 / 3);
    const colours = { '#C3B1DC': 'Lilac', '#F3B8B5': 'Blush', '#A3161F': 'Red', '#FFC64A': 'Yellow', '#A9CFE0': 'Sky', '#223A63': 'Navy', '#FFFFFF': 'White', '#17100E': 'Black' };
    const patterns = { plain: 'Plain', hearts: 'Hearts', dots: 'Dots', checks: 'Checks', stripes: 'Stripes' };
    const edges = { square: 'Square', round: 'Rounded' };
    const look = { colour: '#C3B1DC', pattern: 'hearts', edge: 'round' };
    const POSES = 4, SW = 216, SH = 288;
    let shots = [[0, 0], [1, 1], [2, 2], [3, 3]], timer = 0;

    const people = new Image();
    const dark = c => { const [r, b, l] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r * .3 + b * .59 + l * .11 < 140; };

    function pattern(tint) {
      g.fillStyle = tint;
      if (look.pattern === 'stripes') for (let i = 0; i < 17; i += 2) g.fillRect(i * W / 17, 0, W / 17, H);
      if (look.pattern === 'checks') for (let y = 0, j = 0; y < H; y += 15, j++) for (let x = (j % 2) * 15; x < W; x += 30) g.fillRect(x, y, 15, 15);
      if (look.pattern !== 'dots' && look.pattern !== 'hearts') return;
      g.beginPath();
      for (let y = 7, j = 0; y < H + 20; y += 17, j++) for (let x = (j % 2) * 10; x < W + 20; x += 20) {
        g.moveTo(x, y + 5);
        if (look.pattern === 'dots') { g.moveTo(x + 4, y); g.arc(x, y, 4, 0, Math.PI * 2); }
        else { g.bezierCurveTo(x - 11, y - 2, x - 5, y - 9, x, y - 3); g.bezierCurveTo(x + 5, y - 9, x + 11, y - 2, x, y + 5); }
      }
      g.fill();
    }

    function draw(flash = 0, count = '') {
      const ink = dark(look.colour) ? '#FFF3D8' : '#24110E';
      g.fillStyle = look.colour;
      g.fillRect(0, 0, W, H);
      pattern(look.colour === '#FFFFFF' ? '#A3161F' : dark(look.colour) ? 'rgb(255 243 216 / .5)' : '#FFFFFF');
      shots.forEach(([a, b], i) => {
        const y = M + i * (PH + GAP);
        g.save();
        g.beginPath();
        g.roundRect(M, y, PW, PH, look.edge === 'round' ? 20 : 0);
        g.clip();
        if (people.naturalWidth) {
          g.drawImage(people, a * SW, 0, SW, SH, M, y, PW / 2, PH);
          g.drawImage(people, b * SW, SH, SW, SH, M + PW / 2, y, PW / 2, PH);
        }
        if (flash) { g.fillStyle = `rgb(255 255 255 / ${flash})`; g.fillRect(M, y, PW, PH); }
        g.restore();
        if (count) {
          g.font = '800 92px "Schibsted Grotesk", sans-serif';
          g.textAlign = 'center';
          g.lineWidth = 10; g.lineJoin = 'round';
          g.strokeStyle = '#12241E'; g.fillStyle = '#FFC629';
          g.strokeText(count, W / 2, y + 88);
          g.fillText(count, W / 2, y + 88);
        }
      });
      const top = M + 4 * (PH + GAP);
      g.fillStyle = look.colour;
      g.fillRect(M, top + 10, PW, H - top - M - 10);
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.font = '800 44px "Schibsted Grotesk", sans-serif';
      g.fillText('Mia & Jo', W / 2, top + 68);
      g.font = '500 20px "Schibsted Grotesk", sans-serif';
      g.fillText('Manila and London', W / 2, top + 102);
    }

    const shuffle = () => {
      // Four different pairings each time, so no two photos on a strip match.
      const order = [0, 1, 2, 3].sort(() => Math.random() - .5), turn = Math.random() * POSES | 0;
      shots = order.map(a => [a, (a + turn) % POSES]);
    };
    const shoot = $('#strip-shoot'), note = $('#strip-note');
    shoot.addEventListener('click', () => {
      if (timer) return;
      const beats = still.matches ? 0 : 9;
      let n = 0;
      shoot.setAttribute('aria-disabled', 'true');
      const step = () => {
        if (n < beats) {
          shuffle();
          draw(0, String(3 - (n / 3 | 0)));
          n++;
          timer = setTimeout(step, 300);
          return;
        }
        shuffle();
        let f = still.matches ? 0 : 1;
        const fade = () => {
          draw(Math.max(0, f));
          f -= .08;
          if (f > -.08) { timer = setTimeout(fade, 30); return; }
          timer = 0;
          shoot.removeAttribute('aria-disabled');
          note.textContent = 'In the real booth, two cameras do this together';
        };
        fade();
      };
      step();
    });

    const choices = (box, options, key, swatch) => {
      $(box).append(...Object.entries(options).map(([value, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-pressed', look[key] === value);
        if (swatch) { b.style.background = value; b.setAttribute('aria-label', label); b.title = label; } else b.textContent = label;
        b.addEventListener('click', () => {
          look[key] = value;
          $$('button', $(box)).forEach(o => o.setAttribute('aria-pressed', o === b));
          if (!timer) draw();
        });
        return b;
      }));
    };
    choices('#strip-colours', colours, 'colour', true);
    choices('#strip-patterns', patterns, 'pattern');
    choices('#strip-edges', edges, 'edge');

    people.onload = () => draw();
    people.src = 'img/sf-people.webp';
    draw();
    document.fonts.load('800 44px "Schibsted Grotesk"').then(() => { if (!timer) draw(); });
  })();

  /* ---------- Contact: Taal at sunset ---------- */

  (() => {
    const cv = $('#scene'), g = cv.getContext('2d'), W = 360, H = 92, SEA = 58;
    // Default sunset. For a project's colors, every tone is mixed from its sky and night.
    const SUNSET = { night: '#12241E', halo: '#FFDF80', sun: '#FFF3C9', far: '#F2A91C', near: '#D9860F', isle: '#6B4A12', isle2: '#8A5F14', cone: '#5C400F', cone2: '#46320E', sea: '#F7B21E', wave: '#DE930F', smoke: '#FFDC78' };
    let c = SUNSET;
    const blend = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
    const dress = () => {
      if (!root.dataset.mood) { c = SUNSET; return; }
      const css = getComputedStyle(root), sky = css.getPropertyValue('--sky').trim(), night = css.getPropertyValue('--night').trim();
      const sun = '#FFF3C9', to = k => blend(sky, night, k);
      c = { night, sun, halo: blend(sky, sun, .55), far: to(.12), near: to(.26), isle: to(.68), isle2: to(.55), cone: to(.74), cone2: to(.84), sea: to(.07), wave: to(.24), smoke: blend(sky, sun, .4) };
    };
    const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
    const ridge = (base, amp, seed, c) => {
      for (let x = 0; x < W; x += 2) {
        const h = base + amp * (Math.sin(x / 31 + seed) * .5 + Math.sin(x / 13 + seed * 2) * .3 + Math.sin(x / 6 + seed * 5) * .12);
        box(x, SEA - Math.round(h), 2, Math.round(h), c);
      }
    };
    const palm = (x, y, h) => {
      for (let i = 0; i < h; i++) box(x + Math.round(Math.sin(i / h * 1.5) * 3), y - i, 2, 1, c.night);
      const tx = x + 3, ty = y - h;
      [[-8, 3], [-7, 0], [-5, -3], [5, -3], [7, 0], [8, 3]].forEach(([dx, dy]) => {
        for (let k = 0; k <= 8; k++) box(tx + dx * k / 8, ty + dy * k / 8 - Math.sin(k / 8 * Math.PI) * 2, 2, 1, c.night);
      });
    };
    const back = document.createElement('canvas');
    back.width = W; back.height = H;

    function paintBack() {
      const disc = (cx, cy, r, c) => { for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); box(cx - w, cy + y, w * 2, 1, c); } };
      disc(236, SEA - 17, 24, c.halo);
      disc(236, SEA - 17, 19, c.sun);
      ridge(13, 8, 1.3, c.far);
      ridge(8, 6, 4.1, c.near);
      // Volcano Island: a wide low rim with the lake crater, and the small cone beside it
      const rim = [[118, 0], [128, 5], [138, 9], [147, 15], [153, 20], [159, 21], [164, 18], [172, 17], [180, 18], [186, 21], [193, 18], [202, 12], [214, 7], [228, 3], [238, 0]];
      for (let x = 118; x < 238; x++) {
        const k = rim.findIndex(p => p[0] > x), [x0, y0] = rim[k - 1], [x1, y1] = rim[k];
        const h = Math.round(y0 + (y1 - y0) * (x - x0) / (x1 - x0));
        box(x, SEA - h, 1, h, c.isle);
        if (x > 172) box(x, SEA - h, 1, Math.max(0, h - 4), c.isle2);
      }
      for (let x = 96; x < 132; x++) {
        const d = Math.abs(x - 114), h = Math.round(Math.min(18 - d, 14 - Math.max(0, 3 - d) * .7));
        if (h > 0) box(x, SEA - h, 1, h, x > 114 ? c.cone : c.cone2);
      }
      box(0, SEA, W, H - SEA, c.sea);
      for (let y = SEA + 1; y < H; y += 3) for (let x = (y * 17) % 23; x < W; x += 19 + (y * x) % 21) box(x, y, 5 + (x + y) % 7, 1, c.wave);
      const hill = (from, to, peak, dir) => {
        for (let x = from; x < to; x++) {
          const k = dir > 0 ? (to - x) / (to - from) : (x - from) / (to - from);
          const h = Math.round(6 + peak * k * k + Math.sin(x / 9) * 1.200);
          box(x, H - h, 1, h, c.night);
        }
      };
      hill(0, 122, 24, 1);
      hill(250, W, 26, -1);
      box(0, H - 6, W, 6, c.night);
      palm(20, 68, 22); palm(44, 72, 16); palm(338, 68, 24); palm(318, 73, 15);
      // Bahay kubo
      box(62, 71, 2, 10, c.night); box(78, 71, 2, 10, c.night);
      box(60, 63, 22, 9, c.night); box(64, 65, 4, 4, '#FFC629'); box(73, 65, 4, 4, '#FFC629');
      for (let i = 0; i < 8; i++) box(56 + i * 2, 62 - i, 30 - i * 4 > 2 ? 30 - i * 4 : 2, 1, c.night);
    }
    const setScene = () => {
      dress();
      g.clearRect(0, 0, W, H);
      paintBack();
      const b = back.getContext('2d');
      b.clearRect(0, 0, W, H);
      b.drawImage(cv, 0, 0);
    };
    setScene();
    addEventListener('mood', setScene);

    whileVisible(cv, t => {
      g.clearRect(0, 0, W, H);
      g.drawImage(back, 0, 0);
      const s = (t / 380) | 0;
      for (let y = SEA + 1; y < SEA + 22; y += 2) {
        const w = 26 - (y - SEA) * .8;
        box(236 - w / 2 + ((y + s) % 3) * 2, y, Math.round(w - ((y * 3 + s) % 5) * 2), 1, c.sun);
      }
      for (let i = 0; i < 5; i++) {
        const r = ((t / 160 + i * 7) % 35);
        box(172 + Math.sin(r / 5 + i) * 2 + r / 6, SEA - 19 - r * .8, 2, 1, r < 24 ? c.sun : c.smoke);
      }
      // Bangka: hull, outriggers, sail
      const bx = 130 + (still.matches ? 40 : (t / 260) % 130), by = 73 + ((t / 600) | 0) % 2;
      box(bx - 11, by, 23, 1, c.night); box(bx - 9, by + 1, 19, 1, c.night); box(bx - 13, by - 1, 3, 1, c.night); box(bx + 11, by - 1, 3, 1, c.night);
      box(bx - 9, by + 3, 19, 1, c.night); box(bx - 5, by + 2, 1, 1, c.night); box(bx + 6, by + 2, 1, 1, c.night);
      box(bx, by - 14, 1, 14, c.night);
      for (let i = 0; i < 11; i++) box(bx + 1, by - 13 + i, 1 + Math.round(i * .8), 1, i % 4 === 3 ? '#C9543C' : '#F5F6F1');
    });
  })();
})();
