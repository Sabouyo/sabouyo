/* =====================================================================
   ONG SABOUYO - KIT D'ANIMATIONS COMMUN (animations.js) v1
   A charger AVANT le script de la page (balise script avec src="animations.js")
   Expose : SAB.burst(x,y,n)  SAB.tilt(el,max)
   ===================================================================== */
(function () {
  'use strict';
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var SAB = window.SAB = {};

  /* ---------- Confettis ---------- */
  var cf, cx, parts = [], running = false;
  function cfSize() { cf.width = innerWidth; cf.height = innerHeight; }
  function cfInit() {
    if (cf) return;
    cf = document.createElement('canvas'); cf.id = 'sabCf'; cf.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cf); cx = cf.getContext('2d'); cfSize(); addEventListener('resize', cfSize);
  }
  function cfLoop() {
    cx.clearRect(0, 0, cf.width, cf.height);
    parts = parts.filter(function (p) { return p.l > 0; });
    parts.forEach(function (p) {
      p.x += p.vx; p.y += p.vy; p.vy += .22; p.vx *= .99; p.l -= .012; p.rot += p.vr;
      cx.save(); cx.globalAlpha = Math.max(p.l, 0); cx.translate(p.x, p.y); cx.rotate(p.rot);
      cx.fillStyle = p.c; cx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); cx.restore();
    });
    if (parts.length) requestAnimationFrame(cfLoop); else { running = false; cx.clearRect(0, 0, cf.width, cf.height); }
  }
  SAB.burst = function (x, y, n) {
    if (RM) return; cfInit();
    var col = ['#2E7D4F', '#7EC8A0', '#1B3A5C', '#E8F0E9', '#FFFFFF'];
    for (var i = 0; i < (n || 40); i++) {
      var a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 7;
      parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 4, r: 3 + Math.random() * 4, c: col[i % col.length], l: 1, rot: Math.random() * 6, vr: (Math.random() - .5) * .4 });
    }
    if (!running) { running = true; cfLoop(); }
  };

  /* ---------- Cartes 3D ---------- */
  SAB.tilt = function (el, max) {
    if (!FINE || RM || !el || el._sabT) return; el._sabT = 1; max = max || 10;
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      el.style.transform = 'perspective(900px) rotateY(' + (x * max) + 'deg) rotateX(' + (-y * max) + 'deg) translateY(-4px)';
    });
    el.addEventListener('pointerleave', function () { el.style.transform = ''; });
  };

  /* ---------- Titre du hero : mots en cascade ---------- */
  function splitNode(node, ctr) {
    Array.prototype.slice.call(node.childNodes).forEach(function (n) {
      if (n.nodeType === 3) {
        var frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(function (t) {
          if (!t) return;
          if (/^\s+$/.test(t)) { frag.appendChild(document.createTextNode(' ')); return; }
          var w = document.createElement('span'); w.className = 'sab-w'; w.setAttribute('aria-hidden', 'true');
          var i = document.createElement('span'); i.className = 'sab-i'; i.textContent = t; i.style.setProperty('--d', (120 + ctr.n++ * 75) + 'ms');
          w.appendChild(i); frag.appendChild(w);
        });
        n.parentNode.replaceChild(frag, n);
      } else if (n.nodeType === 1 && n.tagName !== 'BR') splitNode(n, ctr);
    });
  }

  /* ---------- HERO ---------- */
  var heroVisible = true;
  function hero() {
    var h = $('.page-hero'); if (!h) return;

    var title = $('h1', h);
    if (title && !RM) { title.setAttribute('aria-label', title.textContent.replace(/\s+/g, ' ').trim()); splitNode(title, { n: 0 }); title.classList.add('sab-split'); }

    var bc = $('.breadcrumb', h);
    if (bc) {
      bc.classList.add('sab-bc');
      var a = $('a', bc);
      if (a && !$('svg', a)) a.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg>');
    }
    if (RM) return;

    var ov = $('.page-hero-overlay', h);
    var cv = document.createElement('canvas'); cv.className = 'sab-parts'; cv.setAttribute('aria-hidden', 'true');
    var sp = document.createElement('div'); sp.className = 'sab-spot';
    var o1 = document.createElement('div'); o1.className = 'sab-orb o1';
    var o2 = document.createElement('div'); o2.className = 'sab-orb o2';
    if (ov) { ov.after(o1); o1.after(o2); o2.after(cv); cv.after(sp); } else { h.prepend(sp); h.prepend(cv); h.prepend(o2); h.prepend(o1); }

    var ctx = cv.getContext('2d'), w = 0, hh = 0, P = [], mx = -999, my = -999, raf = 0;
    function resize() {
      w = cv.width = h.offsetWidth; hh = cv.height = h.offsetHeight;
      var n = w < 640 ? 22 : Math.min(70, Math.floor(w / 20));
      P = []; for (var i = 0; i < n; i++) P.push({ x: Math.random() * w, y: Math.random() * hh, r: 1 + Math.random() * 2.4, vx: (Math.random() - .5) * .38, vy: -.15 - Math.random() * .45, a: .18 + Math.random() * .45 });
    }
    resize(); addEventListener('resize', resize);
    h.addEventListener('pointermove', function (e) {
      var r = h.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top;
      h.style.setProperty('--mx', mx + 'px'); h.style.setProperty('--my', my + 'px');
    });
    h.addEventListener('pointerleave', function () { mx = my = -999; });
    function draw() {
      ctx.clearRect(0, 0, w, hh);
      var link = w < 640 ? 70 : 95;
      for (var i = 0; i < P.length; i++) {
        var p = P[i], dx = p.x - mx, dy = p.y - my, d = Math.sqrt(dx * dx + dy * dy);
        if (d < 120) { p.x += dx / d * 2.2; p.y += dy / d * 2.2; }
        p.x += p.vx; p.y += p.vy;
        if (p.y < -10) { p.y = hh + 10; p.x = Math.random() * w; }
        if (p.x < -10) p.x = w + 10; if (p.x > w + 10) p.x = -10;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,' + p.a + ')'; ctx.fill();
        for (var j = i + 1; j < P.length; j++) {
          var q = P[j], l = Math.sqrt((p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y));
          if (l < link) { ctx.strokeStyle = 'rgba(255,255,255,' + (.14 * (1 - l / link)) + ')'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
        }
      }
      raf = requestAnimationFrame(draw);
    }
    function play() { if (!raf && heroVisible && !document.hidden) raf = requestAnimationFrame(draw); }
    function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
    new IntersectionObserver(function (en) { heroVisible = en[0].isIntersecting; heroVisible ? play() : stop(); }).observe(h);
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : play(); });
    play();
  }

  /* ---------- Compteurs [data-count] ---------- */
  function counters() {
    var els = $$('[data-count]'); if (!els.length) return;
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (e) {
        if (!e.isIntersecting) return; io.unobserve(e.target);
        var el = e.target, to = parseFloat(el.getAttribute('data-count')) || 0, sfx = el.getAttribute('data-suffix') || '', t0 = performance.now();
        (function s(t) { var p = Math.min(1, (t - t0) / 1600), v = to * (1 - Math.pow(1 - p, 3)); el.textContent = Math.round(v) + sfx; if (p < 1) requestAnimationFrame(s); })(t0);
      });
    }, { threshold: .4 });
    els.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Boutons : ripple + aimant ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.btn') : null; if (!b || RM) return;
    var r = b.getBoundingClientRect(), s = Math.max(r.width, r.height), d = document.createElement('span');
    d.className = 'sab-rp'; d.style.cssText = 'width:' + s + 'px;height:' + s + 'px;left:' + (e.clientX - r.left - s / 2) + 'px;top:' + (e.clientY - r.top - s / 2) + 'px';
    b.appendChild(d); setTimeout(function () { d.remove(); }, 700);
  });
  if (FINE && !RM) {
    document.addEventListener('pointermove', function (e) {
      var b = e.target.closest ? e.target.closest('.btn') : null;
      if (b) { var r = b.getBoundingClientRect(); b.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * .14) + 'px,' + ((e.clientY - r.top - r.height / 2) * .22 - 2) + 'px)'; }
    });
    document.addEventListener('pointerout', function (e) { var b = e.target.closest ? e.target.closest('.btn') : null; if (b && !b.contains(e.relatedTarget)) b.style.transform = ''; });
  }

  /* ---------- Barre de progression + retour en haut ---------- */
  function scrollUI() {
    var bar = document.createElement('div'); bar.id = 'sabProg'; document.body.appendChild(bar);
    var top = document.createElement('button'); top.className = 'sab-top'; top.type = 'button'; top.setAttribute('aria-label', 'Retour en haut');
    top.innerHTML = '<svg class="ring" viewBox="0 0 52 52"><circle class="bg" cx="26" cy="26" r="24"/><circle class="fg" cx="26" cy="26" r="24"/></svg><svg class="ar" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
    document.body.appendChild(top);
    var fg = $('.fg', top), hero = $('.page-hero'), bgEl = hero ? $('.page-hero-bg', hero) : null, tick = false;
    top.addEventListener('click', function () { scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }); });
    function upd() {
      tick = false;
      var d = document.documentElement, y = window.pageYOffset || d.scrollTop, max = (d.scrollHeight - d.clientHeight) || 1, p = Math.min(1, y / max);
      bar.style.width = (p * 100) + '%'; fg.style.strokeDashoffset = 151 - 151 * p; top.classList.toggle('show', y > 420);
      if (hero && bgEl && !RM && heroVisible) hero.style.setProperty('--py', Math.min(40, y * .16) + 'px');
    }
    addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
    upd();
  }

  function init() {
    hero(); counters(); scrollUI();
    $$('[data-tilt]').forEach(function (el) { SAB.tilt(el); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
