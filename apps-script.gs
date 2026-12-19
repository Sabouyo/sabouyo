/* ==========================================================
   AL HASHIM - apps-script.gs
   Reçoit le formulaire d'inscription du site, l'écrit dans
   le Google Sheet et envoie un email au centre.

   INSTALLATION (compte Google du centre) :
   1. Créer un Google Sheet nommé "Inscriptions AL HASHIM".
   2. Extensions > Apps Script, coller ce fichier en entier.
   3. Choisir la fonction "setup" et cliquer Exécuter
      (accepter les autorisations). Elle crée les onglets Inscriptions et Contacts.
   4. Déployer > Nouveau déploiement > type "Application Web" :
        - Exécuter en tant que : Moi
        - Qui a accès : Tout le monde
   5. Copier l'URL de l'application Web (finit par /exec)
      et la coller dans inscription.js (ALH_ENDPOINT) ET dans contact.js
      (ALH_CONTACT_ENDPOINT). C'est la même URL pour les deux.
   6. ADMINISTRATION (page admin.html) : voir la section "ADMIN" plus bas.
      Écrire le mot de passe dans NEW_ADMIN_PASSWORD (10 caractères minimum),
      exécuter la fonction "setAdminPassword", puis EFFACER le mot de passe
      de NEW_ADMIN_PASSWORD et enregistrer. Le mot de passe n'est jamais
      stocké en clair, seulement son empreinte.
   7. Si tu modifies ce script plus tard : Déployer > Gérer les
      déploiements > modifier > Nouvelle version.
   ========================================================== */

var CENTER_EMAIL = 'centrealhashim2022@gmail.com';
var SHEET_NAME = 'Inscriptions';
var HEADERS = [
  'Date', 'Type', 'Nom élève', 'Prénom élève', 'Date de naissance', 'Sexe', 'Métier',
  'Parent ou tuteur', 'Téléphone', 'WhatsApp', 'Email', 'Message', 'Langue', 'Statut'
];
var METIERS = {
  couture: 'Couture',
  savonnerie: 'Savonnerie',
  graphisme: 'Graphisme et vidéo',
  electricite: 'Électricité et solaire',
  elevage: 'Élevage et maraîchage',
  coiffure: 'Coiffure'
};
var TYPES = { nouvelle: 'Nouvelle inscription', reinscription: 'Réinscription' };
var SEXES = { garcon: 'Garçon', fille: 'Fille' };

var NEWS_SHEET = 'Actualites';
var NEWS_HEADERS = ['id', 'date', 'categorie', 'titre', 'resume', 'contenu', 'image', 'une', 'publie'];
var NEWS_CATS = ['annonces', 'evenements', 'vie'];
var SESSION_MS = 2 * 60 * 60 * 1000;   /* durée de connexion admin : 2 heures */
var NEW_ADMIN_PASSWORD = '';           /* à remplir UNE fois, puis à effacer */

var CONTACT_SHEET = 'Contacts';
var CONTACT_HEADERS = ['Date', 'Nom', 'Téléphone ou email', 'Sujet', 'Message', 'Langue', 'Statut'];
var SUJETS = { inscription: 'Inscription', formations: 'Formations', visite: 'Visite du centre', autre: 'Autre' };

/* A lancer une seule fois pour préparer le Sheet */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#0B1F4D').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  var sc = ss.getSheetByName(CONTACT_SHEET) || ss.insertSheet(CONTACT_SHEET);
  if (sc.getLastRow() === 0) {
    sc.appendRow(CONTACT_HEADERS);
    sc.getRange(1, 1, 1, CONTACT_HEADERS.length).setFontWeight('bold').setBackground('#0B1F4D').setFontColor('#ffffff');
    sc.setFrozenRows(1);
  }
  var sn = ss.getSheetByName(NEWS_SHEET) || ss.insertSheet(NEWS_SHEET);
  if (sn.getLastRow() === 0) {
    sn.appendRow(NEWS_HEADERS);
    sn.getRange(1, 1, 1, NEWS_HEADERS.length).setFontWeight('bold').setBackground('#0B1F4D').setFontColor('#ffffff');
    sn.setFrozenRows(1);
  }
  sn.getRange('B:B').setNumberFormat('@');
}

