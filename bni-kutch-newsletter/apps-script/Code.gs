/**
 * BNI Kutch — Newsletter admin panel and home page (Google Apps Script backend)
 *
 * One web app, two pages:
 *   <web app link>              home page for members: the published newsletters
 *   <web app link>?page=admin   admin panel (password): write, publish and send
 *
 * Members, drafts, published newsletters and send history live in the Google Sheet this script
 * is attached to. Emails go out through your own Google account, one personal email per member.
 * How to set up and use: see HOW-TO-USE.pdf
 *
 * SECURITY: the web app is open to everyone, and a visitor's browser can call any function here
 * whose name does NOT end in "_". So admin work goes through admin(), which checks the sign-in
 * first. Give every new function a name ending in "_" unless a visitor is meant to call it.
 */

var SHEET_MEMBERS = 'Members';
var SHEET_CAMPAIGNS = 'Campaigns';
var SHEET_OUTBOX = 'Outbox';
var SHEET_STORE = '_Store';
var SHEET_ISSUES = 'Issues';

var HEADERS = {
  Members: ['Name', 'Email', 'Chapter', 'Business Category', 'Active', 'Birthday',
    'Phone', 'Company', 'Website', 'About', 'Role', 'Directory'],
  Campaigns: ['Campaign ID', 'Created', 'Subject', 'Audience', 'Total', 'Status', 'Send At', 'Issue ID'],
  Outbox: ['Campaign ID', 'Name', 'Email', 'Status', 'Time', 'Error'],
  _Store: ['Key', 'Part', 'Data'],
  Issues: ['Issue ID', 'Visible From', 'Title', 'Issue', 'Summary', 'Updated'], // the page itself follows, in chunks
  Chapters: ['Chapter', 'Day', 'Time', 'Venue', 'Leader', 'Status'],
  Listings: ['ID', 'Email', 'Name', 'Company', 'Category', 'Offer', 'Phone', 'Website', 'Status', 'Updated'],
  GiveAsk: ['ID', 'Week', 'Email', 'Name', 'Chapter', 'Kind', 'Category', 'Text', 'Status', 'Updated'],
  Events: ['ID', 'Title', 'Type', 'Date', 'Time', 'Venue', 'Fee', 'Credits', 'Seats', 'Status', 'Body', 'Updated'],
  Registrations: ['ID', 'Event ID', 'Name', 'Email', 'Phone', 'Amount', 'Payment', 'Status', 'Invoice', 'Created'],
  Credits: ['Email', 'Credits', 'Note', 'Updated'],
  Coupons: ['Code', 'Event ID', 'Percent', 'Amount', 'Uses Left', 'Status', 'Updated'],
  Ledger: ['ID', 'Date', 'Kind', 'Fund', 'Category', 'Description', 'Amount', 'Party', 'Mode', 'Reference', 'Status', 'Created By'],
  Invoices: ['Number', 'Date', 'To', 'Email', 'GSTIN', 'Description', 'Amount', 'Tax Rate', 'Tax', 'Total', 'Source', 'Status'],
  Visits: ['ID', 'Date', 'Chapter', 'Visitor', 'Business', 'Host', 'Scores', 'Notes', 'Status', 'Token']
};

var CHUNK_SIZE = 45000;               // a Sheets cell holds at most 50,000 characters
var RUN_LIMIT_MS = 4.5 * 60 * 1000;   // stay under the 6-minute Apps Script limit
var MAX_ATTACHMENT_CHARS = 4300000;   // about 3 MB of files
var EMAIL_RE = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
var MAX_ISSUE_CHARS = 4000000;        // one published newsletter with its photos
var SESSION_SECONDS = 6 * 60 * 60;    // admin stays signed in for 6 hours after the last action
var MAX_LOGIN_FAILS = 5;
var LOCKOUT_SECONDS = 15 * 60;
var TIME_ZONE = 'Asia/Kolkata';
var MONTH3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ---------------- Entry points ---------------- */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('BNI Newsletter')
    .addItem('Open admin panel', 'openComposer')
    .addItem('New admin password', 'newAdminPassword')
    .addToUi();
}

function doGet(e) {
  var wanted = String((e && e.parameter && e.parameter.page) || '').toLowerCase();
  var views = {
    '': { file: 'Site', title: 'BNI Kutch' },              // the region website
    news: { file: 'Home', title: 'BNI Kutch Newsletter' },  // the published newsletters
    portal: { file: 'Portal', title: 'BNI Kutch Member Portal' },
    admin: { file: 'Index', title: 'BNI Kutch Admin Panel' }
  };
  var view = views[wanted] || views[''];
  var page = HtmlService.createHtmlOutputFromFile(view.file)
    .setTitle(view.title)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  // the website and the newsletters may be shown inside your own website; the portal and the admin panel may not
  if (view.file === 'Site' || view.file === 'Home') page.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  return page;
}

function openComposer() {
  var html = HtmlService.createHtmlOutputFromFile('Index').setWidth(1400).setHeight(850);
  SpreadsheetApp.getUi().showModalDialog(html, 'BNI Kutch Newsletter Admin');
}

/** Run once from the Apps Script editor. Creates the tabs and your first admin password. */
function setup() {
  ensureSchema_();
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('HOME')) props.setProperty('HOME', JSON.stringify({ code: randomText_(6), url: '' }));
  if (!props.getProperty('ADMIN_HASH')) {
    var password = randomPassword_();
    setPassword_(password);
    console.log('YOUR ADMIN PASSWORD: ' + password + '   (write it down; you can change it in the admin panel)');
  } else {
    console.log('Ready. Forgot the admin password? In the Google Sheet choose BNI Newsletter > New admin password.');
  }
  if (!loadBlob_('region')) {
    saveBlob_('region', JSON.stringify(regionDefaults_()));
    console.log('Region website: open <web app link> to see it, and the Region tab in the admin panel to fill it in.');
  }
  return 'Ready';
}

/** BNI Newsletter menu in the Google Sheet. getUi() works only there, never from the web page. */
function newAdminPassword() {
  var ui = SpreadsheetApp.getUi();
  var password = randomPassword_();
  setPassword_(password);
  ui.alert('Your new admin password', password + '\n\nWrite it down. You can change it in the admin panel.', ui.ButtonSet.OK);
}

/* ---------------- Members' home page (open to everyone) ---------------- */

/** request: { code: member code, issue: id of one newsletter } */
function getHome(request) {
  request = request || {};
  var settings = homeSettings_();
  var url = appUrl_();
  var out = { adminUrl: url ? url + '?page=admin' : '' };
  if (settings.code && String(request.code || '').trim().toLowerCase() !== settings.code.toLowerCase()) {
    out.locked = true;
    out.wrongCode = !!request.code;
    return out;
  }
  var issues = listIssues_(false);
  var chosen = issues.filter(function (i) { return i.id === request.issue; })[0];
  out.missing = !!request.issue && !chosen;
  chosen = chosen || issues[0];
  out.issues = issues.map(function (i) { return { id: i.id, title: i.title, label: i.label, summary: i.summary, date: i.date }; });
  out.issue = chosen ? { id: chosen.id, title: chosen.title, date: chosen.date, html: issueHtml_(chosen.id) } : null;
  return out;
}

/* ---------------- Admin sign-in ---------------- */

function login(password) {
  return withLock_(function () {
    var cache = CacheService.getScriptCache();
    var fails = Number(cache.get('login-fails') || 0);
    if (fails >= MAX_LOGIN_FAILS) {
      throw new Error('Too many wrong passwords. Wait 15 minutes, or choose BNI Newsletter > New admin password in your Google Sheet.');
    }
    var props = PropertiesService.getScriptProperties();
    var hash = props.getProperty('ADMIN_HASH');
    if (!hash) throw new Error('No admin password yet. Run setup once in Apps Script.');
    if (hashPassword_(password, props.getProperty('ADMIN_SALT')) !== hash) {
      cache.put('login-fails', String(fails + 1), LOCKOUT_SECONDS);
      throw new Error('Wrong password.');
    }
    cache.remove('login-fails');
    return { token: newSession_() };
  });
}

function logout(token) {
  CacheService.getScriptCache().remove('session:' + String(token || '').slice(0, 100));
  return true;
}

/** The only door to the admin functions. */
function admin(token, action, args) {
  requireSession_(token);
  if (!Object.prototype.hasOwnProperty.call(ADMIN_ACTIONS, action)) throw new Error('Unknown action.');
  return ADMIN_ACTIONS[action].apply(null, args || []);
}

