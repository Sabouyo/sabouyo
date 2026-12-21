/**
 * ONG Sabouyô - Réception des messages du formulaire de contact (sabouyo.org)
 *
 * Ce script :
 *  1. range chaque message dans l'onglet "Messages" du classeur
 *  2. envoie une notification à l'adresse de l'ONG
 *  3. envoie un accusé de réception au visiteur (s'il a laissé son e-mail)
 *
 * Installation : voir FICHE_CONFIG.txt
 */

const CONFIG = {
  EMAIL_ONG: 'ongsabouyo@yahoo.com',
  NOM_EXPEDITEUR: 'Site ONG Sabouyô',
  ONGLET: 'Messages',
  ID_CLASSEUR: '',          // vide = le classeur auquel ce script est attaché
  ACCUSE_RECEPTION: true,   // true = le visiteur reçoit une confirmation
  MAX_PAR_MINUTE: 8,        // protection anti-spam
  WHATSAPP_AFFICHE: '+229 01 97 91 77 77'
};

const ENTETES = ['Date', 'Réf', 'Objet', 'Nom', 'Contact', 'Pôles', 'Compétences', 'Disponibilité',
  'Organisation', 'Type', 'Média', 'Délai', 'Message', 'Statut'];

function doGet() {
  return json_({ ok: true, service: 'sabouyo-contact' });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents || e.postData.contents.length > 4000000) {
      return json_({ ok: false, erreur: 'requete' });
    }
    const d = JSON.parse(e.postData.contents);

    // Espace admin (admin.html)
    if (d.action) return admin_(d);
    if (e.postData.contents.length > 20000) return json_({ ok: false, erreur: 'requete' });

    // Piège anti-robot : on répond "ok" sans rien enregistrer
    if (d.website) return json_({ ok: true });

    const m = {
      ref: cut_(d.ref, 30),
      objet: cut_(d.objet, 80),
      nom: cut_(d.nom, 120),
      contact: cut_(d.contact, 150),
      poles: cut_(d.poles, 300),
      competences: cut_(d.competences, 200),
      disponibilite: cut_(d.disponibilite, 200),
      organisation: cut_(d.organisation, 150),
      type: cut_(d.type, 60),
      media: cut_(d.media, 150),
      delai: cut_(d.delai, 100),
      message: cut_(d.message, 3000)
    };
    if (!m.nom) return json_({ ok: false, erreur: 'nom' });
    if (!limite_()) return json_({ ok: false, erreur: 'trop' });

    const date = Utilities.formatDate(new Date(), 'Africa/Lagos', 'dd/MM/yyyy HH:mm');
    let rangé = false, mailOk = false;

    try {
      const feuille = feuille_();
      feuille.appendRow([date, m.ref, m.objet, m.nom, m.contact, m.poles, m.competences, m.disponibilite,
        m.organisation, m.type, m.media, m.delai, m.message, 'Nouveau'].map(sure_));
      rangé = true;
    } catch (err) {
      console.error('Feuille : ' + err);
    }

    try {
      MailApp.sendEmail({
        to: CONFIG.EMAIL_ONG,
        subject: '[Site] ' + m.objet + ' - ' + m.nom + ' (' + m.ref + ')',
        body: corps_(m, date),
        replyTo: estEmail_(m.contact) ? m.contact : CONFIG.EMAIL_ONG,
        name: CONFIG.NOM_EXPEDITEUR
      });
      mailOk = true;
    } catch (err) {
      console.error('Mail : ' + err);
    }

    if (!rangé && !mailOk) return json_({ ok: false, erreur: 'serveur' });

    if (rangé && !mailOk) marquer_(m.ref, 'Nouveau (e-mail non envoyé)');
    if (mailOk) accuse_(m);

    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, erreur: 'serveur' });
  }
}

/* ---------- Outils ---------- */

function feuille_() {
  const ss = CONFIG.ID_CLASSEUR ? SpreadsheetApp.openById(CONFIG.ID_CLASSEUR) : SpreadsheetApp.getActiveSpreadsheet();
  let f = ss.getSheetByName(CONFIG.ONGLET);
  if (!f) {
    f = ss.insertSheet(CONFIG.ONGLET);
    f.appendRow(ENTETES);
    f.setFrozenRows(1);
    f.getRange(1, 1, 1, ENTETES.length).setFontWeight('bold').setBackground('#1B3A5C').setFontColor('#ffffff');
    f.setColumnWidth(13, 420);
  }
  return f;
}