function doGet(e) {
  var a = e && e.parameter && e.parameter.action;
  if (a === 'news') {
    try {
      var items = readNews_().filter(function (n) { return n.publie; }).map(function (n) {
        return { id: n.id, date: n.date, categorie: n.categorie, titre: n.titre, resume: n.resume,
                 contenu: n.contenu, image: n.image, une: n.une ? 'oui' : '' };
      });
      return json_({ ok: true, items: items });
    } catch (err) { return json_({ ok: false, error: 'server' }); }
  }
  return json_({ ok: true, service: 'AL HASHIM' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    /* Administration (page admin.html) */
    if (d.action) return handleAdmin_(d);

    /* Anti-spam : champ piège rempli = on ignore sans erreur */
    if (d.website) return json_({ ok: true });

    /* Formulaire de contact */
    if (d.form === 'contact') return handleContact_(d);

    var r = {
      type: TYPES[d.type] || '',
      nom: clean_(d.nom, 60),
      prenom: clean_(d.prenom, 60),
      naissance: clean_(d.naissance, 12),
      sexe: SEXES[d.sexe] || '',
      metier: METIERS[d.metier] || '',
      parent: clean_(d.parent, 100),
      tel: clean_(d.tel, 25),
      wa: clean_(d.wa, 25),
      email: clean_(d.email, 120),
      message: clean_(d.message, 800),
      lang: clean_(d.lang, 3)
    };

    if (!r.type || !r.nom || !r.prenom || !r.naissance || !r.sexe || !r.metier || !r.parent || !r.tel) {
      return json_({ ok: false, error: 'missing' });
    }
    if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) r.email = '';

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(SHEET_NAME);
    if (!sh) { setup(); sh = ss.getSheetByName(SHEET_NAME); }

    sh.appendRow([
      new Date(), r.type, r.nom, r.prenom, r.naissance, r.sexe, r.metier,
      r.parent, r.tel, r.wa, r.email, r.message, r.lang, 'Nouveau'
    ]);

    var body =
      'Nouvelle demande d\'inscription\n\n' +
      'Type : ' + r.type + '\n' +
      'Élève : ' + r.nom + ' ' + r.prenom + '\n' +
      'Naissance : ' + r.naissance + '\n' +
      'Sexe : ' + r.sexe + '\n' +
      'Métier choisi : ' + r.metier + '\n\n' +
      'Parent ou tuteur : ' + r.parent + '\n' +
      'Téléphone : ' + plain_(r.tel) + '\n' +
      'WhatsApp : ' + (plain_(r.wa) || '-') + '\n' +
      'Email : ' + (r.email || '-') + '\n\n' +
      'Message : ' + (r.message || '-') + '\n\n' +
      'Reçu via le site AL HASHIM. Retrouvez toutes les demandes dans le Google Sheet.';

    var opts = { name: 'Site AL HASHIM' };
    if (r.email) opts.replyTo = r.email;
    MailApp.sendEmail(CENTER_EMAIL, 'Nouvelle inscription - ' + r.nom + ' ' + r.prenom + ' (' + r.metier + ')', body, opts);

    /* Accusé de réception au parent si son email est donné */
    if (r.email) {
      try {
        MailApp.sendEmail(r.email, 'AL HASHIM - Votre demande d\'inscription est bien reçue',
          'Bonjour,\n\nNous avons bien reçu la demande d\'inscription de ' + r.prenom + ' ' + r.nom +
          ' (' + r.metier + ').\nLe centre vous contactera très bientôt pour la confirmer.\n\n' +
          'AL HASHIM - Atelier d\'apprentissage du Quran et des métiers\nQuartier Gah, Djougou, Bénin\n' +
          'Tél : +229 97 59 39 57', { name: 'AL HASHIM' });
      } catch (err) { /* l'accusé est facultatif */ }
    }

    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: 'server' });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

