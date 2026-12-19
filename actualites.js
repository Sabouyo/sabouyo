/* AL-HASHIM - actualites.js : textes FR / EN / AR et lecture des actualités depuis un Google Sheet

   GOOGLE SHEET (compte du centre) - 1re ligne = en-têtes EXACTS, dans cet ordre :
     id | date | categorie | titre | resume | contenu | image | une | publie
   - date      : AAAA-MM-JJ (ex. 2026-12-20)
   - categorie : annonces, evenements ou vie
   - contenu   : texte complet (un retour à la ligne = un nouveau paragraphe)
   - image     : lien https d'une photo (lien de partage Google Drive accepté), facultatif
   - une       : oui pour mettre l'actu à la une (sinon vide)
   - publie    : mettre non pour masquer une ligne (vide ou oui = visible)
   MODE RECOMMANDE : coller l'URL de l'application Web du script (finit par /exec)
   dans ALH_NEWS_URL. Les actualités s'ajoutent alors depuis la page admin.html.
   MODE ALTERNATIF : Fichier > Partager > Publier sur le web > feuille "Actualites" > CSV,
   puis coller le lien dans ALH_NEWS_CSV.
   Tant que les deux sont vides, la page affiche 3 actualités d'EXEMPLE. */
var ALH_NEWS_URL = "";
var ALH_NEWS_CSV = "";

ALH.i18n.extend({
  "fr": {
    "nw_meta_title": "Actualités - AL HASHIM, les nouvelles du centre à Djougou",
    "nw_hero_t": "Les nouvelles du centre",
    "nw_hero_p": "Annonces, événements et moments de vie à AL HASHIM.",
    "nw_all": "Toutes",
    "nw_c_annonces": "Annonces",
    "nw_c_evenements": "Événements",
    "nw_c_vie": "Vie du centre",
    "nw_feat": "À la une",
    "nw_read": "Lire la suite",
    "nw_close": "Fermer",
    "nw_loading": "Chargement des actualités...",
    "nw_empty": "Aucune actualité pour le moment. Revenez bientôt.",
    "nw_error": "Impossible de charger les actualités. Réessayez plus tard."
  },
  "en": {
    "nw_meta_title": "News - AL HASHIM, the latest from the center in Djougou",
    "nw_hero_t": "News from the center",
    "nw_hero_p": "Announcements, events and everyday moments at AL HASHIM.",
    "nw_all": "All",
    "nw_c_annonces": "Announcements",
    "nw_c_evenements": "Events",
    "nw_c_vie": "Life at the center",
    "nw_feat": "Featured",
    "nw_read": "Read more",
    "nw_close": "Close",
    "nw_loading": "Loading news...",
    "nw_empty": "No news for now. Please come back soon.",
    "nw_error": "Unable to load the news. Please try again later."
  },
  "ar": {
    "nw_meta_title": "الأخبار - AL HASHIM، آخر أخبار المركز في جوغو",
    "nw_hero_t": "أخبار المركز",
    "nw_hero_p": "إعلانات وفعاليات ولحظات من الحياة في AL HASHIM.",
    "nw_all": "الكل",
    "nw_c_annonces": "إعلانات",
    "nw_c_evenements": "فعاليات",
    "nw_c_vie": "الحياة في المركز",
    "nw_feat": "في الواجهة",
    "nw_read": "اقرأ المزيد",
    "nw_close": "إغلاق",
    "nw_loading": "جارٍ تحميل الأخبار...",
    "nw_empty": "لا توجد أخبار حاليًا. عد قريبًا.",
    "nw_error": "تعذّر تحميل الأخبار. حاول لاحقًا."
  }
});