function marquer_(ref, statut) {
  try {
    const f = feuille_();
    const refs = f.getRange(1, 2, f.getLastRow(), 1).getValues();
    for (let i = refs.length - 1; i >= 0; i--) {
      if (refs[i][0] === ref) { f.getRange(i + 1, ENTETES.length).setValue(statut); return; }
    }
  } catch (err) { console.error(err); }
}

function corps_(m, date) {
  const L = ['Nouveau message depuis sabouyo.org', '',
    'Réf : ' + m.ref, 'Date : ' + date, 'Objet : ' + m.objet, '',
    'Nom : ' + m.nom, 'Contact : ' + (m.contact || 'Non renseigné')];
  if (m.poles) L.push('Pôle(s) : ' + m.poles);
  if (m.competences) L.push('Compétences : ' + m.competences);
  if (m.disponibilite) L.push('Disponibilité : ' + m.disponibilite);
  if (m.organisation) L.push('Organisation : ' + m.organisation);
  if (m.type) L.push('Type de partenariat : ' + m.type);
  if (m.media) L.push('Média : ' + m.media);
  if (m.delai) L.push('Délai souhaité : ' + m.delai);
  L.push('', 'Message :', m.message || '(aucun message)', '');
  L.push(estEmail_(m.contact) ? 'Pour répondre : cliquez sur "Répondre", la réponse part directement au visiteur.'
    : 'Le visiteur n\'a pas laissé d\'e-mail : voir le champ Contact ci-dessus.');
  return L.join('\n');
}

function accuse_(m) {
  if (!CONFIG.ACCUSE_RECEPTION || !estEmail_(m.contact)) return;
  try {
    const cache = CacheService.getScriptCache();
    const cle = 'ar_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, m.contact.toLowerCase()));
    if (cache.get(cle)) return;            // un seul accusé par adresse et par jour
    cache.put(cle, '1', 21600);
    MailApp.sendEmail({
      to: m.contact,
      subject: 'ONG Sabouyô : nous avons bien reçu votre message (' + m.ref + ')',
      body: 'Bonjour ' + m.nom + ',\n\nL\'ONG Sabouyô a bien reçu votre message (réf : ' + m.ref + ').\n' +
        'Nous vous répondrons dans les meilleurs délais.\n\n' +
        'Pour une demande urgente, vous pouvez nous écrire sur WhatsApp au ' + CONFIG.WHATSAPP_AFFICHE + '.\n\n' +
        'Cordialement,\nONG Sabouyô, Djougou (Bénin)\nsabouyo.org',
      replyTo: CONFIG.EMAIL_ONG,
      name: 'ONG Sabouyô'
    });
  } catch (err) { console.error('Accusé : ' + err); }
}

function limite_() {
  const verrou = LockService.getScriptLock();
  try {
    verrou.waitLock(5000);
    const cache = CacheService.getScriptCache();
    const cle = 'rl_' + Math.floor(Date.now() / 60000);
    const n = Number(cache.get(cle) || 0) + 1;
    cache.put(cle, String(n), 120);
    return n <= CONFIG.MAX_PAR_MINUTE;
  } catch (err) {
    return true;
  } finally {
    try { verrou.releaseLock(); } catch (err) {}
  }
}

function cut_(v, max) { return String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, max); }
function sure_(v) { v = String(v); return /^[=+\-@]/.test(v) ? "'" + v : v; }   // évite les formules injectées
function estEmail_(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v || ''); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ---------- Test : à lancer depuis l'éditeur (bouton Exécuter) ---------- */
function testEnvoi() {
  const r = doPost({ postData: { contents: JSON.stringify({
    ref: 'SAB-TEST-0001', objet: 'Question générale', nom: 'Test Installation',
    contact: CONFIG.EMAIL_ONG, message: 'Message de test envoyé depuis l\'éditeur du script.', website: ''
  }) } });
  console.log(r.getContent());
}


