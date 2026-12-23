/*
 * Gym demo: owner tools (app/).
 * Load after data.js and site.js. Plain JavaScript, no build step, no network.
 *
 * Each page sets <body data-tool="...">: dashboard, leads, checkin, belts, payments.
 * Everything reads and writes the shared state through window.GymDemo,
 * so the website (site/) changes as soon as the owner saves something.
 */
(function () {
  'use strict';

  var D = window.GymDemo;
  if (!D) return;
  var IMG = '../assets/img/';
  var esc = D.esc;

  /* ---------- Small helpers ---------- */

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function site() { return window.GymSite || null; }
  function toast(msg) { if (site()) site().toast(msg); }
  function ask(opts) {
    if (site()) return site().dialog(opts);
    return Promise.resolve(window.confirm(opts.title) ? opts.actions[0].value : 'cancel');
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function nowISO() { var d = new Date(); return D.todayISO() + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
  function startOfDaysAgo(n) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d; }
  function onOrAfter(iso, start) { var d = D.parseDate(iso); return !!d && d >= start; }
  function isToday(iso) { return String(iso || '').slice(0, 10) === D.todayISO(); }
  function clock(iso) { var d = D.parseDate(iso); return d ? D.fmtTime(pad(d.getHours()) + ':' + pad(d.getMinutes())) : ''; }
  function dateTime(iso) { return iso ? D.fmtDate(String(iso).slice(0, 10)) + ', ' + clock(iso) : ''; }
  function todayDayId() { return ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()]; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function firstName(n) { return String(n || '').trim().split(/\s+/)[0] || 'there'; }
  function initials(n) {
    return String(n || '').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
  }
  function monthLabel(period) {
    var d = D.parseDate(period + '-01');
    return d ? D.fmtDate(period + '-01', { long: true }).split(', ')[1].split(' ')[0] + ' ' + d.getFullYear() : period;
  }

  function groupTag(id) { var g = D.group(id); return g ? '<span class="tag tag-' + esc(g.id) + '">' + esc(g.label) + '</span>' : ''; }
  function discLabel(id) { var x = D.discipline(id); return x ? x.label : 'Martial arts'; }
  function beltChip(id) {
    var b = D.belt(id) || D.belts[0];
    return '<span class="belt-chip"><i class="b-' + esc(b.id) + '" aria-hidden="true"></i>' + esc(b.label) + ' belt</span>';
  }
  function ordinal(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }
  /* Only jiu-jitsu has stripes. A jiu-jitsu black belt shows its degrees, in marks and in words. */
  function stripesHtml(m) {
    var max = D.maxStripes(m), deg = D.hasDegrees(m);
    if (!max || (deg && !m.stripes)) return '';
    var h = '<span class="stripes" aria-hidden="true">';
    for (var i = 0; i < (deg ? m.stripes : max); i++) h += '<i' + (i < m.stripes ? ' class="on"' : '') + '></i>';
    return h + '</span>' + (deg ? '<span class="small">' + ordinal(m.stripes) + ' degree</span>'
      : '<span class="sr-only">' + m.stripes + ' of ' + max + ' stripes</span>');
  }
  function statusPill(id) {
    var p = D.paymentStatus(id);
    return p ? '<span class="status status-' + esc(p.id) + '">' + esc(p.label) + '</span>' : '<span class="muted">No record</span>';
  }
  function classLine(c) {
    if (!c) return '';
    var day = D.day(c.day);
    return (day ? day.label : c.day) + ' ' + D.fmtTime(c.time) + ': ' + c.name;
  }
  function nextBelt(m) {
    var path = D.beltPath(m.discipline);
    for (var i = 0; i < path.length - 1; i++) if (path[i].id === m.belt) return path[i + 1];
    return null;
  }
  function flash(node) {
    if (!node) return;
    node.classList.remove('row-flash'); void node.offsetWidth; node.classList.add('row-flash');
  }

  /* Latest payment row per member (this month's, as the data has it). */
  function latestPayments(s) {
    var by = {};
    s.payments.forEach(function (p) {
      var c = by[p.memberId];
      if (!c || p.period > c.period || (p.period === c.period && p.date > c.date)) by[p.memberId] = p;
    });
    return by;
  }
  function previousPayment(s, memberId, period) {
    var best = null;
    s.payments.forEach(function (p) {
      if (p.memberId === memberId && p.period < period && (!best || p.period > best.period)) best = p;
    });
    return best;
  }
  function checkinsLast7(s) { var start = startOfDaysAgo(6); return s.attendance.filter(function (a) { return onOrAfter(a.at, start); }); }
  function todaysCheckin(s, memberId) {
    for (var i = s.attendance.length - 1; i >= 0; i--) {
      var a = s.attendance[i];
      if (a.memberId === memberId && isToday(a.at)) return a;
    }
    return null;
  }

  /* ---------- Form errors (same pattern as the website's trial form) ---------- */

  function setError(field, msg) {
    var wrap = field.closest('.field');
    var errId = field.id + '-error';
    var err = document.getElementById(errId);
    var desc = (field.getAttribute('aria-describedby') || '').split(' ').filter(function (x) { return x && x !== errId; });
    if (msg) {
      wrap.classList.add('has-error');
      if (!err) { err = document.createElement('p'); err.className = 'field-error'; err.id = errId; wrap.appendChild(err); }
      err.textContent = msg;
      field.setAttribute('aria-invalid', 'true');
      desc.push(errId);
    } else {
      wrap.classList.remove('has-error');
      if (err) err.parentNode.removeChild(err);
      field.removeAttribute('aria-invalid');
    }
    if (desc.length) field.setAttribute('aria-describedby', desc.join(' ')); else field.removeAttribute('aria-describedby');
  }
  function clearErrors(form) { $all('[aria-invalid]', form).forEach(function (f) { setError(f, ''); }); }

  /* ---------- Shared: "2 new" next to Lead inbox in the tools nav ---------- */

  function renderNavCount(s) {
    var n = s.leads.filter(function (l) { return l.stage === 'New'; }).length;
    $all('[data-new-count]').forEach(function (node) { node.textContent = n ? n + ' new' : ''; });
  }

  /* =====================================================================
     1. Owner dashboard (app/index.html)
     ===================================================================== */

  var lastTiles = null;

  function renderTiles(s) {
    var node = $('#tiles');
    if (!node) return;
    var latest = latestPayments(s), due = 0, failed = 0;
    Object.keys(latest).forEach(function (k) {
      if (latest[k].status === 'due') due += 1;
      if (latest[k].status === 'failed') failed += 1;
    });
    var byGroup = D.groups.map(function (g) {
      return s.members.filter(function (m) { return m.group === g.id; }).length + ' ' + g.label.toLowerCase();
    }).join(', ');
    var fresh = s.leads.filter(function (l) { return l.stage === 'New'; }).length;
    var week = checkinsLast7(s);
    var today = week.filter(function (a) { return isToday(a.at); }).length;
    var tiles = [
      { key: 'members', label: 'Members', n: s.members.length, note: byGroup, href: 'belts.html', go: 'Belt progress' },
      { key: 'leads', label: 'Trial requests waiting', n: fresh, note: fresh ? 'Marked New: no one has been in touch yet' : 'All caught up', href: 'leads.html', go: 'Open the lead inbox' },
      { key: 'week', label: 'Check-ins this week', n: week.length, note: 'Last 7 days. ' + plural(today, 'check-in') + ' today.', href: 'checkin.html', go: 'Open tablet check-in' },
      { key: 'pay', label: 'Payments needing a look', n: due + failed, note: due + ' due, ' + failed + ' failed this month', href: 'payments.html', go: 'See payment status' }
    ];
    node.innerHTML = tiles.map(function (t) {
      return '<a class="tile lift" href="' + t.href + '" data-tile="' + t.key + '"><span class="tile-label">' + esc(t.label) + '</span>' +
        '<b>' + t.n + '</b><span class="tile-note">' + esc(t.note) + '</span><span class="go">' + esc(t.go) + '</span></a>';
    }).join('');
    if (lastTiles) tiles.forEach(function (t) {
      if (lastTiles[t.key] !== t.n) { var a = $('[data-tile="' + t.key + '"]', node); if (a) a.classList.add('tile-bump'); }
    });
    lastTiles = {};
    tiles.forEach(function (t) { lastTiles[t.key] = t.n; });
  }

  function renderNewLeads(s) {
    var node = $('#new-leads');
    if (!node) return;
    var list = s.leads.filter(function (l) { return l.stage === 'New'; });
    if (!list.length) {
      node.innerHTML = '<li><p class="empty">No new trial requests. Book one on the website and it lands here.</p></li>';
      return;
    }
    node.innerHTML = list.slice(0, 5).map(function (l) {
      return '<li><div class="row-main"><strong>' + esc(l.name) + '</strong><span>' + esc(discLabel(l.discipline)) + ', ' + esc(D.timeAgo(l.createdAt).toLowerCase()) + '</span></div>' +
        groupTag(l.group) + '<a class="btn btn-sm btn-quiet" href="leads.html?lead=' + encodeURIComponent(l.id) + '">Open<span class="sr-only"> the request from ' + esc(l.name) + '</span></a></li>';
    }).join('');
  }

  function renderCheckOn(s) {
    var node = $('#check-on');
    if (!node) return;
    var start = startOfDaysAgo(14);
    var list = s.members.filter(function (m) { return !onOrAfter(m.lastCheckIn, start); })
      .sort(function (a, b) { return a.lastCheckIn < b.lastCheckIn ? -1 : 1; });
    if (!list.length) { node.innerHTML = '<li><p class="empty">Everyone has been in during the last two weeks.</p></li>'; return; }
    node.innerHTML = list.map(function (m) {
      return '<li><div class="row-main"><strong>' + esc(m.name) + '</strong><span>Last in ' + esc(D.fmtDate(String(m.lastCheckIn).slice(0, 10))) +
        ' (' + esc(D.timeAgo(m.lastCheckIn).toLowerCase()) + '). ' + esc(discLabel(m.discipline)) + '.</span></div>' + groupTag(m.group) + '</li>';
    }).join('');
  }

  /* ----- Website news editor ----- */

  var newsEditing = null;

  function photoLabel(p) { return (p.discipline === 'general' ? 'General' : discLabel(p.discipline)) + ': ' + p.alt; }

  function renderNewsList(s) {
    var node = $('#news-list');
    if (!node) return;
    var posts = D.newsSorted(s);
    $('#news-count').textContent = plural(posts.length, 'post') + ' on the website';
    if (!posts.length) { node.innerHTML = '<li><p class="empty">No posts yet. Add one with the form.</p></li>'; return; }
    node.innerHTML = posts.map(function (p) {
      var img = D.photo(p.photo) ? '<img class="thumb-sm" src="' + D.photoSrc(p.photo, 800, IMG) + '" alt="" width="64" height="48" loading="lazy" decoding="async">' : '';
      return '<li id="row-' + esc(p.id) + '">' + img + '<div class="row-main"><strong>' + esc(p.title) + '</strong><span>' + esc(D.fmtDate(p.date)) + '</span></div>' +
        '<div class="row-actions"><button type="button" class="btn btn-sm btn-quiet" data-news-edit="' + esc(p.id) + '">Edit<span class="sr-only">: ' + esc(p.title) + '</span></button>' +
        '<button type="button" class="btn btn-sm btn-quiet" data-news-remove="' + esc(p.id) + '">Remove<span class="sr-only">: ' + esc(p.title) + '</span></button></div></li>';
    }).join('');
  }

  function updatePhotoPreview() {
    var sel = $('#news-photo'), img = $('#news-photo-preview');
    var p = D.photo(sel.value);
    if (!p) { img.hidden = true; return; }
    img.hidden = false;
    img.src = D.photoSrc(p.id, 800, IMG);
    img.alt = 'Preview: ' + p.alt;
  }

  function setNewsMode(post) {
    var form = $('#news-form');
    newsEditing = post ? post.id : null;
    clearErrors(form);
    $('#news-form-title').textContent = post ? 'Edit post' : 'Add a post';
    $('#news-submit').textContent = post ? 'Save changes' : 'Post to the website';
    $('#news-cancel').hidden = !post;
    form.elements['title'].value = post ? post.title : '';
    form.elements['date'].value = post ? post.date : D.todayISO();
    form.elements['photo'].value = post && D.photo(post.photo) ? post.photo : D.photos[0].id;
    form.elements['body'].value = post ? post.body : '';
    updatePhotoPreview();
  }

  function initNewsEditor() {
    var form = $('#news-form');
    if (!form) return;
    var sel = $('#news-photo');
    sel.innerHTML = D.photos.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(photoLabel(p)) + '</option>'; }).join('');
    sel.addEventListener('change', updatePhotoPreview);
    setNewsMode(null);
    $('#news-submit').disabled = false; /* starts disabled in the HTML: no sending with JavaScript off */

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = form.elements;
      var title = f['title'].value.trim(), date = f['date'].value, body = f['body'].value.trim(), photo = f['photo'].value;
      setError(f['title'], title ? '' : 'Please give the post a title.');
      setError(f['date'], /^\d{4}-\d{2}-\d{2}$/.test(date) ? '' : 'Please pick a date.');
      setError(f['body'], body ? '' : 'Please write a few words for the post.');
      var bad = $('[aria-invalid="true"]', form);
      if (bad) { bad.focus(); return; }
      var id = newsEditing || D.uid('news');
      var editing = !!newsEditing;
      D.update(function (s) {
        var p = D.find(s.news, id);
        if (!p) { p = { id: id }; s.news.push(p); }
        p.title = title; p.date = date; p.body = body; p.photo = photo;
      }, 'news');
      setNewsMode(null);
      $('#news-status').innerHTML = esc(editing ? 'Saved. The post is updated on the website.' : 'Posted. It is on the website now.') +
        ' <a href="../site/news.html#' + esc(id) + '">See it on the News page</a>';
      toast(editing ? 'Post saved.' : 'Post added to the website.');
      flash(document.getElementById('row-' + id));
    });

    $('#news-cancel').addEventListener('click', function () {
      setNewsMode(null);
      $('#news-status').textContent = '';
      $('#news-list-h').focus();
    });

    $('#news-list').addEventListener('click', function (e) {
      var ed = e.target.closest('[data-news-edit]');
      var rm = e.target.closest('[data-news-remove]');
      var s = D.load();
      if (ed) {
        var post = D.find(s.news, ed.getAttribute('data-news-edit'));
        if (!post) return;
        setNewsMode(post);
        $('#news-status').textContent = '';
        $('#news-title').focus();
      }
      if (rm) {
        var id = rm.getAttribute('data-news-remove'), p = D.find(s.news, id);
        if (!p) return;
        ask({
          title: 'Remove this post?',
          text: '"' + p.title + '" will come off the website\'s News page.',
          actions: [{ label: 'Remove post', value: 'remove', primary: true }, { label: 'Keep it', value: 'cancel' }]
        }).then(function (v) {
          if (v !== 'remove') return;
          D.update(function (st) { st.news = st.news.filter(function (x) { return x.id !== id; }); }, 'news');
          if (newsEditing === id) setNewsMode(null);
          $('#news-status').textContent = 'Post removed from the website.';
          $('#news-list-h').focus();
        });
      }
    });
  }

  /* ----- Gallery photos picker ----- */

  function shownPhotos(s) { return Array.isArray(s.gallery) ? s.gallery : D.photos.map(function (p) { return p.id; }); }

  function renderPhotos(s) {
    var node = $('#photo-pick');
    if (!node) return;
    if (!node.children.length) {
      node.innerHTML = D.photos.map(function (p) {
        return '<li><label><img src="' + D.photoSrc(p.id, 800, IMG) + '" alt="" width="150" height="150" loading="lazy" decoding="async">' +
          '<span class="pick-row"><input type="checkbox" data-photo="' + esc(p.id) + '"><span>' + esc(p.discipline === 'general' ? 'General' : discLabel(p.discipline)) +
          '<span class="sr-only">: ' + esc(p.alt) + '</span></span><span class="pick-state" aria-hidden="true"></span></span></label></li>';
      }).join('');
    }
    var shown = shownPhotos(s);
    $all('[data-photo]', node).forEach(function (box) {
      var on = shown.indexOf(box.getAttribute('data-photo')) > -1;
      box.checked = on;
      $('.pick-state', box.closest('label')).textContent = on ? 'Shown' : 'Hidden';
    });
    $('#photo-count').textContent = shown.length + ' of ' + D.photos.length + ' photos show in the website gallery.';
  }

  function initPhotos() {
    var node = $('#photo-pick');
    if (!node) return;
    node.addEventListener('change', function (e) {
      var box = e.target.closest('[data-photo]');
      if (!box) return;
      var id = box.getAttribute('data-photo'), on = box.checked;
      D.update(function (s) {
        var cur = shownPhotos(s);
        s.gallery = D.photos.map(function (p) { return p.id; }).filter(function (pid) { return pid === id ? on : cur.indexOf(pid) > -1; });
      }, 'gallery');
      toast(on ? 'Photo now shows on the website.' : 'Photo hidden from the website.');
    });
    $('#photo-all').addEventListener('click', function () {
      D.update(function (s) { s.gallery = D.photos.map(function (p) { return p.id; }); }, 'gallery');
      toast('All photos show on the website.');
    });
  }

  /* ----- Timetable editor ----- */

  var classEditing = null;

  function renderClassList(s) {
    var node = $('#class-list');
    if (!node) return;
    var list = D.classesSorted(s);
    $('#class-count').textContent = plural(list.length, 'class', 'classes') + ' on the timetable';
    if (!list.length) { node.innerHTML = '<li><p class="empty">No classes yet. Add one with the form.</p></li>'; return; }
    node.innerHTML = list.map(function (c) {
      var day = D.day(c.day);
      var when = (day ? day.short : c.day) + ' ' + D.fmtTime(c.time) + ', ' + c.duration + ' min';
      return '<li id="row-' + esc(c.id) + '"><div class="row-main"><strong>' + esc(c.name) + '</strong><span>' + esc(when) + '. ' + esc(discLabel(c.discipline)) + ' with ' + esc(c.coach) + '</span></div>' +
        groupTag(c.group) +
        '<div class="row-actions"><button type="button" class="btn btn-sm btn-quiet" data-class-edit="' + esc(c.id) + '">Edit<span class="sr-only">: ' + esc(c.name) + ', ' + esc(when) + '</span></button>' +
        '<button type="button" class="btn btn-sm btn-quiet" data-class-remove="' + esc(c.id) + '">Remove<span class="sr-only">: ' + esc(c.name) + ', ' + esc(when) + '</span></button></div></li>';
    }).join('');
  }

  function setClassMode(c) {
    var form = $('#class-form');
    classEditing = c ? c.id : null;
    clearErrors(form);
    $('#class-form-title').textContent = c ? 'Edit class' : 'Add a class';
    $('#class-submit').textContent = c ? 'Save changes' : 'Add to the timetable';
    $('#class-cancel').hidden = !c;
    var f = form.elements;
    f['name'].value = c ? c.name : '';
    f['day'].value = c ? c.day : 'mon';
    f['time'].value = c ? c.time : '18:00';
    f['duration'].value = c ? String(c.duration) : '60';
    if (!f['duration'].value) f['duration'].value = '60';
    f['group'].value = c ? c.group : 'adults';
    f['discipline'].value = c ? c.discipline : 'judo';
    f['coach'].value = c ? c.coach : D.coaches[0].name;
  }

  function initClassEditor() {
    var form = $('#class-form');
    if (!form) return;
    var f = form.elements;
    var dayOrder = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    f['day'].innerHTML = dayOrder.map(function (id) { return '<option value="' + id + '">' + esc(D.day(id).label) + '</option>'; }).join('');
    f['duration'].innerHTML = [30, 45, 60, 75, 90, 120].map(function (m) { return '<option value="' + m + '">' + m + ' minutes</option>'; }).join('');
    f['group'].innerHTML = D.groups.map(function (g) { return '<option value="' + g.id + '">' + esc(g.label + ' (' + g.note.toLowerCase() + ')') + '</option>'; }).join('');
    f['discipline'].innerHTML = D.disciplines.map(function (d) { return '<option value="' + d.id + '">' + esc(d.label) + '</option>'; }).join('');
    f['coach'].innerHTML = D.coaches.map(function (c) { return '<option value="' + esc(c.name) + '">' + esc(c.name) + '</option>'; }).join('');
    setClassMode(null);
    $('#class-submit').disabled = false; /* starts disabled in the HTML: no sending with JavaScript off */

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = f['name'].value.trim(), time = f['time'].value;
      setError(f['name'], name ? '' : 'Please give the class a name.');
      setError(f['time'], /^\d{2}:\d{2}$/.test(time) ? '' : 'Please enter a start time, like 6:00 PM.');
      var bad = $('[aria-invalid="true"]', form);
      if (bad) { bad.focus(); return; }
      var id = classEditing || D.uid('class');
      var editing = !!classEditing;
      D.update(function (s) {
        var c = D.find(s.classes, id);
        if (!c) { c = { id: id }; s.classes.push(c); }
        c.name = name; c.day = f['day'].value; c.time = time.slice(0, 5); c.duration = +f['duration'].value;
        c.group = f['group'].value; c.discipline = f['discipline'].value; c.coach = f['coach'].value;
      }, 'timetable');
      setClassMode(null);
      $('#class-status').innerHTML = esc(editing ? 'Saved. The website timetable is updated.' : 'Added. It is on the website timetable now.') +
        ' <a href="../site/classes.html">See the timetable</a>';
      toast(editing ? 'Class saved.' : 'Class added to the timetable.');
      flash(document.getElementById('row-' + id));
    });

    $('#class-cancel').addEventListener('click', function () {
      setClassMode(null);
      $('#class-status').textContent = '';
      $('#class-list-h').focus();
    });

    $('#class-list').addEventListener('click', function (e) {
      var ed = e.target.closest('[data-class-edit]');
      var rm = e.target.closest('[data-class-remove]');
      var s = D.load();
      if (ed) {
        var c = D.find(s.classes, ed.getAttribute('data-class-edit'));
        if (!c) return;
        setClassMode(c);
        $('#class-status').textContent = '';
        $('#class-name').focus();
      }
      if (rm) {
        var id = rm.getAttribute('data-class-remove'), k = D.find(s.classes, id);
        if (!k) return;
        ask({
          title: 'Remove this class?',
          text: k.name + ' (' + classLine(k).split(':')[0] + ') will come off the website timetable. Past check-ins are kept.',
          actions: [{ label: 'Remove class', value: 'remove', primary: true }, { label: 'Keep it', value: 'cancel' }]
        }).then(function (v) {
          if (v !== 'remove') return;
          D.update(function (st) { st.classes = st.classes.filter(function (x) { return x.id !== id; }); }, 'timetable');
          if (classEditing === id) setClassMode(null);
          $('#class-status').textContent = 'Class removed from the website timetable.';
          $('#class-list-h').focus();
        });
      }
    });
  }

  function renderDashboard(s, reason) {
    if (reason === 'reset') {
      if ($('#news-form')) { setNewsMode(null); $('#news-status').textContent = ''; }
      if ($('#class-form')) { setClassMode(null); $('#class-status').textContent = ''; }
    }
    renderTiles(s);
    renderNewLeads(s);
    renderCheckOn(s);
    renderNewsList(s);
    renderPhotos(s);
    renderClassList(s);
  }

  function initDashboard() {
    initNewsEditor();
    initPhotos();
    initClassEditor();
    return renderDashboard;
  }

  /* =====================================================================
     2. Lead inbox (app/leads.html)
     ===================================================================== */

  var STAGE_ICON = { 'New': '1', 'Contacted': '2', 'Trial booked': '3', 'Joined': '✓', 'Lost': '✕' };
  var knownLeads = null;
  var openLeadId = null;
  var leadOpener = null;

  function isFresh(l) { return l.stage === 'New' && !/^lead-\d+$/.test(l.id); }
  function nextStage(stage) {
    var order = ['New', 'Contacted', 'Trial booked', 'Joined'];
    var i = order.indexOf(stage);
    return i > -1 && i < order.length - 1 ? order[i + 1] : null;
  }

  function renderPipeline(s) {
    var node = $('#pipeline');
    if (!node) return;
    node.innerHTML = D.leadStages.map(function (stage, n) {
      var list = s.leads.filter(function (l) { return l.stage === stage; })
        .sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
      var cards = list.map(function (l) {
        var nx = nextStage(l.stage);
        return '<li class="lead-card' + (isFresh(l) ? ' is-fresh' : '') + '" id="card-' + esc(l.id) + '">' +
          '<h3><button type="button" class="lead-open" data-open-lead="' + esc(l.id) + '" aria-haspopup="dialog">' + esc(l.name) + '</button></h3>' +
          (isFresh(l) ? '<p class="meta"><span class="fresh-chip">Just in</span></p>' : '') +
          '<p class="meta">' + esc(discLabel(l.discipline)) + '. ' + esc(D.timeAgo(l.createdAt)) + '.</p>' +
          '<div class="tags">' + groupTag(l.group) + '</div>' +
          (nx ? '<button type="button" class="btn btn-sm btn-quiet" data-move-lead="' + esc(l.id) + '" data-to="' + esc(nx) + '">Move to ' + esc(nx) +
            '<span class="sr-only">: ' + esc(l.name) + '</span></button>' : '') +
          '</li>';
      }).join('');
      return '<section class="stage-col" aria-labelledby="stage-h-' + n + '">' +
        '<h2 id="stage-h-' + n + '"><span class="stage-icon" aria-hidden="true">' + STAGE_ICON[stage] + '</span>' + esc(stage) +
        '<span class="count">' + list.length + '<span class="sr-only"> ' + (list.length === 1 ? 'request' : 'requests') + '</span></span></h2>' +
        (list.length ? '<ul class="lead-list">' + cards + '</ul>' : '<p class="empty">None right now.</p>') + '</section>';
    }).join('');
    var total = $('#lead-total');
    var nNew = s.leads.filter(function (l) { return l.stage === 'New'; }).length;
    if (total) total.textContent = plural(s.leads.length, 'trial request') + ' in this browser. ' + nNew + (nNew === 1 ? ' is' : ' are') + ' new.';
  }

  function moveLead(id, stage) {
    var name = '';
    D.update(function (s) {
      var l = D.find(s.leads, id);
      if (!l || l.stage === stage) return;
      name = l.name;
      l.history = (l.history || []).concat([{ from: l.stage, to: stage, at: nowISO() }]);
      l.stage = stage;
    }, 'lead-stage');
    if (name) toast(name + ' moved to ' + stage + '.');
  }

  /* Sample follow-up messages the gym could send, and when. Demo only: nothing is sent. */
  function followUps(l, s) {
    var first = firstName(l.name);
    var how = l.email ? 'Email' : 'Text message';
    var c = l.classId ? D.find(s.classes, l.classId) : null;
    var classBit = c ? ' (' + classLine(c) + ')' : '';
    var st = l.stage;
    var lost = st === 'Lost';
    var after = { 'New': 0, 'Contacted': 1, 'Trial booked': 2, 'Joined': 3, 'Lost': -1 }[st];
    var twoDays = D.parseDate(l.createdAt) && (new Date() - D.parseDate(l.createdAt)) >= 2 * 86400000;
    var steps = [];
    steps.push({ title: 'Thank-you message', when: 'Right away, ' + D.timeAgo(l.createdAt).toLowerCase(), state: 'done',
      text: 'Hi ' + first + ', thanks for booking a free trial at Your Gym Name. We will be in touch within one business day to pick a class.' });
    steps.push({ title: 'Friendly nudge', when: '2 days later, only if no one has been in touch',
      state: st === 'New' ? (twoDays ? 'done' : 'next') : (lost ? 'stop' : 'skip'),
      text: 'Hi ' + first + ', just checking in. Would you like to pick a time for your free class? Reply here or call 905-555-0100.' });
    steps.push({ title: 'Trial reminder', when: 'The day before the trial class',
      state: lost ? 'stop' : (after >= 3 ? 'done' : (after === 2 ? 'next' : 'wait')),
      text: 'Hi ' + first + ', see you tomorrow for your free class' + classBit + '. Come 15 minutes early in comfortable sportswear and bring water.' });
    steps.push({ title: 'After the trial', when: 'The day after the trial class',
      state: lost ? 'stop' : (after >= 3 ? 'done' : 'wait'),
      text: 'Hi ' + first + ', thanks for coming in. How did it go? If you want to keep training, reply and we will help you get started.' });
    steps.push({ title: 'Welcome to the gym', when: 'When they join',
      state: lost ? 'stop' : (st === 'Joined' ? 'done' : 'wait'),
      text: 'Welcome to Your Gym Name, ' + first + '! Here is your timetable and what to bring to class.' });
    return { how: how, steps: steps };
  }

  var STEP_WORDS = {
    done: { icon: '✓', word: 'Due by now' },
    next: { icon: '◷', word: 'Next up' },
    wait: { icon: '○', word: 'Waiting' },
    skip: { icon: '−', word: 'Not needed: you were already in touch' },
    stop: { icon: '⊘', word: 'Stopped: marked Lost' }
  };

  function renderLeadDetail(s) {
    var box = $('#lead-detail');
    var l = openLeadId ? D.find(s.leads, openLeadId) : null;
    if (!box || !l) return false;
    var c = l.classId ? D.find(s.classes, l.classId) : null;
    var fu = followUps(l, s);
    var rows = [
      ['Email', l.email ? esc(l.email) : '<span class="muted">Not given</span>'],
      ['Phone', l.phone ? esc(l.phone) : '<span class="muted">Not given</span>'],
      ['Who is training', groupTag(l.group) || '<span class="muted">Not given</span>'],
      ['Class type', esc(discLabel(l.discipline))],
      ['Preferred class', c ? esc(classLine(c)) : (l.classId ? '<span class="muted">That class is no longer on the timetable</span>' : 'Any class is fine')],
      ['Message', l.message ? esc(l.message) : '<span class="muted">No message</span>'],
      ['Came from', esc(l.source || 'Website')],
      ['Received', esc(dateTime(l.createdAt))]
    ];
    var history = (l.history || []).slice().reverse();
    box.innerHTML =
      '<p class="kicker">Trial request <span class="sample-chip">Sample</span></p>' +
      '<h2 id="lead-dlg-title" tabindex="-1">' + esc(l.name) + '</h2>' +
      '<p>Stage: <strong>' + esc(l.stage) + '</strong></p>' +
      '<dl class="detail-list">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl>' +
      '<form class="form-row" id="lead-stage-form" novalidate><div class="field"><label for="lead-stage">Move to stage</label><select id="lead-stage">' +
      D.leadStages.map(function (st) { return '<option value="' + esc(st) + '"' + (st === l.stage ? ' selected' : '') + '>' + esc(st) + '</option>'; }).join('') +
      '</select></div><div class="field"><span class="label" aria-hidden="true">&nbsp;</span><button type="submit" class="btn btn-sm">Move</button></div></form>' +
      '<h3 class="mt">Follow-up messages you could send</h3>' +
      '<p class="note"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v6M12 7.5v.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' +
      '<span><strong>Demo: nothing is sent.</strong> These are sample messages you could send by ' + esc(fu.how.toLowerCase()) + ', and when to send each one. They follow the stage you set.</span></p>' +
      '<ol class="timeline">' + fu.steps.map(function (st) {
        var w = STEP_WORDS[st.state];
        return '<li class="is-' + st.state + '"><span class="dot" aria-hidden="true">' + w.icon + '</span>' +
          '<h4>' + esc(st.title) + '</h4><p class="when"><span class="state">' + esc(w.word) + '.</span> ' + esc(st.when) + '. ' + esc(fu.how) + '.</p>' +
          '<blockquote>' + esc(st.text) + '</blockquote></li>';
      }).join('') + '</ol>' +
      (history.length ? '<h3 class="mt">What you changed</h3><ul class="small">' + history.map(function (h) {
        return '<li>' + esc(dateTime(h.at)) + ': moved from ' + esc(h.from) + ' to ' + esc(h.to) + '</li>';
      }).join('') + '</ul>' : '');
    return true;
  }

  function openLead(id, opener) {
    var dlg = $('#lead-dialog');
    openLeadId = id;
    leadOpener = opener || null;
    if (!renderLeadDetail(D.load())) { openLeadId = null; return; }
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
    else dlg.setAttribute('open', '');
    var h = $('#lead-dlg-title');
    if (h) h.focus();
  }

  function closeLead() {
    var dlg = $('#lead-dialog');
    if (dlg.open && typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open');
  }

  function initLeads() {
    var dlg = $('#lead-dialog');
    knownLeads = D.load().leads.map(function (l) { return l.id; });

    $('#pipeline').addEventListener('click', function (e) {
      var open = e.target.closest('[data-open-lead]');
      var mv = e.target.closest('[data-move-lead]');
      if (open) openLead(open.getAttribute('data-open-lead'), open);
      if (mv) {
        var id = mv.getAttribute('data-move-lead');
        moveLead(id, mv.getAttribute('data-to'));
        var again = document.querySelector('#card-' + CSS.escape(id) + ' [data-move-lead]') || document.querySelector('#card-' + CSS.escape(id) + ' .lead-open');
        if (again) again.focus();
        flash(document.getElementById('card-' + id));
      }
    });

    dlg.addEventListener('click', function (e) {
      if (e.target === dlg || (e.target.closest && e.target.closest('[data-close]'))) closeLead();
    });
    dlg.addEventListener('submit', function (e) {
      if (e.target.id !== 'lead-stage-form') return;
      e.preventDefault();
      var to = $('#lead-stage').value;
      moveLead(openLeadId, to);
      var sel = $('#lead-stage');
      if (sel) sel.focus();
    });
    dlg.addEventListener('close', function () {
      var id = openLeadId;
      openLeadId = null;
      var back = id ? document.querySelector('[data-open-lead="' + CSS.escape(id) + '"]') : null;
      (back || leadOpener || $('#page-h')).focus();
    });

    /* leads.html?lead=<id> opens that request (links from the dashboard). */
    var m = /[?&]lead=([^&]+)/.exec(location.search);
    if (m) {
      var id = decodeURIComponent(m[1]);
      setTimeout(function () { openLead(id, null); }, 0);
    }

    return function (s, reason) {
      renderPipeline(s);
      if (openLeadId && !renderLeadDetail(s)) closeLead();
      var ids = s.leads.map(function (l) { return l.id; });
      if (reason !== 'reset') {
        s.leads.forEach(function (l) { if (knownLeads.indexOf(l.id) === -1) toast('New trial request from ' + l.name + '.'); });
      }
      knownLeads = ids;
    };
  }

  /* =====================================================================
     3. Tablet check-in (app/checkin.html)
     ===================================================================== */

  /* The member's class today that is closest to now (or null: open training). */
  function classForNow(s, m) {
    var today = todayDayId();
    var list = s.classes.filter(function (c) { return c.day === today && c.group === m.group && c.discipline === m.discipline; });
    if (!list.length) return null;
    var now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
    function start(c) { var p = c.time.split(':'); return (+p[0]) * 60 + (+p[1]); }
    list.sort(function (a, b) { return Math.abs(start(a) - mins) - Math.abs(start(b) - mins); });
    return list[0];
  }

  function memberButton(m) {
    return '<li><button type="button" class="kiosk-member" data-checkin="' + esc(m.id) + '">' +
      '<span class="avatar-sm" aria-hidden="true">' + esc(initials(m.name)) + '</span>' +
      '<span class="nm">' + esc(m.name) + '</span>' +
      '<span class="sub">' + beltChip(m.belt) + '<span>' + esc(discLabel(m.discipline)) + '</span></span></button></li>';
  }

  function renderResults(s) {
    var input = $('#checkin-name'), out = $('#checkin-results'), count = $('#checkin-count');
    if (!input) return [];
    var q = input.value.trim().toLowerCase();
    if (!q) { out.innerHTML = ''; count.textContent = ''; return []; }
    var list = s.members.filter(function (m) { return m.name.toLowerCase().indexOf(q) > -1; })
      .sort(function (a, b) { return a.name < b.name ? -1 : 1; }).slice(0, 12);
    out.innerHTML = list.length ? list.map(memberButton).join('') :
      '<li><p class="empty">No member found. Check the spelling, or ask at the front desk.</p></li>';
    count.textContent = list.length ? plural(list.length, 'member') + ' found. Tab to a name and press Enter to check in.' : 'No member found.';
    return list;
  }

  function renderToday(s) {
    var node = $('#today-list');
    if (!node) return;
    var list = s.attendance.filter(function (a) { return isToday(a.at); }).slice().reverse();
    $('#today-count').textContent = plural(list.length, 'check-in') + ' today';
    if (!list.length) { node.innerHTML = '<li><p class="empty">No one has checked in yet today. Try Scan QR (demo).</p></li>'; return; }
    node.innerHTML = list.map(function (a) {
      var c = a.classId ? D.find(s.classes, a.classId) : null;
      var m = D.find(s.members, a.memberId);
      return '<li><div class="row-main"><strong>' + esc(a.member) + '</strong><span>' + esc(clock(a.at)) + '. ' +
        esc(c ? c.name : 'Open training') + '</span></div>' + (m ? beltChip(m.belt) : '') + '</li>';
    }).join('');
  }

  function showWelcome(memberId, viaScan) {
    var s = D.load();
    var m = D.find(s.members, memberId);
    if (!m) return;
    var already = todaysCheckin(s, m.id);
    var c = null, record = null;
    if (!already) {
      c = classForNow(s, m);
      record = { id: D.uid('checkin'), memberId: m.id, member: m.name, classId: c ? c.id : '', at: nowISO() };
      s = D.update(function (st) {
        st.attendance.push(record);
        var mm = D.find(st.members, m.id);
        if (mm) mm.lastCheckIn = record.at;
      }, 'checkin');
    } else {
      c = already.classId ? D.find(s.classes, already.classId) : null;
    }
    var week = checkinsLast7(s).length;
    var box = $('#kiosk-welcome');
    var day = c ? D.day(c.day) : null;
    var what = c ? 'for ' + c.name + ', ' + (day ? day.label : '') + ' at ' + D.fmtTime(c.time) : 'for open training (no class of yours on today\'s timetable)';
    box.innerHTML =
      '<div class="big-tick" aria-hidden="true">✓</div>' +
      (viaScan ? '<p class="sample-chip">Demo scan: a sample member</p>' : '') +
      '<h2 id="welcome-h" tabindex="-1">' + (already ? 'You are already in, ' : 'Welcome, ') + esc(firstName(m.name)) + '!</h2>' +
      '<p class="belt-line">' + beltChip(m.belt) + stripesHtml(m) + '<span class="muted">' + esc(discLabel(m.discipline)) + '</span></p>' +
      '<p class="lead">' + (already ? 'We have you checked in at ' + esc(clock(already.at)) + ' today, ' + esc(what) + '.' : 'You are checked in ' + esc(what) + '. Have a great class.') + '</p>' +
      '<p class="muted small">' + (already ? 'No second check-in was added.' : 'Saved. ' + plural(week, 'check-in') + ' in the last 7 days. The dashboard count is updated.') + '</p>' +
      '<div class="actions"><button type="button" class="btn btn-xl" data-next-person>Next person</button><a class="link-arrow" href="index.html">See the dashboard</a></div>';
    $('#kiosk-find').hidden = true;
    box.hidden = false;
    $('#welcome-h').focus();
  }

  function backToSearch() {
    var box = $('#kiosk-welcome');
    box.hidden = true;
    box.innerHTML = '';
    $('#kiosk-find').hidden = false;
    var input = $('#checkin-name');
    input.value = '';
    renderResults(D.load());
    input.focus();
  }

  function initCheckin() {
    var input = $('#checkin-name');
    input.addEventListener('input', function () { renderResults(D.load()); });
    $('#checkin-go').disabled = false; /* starts disabled in the HTML: no sending with JavaScript off */
    $('#checkin-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var list = renderResults(D.load());
      if (list.length === 1) showWelcome(list[0].id, false);
    });
    $('#checkin-results').addEventListener('click', function (e) {
      var b = e.target.closest('[data-checkin]');
      if (b) showWelcome(b.getAttribute('data-checkin'), false);
    });
    $('#checkin-scan').addEventListener('click', function () {
      var s = D.load();
      var notIn = s.members.filter(function (m) { return !todaysCheckin(s, m.id); });
      if (!notIn.length) { toast('Everyone has checked in today. Press Reset demo to start again.'); return; }
      var withClass = notIn.filter(function (m) { return classForNow(s, m); });
      var pick = (withClass.length ? withClass : notIn)[0];
      showWelcome(pick.id, true);
    });
    $('#kiosk-welcome').addEventListener('click', function (e) {
      if (e.target.closest('[data-next-person]')) backToSearch();
    });
    return function (s, reason) {
      if (reason === 'reset' && !$('#kiosk-welcome').hidden) backToSearch();
      renderResults(s);
      renderToday(s);
    };
  }

  /* =====================================================================
     4. Belt progress (app/belts.html)
     ===================================================================== */

  var beltFilter = { group: 'all', discipline: 'all', show: 'all' };

  function classesNote(s, m) {
    if (m.lastStripeAt) {
      var since = D.parseDate(m.lastStripeAt);
      var n = s.attendance.filter(function (a) { return a.memberId === m.id && D.parseDate(a.at) >= since; }).length;
      return { n: n, text: (m.lastStripeAt === m.promotedAt ? 'since new belt (' : D.hasDegrees(m) ? 'since last degree (' : 'since last stripe (') + D.fmtDate(String(m.lastStripeAt).slice(0, 10), { short: true }) + ')' };
    }
    var start = startOfDaysAgo(14);
    return { n: s.attendance.filter(function (a) { return a.memberId === m.id && onOrAfter(a.at, start); }).length, text: 'in the last 14 days' };
  }

  function beltMatches(m) {
    return (beltFilter.group === 'all' || m.group === beltFilter.group) &&
      (beltFilter.discipline === 'all' || m.discipline === beltFilter.discipline) &&
      (beltFilter.show === 'all' || m.readyToPromote);
  }

  function beltActions(m, where) {
    var nb = nextBelt(m);
    var max = D.maxStripes(m), deg = D.hasDegrees(m), full = m.stripes >= max;
    var h = '';
    if (where !== 'ready' && max) {
      h += '<button type="button" class="btn btn-sm btn-quiet" data-add-stripe="' + esc(m.id) + '"' + (full ? ' disabled' : '') + '>' +
        (full ? (deg ? 'All 10 degrees' : 'All 4 stripes') : (deg ? 'Add degree' : 'Add stripe')) + '<span class="sr-only">: ' + esc(m.name) + '</span></button>';
    }
    h += nb ? '<button type="button" class="btn btn-sm' + (m.readyToPromote ? '' : ' btn-quiet') + '" data-promote="' + esc(m.id) + '">Promote<span class="sr-only"> ' + esc(m.name) + ' to ' + esc(nb.label) + ' belt</span></button>'
      : '<span class="muted small">Top belt</span>';
    if (where === 'ready') h += '<button type="button" class="btn btn-sm btn-quiet" data-not-ready="' + esc(m.id) + '">Not yet<span class="sr-only">: take ' + esc(m.name) + ' off the ready list</span></button>';
    return h;
  }

  function renderBelts(s) {
    var rows = s.members.filter(beltMatches).sort(function (a, b) {
      var ia = D.belts.indexOf(D.belt(a.belt)), ib = D.belts.indexOf(D.belt(b.belt));
      return (ib - ia) || (b.stripes - a.stripes) || (a.name < b.name ? -1 : 1);
    });
    var ready = s.members.filter(function (m) {
      return m.readyToPromote && (beltFilter.group === 'all' || m.group === beltFilter.group) && (beltFilter.discipline === 'all' || m.discipline === beltFilter.discipline);
    });

    $('#ready-count').textContent = plural(ready.length, 'member') + ' ready';
    $('#ready-list').innerHTML = ready.length ? ready.map(function (m) {
      var nb = nextBelt(m);
      return '<li id="ready-' + esc(m.id) + '"><div class="card"><h3>' + esc(m.name) + '</h3>' +
        '<p class="belt-cell">' + beltChip(m.belt) + stripesHtml(m) + '</p>' +
        '<p class="muted small">' + esc(discLabel(m.discipline)) + '. ' + (nb ? 'Next: ' + esc(nb.label) + ' belt.' : 'Already at the top belt.') + '</p>' +
        '<div class="tags">' + groupTag(m.group) + '</div><div class="act-cell">' + beltActions(m, 'ready') + '</div></div></li>';
    }).join('') : '<li><p class="empty">No one in this view is marked ready. A jiu-jitsu member goes on this list when they get their fourth stripe.</p></li>';

    $('#belt-result').textContent = 'Showing ' + rows.length + ' of ' + s.members.length + ' sample members.';
    var body = $('#belt-rows');
    body.innerHTML = rows.length ? rows.map(function (m) {
      var cn = classesNote(s, m);
      return '<tr id="m-' + esc(m.id) + '">' +
        '<th scope="row" class="cell-main" data-label="Member">' + esc(m.name) + (m.readyToPromote ? ' <span class="ready-mark">Ready</span>' : '') + '</th>' +
        '<td data-label="Group">' + groupTag(m.group) + '</td>' +
        '<td data-label="Class type">' + esc(discLabel(m.discipline)) + '</td>' +
        '<td data-label="Belt"><span class="belt-cell">' + beltChip(m.belt) + stripesHtml(m) + '</span></td>' +
        '<td data-label="Classes"><span><b>' + cn.n + '</b> <span class="muted small">' + esc(cn.text) + '</span></span></td>' +
        '<td data-label="Actions"><div class="act-cell">' + beltActions(m, 'table') + '</div></td></tr>';
    }).join('') : '<tr><td colspan="6"><p class="empty">No members match. Try another group or class type.</p></td></tr>';
  }

  function focusAfter(selList) {
    for (var i = 0; i < selList.length; i++) {
      var n = document.querySelector(selList[i]);
      if (n && !n.disabled) { n.focus(); return; }
    }
  }

  function initBelts() {
    $all('[data-belt-group]').forEach(function (b) {
      b.addEventListener('click', function () {
        beltFilter.group = b.getAttribute('data-belt-group');
        $all('[data-belt-group]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderBelts(D.load());
      });
    });
    var disc = $('#belt-discipline');
    disc.innerHTML = '<option value="all">All class types</option>' + D.disciplines.map(function (d) { return '<option value="' + d.id + '">' + esc(d.label) + '</option>'; }).join('');
    disc.addEventListener('change', function () { beltFilter.discipline = disc.value; renderBelts(D.load()); });
    var show = $('#belt-show');
    show.addEventListener('change', function () { beltFilter.show = show.value; renderBelts(D.load()); });

    document.addEventListener('click', function (e) {
      var add = e.target.closest('[data-add-stripe]');
      var pro = e.target.closest('[data-promote]');
      var nr = e.target.closest('[data-not-ready]');
      if (add) {
        var id = add.getAttribute('data-add-stripe'), msg = '';
        D.update(function (s) {
          var m = D.find(s.members, id);
          if (!m) return;
          var max = D.maxStripes(m), deg = D.hasDegrees(m);
          if (m.stripes >= max) return;
          m.stripes += 1;
          m.lastStripeAt = nowISO();
          if (deg) { msg = m.name + ' is now ' + (m.stripes === 8 ? 'an ' : 'a ') + ordinal(m.stripes) + ' degree black belt.'; return; }
          if (m.stripes >= max) m.readyToPromote = true;
          msg = m.name + ': stripe added (' + m.stripes + ' of ' + max + ')' + (m.stripes >= max ? '. Now on the ready list.' : '.');
        }, 'stripe');
        if (msg) toast(msg);
        focusAfter(['[data-add-stripe="' + id + '"]', '#m-' + CSS.escape(id) + ' [data-promote]', '#belt-h']);
        flash(document.getElementById('m-' + id));
      }
      if (pro) {
        var pid = pro.getAttribute('data-promote');
        var m0 = D.find(D.load().members, pid), nb = m0 ? nextBelt(m0) : null;
        if (!m0 || !nb) return;
        var from = D.belt(m0.belt);
        ask({
          title: 'Promote ' + m0.name + '?',
          html: '<p>From <strong>' + esc(from.label) + ' belt</strong> to <strong>' + esc(nb.label) + ' belt</strong>.' + (m0.discipline !== 'bjj' ? '' : nb.id === 'black' ? ' From here they earn degrees, not stripes.' : ' Stripes start again at 0.') + '</p>' +
            '<p class="muted">Demo: this changes the sample data in this browser only.</p>',
          actions: [{ label: 'Promote to ' + nb.label + ' belt', value: 'yes', primary: true }, { label: 'Cancel', value: 'cancel' }]
        }).then(function (v) {
          if (v !== 'yes') return;
          D.update(function (s) {
            var m = D.find(s.members, pid);
            if (!m) return;
            m.belt = nb.id; m.stripes = 0; m.readyToPromote = false;
            m.lastStripeAt = nowISO(); m.promotedAt = m.lastStripeAt;
          }, 'promote');
          toast(m0.name + ' is now a ' + nb.label + ' belt.');
          focusAfter(['#m-' + CSS.escape(pid) + ' [data-promote]', '#m-' + CSS.escape(pid) + ' [data-add-stripe]', '#ready-h']);
          flash(document.getElementById('m-' + pid));
        });
      }
      if (nr) {
        var rid = nr.getAttribute('data-not-ready'), nm = '';
        D.update(function (s) { var m = D.find(s.members, rid); if (m) { m.readyToPromote = false; nm = m.name; } }, 'ready');
        if (nm) toast(nm + ' is off the ready list.');
        $('#ready-h').focus();
      }
    });
    return function (s) { renderBelts(s); };
  }

  /* =====================================================================
     5. Payment status, view only (app/payments.html)
     ===================================================================== */

  var payFilter = { status: 'all', group: 'all', q: '' };

  function renderPayments(s) {
    var latest = latestPayments(s);
    var periods = Object.keys(latest).map(function (k) { return latest[k].period; }).sort();
    var period = periods[periods.length - 1] || '';
    $all('[data-pay-period]').forEach(function (n) { n.textContent = period ? monthLabel(period) : 'this month'; });

    var counts = { paid: 0, due: 0, failed: 0 };
    s.members.forEach(function (m) { var p = latest[m.id]; if (p && counts[p.status] != null) counts[p.status] += 1; });
    $('#pay-summary').innerHTML = D.paymentStatuses.map(function (st) {
      return '<li><b>' + counts[st.id] + '</b>' + statusPill(st.id) + '</li>';
    }).join('');
    $all('[data-pay-status]').forEach(function (b) {
      var id = b.getAttribute('data-pay-status');
      $('[data-n]', b).textContent = id === 'all' ? s.members.length : counts[id];
    });

    var order = { failed: 0, due: 1, paid: 2 };
    var q = payFilter.q.toLowerCase();
    var rows = s.members.filter(function (m) {
      var p = latest[m.id];
      return (payFilter.status === 'all' || (p && p.status === payFilter.status)) &&
        (payFilter.group === 'all' || m.group === payFilter.group) &&
        (!q || m.name.toLowerCase().indexOf(q) > -1);
    }).sort(function (a, b) {
      var pa = latest[a.id], pb = latest[b.id];
      return ((pa ? order[pa.status] : 3) - (pb ? order[pb.status] : 3)) || (a.name < b.name ? -1 : 1);
    });
    $('#pay-result').textContent = 'Showing ' + rows.length + ' of ' + s.members.length + ' sample members.';
    $('#pay-rows').innerHTML = rows.length ? rows.map(function (m) {
      var p = latest[m.id], prev = p ? previousPayment(s, m.id, p.period) : null;
      return '<tr><th scope="row" class="cell-main" data-label="Member">' + esc(m.name) + '</th>' +
        '<td data-label="Group">' + groupTag(m.group) + '</td>' +
        '<td data-label="This month">' + (p ? statusPill(p.status) : statusPill('')) + '</td>' +
        '<td data-label="Date">' + (p ? '<time datetime="' + esc(p.date) + '">' + esc(D.fmtDate(p.date)) + '</time>' : '') + '</td>' +
        '<td data-label="Last month">' + (prev ? statusPill(prev.status) : '<span class="muted">No record</span>') + '</td></tr>';
    }).join('') : '<tr><td colspan="5"><p class="empty">No members match these filters.</p></td></tr>';
  }

  function initPayments() {
    $all('[data-pay-status]').forEach(function (b) {
      b.addEventListener('click', function () {
        payFilter.status = b.getAttribute('data-pay-status');
        $all('[data-pay-status]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderPayments(D.load());
      });
    });
    var g = $('#pay-group');
    g.addEventListener('change', function () { payFilter.group = g.value; renderPayments(D.load()); });
    var q = $('#pay-search');
    q.addEventListener('input', function () { payFilter.q = q.value.trim(); renderPayments(D.load()); });
    return function (s) { renderPayments(s); };
  }

  /* ---------- Start ---------- */

  function init() {
    var tool = document.body.getAttribute('data-tool');
    var inits = { dashboard: initDashboard, leads: initLeads, checkin: initCheckin, belts: initBelts, payments: initPayments };
    var render = inits[tool] ? inits[tool]() : null;
    function all(reason) {
      var s = D.load();
      renderNavCount(s);
      if (render) render(s, reason);
    }
    all('start');
    D.onChange(function (e) { all(e && e.reason); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