var ADMIN_ACTIONS = {
  getAppData: getAppData_, getStatus: getStatus_,
  addMembers: addMembers_, updateMember: updateMember_, setMemberActive: setMemberActive_, removeMember: removeMember_,
  saveDraft: saveDraft_, sendTest: sendTest_, startCampaign: startCampaign_, processQueue: processQueue_,
  sendNow: sendNow_, cancelCampaign: cancelCampaign_, getContent: getContent_, saveBirthdaySettings: saveBirthdaySettings_,
  publishIssue: publishIssue_, getIssueForEdit: getIssueForEdit_, removeIssue: removeIssue_,
  saveHomeSettings: saveHomeSettings_, changePassword: changePassword_
};

function requireSession_(token) {
  var cache = CacheService.getScriptCache();
  var key = 'session:' + String(token || '').slice(0, 100);
  var epoch = token ? cache.get(key) : null;
  if (!epoch || epoch !== sessionEpoch_()) throw new Error('LOGIN_REQUIRED');
  cache.put(key, epoch, SESSION_SECONDS);
}

function newSession_() {
  var token = Utilities.getUuid();
  CacheService.getScriptCache().put('session:' + token, sessionEpoch_(), SESSION_SECONDS);
  return token;
}

/** Changes whenever the password changes, which signs everyone out. */
function sessionEpoch_() {
  return PropertiesService.getScriptProperties().getProperty('SESSION_EPOCH');
}

function setPassword_(password) {
  var props = PropertiesService.getScriptProperties();
  var salt = Utilities.getUuid();
  props.setProperty('ADMIN_SALT', salt);
  props.setProperty('ADMIN_HASH', hashPassword_(password, salt));
  props.setProperty('SESSION_EPOCH', Utilities.getUuid());
  CacheService.getScriptCache().remove('login-fails');
}

/** Only this scrambled form of the password is kept. */
function hashPassword_(password, salt) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    salt + '|' + String(password || '').trim(), Utilities.Charset.UTF_8);
  return Utilities.base64Encode(bytes);
}

function changePassword_(current, next) {
  return withLock_(function () {
    var props = PropertiesService.getScriptProperties();
    if (hashPassword_(current, props.getProperty('ADMIN_SALT')) !== props.getProperty('ADMIN_HASH')) {
      throw new Error('The current password is not right.');
    }
    if (String(next || '').trim().length < 8) throw new Error('Use at least 8 characters for the new password.');
    setPassword_(next);
    return { token: newSession_() };
  });
}

function randomText_(length) {
  return Utilities.getUuid().replace(/-/g, '').slice(0, length);
}

function randomPassword_() {
  var t = randomText_(10);
  return 'bni-' + t.slice(0, 5) + '-' + t.slice(5);
}

/* ---------------- Admin: members, drafts, sending ---------------- */

function getAppData_() {
  ensureSchema_();
  return {
    members: readMembers_(),
    me: Session.getEffectiveUser().getEmail(),
    quota: MailApp.getRemainingDailyQuota(),
    draft: loadBlob_('draft'),
    campaigns: listCampaigns_(),
    birthday: birthdaySettings_(),
    sheetUrl: getSpreadsheet_().getUrl(),
    home: homeInfo_(),
    issues: listIssues_(true),
    region: regionAdmin_()
  };
}

function getStatus_() {
  return { quota: MailApp.getRemainingDailyQuota(), campaigns: listCampaigns_(), members: readMembers_(), issues: listIssues_(true) };
}

/** Adds new members. Anyone already on the list is updated with the new details instead. */
function addMembers_(list) {
  return withLock_(function () {
    var cols = memberColumns_();
    var sheet = sheet_(SHEET_MEMBERS);
    var byEmail = {};
    readMembers_().forEach(function (m) { byEmail[m.email.toLowerCase()] = m; });
    var add = [];
    var updated = 0;
    var duplicates = 0;
    var invalid = [];
    (list || []).forEach(function (m) {
      var match = String(m.email || '').match(EMAIL_RE);
      if (!match) { invalid.push(String(m.email || m.name || '')); return; }
      var email = match[0];
      var key = email.toLowerCase();
      var details = {
        name: clean_(m.name), chapter: clean_(m.chapter),
        category: clean_(m.category), birthday: birthdayText_(clean_(m.birthday))
      };
      var old = byEmail[key];
      if (old) {
        var changes = old.isNew ? [] : Object.keys(details).filter(function (k) {
          return details[k] && details[k] !== old[k] && cols[k] >= 0;
        });
        if (!changes.length) { duplicates++; return; }
        changes.forEach(function (k) {
          sheet.getRange(old.row, cols[k] + 1).setValue(details[k]);
          old[k] = details[k];
        });
        updated++;
        return;
      }
      byEmail[key] = { isNew: true };
      var row = [];
      for (var i = 0; i < cols.width; i++) row.push('');
      row[cols.email] = email;
      row[cols.active] = 'Yes';
      Object.keys(details).forEach(function (k) { row[cols[k]] = details[k]; });
      add.push(row);
    });
    append_(SHEET_MEMBERS, add);
    return { added: add.length, updated: updated, duplicates: duplicates, invalid: invalid, members: readMembers_() };
  });
}

function updateMember_(oldEmail, m) {
  return withLock_(function () {
    var match = String(m.email || '').match(EMAIL_RE);
    if (!match) throw new Error('Enter a valid email address.');
    var oldKey = String(oldEmail).toLowerCase();
    var newKey = match[0].toLowerCase();
    var members = readMembers_();
    if (newKey !== oldKey && members.some(function (x) { return x.email.toLowerCase() === newKey; })) {
      throw new Error('Another member already has that email address.');
    }
    var cols = memberColumns_();
    var sheet = sheet_(SHEET_MEMBERS);
    var details = {
      name: clean_(m.name), email: match[0], chapter: clean_(m.chapter),
      category: clean_(m.category), birthday: birthdayText_(clean_(m.birthday)),
      phone: clean_(m.phone).slice(0, 30), company: clean_(m.company).slice(0, 120),
      website: clean_(m.website).slice(0, 200), about: String(m.about || '').trim().slice(0, 600),
      role: /leader|president|director|admin/i.test(String(m.role || '')) ? 'Leader' : 'Member',
      directory: m.directory === 'Yes' || m.directory === true ? 'Yes' : 'No'
    };
    // a form that does not show these fields must leave them as they are
    if (m.role === undefined) delete details.role;
    if (m.directory === undefined) delete details.directory;
    members.filter(function (x) { return x.email.toLowerCase() === oldKey; }).forEach(function (x) {
      Object.keys(details).forEach(function (k) {
        if (cols[k] >= 0) sheet.getRange(x.row, cols[k] + 1).setValue(details[k]);
      });
    });
    return readMembers_();
  });
}

function setMemberActive_(email, active) {
  return withLock_(function () {
    var cols = memberColumns_();
    var sheet = sheet_(SHEET_MEMBERS);
    readMembers_().forEach(function (m) {
      if (m.email.toLowerCase() === String(email).toLowerCase()) {
        sheet.getRange(m.row, cols.active + 1).setValue(active ? 'Yes' : 'No');
      }
    });
    return readMembers_();
  });
}

function removeMember_(email) {
  return withLock_(function () {
    var sheet = sheet_(SHEET_MEMBERS);
    readMembers_()
      .filter(function (m) { return m.email.toLowerCase() === String(email).toLowerCase(); })
      .reverse()
      .forEach(function (m) { deleteRows_(sheet, m.row, 1); });
    return readMembers_();
  });
}

function saveDraft_(json) {
  return withLock_(function () {
    saveBlob_('draft', String(json));
    return true;
  });
}

function sendTest_(msg) {
  var to = String(msg.to || '').trim();
  if (!EMAIL_RE.test(to)) throw new Error('Enter a valid email address for the test.');
  if (MailApp.getRemainingDailyQuota() < 1) {
    throw new Error('Today\'s Google sending limit is used up. Please try again tomorrow.');
  }
  checkAttachments_(msg.attachments);
  var link = memberLink_('');
  msg.html = withOnlineLink_(msg.html, escapeHtml_(link));
  msg.text = withOnlineLink_(msg.text, link);
  deliver_(msg, to, msg.previewName || 'Member', toFiles_(msg), '[TEST] ');
  return { quota: MailApp.getRemainingDailyQuota() };
}

/**
 * Creates the recipient queue. Without msg.sendAt the page starts sending at once;
 * with it, resumeSending sends at that time.
 */