/* ==========================================================
   ESPACE ADMIN (admin.html) - comptes par personne
   - La presidente (identifiant : presidente) peut tout faire : ajouter, modifier,
     supprimer, et gerer les comptes (onglet Comptes).
   - Les editeurs peuvent ajouter et modifier, mais pas supprimer.
   - Les mots de passe ne sont jamais stockes en clair, seulement leur empreinte.
   PREMIERE INSTALLATION : ecrire le mot de passe de la presidente dans NEW_ADMIN_PASSWORD
   (10 caracteres minimum), executer setAdminPassword, puis EFFACER le mot de passe ici.
   Meme methode si la presidente oublie son mot de passe.
   ========================================================== */
const ADMIN = {
  DOSSIER_IMAGES: 'Sabouyo - Images du site',
  SESSION_MS: 2 * 60 * 60 * 1000,     // connexion valable 2 heures
  MAX_COMPTES: 15,
  MDP_MIN: 10
};
const NEW_ADMIN_NOM = 'Présidente';    // nom affiche pour le compte presidente
const NEW_ADMIN_PASSWORD = '';        // a remplir UNE fois, puis a effacer

function setAdminPassword() {
  const pw = NEW_ADMIN_PASSWORD;
  if (!pw || pw.length < ADMIN.MDP_MIN) throw new Error('Mot de passe trop court : ' + ADMIN.MDP_MIN + ' caracteres minimum dans NEW_ADMIN_PASSWORD.');
  const a = accounts_();
  const old = hasOwn_(a, 'presidente') ? a.presidente : null;
  const salt = Utilities.getUuid();
  a.presidente = { nom: cut_(NEW_ADMIN_NOM, 60) || 'Présidente', role: 'presidente', salt: salt, hash: hash_(salt, pw), temp: false, v: ((old && old.v) || 0) + 1 };
  saveAccounts_(a);
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('TOKEN_SECRET')) p.setProperty('TOKEN_SECRET', Utilities.getUuid() + Utilities.getUuid());
  CacheService.getScriptCache().remove('adm_fails');
  CacheService.getScriptCache().remove('adm_f_presidente');
  console.log('Compte presidente enregistre (identifiant : presidente). Efface maintenant le mot de passe de NEW_ADMIN_PASSWORD.');
}

// A lancer une fois dans l'editeur pour autoriser Google Drive (photos)
function autoriserDrive() {
  dossier_();
  console.log('Drive autorise. Dossier pret : ' + ADMIN.DOSSIER_IMAGES);
}

function admin_(d) {
  try {
    const action = String(d.action || '');
    if (action === 'login') return login_(d);
    const u = auth_(d.token);
    if (!u) return json_({ ok: false, erreur: 'auth' });
    const verrou = LockService.getScriptLock();
    verrou.waitLock(20000);
    try {
      const user = u.acc, id = u.id, pres = user.role === 'presidente';
      if (action === 'me') return json_({ ok: true, user: pub_(id, user) });
      if (action === 'pw_change') return json_(pwChange_(id, d));
      if (user.temp) return json_({ ok: false, erreur: 'temp' });     // mot de passe provisoire : a changer d'abord
      if (action === 'actu_list') return json_({ ok: true, items: actuList_() });
      if (action === 'actu_save') return json_(actuSave_(d.item || {}, user));
      if (action === 'actu_delete') return json_(pres ? actuDelete_(d) : { ok: false, erreur: 'droit' });
      if (action === 'img_upload') return json_(imgUpload_(d));
      if (action.indexOf('acc_') === 0) {
        if (!pres) return json_({ ok: false, erreur: 'droit' });
        if (action === 'acc_list') return json_({ ok: true, items: accList_() });
        if (action === 'acc_create') return json_(accCreate_(d));
        if (action === 'acc_reset') return json_(accReset_(d));
        if (action === 'acc_remove') return json_(accRemove_(d));
      }
      return json_({ ok: false, erreur: 'inconnu' });
    } finally {
      try { verrou.releaseLock(); } catch (err) {}
    }
  } catch (err) {
    console.error('Admin : ' + err);
    return json_({ ok: false, erreur: 'serveur' });
  }
}

