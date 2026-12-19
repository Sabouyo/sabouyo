/* AL-HASHIM - admin.js : page d'administration (étape 1 : connexion + actualités)

   URL de l'application Web Google Apps Script (finit par /exec), la même que pour inscription.js et contact.js.
   Tant qu'elle n'est pas renseignée, la page tourne en MODE DEMO (données fictives, mot de passe : demo). */
var ALH_ADMIN_ENDPOINT = "COLLER_ICI_URL_APPS_SCRIPT";

(function () {
  'use strict';

  var DEMO = !/^https:\/\//i.test(ALH_ADMIN_ENDPOINT);
  var TOKEN_KEY = 'alh_admin_tok';
  var ICONS = { annonces: '📢', evenements: '🎉', vie: '🏫' };
  var CATS = { annonces: 'Annonces', evenements: 'Événements', vie: 'Vie du centre' };

  function $(id) { return document.getElementById(id); }
  var loginBox = $('adLogin'), loginForm = $('adLoginForm'), loginErr = $('adLoginErr'), loginBtn = $('adLoginBtn');
  var panel = $('adPanel'), listView = $('adListView'), editView = $('adEditView');
  var listEl = $('adList'), stateEl = $('adState'), logoutBtn = $('adLogout');
  var form = $('adForm'), formErr = $('adFormErr'), saveBtn = $('adSave'), toast = $('adToast');

  var token = '', items = [], editing = null, toastTimer = null;
  try { token = sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) {}

  /* ---------- Donnees de demonstration ---------- */
  var demoItems = [
    { id: 'd3', date: '2026-12-15', categorie: 'annonces', titre: '[Démo] Titre d\'une annonce', resume: 'Exemple d\'annonce.', contenu: 'Exemple d\'annonce.\nSecond paragraphe.', image: '', une: true, publie: true },
    { id: 'd2', date: '2026-12-10', categorie: 'evenements', titre: '[Démo] Titre d\'un événement', resume: 'Exemple d\'événement.', contenu: 'Exemple d\'événement.', image: '', une: false, publie: true },
    { id: 'd1', date: '2026-12-05', categorie: 'vie', titre: '[Démo] Actualité masquée', resume: 'Exemple masqué.', contenu: 'Exemple masqué.', image: '', une: false, publie: false }
  ];

  /* ---------- Appels au serveur ---------- */
  function api(action, data) {
    data = data || {};
    if (DEMO) return demoApi(action, data);
    data.action = action;
    if (action !== 'login') data.token = token;
    return fetch(ALH_ADMIN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(data)
    }).then(function (r) {
      if (!r.ok) throw new Error('http');
      return r.json();
    }).then(function (j) {
      if (j && j.error === 'auth') { logout('Session expirée. Reconnecte-toi.'); throw new Error('auth'); }
      return j;
    });
  }
  function demoApi(action, d) {
    return new Promise(function (resolve) {
      setTimeout(function () {
        if (action === 'login') return resolve(String(d.password) === 'demo' ? { ok: true, token: 'demo' } : { ok: false, error: 'badpass' });
        if (action === 'news_list') return resolve({ ok: true, items: JSON.parse(JSON.stringify(demoItems)) });
        if (action === 'news_save') {
          var it = d.item, i;
          if (it.id) { for (i = 0; i < demoItems.length; i++) if (demoItems[i].id === it.id) demoItems[i] = it; }
          else { it.id = 'd' + Date.now(); demoItems.push(it); }
          if (it.une) demoItems.forEach(function (x) { if (x.id !== it.id) x.une = false; });
          return resolve({ ok: true, id: it.id });
        }
        if (action === 'news_delete') { demoItems = demoItems.filter(function (x) { return x.id !== d.id; }); return resolve({ ok: true }); }
        resolve({ ok: false, error: 'unknown' });
      }, 250);
    });
  }

  /* ---------- Outils ---------- */
  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function say(msg, bad) {
    toast.textContent = msg;
    toast.className = 'ad-toast' + (bad ? ' bad' : '');
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, 3500);
  }
  function fmtDate(d) {
    var dt = new Date(d + 'T12:00:00');
    return isNaN(dt.getTime()) ? d : dt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  function cleanImg(u) {
    u = (u || '').trim();
    if (!u) return '';
    var m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/) || u.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]+)/);
    if (m) return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w200';
    return /^https:\/\//i.test(u) ? u : '';
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  /* ---------- Connexion ---------- */
  function show(view) {
    loginBox.hidden = view !== 'login';
    panel.hidden = view !== 'panel';
    logoutBtn.hidden = view !== 'panel';
  }
  function logout(msg) {
    token = '';
    try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) {}
    show('login');
    $('adPass').value = '';
    if (msg) { loginErr.textContent = msg; loginErr.classList.add('show'); }
  }
  function enter() {
    show('panel');
    backToList();
  }

  loginForm.addEventListener('submit', function (e) {
    e.preventDefault();
    loginErr.classList.remove('show');
    var pw = $('adPass').value;
    if (!pw) { loginErr.textContent = 'Entre le mot de passe.'; loginErr.classList.add('show'); return; }
    loginBtn.disabled = true; loginBtn.textContent = 'Connexion...';
    api('login', { password: pw }).then(function (j) {
      if (j.ok) {
        token = j.token;
        try { sessionStorage.setItem(TOKEN_KEY, token); } catch (x) {}
        $('adPass').value = '';
        enter();
        return;
      }
      var m = { badpass: 'Mot de passe incorrect.', locked: 'Trop d\'essais. Réessaie dans 15 minutes.', nosetup: 'Le mot de passe n\'est pas encore configuré dans le script.' };
      loginErr.textContent = m[j.error] || 'Connexion impossible.';
      loginErr.classList.add('show');
    }).catch(function () {
      loginErr.textContent = 'Connexion impossible. Vérifie ta connexion internet.';
      loginErr.classList.add('show');
    }).then(function () { loginBtn.disabled = false; loginBtn.textContent = 'Se connecter'; });
  });
  logoutBtn.addEventListener('click', function () { logout(); });

  /* ---------- Liste ---------- */
  function badge(txt, cls) { return el('span', 'ad-b ' + cls, txt); }

  function renderList() {
    listEl.textContent = '';
    stateEl.hidden = items.length > 0;
    if (!items.length) { stateEl.textContent = 'Aucune actualité. Clique sur "Nouvelle actualité" pour commencer.'; return; }
    items.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }).forEach(function (it) {
      var row = el('article', 'ad-row' + (it.publie ? '' : ' off'));
      var th = el('div', 'ad-thumb');
      var src = cleanImg(it.image);
      if (src) {
        var im = document.createElement('img');
        im.src = src; im.alt = ''; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer';
        im.onerror = function () { th.textContent = ICONS[it.categorie] || '📢'; };
        th.appendChild(im);
      } else th.textContent = ICONS[it.categorie] || '📢';

      var info = el('div', 'ad-info');
      info.appendChild(el('h3', null, it.titre));
      var meta = el('div', 'ad-meta');
      meta.appendChild(el('span', null, fmtDate(it.date)));
      meta.appendChild(el('span', null, CATS[it.categorie] || it.categorie));
      meta.appendChild(it.publie ? badge('Publiée', 'ok') : badge('Masquée', 'off'));
      if (it.une) meta.appendChild(badge('À la une', 'gold'));
      info.appendChild(meta);

      var act = el('div', 'ad-actions');
      var bEdit = el('button', 'ad-btn', 'Modifier'); bEdit.type = 'button';
      bEdit.addEventListener('click', function () { openEditor(it); });
      var bTog = el('button', 'ad-btn', it.publie ? 'Masquer' : 'Publier'); bTog.type = 'button';
      bTog.addEventListener('click', function () { togglePublie(it, bTog); });
      var bDel = el('button', 'ad-btn danger', 'Supprimer'); bDel.type = 'button';
      bDel.addEventListener('click', function () { removeItem(it, bDel); });
      act.appendChild(bEdit); act.appendChild(bTog); act.appendChild(bDel);

      row.appendChild(th); row.appendChild(info); row.appendChild(act);
      listEl.appendChild(row);
    });
  }

  function loadList() {
    stateEl.hidden = false; stateEl.textContent = 'Chargement...';
    listEl.textContent = '';
    return api('news_list').then(function (j) {
      if (!j.ok) throw new Error('list');
      items = j.items || [];
      renderList();
    }).catch(function (e) {
      if (e && e.message === 'auth') return;
      stateEl.hidden = false; stateEl.textContent = 'Impossible de charger les actualités. Réessaie.';
    });
  }

  function togglePublie(it, btn) {
    var copy = JSON.parse(JSON.stringify(it)); copy.publie = !it.publie;
    btn.disabled = true;
    api('news_save', { item: copy }).then(function (j) {
      if (!j.ok) throw new Error('save');
      say(copy.publie ? 'Actualité publiée.' : 'Actualité masquée.');
      return loadList();
    }).catch(function (e) { if (!e || e.message !== 'auth') { say('Action impossible. Réessaie.', true); btn.disabled = false; } });
  }
  function removeItem(it, btn) {
    if (!window.confirm('Supprimer définitivement cette actualité ?\n\n' + it.titre)) return;
    btn.disabled = true;
    api('news_delete', { id: it.id }).then(function (j) {
      if (!j.ok) throw new Error('del');
      say('Actualité supprimée.');
      return loadList();
    }).catch(function (e) { if (!e || e.message !== 'auth') { say('Suppression impossible. Réessaie.', true); btn.disabled = false; } });
  }

  /* ---------- Editeur ---------- */
  function backToList() {
    editView.hidden = true; listView.hidden = false;
    editing = null;
    loadList();
    window.scrollTo(0, 0);
  }
  function setCount() { $('cntResume').textContent = form.elements.resume.value.length + '/300'; }
  function openEditor(it) {
    editing = it || null;
    form.reset();
    form.querySelectorAll('.bad').forEach(function (n) { n.classList.remove('bad'); });
    formErr.classList.remove('show');
    $('adEditTitle').textContent = it ? 'Modifier l\'actualité' : 'Nouvelle actualité';
    form.elements.titre.value = it ? it.titre : '';
    form.elements.date.value = it ? it.date : today();
    form.elements.categorie.value = it ? it.categorie : 'annonces';
    form.elements.resume.value = it ? it.resume : '';
    form.elements.contenu.value = it ? it.contenu : '';
    form.elements.image.value = it ? it.image : '';
    form.elements.une.checked = it ? !!it.une : false;
    form.elements.publie.checked = it ? !!it.publie : true;
    setCount();
    listView.hidden = true; editView.hidden = false;
    window.scrollTo(0, 0);
    form.elements.titre.focus();
  }
  form.elements.resume.addEventListener('input', setCount);
  form.addEventListener('input', function (e) { var b = e.target.closest('.fld'); if (b) b.classList.remove('bad'); });
  $('adNew').addEventListener('click', function () { openEditor(null); });
  $('adCancel').addEventListener('click', backToList);
  $('adCancel2').addEventListener('click', backToList);

  function mark(name, msg) {
    var b = form.elements[name].closest('.fld');
    b.classList.add('bad');
    b.querySelector('.err').textContent = msg;
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    formErr.classList.remove('show');
    form.querySelectorAll('.bad').forEach(function (n) { n.classList.remove('bad'); });
    var f = form.elements;
    var it = {
      id: editing ? editing.id : '',
      titre: f.titre.value.trim(), date: f.date.value, categorie: f.categorie.value,
      resume: f.resume.value.trim(), contenu: f.contenu.value.trim(), image: f.image.value.trim(),
      une: f.une.checked, publie: f.publie.checked
    };
    var ok = true;
    ['titre', 'date', 'resume', 'contenu'].forEach(function (k) { if (!it[k]) { mark(k, 'Ce champ est obligatoire.'); ok = false; } });
    if (it.image && !/^https:\/\/\S+$/i.test(it.image)) { mark('image', 'Le lien doit commencer par https://'); ok = false; }
    if (!ok) { var first = form.querySelector('.bad input, .bad textarea'); if (first) first.focus(); return; }

    saveBtn.disabled = true; saveBtn.textContent = 'Enregistrement...';
    api('news_save', { item: it }).then(function (j) {
      if (!j.ok) {
        var m = { missing: 'Remplis tous les champs obligatoires.', date: 'Date invalide.', image: 'Lien de photo invalide.', categorie: 'Catégorie invalide.', notfound: 'Cette actualité n\'existe plus.' };
        throw new Error(m[j.error] || 'Enregistrement impossible.');
      }
      say('Actualité enregistrée.');
      backToList();
    }).catch(function (err) {
      if (err && err.message === 'auth') return;
      formErr.textContent = (err && err.message && err.message.length > 5 && err.message !== 'http') ? err.message : 'Enregistrement impossible. Vérifie ta connexion et réessaie.';
      formErr.classList.add('show');
    }).then(function () { saveBtn.disabled = false; saveBtn.textContent = 'Enregistrer'; });
  });

  /* ---------- Demarrage ---------- */
  if (DEMO) $('adDemo').hidden = false;
  if (token) enter(); else show('login');
})();