/* Message du formulaire de contact : écrit dans l'onglet Contacts et prévient le centre par email */
function handleContact_(d) {
  var r = {
    nom: clean_(d.nom, 100),
    contact: clean_(d.contact, 120),
    sujet: SUJETS[d.sujet] || '',
    message: clean_(d.message, 800),
    lang: clean_(d.lang, 3)
  };
  if (!r.nom || !r.contact || !r.sujet || !r.message) return json_({ ok: false, error: 'missing' });

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(CONTACT_SHEET);
  if (!sh) { setup(); sh = ss.getSheetByName(CONTACT_SHEET); }
  sh.appendRow([new Date(), r.nom, r.contact, r.sujet, r.message, r.lang, 'Nouveau']);

  var isMail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.contact);
  var body =
    'Nouveau message depuis le site\n\n' +
    'Nom : ' + r.nom + '\n' +
    'Contact : ' + plain_(r.contact) + '\n' +
    'Sujet : ' + r.sujet + '\n\n' +
    'Message :\n' + r.message + '\n\n' +
    'Retrouvez tous les messages dans l\'onglet Contacts du Google Sheet.';
  var opts = { name: 'Site AL HASHIM' };
  if (isMail) opts.replyTo = r.contact;
  MailApp.sendEmail(CENTER_EMAIL, 'Nouveau message - ' + r.nom + ' (' + r.sujet + ')', body, opts);
  return json_({ ok: true });
}


/* ==========================================================
   ADMIN - connexion et gestion des actualités
   ========================================================== */

/* A lancer une seule fois (après avoir rempli NEW_ADMIN_PASSWORD). Relancer pour changer le mot de passe. */
function setAdminPassword() {
  var pw = NEW_ADMIN_PASSWORD;
  if (!pw || pw.length < 10) throw new Error('Mot de passe trop court : 10 caractères minimum dans NEW_ADMIN_PASSWORD.');
  var p = PropertiesService.getScriptProperties();
  var salt = Utilities.getUuid();
  p.setProperty('ADMIN_SALT', salt);
  p.setProperty('ADMIN_HASH', hash_(salt, pw));
  p.setProperty('TOKEN_SECRET', Utilities.getUuid() + Utilities.getUuid());  /* déconnecte les sessions en cours */
  CacheService.getScriptCache().remove('fails');
  Logger.log('Mot de passe admin enregistré. Efface-le maintenant de NEW_ADMIN_PASSWORD.');
}

function handleAdmin_(d) {
  var action = String(d.action || '');
  if (action === 'login') return login_(d);
  if (!checkToken_(d.token)) return json_({ ok: false, error: 'auth' });

  if (action === 'news_list') {
    return json_({ ok: true, items: readNews_().map(adminItem_) });
  }
  if (action === 'news_save') {
    var res = saveNews_(d.item || {});
    return json_(res);
  }
  if (action === 'news_delete') {
    var id = clean_(d.id, 30);
    var sh = newsSheet_();
    var ids = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getValues();
    for (var i = 1; i < ids.length; i++) {
      if (String(ids[i][0]) === id) { sh.deleteRow(i + 1); return json_({ ok: true }); }
    }
    return json_({ ok: false, error: 'notfound' });
  }
  return json_({ ok: false, error: 'unknown' });
}

function login_(d) {
  var cache = CacheService.getScriptCache();
  var fails = parseInt(cache.get('fails') || '0', 10);
  if (fails >= 5) return json_({ ok: false, error: 'locked' });   /* 5 échecs = blocage 15 minutes */
  var p = PropertiesService.getScriptProperties();
  var salt = p.getProperty('ADMIN_SALT'), stored = p.getProperty('ADMIN_HASH');
  if (!salt || !stored) return json_({ ok: false, error: 'nosetup' });
  if (same_(hash_(salt, String(d.password || '')), stored)) {
    cache.remove('fails');
    return json_({ ok: true, token: makeToken_() });
  }
  cache.put('fails', String(fails + 1), 900);
  Utilities.sleep(800);
  return json_({ ok: false, error: 'badpass' });
}