function startCampaign_(msg) {
  if (!String(msg.subject || '').trim()) throw new Error('Please add a subject line first.');
  checkAttachments_(msg.attachments);
  var sendAt = '';
  if (msg.sendAt) {
    var when = new Date(msg.sendAt);
    if (isNaN(when.getTime()) || when.getTime() < Date.now() + 60000) {
      throw new Error('Choose a date and time in the future.');
    }
    sendAt = when.toISOString();
  }
  return withLock_(function () {
    var chapter = msg.chapter && msg.chapter !== '*' ? msg.chapter : '';
    var seen = {};
    var list = [];
    var skipped = 0;
    readMembers_().forEach(function (m) {
      if (!m.active) return;
      if (chapter && m.chapter !== chapter) return;
      if (!m.valid) { skipped++; return; }
      var key = m.email.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      list.push(m);
    });
    if (!list.length) throw new Error('No active members with a valid email address in this selection.');

    var issueId = msg.publish ? saveIssue_(msg.web, msg.issueId, sendAt || new Date().toISOString()) : '';
    var link = issueId ? memberLink_(issueId) : '';

    var id = 'NL-' + Utilities.formatDate(new Date(), TIME_ZONE, 'yyyyMMdd-HHmmss') +
      '-' + Math.floor(Math.random() * 1000);
    saveBlob_(id, JSON.stringify({
      subject: msg.subject, html: withOnlineLink_(msg.html, escapeHtml_(link)), text: withOnlineLink_(msg.text, link), images: msg.images,
      attachments: msg.attachments, senderName: msg.senderName, replyTo: msg.replyTo
    }));
    if (msg.content) saveBlob_('content:' + id, String(msg.content));
    var status = sendAt ? 'Scheduled' : 'Sending';
    append_(SHEET_CAMPAIGNS, [[id, now_(), clean_(msg.subject), chapter || 'All members', String(list.length), status, sendAt, issueId]]);
    append_(SHEET_OUTBOX, list.map(function (m) { return [id, m.name, m.email, 'Pending', '', '']; }));
    ensureTrigger_();
    return { id: id, total: list.length, skipped: skipped, status: status, quota: MailApp.getRemainingDailyQuota(),
      issueId: issueId, issues: listIssues_(true) };
  });
}

/** Sends the next few emails of a campaign and reports progress. */
function processQueue_(id, max) {
  return processCampaign_(id, max || 10, Date.now() + RUN_LIMIT_MS);
}

/** Sends a scheduled newsletter straight away. */
function sendNow_(id) {
  return withLock_(function () {
    var campaign = findCampaign_(id);
    if (campaign && campaign.status === 'Scheduled') {
      setCampaignStatus_(id, 'Sending');
      showIssueNow_(campaign.issueId);
    }
    return progress_(id);
  });
}

function cancelCampaign_(id) {
  return withLock_(function () {
    var sheet = sheet_(SHEET_OUTBOX);
    rows_(SHEET_OUTBOX).forEach(function (r, i) {
      if (r[0] === id && r[3] === 'Pending') sheet.getRange(i + 2, 4).setValue('Cancelled');
    });
    setCampaignStatus_(id, 'Cancelled');
    var campaign = findCampaign_(id);
    if (campaign) dropHiddenIssue_(campaign.issueId);
    deleteBlob_(id);
    return listCampaigns_();
  });
}

/** Text of an earlier newsletter, so it can be copied into the editor. */
function getContent_(id) {
  return loadBlob_('content:' + id);
}

function saveBirthdaySettings_(settings) {
  return withLock_(function () {
    saveBlob_('birthday', JSON.stringify(settings));
    removeTriggers_('sendBirthdayWishes');
    if (settings.on) {
      ScriptApp.newTrigger('sendBirthdayWishes').timeBased()
        .atHour(9).everyDays(1).inTimezone(TIME_ZONE).create();
    }
    return birthdaySettings_();
  });
}

/* ---------------- Run by Google on a timer ---------------- */

/** Every 10 minutes, only while a newsletter or a birthday wish is still waiting to go out. */
function resumeSending(e) {
  if (fromTimer_(e)) resumeSending_();
}

function resumeSending_() {
  var deadline = Date.now() + RUN_LIMIT_MS;
  // birthday wishes that had to wait because the day's limit was used up
  if (Number(Utilities.formatDate(new Date(), TIME_ZONE, 'H')) >= 9) sendBirthdayWishes_();
  listCampaigns_().reverse().forEach(function (c) { // oldest first
    if (c.status === 'Scheduled' && Date.parse(c.sendAt) <= Date.now()) {
      sendNow_(c.id);
      c.status = 'Sending';
    }
    if (c.status !== 'Sending') return;
    var waitingBefore = Infinity;
    while (Date.now() < deadline && MailApp.getRemainingDailyQuota() > 0) {
      // small batches, so you can still save, add members or cancel while it runs
      var p = processCampaign_(c.id, 20, deadline);
      if (p.busy || p.status !== 'Sending' || p.pending >= waitingBefore) break;
      waitingBefore = p.pending;
    }
  });
  withLock_(function () {
    var waiting = PropertiesService.getScriptProperties().getProperty('BIRTHDAY_WAITING') === today_() ||
      listCampaigns_().some(function (c) { return c.status === 'Sending' || c.status === 'Scheduled'; });
    if (!waiting) removeTriggers_('resumeSending');
  });
}

/** Every morning: a birthday email to each member whose birthday is today. */
function sendBirthdayWishes(e) {
  if (fromTimer_(e)) sendBirthdayWishes_();
}

function sendBirthdayWishes_() {
  var settings = JSON.parse(loadBlob_('birthday') || 'null');
  if (!settings || !settings.on) {
    PropertiesService.getScriptProperties().deleteProperty('BIRTHDAY_WAITING');
    return 0;
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(2 * 60 * 1000)) {
    retryWishesLater_();
    return 0;
  }
  try {
    return wishToday_(settings);
  } finally {
    lock.releaseLock();
  }
}

function wishToday_(settings) {
  var today = today_();
  var year = Number(today.slice(0, 4));
  var month = Number(today.slice(5, 7));
  var day = Number(today.slice(8, 10));
  var leapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

  var props = PropertiesService.getScriptProperties();
  var log = JSON.parse(props.getProperty('BIRTHDAY_LOG') || '{}');
  if (log.date !== today) log = { date: today, sent: [] };

  var files = toFiles_(settings);
  var count = 0;
  var waiting = false;
  readMembers_().forEach(function (m) {
    var b = parseBirthday_(m.birthday);
    if (!m.active || !m.valid || !b) return;
    var isToday = b.m === month && b.d === day;
    var leapBaby = !leapYear && month === 2 && day === 28 && b.m === 2 && b.d === 29;
    if (!isToday && !leapBaby) return;
    var key = m.email.toLowerCase();
    if (log.sent.indexOf(key) >= 0) return;
    if (MailApp.getRemainingDailyQuota() < 1) { waiting = true; return; }
    try {
      deliver_(settings, m.email, m.name, files, '');
      count++;
    } catch (e) {
      if (/too many times|quota/i.test(String(e.message))) { waiting = true; return; }
      console.warn('Birthday email to ' + m.email + ' failed: ' + e.message);
    }
    log.sent.push(key);
    props.setProperty('BIRTHDAY_LOG', JSON.stringify(log));
  });
  if (waiting) retryWishesLater_();
  else props.deleteProperty('BIRTHDAY_WAITING');
  return count;
}

/** Keeps the 10-minute timer running until the rest of today's wishes have gone. */
function retryWishesLater_() {
  PropertiesService.getScriptProperties().setProperty('BIRTHDAY_WAITING', today_());
  var running = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'resumeSending'; });
  if (!running) ScriptApp.newTrigger('resumeSending').timeBased().everyMinutes(10).create();
}

/* ---------------- Sending ---------------- */

function processCampaign_(id, max, deadline) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    var busy = progress_(id);
    busy.busy = true;
    return busy;
  }
  try {
    var campaign = findCampaign_(id);
    if (!campaign || campaign.status !== 'Sending') return progress_(id);
    var msg = JSON.parse(loadBlob_(id));
    var files = toFiles_(msg);
    var stillActive = {};
    readMembers_().forEach(function (m) { if (m.active) stillActive[m.email.toLowerCase()] = true; });
    var sheet = sheet_(SHEET_OUTBOX);
    var rows = rows_(SHEET_OUTBOX);
    var done = 0;
    for (var i = 0; i < rows.length && done < max && Date.now() < deadline; i++) {
      if (rows[i][0] !== id || rows[i][3] !== 'Pending') continue;
      var status = 'Sent';
      var error = '';
      if (!stillActive[String(rows[i][2]).toLowerCase()]) {
        status = 'Skipped'; // removed or switched off after the newsletter was queued
      } else {
        if (MailApp.getRemainingDailyQuota() < 1) break;
        try {
          deliver_(msg, rows[i][2], rows[i][1], files, '');
        } catch (e) {
          if (/too many times|quota/i.test(String(e.message))) break; // keep as Pending, retry later
          status = 'Failed';
          error = String(e.message).slice(0, 300);
        }
      }
      sheet.getRange(i + 2, 4, 1, 3).setValues([[status, now_(), error]]);
      SpreadsheetApp.flush(); // record at once, so nobody is emailed twice
      done++;
    }
    var progress = progress_(id);
    if (progress.pending === 0) {
      setCampaignStatus_(id, 'Completed');
      deleteBlob_(id);
      progress.status = 'Completed';
    }
    return progress;
  } finally {
    lock.releaseLock();
  }
}