(function () {
  'use strict';
  var feat = document.getElementById('newsFeat');
  var grid = document.getElementById('newsGrid');
  var bar = document.getElementById('newsFilters');
  var state = document.getElementById('newsState');
  var modal = document.getElementById('newsModal');
  if (!grid || !modal) return;

  var CATS = ['annonces', 'evenements', 'vie'];
  var ICONS = { annonces: '📢', evenements: '🎉', vie: '🏫' };
  var LOCALES = { fr: 'fr-FR', en: 'en-GB', ar: 'ar-u-nu-latn' };

  /* Exemples affichés tant que ALH_NEWS_CSV est vide. A supprimer en branchant le Sheet. */
  var SAMPLE = [
    { id: 'ex3', date: '2026-12-15', categorie: 'annonces', titre: '[Exemple] Titre d\'une annonce', resume: 'Ceci est un exemple d\'annonce. Les vraies actualités viendront du Google Sheet du centre.', contenu: 'Ceci est un exemple d\'annonce.\nLes vraies actualités seront ajoutées dans le Google Sheet du centre.', image: '', une: 'oui' },
    { id: 'ex2', date: '2026-12-10', categorie: 'evenements', titre: '[Exemple] Titre d\'un événement', resume: 'Exemple d\'événement du centre, avec une date et un résumé court.', contenu: 'Exemple d\'événement du centre.\nLe texte complet s\'affiche dans cette fenêtre.', image: '', une: '' },
    { id: 'ex1', date: '2026-12-05', categorie: 'vie', titre: '[Exemple] Un moment de vie au centre', resume: 'Exemple d\'actualité sur la vie des élèves au centre.', contenu: 'Exemple d\'actualité sur la vie des élèves au centre.', image: '', une: '' }
  ];

  var items = [], filter = 'all', lastFocus = null;

  function t(k) { return ALH.i18n.t(k); }

  /* ---- CSV ---- */
  function parseCSV(text) {
    var rows = [], row = [], cur = '', q = false, i, c;
    text = text.replace(/^\uFEFF/, '');
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); cur = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }
  function toItems(rows) {
    if (rows.length < 2) return [];
    var h = rows[0].map(function (x) { return x.trim().toLowerCase(); });
    return rows.slice(1).map(function (r) {
      var o = {};
      h.forEach(function (k, i) { o[k] = (r[i] || '').trim(); });
      return o;
    });
  }

  /* ---- Nettoyage ---- */
  function cleanImg(u) {
    u = (u || '').trim();
    if (!u) return '';
    var m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/) || u.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]+)/);
    if (m) return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1200';
    if (/^https:\/\//i.test(u) || /^[\w./-]+\.(jpe?g|png|webp|gif|avif)$/i.test(u)) return u;
    return '';
  }
  function norm(o) {
    var cat = (o.categorie || '').toLowerCase();
    return {
      id: o.id || '', date: o.date || '', cat: CATS.indexOf(cat) > -1 ? cat : 'annonces',
      titre: o.titre || '', resume: o.resume || '', contenu: o.contenu || o.resume || '',
      image: cleanImg(o.image), une: /^(oui|yes|1|true)$/i.test(o.une || ''),
      publie: !/^(non|no|0|false)$/i.test(o.publie || '')
    };
  }
  function fmtDate(d) {
    var dt = new Date(d + 'T12:00:00');
    if (isNaN(dt.getTime())) return d;
    try { return dt.toLocaleDateString(LOCALES[ALH.i18n.lang()] || 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); }
    catch (e) { return d; }
  }
  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function art(it) {
    var box = el('div', 'n-img');
    if (it.image) {
      var im = document.createElement('img');
      im.src = it.image; im.alt = ''; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer';
      im.onerror = function () { box.removeChild(im); box.textContent = ICONS[it.cat]; };
      box.appendChild(im);
    } else box.textContent = ICONS[it.cat];
    return box;
  }
  function meta(it) {
    var m = el('div', 'n-meta');
    var c = el('span', 'n-cat'); c.setAttribute('data-i18n', 'nw_c_' + it.cat); c.textContent = t('nw_c_' + it.cat);
    m.appendChild(c); m.appendChild(el('span', 'n-date', fmtDate(it.date)));
    return m;
  }
  function openable(node, it) {
    node.tabIndex = 0; node.setAttribute('role', 'button');
    node.addEventListener('click', function () { openModal(it); });
    node.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openModal(it); } });
  }
  function more() {
    var b = el('span', 'n-more', t('nw_read')); b.setAttribute('data-i18n', 'nw_read'); return b;
  }

  /* ---- Affichage ---- */
  function render() {
    var list = items.filter(function (i) { return filter === 'all' || i.cat === filter; });
    feat.textContent = ''; grid.textContent = '';
    state.hidden = list.length > 0;
    if (!list.length) { state.setAttribute('data-i18n', 'nw_empty'); state.textContent = t('nw_empty'); return; }

    var f = filter === 'all' ? (list.filter(function (i) { return i.une; })[0] || null) : null;
    if (f) {
      var a = el('article', 'nfeat reveal in');
      a.appendChild(art(f));
      var b = el('div', 'n-body');
      var badge = el('span', 'n-badge', t('nw_feat')); badge.setAttribute('data-i18n', 'nw_feat');
      b.appendChild(badge); b.appendChild(meta(f));
      b.appendChild(el('h2', null, f.titre)); b.appendChild(el('p', null, f.resume)); b.appendChild(more());
      a.appendChild(b); openable(a, f); feat.appendChild(a);
    }
    list.forEach(function (it, idx) {
      if (it === f) return;
      var c = el('article', 'ncard reveal in');
      c.style.setProperty('--d', ((idx % 3) * 0.08) + 's');
      c.appendChild(art(it));
      var b = el('div', 'n-body');
      b.appendChild(meta(it)); b.appendChild(el('h3', null, it.titre)); b.appendChild(el('p', null, it.resume)); b.appendChild(more());
      c.appendChild(b); openable(c, it); grid.appendChild(c);
    });
  }

  /* ---- Fenêtre de détail ---- */
  function openModal(it) {
    var box = document.getElementById('nmBody');
    box.textContent = '';
    box.appendChild(art(it));
    var w = el('div', 'nm-text');
    w.appendChild(meta(it)); w.appendChild(el('h2', null, it.titre));
    it.contenu.split(/\r?\n|\\n/).forEach(function (p) { p = p.trim(); if (p) w.appendChild(el('p', null, p)); });
    box.appendChild(w);
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('lock');
    document.getElementById('nmClose').focus();
  }
  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove('lock');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  modal.addEventListener('click', function (e) { if (e.target === modal || e.target.closest('#nmClose')) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  bar.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    filter = b.getAttribute('data-f');
    bar.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
    render();
  });
  document.addEventListener('langchange', function () { if (modal.hidden) render(); });

  /* ---- Chargement ---- */
  function finish(list) {
    items = list.map(norm).filter(function (i) { return i.publie && i.titre; })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    state.hidden = true; render();
  }
  function fail() { state.hidden = false; state.setAttribute('data-i18n', 'nw_error'); state.textContent = t('nw_error'); }
  if (/^https:\/\//i.test(ALH_NEWS_URL)) {
    fetch(ALH_NEWS_URL + (ALH_NEWS_URL.indexOf('?') > -1 ? '&' : '?') + 'action=news', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (j) { if (!j || j.ok === false) throw new Error('data'); finish(j.items || []); })
      .catch(fail);
    return;
  }
  if (!/^https:\/\//i.test(ALH_NEWS_CSV)) { finish(SAMPLE); return; }
  fetch(ALH_NEWS_CSV, { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('http'); return r.text(); })
    .then(function (txt) { finish(toItems(parseCSV(txt))); })
    .catch(fail);
})();