function hex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function hash_(salt, pw) {
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pw, Utilities.Charset.UTF_8));
}
function same_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  var r = 0;
  for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function sign_(payload) {
  var secret = PropertiesService.getScriptProperties().getProperty('TOKEN_SECRET') || '';
  return hex_(Utilities.computeHmacSha256Signature(payload, secret));
}
function makeToken_() {
  var exp = String(Date.now() + SESSION_MS);
  return exp + '.' + sign_(exp);
}
function checkToken_(t) {
  var parts = String(t || '').split('.');
  if (parts.length !== 2 || !/^\d+$/.test(parts[0])) return false;
  if (parseInt(parts[0], 10) < Date.now()) return false;
  if (!PropertiesService.getScriptProperties().getProperty('TOKEN_SECRET')) return false;
  return same_(sign_(parts[0]), parts[1]);
}

function newsSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(NEWS_SHEET);
  if (!sh) { setup(); sh = ss.getSheetByName(NEWS_SHEET); }
  return sh;
}
function cell_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return plain_(String(v == null ? '' : v));
}
function readNews_() {
  var vals = newsSheet_().getDataRange().getValues();
  var out = [];
  for (var i = 1; i < vals.length; i++) {
    var r = vals[i];
    if (!r[0]) continue;
    out.push({
      id: cell_(r[0]), date: cell_(r[1]), categorie: cell_(r[2]), titre: cell_(r[3]), resume: cell_(r[4]),
      contenu: cell_(r[5]), image: cell_(r[6]),
      une: /^(oui|yes|1|true)$/i.test(cell_(r[7])), publie: !/^(non|no|0|false)$/i.test(cell_(r[8]))
    });
  }
  return out;
}
function adminItem_(n) { return n; }

function saveNews_(it) {
  var n = {
    id: clean_(it.id, 30),
    date: String(it.date || '').trim(),
    categorie: String(it.categorie || '').trim(),
    titre: clean_(it.titre, 120),
    resume: clean_(it.resume, 300),
    contenu: clean_(it.contenu, 4000),
    image: String(it.image || '').trim().slice(0, 500),
    une: it.une === true,
    publie: it.publie !== false
  };
  if (!n.titre || !n.resume || !n.contenu) return { ok: false, error: 'missing' };
  if (NEWS_CATS.indexOf(n.categorie) < 0) return { ok: false, error: 'categorie' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(n.date) || isNaN(new Date(n.date + 'T12:00:00').getTime())) return { ok: false, error: 'date' };
  if (n.image && !/^https:\/\/[^\s"'<>]+$/.test(n.image)) return { ok: false, error: 'image' };

  var sh = newsSheet_();
  var last = Math.max(sh.getLastRow(), 1);
  var ids = sh.getRange(1, 1, last, 1).getValues();
  var row = 0;
  if (n.id) {
    for (var i = 1; i < ids.length; i++) { if (String(ids[i][0]) === n.id) { row = i + 1; break; } }
    if (!row) return { ok: false, error: 'notfound' };
  } else {
    n.id = 'n' + Date.now().toString(36);
    row = last + 1;
  }
  sh.getRange(row, 1, 1, 9).setValues([[n.id, n.date, n.categorie, n.titre, n.resume, n.contenu, n.image, n.une ? 'oui' : '', n.publie ? 'oui' : 'non']]);

  /* Une seule actualité à la une */
  if (n.une) {
    for (var j = 1; j < ids.length; j++) {
      if (String(ids[j][0]) !== n.id) sh.getRange(j + 1, 8).setValue('');
    }
  }
  return { ok: true, id: n.id };
}

/* Nettoie un texte : coupe la longueur et neutralise les formules Sheets (= + - @) */
function clean_(v, max) {
  var s = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

/* Retire l'apostrophe de protection pour l'affichage dans les emails */
function plain_(s) { return String(s || '').replace(/^'/, ''); }

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