/* ---------- Outils de securite ---------- */
function hex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function hash_(salt, pw) {
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pw, Utilities.Charset.UTF_8));
}
function same_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function sign_(payload) {
  const secret = PropertiesService.getScriptProperties().getProperty('TOKEN_SECRET') || '';
  return hex_(Utilities.computeHmacSha256Signature(payload, secret));
}
function hasOwn_(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

/* ---------- Comptes (stockes dans les proprietes du script, pas dans le Sheet) ---------- */
function accounts_() {
  const p = PropertiesService.getScriptProperties();
  const raw = p.getProperty('ACCOUNTS');
  if (raw) { try { return JSON.parse(raw); } catch (e) { console.error('ACCOUNTS illisible'); } }
  const salt = p.getProperty('ADMIN_SALT'), hash = p.getProperty('ADMIN_HASH');      // ancien mot de passe unique
  if (salt && hash) return { presidente: { nom: 'Présidente', role: 'presidente', salt: salt, hash: hash, temp: false, v: 1 } };
  return {};
}
function saveAccounts_(a) { PropertiesService.getScriptProperties().setProperty('ACCOUNTS', JSON.stringify(a)); }
function getAcc_(a, id) { return hasOwn_(a, id) ? a[id] : null; }
function cleanId_(s) { return String(s || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20); }
function pub_(id, a) { return { id: id, nom: a.nom, role: a.role, temp: !!a.temp }; }

function makeToken_(id, acc) {
  const base = id + '.' + String(Date.now() + ADMIN.SESSION_MS) + '.' + (acc.v || 0);
  return base + '.' + sign_(base);
}
// Retourne { id, acc } si le jeton est valide ET que le compte existe encore avec la meme version.
function auth_(t) {
  const parts = String(t || '').split('.');
  if (parts.length !== 4 || !/^\d+$/.test(parts[1])) return null;
  if (parseInt(parts[1], 10) < Date.now()) return null;
  if (!PropertiesService.getScriptProperties().getProperty('TOKEN_SECRET')) return null;
  if (!same_(sign_(parts[0] + '.' + parts[1] + '.' + parts[2]), parts[3])) return null;
  const acc = getAcc_(accounts_(), parts[0]);
  if (!acc || String(acc.v || 0) !== parts[2]) return null;      // compte retire, mot de passe change ou reinitialise
  return { id: parts[0], acc: acc };
}

function login_(d) {
  const id = cleanId_(d.id);
  const cache = CacheService.getScriptCache();
  const kId = 'adm_f_' + (id || 'x');
  const fId = parseInt(cache.get(kId) || '0', 10), fAll = parseInt(cache.get('adm_fails') || '0', 10);
  if (fId >= 5 || fAll >= 30) return json_({ ok: false, erreur: 'bloque' });      // blocage 15 minutes
  const acc = getAcc_(accounts_(), id);
  if (acc && same_(hash_(acc.salt, String(d.password || '')), acc.hash)) {
    cache.remove(kId);
    return json_({ ok: true, token: makeToken_(id, acc), user: pub_(id, acc) });
  }
  cache.put(kId, String(fId + 1), 900);
  cache.put('adm_fails', String(fAll + 1), 900);
  Utilities.sleep(800);
  return json_({ ok: false, erreur: 'mdp' });
}

function pwChange_(id, d) {
  const a = accounts_(), acc = getAcc_(a, id);
  if (!acc) return { ok: false, erreur: 'auth' };
  if (!same_(hash_(acc.salt, String(d.old || '')), acc.hash)) { Utilities.sleep(800); return { ok: false, erreur: 'ancien' }; }
  const nw = String(d.neu || '');
  if (nw.length < ADMIN.MDP_MIN || nw.length > 100) return { ok: false, erreur: 'mdpcourt' };
  if (nw === String(d.old)) return { ok: false, erreur: 'identique' };
  acc.salt = Utilities.getUuid();
  acc.hash = hash_(acc.salt, nw);
  acc.temp = false;
  acc.v = (acc.v || 0) + 1;
  a[id] = acc;
  saveAccounts_(a);
  return { ok: true, token: makeToken_(id, acc), user: pub_(id, acc) };
}

function genPw_() {
  const alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + ':' + Date.now(), Utilities.Charset.UTF_8);
  let s = '';
  for (let i = 0; i < 12; i++) s += alpha.charAt((bytes[i] & 0xff) % alpha.length);
  return s;
}