function deliver_(msg, to, name, files, subjectPrefix) {
  var person = String(name || '').trim() || 'Member';
  var options = {
    to: to,
    subject: (subjectPrefix || '') + fill_(msg.subject, person),
    htmlBody: fill_(msg.html, escapeHtml_(person)),
    body: fill_(msg.text, person),
    name: msg.senderName || 'BNI Kutch'
  };
  if (msg.replyTo && EMAIL_RE.test(msg.replyTo)) options.replyTo = msg.replyTo;
  if (Object.keys(files.inline).length) options.inlineImages = files.inline;
  if (files.attachments.length) options.attachments = files.attachments;
  MailApp.sendEmail(options);
}

function fill_(template, name) {
  return String(template || '').replace(/\{name\}/gi, function () { return name; });
}

function escapeHtml_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Turns the pictures and files sent by the page (data URLs) into email parts. */
function toFiles_(msg) {
  var inline = {};
  Object.keys(msg.images || {}).forEach(function (key) {
    var m = String(msg.images[key]).match(/^data:(image\/(png|jpeg|gif));base64,(.+)$/);
    if (!m) return;
    var ext = m[2] === 'jpeg' ? 'jpg' : m[2];
    inline[key] = Utilities.newBlob(Utilities.base64Decode(m[3]), m[1], key + '.' + ext);
  });
  var attachments = (msg.attachments || []).map(function (a) {
    var data = String(a.data);
    var type = data.slice(5, data.indexOf(';')) || 'application/octet-stream';
    var bytes = Utilities.base64Decode(data.slice(data.indexOf(',') + 1));
    return Utilities.newBlob(bytes, type, String(a.name));
  });
  return { inline: inline, attachments: attachments };
}

function checkAttachments_(list) {
  var size = (list || []).reduce(function (n, a) { return n + String(a.data).length; }, 0);
  if (size > MAX_ATTACHMENT_CHARS) throw new Error('Attached files must be 3 MB or smaller in total.');
}

/* ---------------- Campaign history ---------------- */

function progress_(id) {
  var p = { id: id, total: 0, sent: 0, failed: 0, pending: 0, skipped: 0, errors: [] };
  rows_(SHEET_OUTBOX).forEach(function (r) {
    if (r[0] !== id) return;
    p.total++;
    if (r[3] === 'Sent') p.sent++;
    else if (r[3] === 'Pending') p.pending++;
    else if (r[3] === 'Failed') {
      p.failed++;
      if (p.errors.length < 10) p.errors.push(r[2] + ': ' + r[5]);
    } else p.skipped++;
  });
  var campaign = findCampaign_(id);
  p.status = campaign ? campaign.status : 'Unknown';
  p.quota = MailApp.getRemainingDailyQuota();
  return p;
}

function listCampaigns_() {
  var counts = {};
  rows_(SHEET_OUTBOX).forEach(function (r) {
    var c = counts[r[0]] || (counts[r[0]] = { Sent: 0, Failed: 0, Pending: 0 });
    c[r[3]] = (c[r[3]] || 0) + 1;
  });
  var reusable = {};
  var store = sheet_(SHEET_STORE);
  if (store.getLastRow() > 1) {
    store.getRange(2, 1, store.getLastRow() - 1, 1).getValues().forEach(function (r) { reusable[r[0]] = true; });
  }
  return rows_(SHEET_CAMPAIGNS).filter(function (r) { return r[0]; }).map(function (r) {
    var c = counts[r[0]] || {};
    return {
      id: String(r[0]), created: String(r[1]), subject: String(r[2]), audience: String(r[3]),
      total: Number(r[4]) || 0, status: String(r[5]), sendAt: String(r[6] || ''),
      issueId: String(r[7] || ''), sent: c.Sent || 0, failed: c.Failed || 0, pending: c.Pending || 0,
      reusable: !!reusable['content:' + r[0]]
    };
  }).reverse(); // newest first
}

function findCampaign_(id) {
  var rows = rows_(SHEET_CAMPAIGNS);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][0] === id) return { row: i + 2, status: String(rows[i][5]), issueId: String(rows[i][7] || '') };
  }
  return null;
}

function setCampaignStatus_(id, status) {
  var campaign = findCampaign_(id);
  if (campaign) sheet_(SHEET_CAMPAIGNS).getRange(campaign.row, 6).setValue(status);
}

/* ---------------- Published newsletters (the home page) ---------------- */

/** "Publish": show the newsletter on the home page now, or update the one that is there. */
function publishIssue_(msg) {
  return withLock_(function () {
    var id = saveIssue_(msg.web, msg.issueId, new Date().toISOString());
    return { id: id, issues: listIssues_(true) };
  });
}

/**
 * One row per newsletter. It appears on the home page at 'when' (the time it is published or
 * emailed). An update never hides something members can already see.
 */
function saveIssue_(web, issueId, when) {
  if (!web || !web.html || !String(web.title || '').trim()) throw new Error('Add a subject line before publishing.');
  var data = JSON.stringify({ html: String(web.html), images: web.images || {}, content: String(web.content || '') });
  if (data.length > MAX_ISSUE_CHARS) throw new Error('This newsletter is too large for the home page. Please use fewer photos.');

  var sheet = sheet_(SHEET_ISSUES);
  var found = findIssue_(issueId);
  var id = found ? found.id
    : 'IS-' + Utilities.formatDate(new Date(), TIME_ZONE, 'yyyyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 1000);
  var from = found && Date.parse(found.visibleFrom) <= Date.parse(when) ? found.visibleFrom : when;
  var row = [id, from, clean_(web.title), clean_(web.label), clean_(web.summary), now_()]
    .concat(chunks_(data).map(function (c) { return '~' + c; }));

  var at = found ? found.row : sheet.getLastRow() + 1;
  if (at > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 1);
  if (row.length > sheet.getMaxColumns()) sheet.insertColumnsAfter(sheet.getMaxColumns(), row.length - sheet.getMaxColumns());
  while (row.length < sheet.getMaxColumns()) row.push(''); // clears what a longer earlier version left
  sheet.getRange(at, 1, 1, row.length).setNumberFormat('@').setValues([row]);
  return id;
}

function findIssue_(id) {
  var rows = id ? rows_(SHEET_ISSUES) : [];
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][0] === id) return { id: id, row: i + 2, visibleFrom: String(rows[i][1]) };
  }
  return null;
}

/** Newest first. Without 'all', only those whose time has come. */
function listIssues_(all) {
  return rows_(SHEET_ISSUES)
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      var from = String(r[1]);
      var time = Date.parse(from);
      return {
        id: String(r[0]), visibleFrom: from, title: String(r[2]), label: String(r[3]), summary: String(r[4]),
        date: time ? Utilities.formatDate(new Date(time), TIME_ZONE, 'dd MMM yyyy') : '',
        visible: time <= Date.now()
      };
    })
    .filter(function (i) { return all || i.visible; })
    .sort(function (a, b) { return Date.parse(b.visibleFrom) - Date.parse(a.visibleFrom); });
}

function readIssue_(id) {
  var found = findIssue_(id);
  if (!found) return null;
  var sheet = sheet_(SHEET_ISSUES);
  var cells = sheet.getRange(found.row, 1, 1, sheet.getLastColumn()).getValues()[0].slice(HEADERS.Issues.length);
  return JSON.parse(cells.map(function (c) { return String(c).slice(1); }).join(''));
}

/** The newsletter as a web page, with its photos put back in place. */
function issueHtml_(id) {
  var data = readIssue_(id);
  if (!data) return '';
  return data.html.replace(/cid:([a-z0-9]+)/g, function (all, key) {
    var photo = String(data.images[key] || '');
    return /^data:image\/(png|jpeg|gif);base64,[A-Za-z0-9+\/=]+$/.test(photo) ? photo : all;
  });
}

