/* Three small playable scenes, one for each game. They run on plain canvas with art from the games. */
(() => {
  'use strict';
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);

  const load = src => new Promise((done, fail) => {
    const im = new Image();
    im.onload = () => done(im);
    im.onerror = fail;
    im.src = `img/games/${src}.webp`;
  });
  const pixels = im => {
    const c = document.createElement('canvas');
    c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0);
    return g.getImageData(0, 0, c.width, c.height);
  };

  /* ---------- The cabinet: one button, one line of text, one canvas ---------- */

  function cabinet(id, files, words, make) {
    const box = document.getElementById(id);
    const cv = box.querySelector('canvas'), btn = box.querySelector('.play-btn'), label = btn.querySelector('span'), line = box.querySelector('.play-say');
    const g = cv.getContext('2d'), intro = line.textContent;
    let game = null, playing = false, held = false, visible = false, raf = 0, last = 0, locked = 0;

    const say = text => { if (line.textContent !== text) line.textContent = text; };
    const finish = (won, text) => {
      playing = false; held = false;
      locked = performance.now() + 700;
      box.classList.remove('is-playing');
      box.classList.add('is-over');
      label.textContent = 'Play again';
      say(text);
    };
    const start = () => {
      if (!game || playing || performance.now() < locked) return;
      playing = true; held = false;
      box.classList.add('is-playing');
      box.classList.remove('is-over');
      label.textContent = words.act;
      say(words.how);
      game.start();
      btn.focus({ preventScroll: true });
      run();
    };
    const press = () => { if (!playing) start(); else if (!held) { held = true; game.press?.(); } };
    const release = () => { held = false; };

    const frame = now => {
      const dt = Math.min((now - last) / 1000, .05);
      last = now;
      game.step(dt, now / 1000, playing, held);
      game.draw(now / 1000, playing);
      raf = visible && (playing || !still.matches) ? requestAnimationFrame(frame) : 0;
    };
    const run = () => { if (game && visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };

    btn.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); btn.focus({ preventScroll: true }); press(); });
    cv.addEventListener('pointerdown', e => {
      if (e.button) return;
      e.preventDefault();
      if (playing) cv.setPointerCapture(e.pointerId);
      game?.point?.(spot(e), 'down', e.pointerType);
      press();
    });
    const spot = e => {
      // The canvas is cropped on phones (object-fit: cover), so work back to its own size.
      const r = cv.getBoundingClientRect(), k = Math.max(r.width / cv.width, r.height / cv.height);
      return { x: (e.clientX - r.left - r.width / 2) / k + cv.width / 2, y: (e.clientY - r.top - r.height / 2) / k + cv.height / 2 };
    };
    cv.addEventListener('pointermove', e => { if (playing) game.point?.(spot(e), 'move', e.pointerType); });
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);
    addEventListener('blur', release);
    box.addEventListener('contextmenu', e => { if (playing) e.preventDefault(); });
    box.addEventListener('keydown', e => {
      if (e.target.closest('a')) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) press(); }
      else if (playing && game.key?.(e.key, true)) e.preventDefault();
    });
    box.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') release(); else game?.key?.(e.key, false); });
    // Screen readers send a click without a pointer or key event.
    btn.addEventListener('click', e => { if (e.detail === 0 && !playing) start(); });

    new IntersectionObserver(async (seen, watch) => {
      if (!seen.some(e => e.isIntersecting)) return;
      watch.disconnect();
      try {
        const art = await Promise.all(files.map(load));
        game = make({ cv, g, art, say, finish });
        game.step(0, 0, false, false);
        game.draw(0, false);
        box.classList.add('is-ready');
        run();
      } catch (e) { box.classList.add('is-broken'); }
    }, { rootMargin: '700px' }).observe(box);
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) return run();
      // Scrolled away in the middle of a round: put the game back to its start.
      if (playing) { finish(false, intro); label.textContent = 'Play'; box.classList.remove('is-over'); game.start(); }
    }).observe(cv);
  }

  /* ---------- Look Both Ways: woof the ducklings over the road ---------- */

  cabinet('g-lbw', ['lbw-road', 'lbw-dog', 'lbw-goose', 'lbw-duck', 'lbw-cheese', 'lbw-bone'], {
    act: 'Woof!',
    how: 'Press Woof, tap the picture or hit Space when the road is clear.'
  }, ({ g, art: [road, dog, goose, duckArt, cheeseArt, bone], say, finish }) => {
    const LANES = [{ y: 262, r: 50, dir: -1 }, { y: 374, r: 62, dir: 1 }];
    const FROM = 470, TO = 160, PACE = 205, TOTAL = 6;
    let ducks, cheese, bones, woof, cool, bits, wait, over;

    const reset = () => {
      ducks = Array.from({ length: TOTAL }, (_, i) => ({ x: 560 + i * 40, y: FROM, at: 'wait', t: 0, spin: 0, k: i }));
      cheese = []; bits = []; bones = 3; woof = 0; cool = 0; over = 0;
      wait = [.3, 1.1];
    };
    reset();
    document.fonts.load('80px "Gochi Hand"', 'WOF!');

    const home = () => ducks.filter(d => d.at === 'home').length;
    const send = () => {
      const d = ducks.find(o => o.at === 'wait');
      if (!d || cool > 0) return;
      d.at = 'go'; cool = .28; woof = .4;
    };
    const clear = () => LANES.every((l, i) => {
      const a = (FROM - l.y - l.r - 34) / PACE, b = (FROM - l.y + l.r + 34) / PACE;
      return cheese.every(c => {
        if (c.lane !== i) return true;
        const x0 = c.x + c.v * Math.max(a, 0), x1 = c.x + c.v * b, reach = l.r + 44;
        return Math.max(x0, x1) < 560 - reach || Math.min(x0, x1) > 560 + reach;
      });
    });

    const step = (dt, t, playing) => {
      cool -= dt; woof -= dt;
      LANES.forEach((l, i) => {
        wait[i] -= dt;
        if (wait[i] <= 0) {
          const fast = 1 + (playing ? home() * .05 : 0);
          cheese.push({ lane: i, x: l.dir > 0 ? -90 : 1210, v: l.dir * rand(300, 400) * fast, a: rand(0, 6) });
          wait[i] = rand(1.25, 2.5);
        }
      });
      cheese.forEach(c => { c.x += c.v * dt; c.a += c.v * dt / LANES[c.lane].r; });
      cheese = cheese.filter(c => c.x > -120 && c.x < 1240);

      let queue = 0;
      ducks.forEach(d => {
        d.t += dt;
        if (d.at === 'wait') {
          const to = 560 + queue++ * 40;
          d.x += clamp(to - d.x, -150 * dt, 150 * dt);
          d.y = FROM;
        } else if (d.at === 'go') {
          d.y -= PACE * dt;
          d.x += clamp(560 - d.x, -120 * dt, 120 * dt);
          const hit = cheese.find(c => Math.hypot(c.x - d.x, LANES[c.lane].y - d.y) < LANES[c.lane].r * .84 + 20);
          if (hit) {
            d.at = 'back'; d.t = 0; d.fx = d.x; d.fy = d.y;
            bits.push({ x: d.x, y: d.y - 40, t: 0, text: 'BONK!' });
            if (playing) {
              bones--;
              if (bones > 0) say(bones === 1 ? 'One bone left. Look both ways first.' : 'Bonk! That one goes back in line.');
            }
          } else if (d.y <= TO) {
            d.at = 'home'; d.y = TO; d.k = home() - 1; d.t = 0;
            if (playing && home() < TOTAL) say(`${home()} of ${TOTAL} ducklings are over.`);
          }
        } else if (d.at === 'back') {
          const f = Math.min(d.t / .9, 1);
          d.x = d.fx + (640 - d.fx) * f;
          d.y = d.fy + (FROM - d.fy) * f - Math.sin(f * Math.PI) * 130;
          d.spin = f * Math.PI * 4;
          if (f === 1) { d.at = 'wait'; d.spin = 0; }
        } else {
          const to = 660 - d.k * 48;
          d.x += clamp(to - d.x, -90 * dt, 90 * dt);
        }
      });
      bits.forEach(b => { b.t += dt; });
      bits = bits.filter(b => b.t < .9);

      if (playing) {
        if (bones <= 0) { over = 0; finish(false, 'Out of bones. Soup needs a nap, then another try.'); }
        else if (home() === TOTAL) { over = 0; finish(true, 'All six ducklings made it over. Good dog!'); }
      } else {
        // Between rounds the dog plays by itself.
        if (home() === TOTAL || bones <= 0) { over += dt; if (over > 4.5) reset(); }
        else if (dt && clear() && Math.random() < dt * 2.2) send();
      }
    };

    const wobble = (t, n) => still.matches ? 0 : Math.sin(((t * 7 | 0) + n) * 12.9898) * 1.1;
    const word = (text, x, y, size, turn) => {
      g.save();
      g.translate(x, y); g.rotate(turn);
      g.font = `${size}px "Gochi Hand", cursive`;
      g.textAlign = 'center'; g.lineJoin = 'round';
      g.lineWidth = 14; g.strokeStyle = '#F6F1E3'; g.strokeText(text, 0, 0);
      g.fillStyle = '#D62F2C'; g.fillText(text, 0, 0);
      g.restore();
    };
    const drawDuck = (d, t) => {
      const moving = d.at === 'go', glad = d.at === 'home' && home() === TOTAL;
      const hop = moving ? Math.abs(Math.sin(d.t * 15)) * 9 : glad ? Math.abs(Math.sin(t * 7 + d.k)) * 24 : Math.abs(Math.sin(t * 2.4 + d.k * 1.3)) * 3;
      g.save();
      g.translate(d.x + wobble(t, d.k), d.y - (still.matches ? 0 : hop));
      g.rotate(d.spin + (moving ? Math.sin(d.t * 15) * .1 : 0));
      g.drawImage(duckArt, -duckArt.width / 2, -duckArt.height / 2);
      g.restore();
    };

    const draw = (t, playing) => {
      g.drawImage(road, 0, 0);
      ducks.filter(d => d.at === 'home').forEach(d => drawDuck(d, t));
      const mid = [...cheese.map(c => ({ y: LANES[c.lane].y + 20, c })), ...ducks.filter(d => d.at === 'go' || d.at === 'back').map(d => ({ y: d.y, d }))].sort((a, b) => a.y - b.y);
      mid.forEach(({ c, d }) => {
        if (d) return drawDuck(d, t);
        const l = LANES[c.lane];
        g.save();
        g.translate(c.x, l.y + wobble(t, c.lane) * 1.6);
        g.rotate(c.a);
        g.drawImage(cheeseArt, -l.r, -l.r, l.r * 2, l.r * 2);
        g.restore();
      });
      ducks.filter(d => d.at === 'wait').reverse().forEach(d => drawDuck(d, t));
      g.drawImage(goose, 708, 249 + wobble(t, 5));

      const bark = clamp(woof / .4, 0, 1);
      g.save();
      g.translate(225, 584); g.rotate(-bark * .09); g.scale(1 + bark * .03, 1 + bark * .05 + (still.matches ? 0 : Math.sin(t * 3) * .006));
      g.drawImage(dog, -125, -222);
      g.restore();
      if (bark) word('WOOF!', 395, 350 - (1 - bark) * 26, 78, -.12);
      bits.forEach(b => word(b.text, b.x, b.y - b.t * 50, 62, .1));
      if (playing) for (let i = 0; i < 3; i++) {
        g.globalAlpha = i < bones ? 1 : .22;
        g.drawImage(bone, 170 + i * 78, 24, 68, 29);
      }
      g.globalAlpha = 1;
    };
    return { start: reset, press: send, step, draw };
  });

  /* ---------- Goodnight, Hob: dodge the singing candles ---------- */

  cabinet('g-hob', ['hob-candles'], {
    act: 'Flare',
    how: 'Move with your mouse, finger or arrow keys. Click, tap or hit Space to flare and burn the notes near you.'
  }, ({ g, art: [candles], say, finish }) => {
    const W = 960, H = 540, B = { x: 270, y: 286, w: 420, h: 226 }, K = .62, OX = 304, OY = 26, SONG = 22;
    // Each singer: where its slice of the picture is, where its flame ends, and its mouth.
    const SINGERS = [
      { x0: 0, x1: 178, cut: 112, mouth: [95, 258], wick: 97 },
      { x0: 178, x1: 352, cut: 208, mouth: [265, 313], wick: 266 },
      { x0: 352, x1: 567, cut: 272, mouth: [442, 350], wick: 443 }
    ];
    const GOLD = '#FFC65C', PALE = '#8E8778';
    let me, notes, wax, clock, beat, hurt, flare, ready, sing, sparks, over;
    const keys = {};
    const reset = () => {
      me = { x: 480, y: 420, tx: 480, ty: 420 };
      notes = []; sparks = []; wax = 4; clock = 0; beat = .8; hurt = 0; flare = 0; ready = 1; sing = [0, 0, 0]; over = 0;
    };
    reset();

    const mouth = i => [OX + SINGERS[i].mouth[0] * K, OY + SINGERS[i].mouth[1] * K];
    const note = (x, y, vx, vy, sway = 0) => notes.push({ x, y, vx, vy, sway, t: rand(0, 6), lit: 0 });
    const sings = n => {
      const i = n % 3, [mx, my] = mouth(i), hard = 1 + clock / SONG * .35;
      sing[i] = 1;
      if (i === 0) {
        // The tall one aims at you
        const a = Math.atan2(me.y - my, me.x - mx);
        [-.34, 0, .34].forEach(d => note(mx, my, Math.cos(a + d) * 165 * hard, Math.sin(a + d) * 165 * hard));
      } else if (i === 1) {
        // The middle one lets notes fall in a row with one gap
        const gap = Math.random() * 6 | 0;
        for (let k = 0; k < 6; k++) if (k !== gap && k !== gap + 1) note(B.x + 35 + k * 70, B.y - 46, 0, 118 * hard, 14);
      } else {
        // The short one sends them in from the sides
        const left = Math.random() < .5;
        [.2, .55, .9].forEach(f => note(left ? B.x - 46 : B.x + B.w + 46, B.y + B.h * f, (left ? 1 : -1) * 138 * hard, 0, 10));
      }
    };
    const burn = () => {
      if (ready < 1) return;
      flare = .4; ready = 0;
    };
    const inside = (n, m = 0) => n.x > B.x - m && n.x < B.x + B.w + m && n.y > B.y - m && n.y < B.y + B.h + m;

    const step = (dt, t, playing) => {
      clock += dt; beat -= dt; hurt -= dt; flare -= dt;
      ready = Math.min(1, ready + dt / 2.6);
      sing = sing.map(s => Math.max(0, s - dt * 1.7));
      if (beat <= 0) { sings(Math.round(clock / .95)); beat = playing ? .95 : 1.5; }

      if (playing) {
        const kx = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), ky = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
        if (kx || ky) { me.tx = me.x + kx * 40; me.ty = me.y + ky * 40; }
        me.tx = clamp(me.tx, B.x + 16, B.x + B.w - 16);
        me.ty = clamp(me.ty, B.y + 18, B.y + B.h - 14);
        const d = Math.hypot(me.tx - me.x, me.ty - me.y), go = Math.min(d, 380 * dt);
        if (d > .5) { me.x += (me.tx - me.x) / d * go; me.y += (me.ty - me.y) / d * go; }
      } else if (!over) {
        me.x = 480 + Math.sin(t * .9) * 130; me.y = 405 + Math.sin(t * 1.7) * 55;
        if (dt && ready === 1 && notes.some(n => Math.hypot(n.x - me.x, n.y - me.y) < 60)) burn();
      }

      const reach = flare > 0 ? 30 + (1 - flare / .4) * 78 : 0;
      notes = notes.filter(n => {
        n.t += dt;
        n.x += n.vx * dt + (n.sway && n.vy ? Math.sin(n.t * 4) * n.sway * dt * 4 : 0);
        n.y += n.vy * dt + (n.sway && n.vx ? Math.sin(n.t * 4) * n.sway * dt * 4 : 0);
        const d = Math.hypot(n.x - me.x, n.y - me.y);
        n.lit = inside(n) ? 1 : 0;
        if (reach && d < reach) {
          for (let i = 0; i < 4; i++) sparks.push({ x: n.x, y: n.y, vx: rand(-90, 90), vy: rand(-140, 10), t: 0 });
          return false;
        }
        if (playing && n.lit && d < 17 && hurt <= 0) {
          wax--; hurt = 1.1;
          if (wax > 0) say(wax === 1 ? 'Almost burnt out. Flare when they get close.' : 'Ouch. That one cost you some wax.');
          return false;
        }
        return n.x > B.x - 110 && n.x < B.x + B.w + 110 && n.y < B.y + B.h + 34;
      });
      sparks = sparks.filter(s => { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 260 * dt; return s.t < .5; });

      if (playing) {
        if (wax <= 0) { over = 1; finish(false, 'Your flame went out. The candles would like to go again.'); }
        else if (clock > SONG) { over = 1; notes = []; finish(true, 'You stood through the whole song. The candles are very pleased.'); }
      } else if (over) { over += dt; if (over > 5) reset(); }
    };

    let shake = 0;
    const j = () => (Math.sin(shake++ * 78.233) * 43758.5453 % 1) * 1.5;
    const scratch = (points, w, c) => {
      g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      points.forEach(([x, y], i) => i ? g.lineTo(x + j(), y + j()) : g.moveTo(x + j(), y + j()));
      g.stroke();
    };
    const run = (x0, y0, x1, y1, n = 9) => Array.from({ length: n + 1 }, (_, i) => [x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]);

    const drawNote = n => {
      const c = n.lit ? GOLD : PALE, tilt = Math.sin(n.t * 5) * .16;
      g.save();
      g.translate(n.x, n.y); g.rotate(tilt);
      g.fillStyle = '#0B0A10'; g.strokeStyle = c; g.lineWidth = 2.6; g.lineCap = 'round';
      g.beginPath(); g.ellipse(-3, 7, 6.5, 5, -.4, 0, 7); if (n.lit) { g.fillStyle = c; } g.fill(); g.stroke();
      g.beginPath(); g.moveTo(3, 5); g.lineTo(4, -14); g.quadraticCurveTo(8, -7, 13, -5); g.stroke();
      g.restore();
    };
    const drawMe = t => {
      if (hurt > 0 && (t * 14 | 0) % 2) return;
      const f = still.matches ? 0 : Math.sin(t * 11) * 1.4;
      const glow = g.createRadialGradient(me.x, me.y, 4, me.x, me.y, 92);
      glow.addColorStop(0, 'rgba(255,198,92,.34)'); glow.addColorStop(1, 'rgba(255,198,92,0)');
      g.save();
      g.beginPath(); g.rect(B.x, B.y, B.w, B.h); g.clip();
      g.fillStyle = glow; g.fillRect(me.x - 92, me.y - 92, 184, 184);
      g.restore();
      // The ring of dashes fills up again after a flare
      g.strokeStyle = GOLD; g.lineWidth = 2.4;
      for (let i = 0; i < 18 * ready; i++) {
        const a = i / 18 * Math.PI * 2 - Math.PI / 2, r = 25 + (i % 2) * 1.6;
        g.beginPath(); g.moveTo(me.x + Math.cos(a) * r, me.y + Math.sin(a) * r); g.lineTo(me.x + Math.cos(a) * (r + 6), me.y + Math.sin(a) * (r + 6)); g.stroke();
      }
      g.fillStyle = '#FFE9B0'; g.strokeStyle = GOLD; g.lineWidth = 3;
      g.beginPath(); g.moveTo(me.x + f, me.y - 18); g.quadraticCurveTo(me.x + 12, me.y - 1, me.x + 7, me.y + 8); g.quadraticCurveTo(me.x, me.y + 15, me.x - 7, me.y + 8); g.quadraticCurveTo(me.x - 12, me.y - 1, me.x + f, me.y - 18); g.fill(); g.stroke();
      g.fillStyle = '#0B0A10'; g.beginPath(); g.ellipse(me.x, me.y + 5, 2.6, 5, 0, 0, 7); g.fill();
      if (flare > 0) {
        const p = 1 - flare / .4;
        g.globalAlpha = 1 - p; g.strokeStyle = '#FFE9B0'; g.lineWidth = 7 - p * 5;
        g.beginPath(); g.arc(me.x, me.y, 30 + p * 78, 0, 7); g.stroke();
        g.globalAlpha = 1;
      }
    };

    const draw = (t, playing) => {
      shake = still.matches ? 0 : (t * 7 | 0) * 97;
      g.fillStyle = '#0B0A10'; g.fillRect(0, 0, W, H);
      SINGERS.forEach((s, i) => {
        const w = s.x1 - s.x0, open = sing[i], base = OY + 406 * K;
        const calm = still.matches ? 0 : 1;
        g.save();
        g.translate(OX + s.wick * K, base);
        g.scale(1 - open * .02, 1 + open * .05 + calm * Math.sin(t * 2 + i) * .008);
        g.drawImage(candles, s.x0, s.cut, w, 406 - s.cut, (s.x0 - s.wick) * K, -(406 - s.cut) * K, w * K, (406 - s.cut) * K);
        g.translate(0, -(406 - s.cut) * K);
        g.transform(1, 0, calm * Math.sin(t * 5 + i * 2) * .09, 1 + open * .16 + calm * Math.sin(t * 9 + i) * .03, 0, 0);
        g.drawImage(candles, s.x0, 0, w, s.cut, (s.x0 - s.wick) * K, -s.cut * K, w * K, s.cut * K);
        g.restore();
      });
      const c = flare > .25 ? '#FFE9B0' : GOLD;
      scratch(run(B.x, B.y, B.x + B.w, B.y, 14), 3, c); scratch(run(B.x + B.w, B.y, B.x + B.w, B.y + B.h), 3, c);
      scratch(run(B.x + B.w, B.y + B.h, B.x, B.y + B.h, 14), 3, c); scratch(run(B.x, B.y + B.h, B.x, B.y), 3, c);
      notes.forEach(drawNote);
      drawMe(t);
      g.fillStyle = '#FFE9B0';
      sparks.forEach(s => g.fillRect(s.x, s.y, 3, 3));

      if (playing) {
        // Left: how much wax is left. Right: how much of the song is done.
        const h = 170 * Math.max(wax, 0) / 4, x = 222, y = B.y + B.h;
        for (let k = 0; k < h; k += 7) scratch([[x - 7, y - k - 4], [x + 7, y - k - 2]], 3, '#E9DDBE');
        scratch([[x - 14, y], [x + 14, y]], 3, GOLD);
        g.fillStyle = GOLD; g.beginPath(); g.ellipse(x, y - h - 13, 4, 8, 0, 0, 7); g.fill();
        const px = 738;
        scratch(run(px, B.y + 6, px, y, 7), 2, '#4A4434');
        scratch(run(px, y - (B.h - 6) * Math.min(clock / SONG, 1), px, y, 7), 4, GOLD);
      }
    };
    return {
      start: reset, press: burn, step, draw,
      point: (p, kind, type) => {
        if (type !== 'mouse') {
          // A finger would cover the flame, so it moves by as much as the finger does.
          if (kind === 'down') { me.grab = { x: p.x - me.x, y: p.y - me.y }; return; }
          if (me.grab) { me.tx = p.x - me.grab.x; me.ty = p.y - me.grab.y; }
        } else { me.tx = p.x; me.ty = p.y; }
      },
      key: (k, down) => { if (!k.startsWith('Arrow')) return false; keys[k] = down; return true; }
    };
  });

  /* ---------- Leave the Light On: one picture, two worlds ---------- */

  // The game stores two drawings in one image. Each pixel says how much light it needs:
  // the red channel for the street under the lamp, the green channel for the street in the dark.
  cabinet('g-llo', ['llo-street', 'llo-ivo', 'llo-hand'], {
    act: 'Hold for light',
    how: 'Walk home to number 12. Hold the button, the picture or Space for light, and let the lamp cool in between.'
  }, ({ g, art, finish, say }) => {
    const [street, ivo, hand] = art.map(pixels);
    const W = 384, H = 216, SW = street.width, START = 1090, DOOR = 188, FEET = 193;
    const CREAM = 0xFFCAE6F3, RED = 0xFF2235E0, BLACK = 0xFF121317;
    const out = g.createImageData(W, H), px = new Uint32Array(out.data.buffer), light = new Float32Array(W * H);
    const fall = Float32Array.from({ length: 12000 }, (_, i) => Math.exp(-Math.pow(Math.sqrt(i * 16) / 74, 1.35)));
    let x, heat, gap, lit, dark, glow, cam, walked, home, caught, burnt, auto, told, used;
    const reset = () => { x = START; heat = 0; gap = 185; lit = true; dark = 0; glow = 1; cam = START - 170; walked = 0; home = 0; caught = 0; burnt = false; auto = 0; told = 0; used = false; };
    reset();

    const step = (dt, t, playing, held) => {
      auto += dt;
      if (home || caught) {
        if (home) home += dt; else caught += dt;
        if (!playing && Math.max(home, caught) > 6) reset();
        dark = home ? 0 : Math.min(1, dark + dt * 3);
        glow = home ? 1 : 0;
        return;
      }
      const want = playing ? held : auto % 5.2 < 2.9;
      if (burnt && heat < .35) burnt = false;
      lit = want && !burnt;
      heat = clamp(heat + (lit ? .42 : -.55) * dt, 0, 1);
      if (heat === 1 && playing) { burnt = true; if (!told) { told = 1; say('The lamp got too hot. Give it a second.'); } }
      dark = lit ? 0 : Math.min(1, dark + dt * 2.6);
      glow = lit ? Math.min(1, glow + dt * 9) : 0;
      // The hand is slow until the lamp has been used once, so there is time to read.
      if (playing && lit) used = true;
      gap = clamp(gap + (lit ? 72 : playing && !used ? -16 : -50) * dt, playing ? 0 : 74, 185);
      const pace = 47 * dt;
      x -= pace; walked += pace;
      cam += clamp(x - 170 - cam, -80 * dt, 80 * dt);
      cam = clamp(cam, 0, SW - W);
      if (playing && gap < 16) { caught = .01; finish(false, 'The hand got you. A little more light next time.'); }
      if (x <= DOOR) {
        home = .01;
        if (playing) finish(true, 'Home, and the light is on. Good night.');
      }
    };

    const stamp = (im, w, sx, dx, dy, flip, chan, colour) => {
      const d = im.data, iw = im.width;
      for (let r = 0; r < im.height; r++) {
        const yy = dy + r;
        if (yy < 0 || yy >= H) continue;
        for (let c = 0; c < w; c++) {
          const xx = dx + c;
          if (xx < 0 || xx >= W) continue;
          const i = (r * iw + sx + (flip ? w - 1 - c : c)) * 4, T = d[i + chan];
          if (d[i + 3] < 128 || T === 254) continue;
          px[yy * W + xx] = light[yy * W + xx] > T ? colour : BLACK;
        }
      }
    };
    const bar = (bx, by, w, h, c) => { for (let r = 0; r < h; r++) px.fill(c, (by + r) * W + bx, (by + r) * W + bx + w); };

    const draw = (t, playing) => {
      const red = !lit && !home, chan = red ? 1 : 0, colour = red ? RED : CREAM, d = street.data, c0 = Math.round(cam);
      const amb = home ? Math.min(.985, .1 + home * .55) : red ? .62 * dark : .1;
      const lx = x - 16 - c0, ly = FEET - 35, flick = red ? 0 : glow * (.97 + (still.matches ? 0 : Math.sin(t * 23) * .02));
      for (let y = 0, i = 0; y < H; y++) {
        // The dark street sways, as if it were under water
        const sway = red && !still.matches ? Math.round(1.2 * Math.sin(y * .085 + t * 1.6) + .8 * Math.sin(y * .21 - t * 2.3)) : 0;
        const dy = (y - ly) * .92, dy2 = dy * dy;
        for (let xx = 0; xx < W; xx++, i++) {
          const dx = xx - lx, L = 250 * Math.min(1 - (1 - amb) * (1 - flick * fall[(dx * dx + dy2) / 16 | 0]), .985);
          light[i] = L;
          const T = d[(y * SW + clamp(xx + c0 + sway, 0, SW - 1)) * 4 + chan];
          px[i] = T !== 254 && L > T ? colour : BLACK;
        }
      }
      if (red) stamp(hand, hand.width, 0, Math.round(x - c0 + gap - 30 + (still.matches ? 0 : Math.sin(t * 2) * 3)), Math.round(Math.sin(t * 1.3) * 2) - 2, false, 1, RED);
      const pose = caught ? 14 : home ? 12 : (walked / 50.4 * 12 | 0) % 12;
      for (let y = FEET - 72; y < FEET; y++) for (let xx = Math.max(0, x - c0 - 40 | 0); xx < Math.min(W, x - c0 + 40); xx++) light[y * W + xx] = 249;
      stamp(ivo, 76, pose * 76, Math.round(x - c0) - 38, FEET - 71, true, chan, colour);
      if (playing) {
        const c = burnt && (t * 6 | 0) % 2 ? BLACK : colour;
        bar(W / 2 - 41, 10, 82, 7, colour); bar(W / 2 - 40, 11, 80, 5, BLACK);
        bar(W / 2 - 39, 12, Math.max(1, Math.round(78 * (1 - heat))), 3, c);
      }
      g.putImageData(out, 0, 0);
    };
    return { start: reset, step, draw };
  });
})();