/* ---------- Gestion des comptes (presidente seulement) ---------- */
function accList_() {
  const a = accounts_();
  return Object.keys(a).map(function (id) { return pub_(id, a[id]); }).sort(function (x, y) {
    if (x.role !== y.role) return x.role === 'presidente' ? -1 : 1;
    return x.nom.localeCompare(y.nom);
  });
}
function accCreate_(d) {
  const id = cleanId_(d.id), nom = cut_(d.nom, 60);
  if (!/^[a-z][a-z0-9_-]{2,19}$/.test(id)) return { ok: false, erreur: 'id' };
  if (nom.length < 2) return { ok: false, erreur: 'nom' };
  const a = accounts_();
  if (hasOwn_(a, id)) return { ok: false, erreur: 'existe' };
  if (Object.keys(a).length >= ADMIN.MAX_COMPTES) return { ok: false, erreur: 'limite' };
  const mdp = genPw_(), salt = Utilities.getUuid();
  a[id] = { nom: nom, role: 'editeur', salt: salt, hash: hash_(salt, mdp), temp: true, v: 1 };
  saveAccounts_(a);
  return { ok: true, id: id, nom: nom, mdp: mdp };
}
function accReset_(d) {
  const id = cleanId_(d.id), a = accounts_(), acc = getAcc_(a, id);
  if (!acc) return { ok: false, erreur: 'introuvable' };
  if (acc.role === 'presidente') return { ok: false, erreur: 'droit' };       // la presidente se reinitialise par setAdminPassword
  const mdp = genPw_();
  acc.salt = Utilities.getUuid();
  acc.hash = hash_(acc.salt, mdp);
  acc.temp = true;
  acc.v = (acc.v || 0) + 1;                                                    // deconnecte ses sessions
  a[id] = acc;
  saveAccounts_(a);
  return { ok: true, id: id, nom: acc.nom, mdp: mdp };
}
function accRemove_(d) {
  const id = cleanId_(d.id), a = accounts_(), acc = getAcc_(a, id);
  if (!acc) return { ok: false, erreur: 'introuvable' };
  if (acc.role === 'presidente') return { ok: false, erreur: 'droit' };
  delete a[id];
  saveAccounts_(a);
  return { ok: true };
}

/* ---------- Actualites (onglet "actualites" du classeur) ---------- */
function norm_(s) {
  return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
function slug_(s) { return norm_(s).replace(/ /g, '-').slice(0, 80); }

function actusFeuille_() {
  const ss = CONFIG.ID_CLASSEUR ? SpreadsheetApp.openById(CONFIG.ID_CLASSEUR) : SpreadsheetApp.getActiveSpreadsheet();
  const f = ss.getSheets().filter(function (s) { return norm_(s.getName()) === 'actualites'; })[0];
  if (!f) throw new Error('Onglet actualites introuvable');
  return f;
}

// Repere les colonnes par leur nom (ordre libre). Ajoute image, categorie, slug si elles manquent.
function actusCols_(f) {
  const lastCol = Math.max(f.getLastColumn(), 1);
  const heads = f.getRange(1, 1, 1, lastCol).getValues()[0].map(norm_);
  const cols = {};
  heads.forEach(function (h, i) { if (h && !cols[h]) cols[h] = i + 1; });
  let n = lastCol;
  ['titre', 'date', 'contenu', 'image', 'categorie', 'slug'].forEach(function (k) {
    if (cols[k]) return;
    if (k === 'titre' || k === 'date' || k === 'contenu') throw new Error('Colonne manquante : ' + k);
    n++;
    f.getRange(1, n).setValue(k);
    cols[k] = n;
  });
  if (!cols['modifie par']) {                // qui a publie ou modifie en dernier
    n++;
    f.getRange(1, n).setValue('modifie_par');
    cols['modifie par'] = n;
  }
  cols.modifPar = cols['modifie par'];
  return cols;
}

function txt_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Africa/Lagos', 'yyyy-MM-dd');
  return String(v == null ? '' : v).trim();
}
function pad_(n) { return ('0' + n).slice(-2); }
function iso_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Africa/Lagos', 'yyyy-MM-dd');
  const s = String(v == null ? '' : v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + pad_(m[2]) + '-' + pad_(m[3]);
  m = s.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
  if (m) return m[3] + '-' + pad_(m[2]) + '-' + pad_(m[1]);
  return '';
}