function getIssueForEdit_(id) {
  var data = readIssue_(id);
  if (!data) throw new Error('That newsletter is no longer on the home page.');
  return { content: data.content, images: data.images };
}

function removeIssue_(id) {
  return withLock_(function () {
    var found = findIssue_(id);
    if (found) deleteRows_(sheet_(SHEET_ISSUES), found.row, 1);
    return listIssues_(true);
  });
}

function showIssueNow_(id) {
  var found = findIssue_(id);
  if (found && Date.parse(found.visibleFrom) > Date.now()) {
    sheet_(SHEET_ISSUES).getRange(found.row, 2).setValue(new Date().toISOString());
  }
}

/** A cancelled newsletter that was never shown should not appear on the home page later. */
function dropHiddenIssue_(id) {
  var found = findIssue_(id);
  if (!found || !(Date.parse(found.visibleFrom) > Date.now())) return;
  var stillWanted = listCampaigns_().some(function (c) { return c.issueId === id && c.status !== 'Cancelled'; });
  if (!stillWanted) deleteRows_(sheet_(SHEET_ISSUES), found.row, 1);
}

/* ---------------- Home page settings and links ---------------- */

function homeSettings_() {
  var s = JSON.parse(PropertiesService.getScriptProperties().getProperty('HOME') || '{}');
  return { code: String(s.code || ''), url: String(s.url || '') };
}

function homeInfo_() {
  var settings = homeSettings_();
  var url = appUrl_();
  return { code: settings.code, url: settings.url || url, adminUrl: url ? url + '?page=admin' : '' };
}

function saveHomeSettings_(s) {
  var code = String(s.code || '').trim().slice(0, 40);
  var url = String(s.url || '').trim();
  if (url === appUrl_()) url = ''; // the automatic link: follow it if it ever changes
  if (url && !/^https:\/\/\S+$/i.test(url)) throw new Error('The home page link must start with https://');
  PropertiesService.getScriptProperties().setProperty('HOME', JSON.stringify({ code: code, url: url }));
  return homeInfo_();
}

/** The deployed web app link. A "/dev" test link only works for you, so it is never used. */
function appUrl_() {
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { /* not deployed yet */ }
  return /\/dev$/.test(url) ? '' : url;
}

/** The link members get: the home page, on one newsletter if an id is given. */
function memberLink_(issueId) {
  var settings = homeSettings_();
  var base = settings.url || appUrl_();
  if (!base) return '';
  var query = ['page=news'];
  if (issueId) query.push('issue=' + encodeURIComponent(issueId));
  if (settings.code) query.push('code=' + encodeURIComponent(settings.code));
  return query.length ? base + (base.indexOf('?') < 0 ? '?' : '&') + query.join('&') : base;
}

/** The email marks its "read online" line; it stays only when there is a link to give. */
function withOnlineLink_(text, link) {
  text = String(text || '');
  if (!link) return text.replace(/\[\[online\]\][\s\S]*?\[\[\/online\]\]\n?/g, '');
  return text.replace(/\[\[\/?online\]\]/g, '').replace(/\{online\}/g, function () { return link; });
}

/* ---------------- Members ---------------- */

/** Finds member columns by their heading, so extra columns you add are left alone. */
function memberColumns_() {
  var sheet = sheet_(SHEET_MEMBERS);
  var width = Math.max(sheet.getLastColumn(), 1);
  var headings = sheet.getRange(1, 1, 1, width).getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
  var names = { name: 'name', email: 'email', chapter: 'chapter', category: 'business category', active: 'active',
    birthday: 'birthday', phone: 'phone', company: 'company', website: 'website', about: 'about',
    role: 'role', directory: 'directory' };
  var cols = { width: width };
  Object.keys(names).forEach(function (k) { cols[k] = headings.indexOf(names[k]); });
  if (cols.email < 0) throw new Error('The Members tab needs a column headed "Email".');
  return cols;
}

function readMembers_() {
  var cols = memberColumns_();
  var sheet = sheet_(SHEET_MEMBERS);
  var last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, cols.width).getValues().map(function (r, i) {
    function cell(k) { return cols[k] >= 0 ? r[cols[k]] : ''; }
    var match = String(cell('email')).match(EMAIL_RE);
    return {
      row: i + 2,
      name: String(cell('name')).trim(),
      email: match ? match[0] : String(cell('email')).trim(),
      valid: !!match,
      chapter: String(cell('chapter')).trim(),
      category: String(cell('category')).trim(),
      birthday: birthdayText_(cell('birthday')),
      phone: String(cell('phone')).trim(),
      company: String(cell('company')).trim(),
      website: String(cell('website')).trim(),
      about: String(cell('about')).trim(),
      role: /leader|president|director|admin/i.test(String(cell('role'))) ? 'Leader' : 'Member',
      directory: /^\s*(yes|y|true|1)\s*$/i.test(String(cell('directory'))) ? 'Yes' : 'No',
      active: !/^\s*(no|n|false|0|inactive)\s*$/i.test(String(cell('active')))
    };
  }).filter(function (m) { return m.name || m.email; });
}

/** Reads 15-08, 15/08/1985, 15 Aug, Aug 15 or 1985-08-15 (day before month, as written in India). */
function parseBirthday_(value) {
  var s = String(value || '').trim().toLowerCase();
  var m, d, mo;
  if ((m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/))) { mo = +m[2]; d = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[-./](\d{1,2})([-./]\d{2,4})?$/))) { d = +m[1]; mo = +m[2]; }
  else if ((m = s.match(/^(\d{1,2})(st|nd|rd|th)?[\s\-./]*([a-z]{3,9})\.?([\s\-,./]*\d{2,4})?$/))) { d = +m[1]; mo = monthNumber_(m[3]); }
  else if ((m = s.match(/^([a-z]{3,9})\.?[\s\-./]*(\d{1,2})(st|nd|rd|th)?([\s,\-]+\d{2,4})?$/))) { mo = monthNumber_(m[1]); d = +m[2]; }
  else return null;
  var longest = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= longest ? { d: d, m: mo } : null;
}

function monthNumber_(word) {
  var short = word.slice(0, 3);
  for (var i = 0; i < 12; i++) if (MONTH3[i].toLowerCase() === short) return i + 1;
  return 0;
}

/** Birthdays are kept as "15-Aug": day and month only, never the year. */
function birthdayText_(value) {
  if (value instanceof Date) {
    var zone = getSpreadsheet_().getSpreadsheetTimeZone();
    return Utilities.formatDate(value, zone, 'd') + '-' + MONTH3[Number(Utilities.formatDate(value, zone, 'M')) - 1];
  }
  var b = parseBirthday_(value);
  return b ? b.d + '-' + MONTH3[b.m - 1] : String(value || '').trim();
}

function birthdaySettings_() {
  var s = JSON.parse(loadBlob_('birthday') || 'null');
  return { on: !!(s && s.on), message: s ? String(s.message || '') : '' };
}

/* ---------------- Sheet helpers ---------------- */

function ensureSchema_() {
  var ss = getSpreadsheet_();
  Object.keys(HEADERS).forEach(function (name) {
    ensureSheet_(ss, name);
    addMissingColumns_(ss, name); // a newer version may have added columns
  });
}

function getSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) {
    if (props.getProperty('SPREADSHEET_ID') !== ss.getId()) props.setProperty('SPREADSHEET_ID', ss.getId());
    return ss;
  }
  var id = props.getProperty('SPREADSHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  ss = SpreadsheetApp.create('BNI Kutch Newsletter');
  props.setProperty('SPREADSHEET_ID', ss.getId());
  return ss;
}

function ensureSheet_(ss, name) {
  var sheet = ss.getSheetByName(name);
  if (sheet) return sheet;
  sheet = ss.insertSheet(name);
  var headers = HEADERS[name];
  sheet.getRange(1, 1, sheet.getMaxRows(), headers.length).setNumberFormat('@'); // keep everything as text
  styleHeading_(sheet.getRange(1, 1, 1, headers.length).setValues([headers]));
  sheet.setFrozenRows(1);
  if (name === SHEET_STORE) sheet.hideSheet();
  return sheet;
}

/** Adds columns introduced by newer versions to sheets made by older ones. */
function addMissingColumns_(ss, name) {
  var sheet = ss.getSheetByName(name);
  var width = sheet.getLastColumn();
  var have = width ? sheet.getRange(1, 1, 1, width).getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); }) : [];
  HEADERS[name].forEach(function (heading) {
    if (have.indexOf(heading.toLowerCase()) >= 0) return;
    have.push(heading.toLowerCase());
    var col = have.length;
    if (col > sheet.getMaxColumns()) sheet.insertColumnAfter(sheet.getMaxColumns());
    sheet.getRange(1, col, sheet.getMaxRows(), 1).setNumberFormat('@');
    styleHeading_(sheet.getRange(1, col).setValue(heading));
  });
}

