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
  WHATSAPP_AFFICHE: '+229 97 91 77 77'
};

const ENTETES = ['Date', 'Réf', 'Objet', 'Nom', 'Contact', 'Pôles', 'Compétences', 'Disponibilité',
  'Organisation', 'Type', 'Média', 'Délai', 'Message', 'Statut'];

function doGet() {
  return json_({ ok: true, service: 'sabouyo-contact' });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents || e.postData.contents.length > 20000) {
      return json_({ ok: false, erreur: 'requete' });
    }
    const d = JSON.parse(e.postData.contents);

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