function actuList_() {
  const f = actusFeuille_(), c = actusCols_(f);
  const last = f.getLastRow();
  if (last < 2) return [];
  const vals = f.getRange(2, 1, last - 1, f.getLastColumn()).getValues();
  const out = [];
  vals.forEach(function (r, i) {
    const titre = txt_(r[c.titre - 1]);
    if (!titre) return;
    out.push({
      row: i + 2,
      titre: titre,
      date: iso_(r[c.date - 1]),
      dateBrute: txt_(r[c.date - 1]),
      contenu: txt_(r[c.contenu - 1]),
      image: txt_(r[c.image - 1]),
      categorie: txt_(r[c.categorie - 1]),
      slug: txt_(r[c.slug - 1]),
      modifiePar: txt_(r[c.modifPar - 1])
    });
  });
  return out;
}

function ecrire_(f, row, col, val) {
  const cell = f.getRange(row, col);
  cell.setNumberFormat('@');            // texte brut : aucune formule ne peut s'executer
  cell.setValue(val);
}

function actuSave_(it, user) {
  const n = {
    row: parseInt(it.row, 10) || 0,
    chk: cut_(it.chk, 200),
    titre: cut_(it.titre, 150),
    date: String(it.date || '').trim(),
    contenu: cut_(it.contenu, 8000),
    image: String(it.image || '').trim().slice(0, 600),
    categorie: cut_(it.categorie, 40),
    slug: slug_(it.slug)
  };
  if (n.titre.length < 3) return { ok: false, erreur: 'titre' };
  if (!n.contenu) return { ok: false, erreur: 'contenu' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(n.date) || isNaN(new Date(n.date + 'T12:00:00').getTime())) return { ok: false, erreur: 'date' };
  if (n.image && !/^https:\/\/[^\s"'<>]+$/.test(n.image)) return { ok: false, erreur: 'image' };

  const f = actusFeuille_(), c = actusCols_(f);
  let row = n.row;
  if (row) {
    if (row < 2 || row > f.getLastRow()) return { ok: false, erreur: 'introuvable' };
    const cur = txt_(f.getRange(row, c.titre).getValue());
    if (cur !== n.chk) return { ok: false, erreur: 'obsolete' };      // la ligne a change entre-temps
    const curSlug = txt_(f.getRange(row, c.slug).getValue());
    if (!n.slug && !curSlug && cur !== n.titre) n.slug = slug_(cur);   // garde le lien avec la galerie si le titre change
  } else {
    row = Math.max(f.getLastRow(), 1) + 1;
  }
  ecrire_(f, row, c.titre, n.titre);
  ecrire_(f, row, c.date, n.date);
  ecrire_(f, row, c.contenu, n.contenu);
  ecrire_(f, row, c.image, n.image);
  ecrire_(f, row, c.categorie, n.categorie);
  ecrire_(f, row, c.slug, n.slug);
  ecrire_(f, row, c.modifPar, user && user.nom ? user.nom : '');
  return { ok: true, row: row };
}

function actuDelete_(d) {
  const row = parseInt(d.row, 10) || 0;
  const f = actusFeuille_(), c = actusCols_(f);
  if (row < 2 || row > f.getLastRow()) return { ok: false, erreur: 'introuvable' };
  if (txt_(f.getRange(row, c.titre).getValue()) !== cut_(d.chk, 200)) return { ok: false, erreur: 'obsolete' };
  f.deleteRow(row);
  return { ok: true };
}

/* ---------- Photos (dossier Drive) ---------- */
function dossier_() {
  const it = DriveApp.getFoldersByName(ADMIN.DOSSIER_IMAGES);
  return it.hasNext() ? it.next() : DriveApp.createFolder(ADMIN.DOSSIER_IMAGES);
}

function imgUpload_(d) {
  const data = String(d.data || '');
  if (!data || data.length > 3500000) return { ok: false, erreur: 'taille' };
  let bytes;
  try { bytes = Utilities.base64Decode(data); } catch (err) { return { ok: false, erreur: 'format' }; }
  if (bytes.length < 4 || (bytes[0] & 255) !== 255 || (bytes[1] & 255) !== 216 || (bytes[2] & 255) !== 255) return { ok: false, erreur: 'format' };
  const id = 'img-' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36);
  const fichier = dossier_().createFile(Utilities.newBlob(bytes, 'image/jpeg', id + '.jpg'));
  fichier.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { ok: true, url: 'https://lh3.googleusercontent.com/d/' + fichier.getId() };
}