function styleHeading_(range) {
  range.setFontWeight('bold').setBackground('#CF2030').setFontColor('#FFFFFF');
}

function sheet_(name) {
  return ensureSheet_(getSpreadsheet_(), name);
}

function rows_(name) {
  var sheet = sheet_(name);
  var last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, HEADERS[name].length).getValues();
}

function append_(name, rows) {
  if (!rows.length) return;
  var sheet = sheet_(name);
  var start = sheet.getLastRow() + 1;
  var missing = start + rows.length - 1 - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing);
  sheet.getRange(start, 1, rows.length, rows[0].length).setValues(rows);
}

/** Splits long text into pieces a cell can hold, never cutting an emoji in half. */
function chunks_(text) {
  var out = [];
  var i = 0;
  while (i < text.length) {
    var end = Math.min(i + CHUNK_SIZE, text.length);
    var last = text.charCodeAt(end - 1);
    if (end < text.length && last >= 0xD800 && last <= 0xDBFF) end++;
    out.push(text.slice(i, end));
    i = end;
  }
  return out;
}

/** Large text (drafts, campaign emails) is split across several cells. */
function saveBlob_(key, text) {
  deleteBlob_(key);
  append_(SHEET_STORE, chunks_(text).map(function (part, i) {
    return [key, String(i), '~' + part]; // '~' stops Sheets reading it as a formula
  }));
}

function loadBlob_(key) {
  return rows_(SHEET_STORE)
    .filter(function (r) { return r[0] === key; })
    .sort(function (a, b) { return Number(a[1]) - Number(b[1]); })
    .map(function (r) { return String(r[2]).slice(1); })
    .join('');
}

function deleteBlob_(key) {
  var sheet = sheet_(SHEET_STORE);
  var data = rows_(SHEET_STORE);
  for (var i = data.length - 1; i >= 0; i--) {
    if (data[i][0] !== key) continue;
    var last = i;
    while (i > 0 && data[i - 1][0] === key) i--;
    deleteRows_(sheet, i + 2, last - i + 1);
  }
}

/** Sheets refuses to delete every row below a frozen heading, so keep a spare one. */
function deleteRows_(sheet, start, count) {
  if (sheet.getMaxRows() - count < 2) sheet.insertRowsAfter(sheet.getMaxRows(), 1);
  sheet.deleteRows(start, count);
}

/* ---------------- Misc ---------------- */

/** True only for Google's own timer: a visitor's browser cannot know a timer's id. */
function fromTimer_(e) {
  var uid = e && e.triggerUid;
  return !!uid && ScriptApp.getProjectTriggers().some(function (t) { return String(t.getUniqueId()) === String(uid); });
}

function ensureTrigger_() {
  removeTriggers_('resumeSending');
  ScriptApp.newTrigger('resumeSending').timeBased().everyMinutes(10).create();
}

function removeTriggers_(handler) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === handler) ScriptApp.deleteTrigger(t);
  });
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var result = fn();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

function clean_(v) {
  return String(v || '').replace(/^[\s=+@]+/, '').trim().slice(0, 200);
}

function today_() {
  return Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd');
}

function now_() {
  return Utilities.formatDate(new Date(), TIME_ZONE, 'dd MMM yyyy, h:mm a');
}
/* ==================================================================

   REGION PLATFORM

   Everything below is new in version 2: the region website, the member
   portal (one-time codes by email, no passwords), the members' directory,
   the marketplace and the weekly Give & Ask board.

   The website is open to everyone. Everything a member does goes through
   portal(), which checks the sign-in first, so a visitor cannot call the
   member actions by name.

   ================================================================== */

var SHEET_CHAPTERS = 'Chapters';
var SHEET_LISTINGS = 'Listings';
var SHEET_GIVEASK = 'GiveAsk';
var SHEET_EVENTS = 'Events';
var SHEET_REGISTRATIONS = 'Registrations';
var SHEET_CREDITS = 'Credits';
var SHEET_COUPONS = 'Coupons';
var SHEET_LEDGER = 'Ledger';
var SHEET_INVOICES = 'Invoices';
var SHEET_VISITS = 'Visits';

var PORTAL_HOURS = 6;         // a member stays signed in for 6 hours after the last click (the cache's maximum)
var OTP_MINUTES = 10;         // how long an emailed code works
var OTP_TRIES = 5;            // wrong codes before that code is thrown away
var OTP_PER_HOUR = 5;         // codes one address can ask for in an hour

/* ---------------- The region: one settings object ---------------- */

function regionDefaults_() {
  return {
    name: 'BNI Kutch', motto: 'Givers Gain.',
    headline: 'Business people from Kutch, passing each other work',
    intro: 'One chapter, one table, one purpose: to help each other grow. BNI Kutch meets every week ' +
      'to build trust and pass qualified business referrals between members.',
    about: '', email: '', phone: '', whatsapp: '', address: '',
    facebook: '', instagram: '', linkedin: '', youtube: '',
    meeting: 'Every Thursday, 8:00 AM',
    joining: 'If you would like a seat at the table, write to us and we will invite you to a meeting as a visitor.',
    show: { chapters: true, directory: true, events: true, news: true, marketplace: true, contact: true },
    updated: ''
  };
}

function regionSettings_() {
  var saved = {};
  try { saved = JSON.parse(loadBlob_('region') || '{}') || {}; } catch (e) { saved = {}; }
  var out = regionDefaults_();
  Object.keys(out).forEach(function (k) {
    if (k === 'show') return;
    if (saved[k] !== undefined && saved[k] !== null) out[k] = String(saved[k]);
  });
  if (saved.show) {
    Object.keys(out.show).forEach(function (k) {
      if (saved.show[k] !== undefined) out.show[k] = !!saved.show[k];
    });
  }
  return out;
}

function saveRegion_(patch) {
  return withLock_(function () {
    var region = regionSettings_();
    patch = patch || {};
    ['name', 'motto', 'headline', 'intro', 'about', 'email', 'phone', 'whatsapp', 'address',
      'facebook', 'instagram', 'linkedin', 'youtube', 'meeting', 'joining'].forEach(function (k) {
      if (patch[k] === undefined) return;
      region[k] = String(patch[k]).slice(0, k === 'intro' || k === 'about' || k === 'joining' ? 4000 : 200);
    });
    if (patch.show) {
      Object.keys(region.show).forEach(function (k) {
        if (patch.show[k] !== undefined) region.show[k] = !!patch.show[k];
      });
    }
    region.updated = now_();
    saveBlob_('region', JSON.stringify(region));
    return region;
  });
}

/* ---------------- Chapters ---------------- */

function readChapters_() {
  return rows_(SHEET_CHAPTERS)
    .map(function (r) {
      return {
        name: String(r[0] || '').trim(), day: String(r[1] || '').trim(), time: String(r[2] || '').trim(),
        venue: String(r[3] || '').trim(), leader: String(r[4] || '').trim(),
        active: !/^\s*(no|n|false|0|inactive)\s*$/i.test(String(r[5] || 'Yes'))
      };
    })
    .filter(function (c) { return c.name && c.active; });
}

function saveChapter_(chapter, oldName) {
  return withLock_(function () {
    var name = clean_(chapter && chapter.name);
    if (!name) throw new Error('The chapter needs a name.');
    var sheet = sheet_(SHEET_CHAPTERS);
    var rows = rows_(SHEET_CHAPTERS);
    var row = rows.map(function (r, i) { return { r: r, i: i }; })
      .filter(function (x) { return String(x.r[0]).trim().toLowerCase() === String(oldName || name).trim().toLowerCase(); })[0];
    var values = [name, clean_(chapter.day), clean_(chapter.time), clean_(chapter.venue), clean_(chapter.leader), 'Yes'];
    if (row) sheet.getRange(row.i + 2, 1, 1, values.length).setValues([values]);
    else append_(SHEET_CHAPTERS, [values]);
    return readChapters_();
  });
}

function removeChapter_(name) {
  return withLock_(function () {
    var sheet = sheet_(SHEET_CHAPTERS);
    rows_(SHEET_CHAPTERS).map(function (r, i) { return { r: r, i: i }; })
      .filter(function (x) { return String(x.r[0]).trim().toLowerCase() === String(name || '').trim().toLowerCase(); })
      .reverse()
      .forEach(function (x) { deleteRows_(sheet, x.i + 2, 1); });
    return readChapters_();
  });
}

/* ---------------- Who is signed in ---------------- */

function memberByEmail_(email) {
  var key = String(email || '').trim().toLowerCase();
  if (!key) return null;
  return readMembers_().filter(function (m) { return m.email.toLowerCase() === key; })[0] || null;
}

/** A member may sign in while active. A leader may always sign in. */
function canSignIn_(member) {
  return !!member && (member.active || member.role === 'Leader');
}

function roleOf_(member) {
  return /leader|president|director|admin|ed\b/i.test(String(member.role || '')) ? 'leader' : 'member';
}

function maskEmail_(email) {
  var parts = String(email).split('@');
  var name = parts[0] || '';
  return (name.slice(0, 1) || '•') + new Array(Math.max(name.length - 1, 1) + 1).join('•') + '@' + (parts[1] || '');
}

/** Six digits from a UUID, so a code is not trivially guessable. */
function randomDigits_(count) {
  var hex = Utilities.getUuid().replace(/-/g, '');
  var digits = '';
  for (var i = 0; i < hex.length && digits.length < count; i++) {
    digits += String(parseInt(hex.charAt(i), 16) % 10);
  }
  return digits;
}

/**
 * Step one of signing in: email a six-digit code.
 * The answer is the same whether or not the address is a member, so nobody can
 * use this page to find out who is on the list.
 */
function requestPortalCode(email) {
  email = String(email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw new Error('Enter the email address you gave BNI.');
  var member = memberByEmail_(email);
  if (!canSignIn_(member)) return { sent: true, email: maskEmail_(email) };
  var cache = CacheService.getScriptCache();
  if (cache.get('otp-wait:' + email)) {
    throw new Error('A code went out a moment ago. Please wait a minute and look in your inbox.');
  }
  if (Number(cache.get('otp-hour:' + email) || 0) >= OTP_PER_HOUR) {
    throw new Error('That is too many codes in one hour. Please try again later.');
  }
  if (MailApp.getRemainingDailyQuota() < 1) {
    throw new Error('Today\'s Google sending limit is used up. Please ask a leader to send you a link.');
  }
  var code = randomDigits_(6);
  cache.put('otp:' + email, code, OTP_MINUTES * 60);
  cache.put('otp-tries:' + email, '0', OTP_MINUTES * 60);
  cache.put('otp-wait:' + email, '1', 60);
  cache.put('otp-hour:' + email, String(Number(cache.get('otp-hour:' + email) || 0) + 1), 3600);
  MailApp.sendEmail({
    to: email,
    name: regionSettings_().name,
    subject: 'Your sign-in code: ' + code,
    htmlBody: portalCodeEmail_(member, code),
    body: 'Hello ' + member.name + ',\n\nYour sign-in code is ' + code + '. It works for ' + OTP_MINUTES +
      ' minutes and can be used once.\n\nIf you did not ask for it, you can ignore this email.\n'
  });
  return { sent: true, email: maskEmail_(email), minutes: OTP_MINUTES };
}

function portalCodeEmail_(member, code) {
  var e = escapeHtml_;
  return '<div style="font-family:Helvetica Neue,Arial,sans-serif;max-width:520px;margin:0 auto;color:#141414">' +
    '<div style="border-top:6px solid #CF2030;padding-top:18px">' +
    '<p style="font-size:15px;line-height:24px">Hello ' + e(member.name || '') + ',</p>' +
    '<p style="font-size:15px;line-height:24px">Here is your sign-in code for the ' + e(regionSettings_().name) + ' member portal.</p>' +
    '<p style="font-size:34px;letter-spacing:8px;font-weight:bold;background:#F2F2F2;border:1px solid #E3E3E5;padding:14px 18px;text-align:center;margin:18px 0">' +
    e(code) + '</p>' +
    '<p style="font-size:15px;line-height:24px">It works for ' + OTP_MINUTES + ' minutes and can be used once. ' +
    'If you did not ask for it, you can ignore this email.</p>' +
    '<p style="font-size:13px;color:#64666A">' + e(regionSettings_().name) + ' &middot; Givers Gain&reg;</p>' +
    '</div></div>';
}

/** Step two: swap the code for a session of PORTAL_HOURS hours. */
function verifyPortalCode(email, code) {
  email = String(email || '').trim().toLowerCase();
  code = String(code || '').replace(/\D/g, '');
  var cache = CacheService.getScriptCache();
  var saved = cache.get('otp:' + email);
  var tries = Number(cache.get('otp-tries:' + email) || 0);
  if (!saved) throw new Error('That code has expired. Ask for a new one.');
  if (tries >= OTP_TRIES) {
    cache.remove('otp:' + email);
    throw new Error('Too many wrong codes. Ask for a new one.');
  }
  if (code !== saved) {
    cache.put('otp-tries:' + email, String(tries + 1), OTP_MINUTES * 60);
    throw new Error('That code is not right. Please check the email and try again.');
  }
  var member = memberByEmail_(email);
  if (!canSignIn_(member)) throw new Error('This email is not on the member list. Please ask a leader to add you.');
  cache.remove('otp:' + email);
  cache.remove('otp-tries:' + email);
  var token = Utilities.getUuid();
  cache.put('portal:' + token, JSON.stringify({ email: email }), PORTAL_HOURS * 3600);
  return { token: token, portal: portalData_(member) };
}

function portalSignOut(token) {
  CacheService.getScriptCache().remove('portal:' + String(token || '').slice(0, 100));
  return true;
}

/** Every member action passes through here. */
function portal(token, action, args) {
  var member = portalSession_(token);
  if (!Object.prototype.hasOwnProperty.call(PORTAL_ACTIONS, action)) throw new Error('Unknown action.');
  return PORTAL_ACTIONS[action].apply(null, [member].concat(args || []));
}

function portalSession_(token) {
  var key = 'portal:' + String(token || '').slice(0, 100);
  var raw = token ? CacheService.getScriptCache().get(key) : null;
  if (!raw) throw new Error('SIGNIN_REQUIRED');
  var session = {};
  try { session = JSON.parse(raw); } catch (e) { throw new Error('SIGNIN_REQUIRED'); }
  var member = memberByEmail_(session.email);
  if (!canSignIn_(member)) throw new Error('SIGNIN_REQUIRED');
  CacheService.getScriptCache().put(key, JSON.stringify({ email: session.email }), PORTAL_HOURS * 3600);
  return member;
}

function requireLeader_(member) {
  if (roleOf_(member) !== 'leader') throw new Error('Only the leadership team can do this.');
  return member;
}

var PORTAL_ACTIONS = {
  getPortal: function (member) { return portalData_(member); },
  saveProfile: saveProfile_,
  saveListing: saveListing_,
  removeListing: removeListing_,
  saveGiveAsk: saveGiveAsk_
};

/* ---------------- The member's view ---------------- */

function portalData_(member) {
  var region = regionSettings_();
  var chapters = readChapters_();
  var chapter = member.chapter || (chapters[0] && chapters[0].name) || '';
  var out = {
    me: {
      name: member.name, email: member.email, chapter: member.chapter, category: member.category,
      company: member.company, phone: member.phone, website: member.website, about: member.about,
      role: roleOf_(member), directory: member.directory === 'Yes'
    },
    region: {
      name: region.name, motto: region.motto, email: region.email, phone: region.phone,
      whatsapp: region.whatsapp, meeting: region.meeting, show: region.show
    },
    chapters: chapters,
    directory: readDirectory_(),
    listings: readListings_().map(listingOut_),
    giveask: readGiveAsk_().map(giveAskOut_),
    news: listIssues_(false).slice(0, 5).map(function (i) {
      return { id: i.id, title: i.title, label: i.label, date: i.date };
    }),
    newsUrl: pageUrl_('news') + (homeSettings_().code ? '?code=' + encodeURIComponent(homeSettings_().code) : ''),
    meChapterNote: chapter ? '' : 'Ask a leader to add your chapter.',
    today: today_()
  };
  return out;
}

function pageUrl_(page) {
  var url = appUrl_();
  if (!url) return '';
  return url + (url.indexOf('?') < 0 ? '?' : '&') + 'page=' + page;
}

/** What the open website may show: no email addresses, ever. */
function getSite(request) {
  var region = regionSettings_();
  var chapters = readChapters_();
  var members = readMembers_().filter(function (m) { return m.active; });
  var show = region.show || {};
  var out = {
    region: region,
    chapters: show.chapters === false ? [] : chapters.map(function (c) {
      return {
        name: c.name, day: c.day, time: c.time, venue: c.venue,
        members: members.filter(function (m) { return m.chapter.toLowerCase() === c.name.toLowerCase(); }).length
      };
    }),
    stats: siteStats_(members, chapters),
    marketplace: show.marketplace === false ? [] : readListings_().slice(0, 9).map(listingOut_),
    news: show.news === false ? [] : listIssues_(false).slice(0, 3).map(function (i) {
      return { title: i.title, label: i.label, summary: i.summary, date: i.date, url: pageUrl_('news') + '?issue=' + encodeURIComponent(i.id) };
    }),
    events: [],
    newsUrl: pageUrl_('news'),
    portalUrl: pageUrl_('portal'),
    loginNote: ''
  };
  if (homeSettings_().code) out.loginNote = 'Members: open the portal and sign in with the email address you gave BNI.';
  return out;
}

function siteStats_(members, chapters) {
  var categories = {};
  members.forEach(function (m) { if (m.category) categories[m.category.toLowerCase()] = 1; });
  return {
    members: members.length,
    chapters: chapters.length,
    categories: Object.keys(categories).length
  };
}

/* ---------------- Members' directory ---------------- */

/** Only members who ticked "show me in the directory" appear, and only to other members. */
function readDirectory_() {
  return readMembers_()
    .filter(function (m) { return m.active && m.directory === 'Yes'; })
    .map(function (m) {
      return {
        name: m.name, company: m.company, category: m.category, chapter: m.chapter,
        phone: m.phone, website: m.website, about: m.about, email: m.email
      };
    })
    .sort(function (a, b) {
      return (a.chapter + ' ' + a.name).toLowerCase() < (b.chapter + ' ' + b.name).toLowerCase() ? -1 : 1;
    });
}

function saveProfile_(member, profile) {
  return withLock_(function () {
    profile = profile || {};
    var cols = memberColumns_();
    var sheet = sheet_(SHEET_MEMBERS);
    var values = {
      phone: clean_(profile.phone).slice(0, 30),
      company: clean_(profile.company).slice(0, 120),
      website: clean_(profile.website).slice(0, 200),
      about: String(profile.about || '').trim().slice(0, 600),
      directory: profile.directory ? 'Yes' : 'No'
    };
    Object.keys(values).forEach(function (k) {
      if (cols[k] >= 0) sheet.getRange(member.row, cols[k] + 1).setValue(values[k]);
    });
    var fresh = memberByEmail_(member.email);
    return portalData_(fresh || member);
  });
}

/* ---------------- Marketplace ---------------- */

function readListings_() {
  var out = rows_(SHEET_LISTINGS).map(function (r, i) {
    return {
      row: i + 2,
      id: String(r[0] || '').trim(), email: String(r[1] || '').trim().toLowerCase(),
      name: String(r[2] || '').trim(), company: String(r[3] || '').trim(),
      category: String(r[4] || '').trim(), offer: String(r[5] || '').trim(),
      phone: String(r[6] || '').trim(), website: String(r[7] || '').trim(),
      status: String(r[8] || '').trim() || 'Live', updated: String(r[9] || '').trim()
    };
  }).filter(function (l) { return l.offer && !/^\s*(no|hidden|removed)\s*$/i.test(l.status); });
  return out.reverse();
}

function listingOut_(l) {
  return {
    id: l.id, name: l.name, company: l.company, category: l.category, offer: l.offer,
    phone: l.phone, website: l.website, updated: l.updated
  };
}

function saveListing_(member, listing) {
  return withLock_(function () {
    listing = listing || {};
    var offer = String(listing.offer || '').trim();
    if (offer.length < 10) throw new Error('Write a line or two about what you offer.');
    var values = [
      '', member.email, member.name, member.company, clean_(listing.category) || member.category,
      offer.slice(0, 500), clean_(listing.phone) || member.phone, clean_(listing.website) || member.website,
      'Live', now_()
    ];
    var sheet = sheet_(SHEET_LISTINGS);
    var mine = rows_(SHEET_LISTINGS).map(function (r, i) { return { r: r, i: i }; })
      .filter(function (x) { return String(x.r[1]).trim().toLowerCase() === member.email.toLowerCase(); })[0];
    if (mine) {
      values[0] = String(mine.r[0] || '');
      sheet.getRange(mine.i + 2, 1, 1, values.length).setValues([values]);
    } else {
      values[0] = 'L' + randomDigits_(6);
      append_(SHEET_LISTINGS, [values]);
    }
    return portalData_(member);
  });
}

function removeListing_(member, id) {
  return withLock_(function () {
    var sheet = sheet_(SHEET_LISTINGS);
    rows_(SHEET_LISTINGS).map(function (r, i) { return { r: r, i: i }; })
      .filter(function (x) {
        return String(x.r[1]).trim().toLowerCase() === member.email.toLowerCase() &&
          (!id || String(x.r[0]).trim() === String(id).trim());
      })
      .reverse()
      .forEach(function (x) { deleteRows_(sheet, x.i + 2, 1); });
    return portalData_(member);
  });
}

/* ---------------- Give & Ask board ---------------- */

var GIVEASK_WEEKS = 4;  // the board shows the last four weeks, newest first

function weekStart_() {
  // Monday of this week, as yyyy-MM-dd. Read from today's date in the region's time zone.
  var d = new Date(today_() + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return Utilities.formatDate(d, TIME_ZONE, 'yyyy-MM-dd');
}

function readGiveAsk_() {
  var oldest = new Date(Date.now() - GIVEASK_WEEKS * 7 * 24 * 3600 * 1000);
  var floor = Utilities.formatDate(oldest, TIME_ZONE, 'yyyy-MM-dd');
  return rows_(SHEET_GIVEASK).map(function (r, i) {
    return {
      row: i + 2,
      id: String(r[0] || '').trim(), week: String(r[1] || '').trim(),
      email: String(r[2] || '').trim().toLowerCase(), name: String(r[3] || '').trim(),
      chapter: String(r[4] || '').trim(), kind: /ask/i.test(String(r[5])) ? 'ask' : 'give',
      category: String(r[6] || '').trim(), text: String(r[7] || '').trim(),
      status: String(r[8] || '').trim() || 'Open', updated: String(r[9] || '').trim()
    };
  })
    .filter(function (g) { return g.text && g.week >= floor && !/^\s*(closed|done|removed)\s*$/i.test(g.status); })
    .sort(function (a, b) { return a.week < b.week ? 1 : a.week > b.week ? -1 : 0; });
}

function giveAskOut_(g) {
  return {
    id: g.id, week: g.week, name: g.name, chapter: g.chapter, kind: g.kind,
    category: g.category, text: g.text, mine: false
  };
}

function saveGiveAsk_(member, entry) {
  return withLock_(function () {
    entry = entry || {};
    var text = String(entry.text || '').trim();
    if (text.length < 8) throw new Error('Write a little more, so members know what you need.');
    var kind = /ask/i.test(String(entry.kind)) ? 'Ask' : 'Give';
    var sheet = sheet_(SHEET_GIVEASK);
    var values = ['G' + randomDigits_(6), weekStart_(), member.email, member.name, member.chapter,
      kind, clean_(entry.category) || member.category, text.slice(0, 400), 'Open', now_()];
    if (entry.id) {
      var mine = rows_(SHEET_GIVEASK).map(function (r, i) { return { r: r, i: i }; })
        .filter(function (x) {
          return String(x.r[0]).trim() === String(entry.id).trim() &&
            String(x.r[2]).trim().toLowerCase() === member.email.toLowerCase();
        })[0];
      if (mine) {
        values[0] = String(mine.r[0]);
        values[1] = String(mine.r[1] || weekStart_());
        sheet.getRange(mine.i + 2, 1, 1, values.length).setValues([values]);
        return portalData_(member);
      }
    }
    append_(SHEET_GIVEASK, [values]);
    return portalData_(member);
  });
}

/* ---------------- For the admin panel ---------------- */

function regionAdmin_() {
  return {
    region: regionSettings_(),
    chapters: readChapters_(),
    members: readMembers_().filter(function (m) { return m.active; }).length,
    listings: readListings_().length,
    giveask: readGiveAsk_().length,
    siteUrl: appUrl_(),
    portalUrl: pageUrl_('portal'),
    newsUrl: pageUrl_('news')
  };
}

ADMIN_ACTIONS.getRegion = regionAdmin_;
ADMIN_ACTIONS.saveRegion = saveRegion_;
ADMIN_ACTIONS.saveChapter = saveChapter_;
ADMIN_ACTIONS.removeChapter = removeChapter_;
