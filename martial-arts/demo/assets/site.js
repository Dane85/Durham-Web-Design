/*
 * Gym demo: page behaviour.
 * Load after data.js, in <head>, without defer (it flags the page as "js"
 * straight away so reveal-on-scroll never hides content when JS is off).
 *
 * Every feature only runs if its elements are on the page, so the owner
 * tools (app/) can load this file too and get the demo banner, the
 * reset button, dialogs, toasts and reveal-on-scroll for free.
 *
 * Public helpers: window.GymSite.dialog(), .notice(), .toast(), .refreshReveal()
 */
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.remove('no-js');
  root.classList.add('js');

  var D = window.GymDemo;
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'html') n.innerHTML = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    if (text != null) n.textContent = text;
    return n;
  }
  var esc = D ? D.esc : function (s) { return String(s); };

  /* Path from this page to assets/img/ (pages live in the root, site/ or app/). */
  var IMG = (function () {
    var s = document.querySelector('script[src$="site.js"]');
    var src = s ? s.getAttribute('src') : '../assets/site.js';
    return src.replace(/site\.js$/, '') + 'img/';
  })();
  var PAGES = (function () {
    var p = location.pathname.replace(/\\/g, '/');
    if (/\/site\/[^/]*$/.test(p)) return { site: '', app: '../app/', start: '../' };
    if (/\/app\/[^/]*$/.test(p)) return { site: '../site/', app: '', start: '../' };
    return { site: 'site/', app: 'app/', start: '' };
  })();

  /* ---------- Dialog (uses <dialog>; falls back to alert/confirm) ---------- */

  var dlg = null;
  function getDialog() {
    if (dlg) return dlg;
    dlg = el('dialog', { class: 'modal', 'aria-labelledby': 'gym-dlg-title' });
    dlg.innerHTML =
      '<button type="button" class="modal__close" data-close aria-label="Close">&times;</button>' +
      '<div class="modal__body"><h2 id="gym-dlg-title"></h2><div class="modal__content"></div></div>' +
      '<div class="modal__actions"></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) dlg.close('cancel');            /* click on the backdrop */
      if (e.target.closest && e.target.closest('[data-close]')) dlg.close('cancel');
    });
    return dlg;
  }

  /*
   * GymSite.dialog({ title, text | html, actions: [{ label, value, primary }] })
   * Returns a Promise with the value of the button pressed ("cancel" if closed).
   */
  function dialog(opts) {
    var actions = opts.actions || [{ label: 'OK', value: 'ok', primary: true }];
    var plain = opts.text || (opts.html ? opts.html.replace(/<[^>]+>/g, ' ') : '');
    if (typeof HTMLDialogElement === 'undefined') {
      var msg = opts.title + '\n\n' + plain;
      if (actions.length > 1) return Promise.resolve(window.confirm(msg) ? actions[0].value : 'cancel');
      window.alert(msg);
      return Promise.resolve(actions[0].value);
    }
    var d = getDialog();
    var opener = document.activeElement;
    $('#gym-dlg-title', d).textContent = opts.title || '';
    var content = $('.modal__content', d);
    if (opts.html) content.innerHTML = opts.html; else { content.innerHTML = ''; content.appendChild(el('p', null, opts.text || '')); }
    var bar = $('.modal__actions', d);
    bar.innerHTML = '';
    actions.forEach(function (a) {
      var b = el('button', { type: 'button', class: a.primary ? 'btn btn-sm' : 'btn btn-sm btn-quiet' }, a.label);
      b.addEventListener('click', function () { d.close(a.value); });
      bar.appendChild(b);
    });
    return new Promise(function (resolve) {
      d.returnValue = 'cancel';
      d.addEventListener('close', function done() {
        d.removeEventListener('close', done);
        if (opener && opener.focus) opener.focus();
        resolve(d.returnValue || 'cancel');
      });
      d.showModal();
      var first = $('.modal__actions .btn', d);
      if (first) first.focus();
    });
  }

  function notice(title, text) { return dialog({ title: title, text: text, actions: [{ label: 'OK', value: 'ok', primary: true }] }); }

  /* ---------- Toast ---------- */

  var toastRegion = null;
  function toast(message) {
    if (!toastRegion) {
      toastRegion = el('div', { class: 'toast-region', role: 'status', 'aria-live': 'polite' });
      document.body.appendChild(toastRegion);
    }
    var t = el('div', { class: 'toast' }, message);
    toastRegion.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 4200);
  }

  /* ---------- Demo banner: reset and storage note ---------- */

  function initBanner() {
    $all('[data-demo-reset]').forEach(function (b) {
      b.addEventListener('click', function () {
        dialog({
          title: 'Reset the demo?',
          text: 'This clears trial requests and any changes made in this browser, and brings back the sample data.',
          actions: [{ label: 'Reset demo', value: 'reset', primary: true }, { label: 'Cancel', value: 'cancel' }]
        }).then(function (v) {
          if (v !== 'reset' || !D) return;
          D.reset();
          toast('Demo reset. The sample data is back.');
        });
      });
    });
    var mode = $('[data-demo-mode]');
    if (mode && D && D.storageMode === 'memory') {
      mode.hidden = false;
      mode.textContent = 'This browser blocks storage, so changes last until you close the tab.';
    }
  }

  /* ---------- Nav toggle (phones) ---------- */

  function initNav() {
    var btn = $('.nav-toggle');
    var nav = $('#site-nav');
    if (!btn || !nav) return;
    function set(open) {
      btn.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('is-open', open);
      $('[data-label]', btn).textContent = open ? 'Close' : 'Menu';
    }
    btn.addEventListener('click', function () { set(btn.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { set(false); btn.focus(); }
    });
    window.addEventListener('resize', function () { if (window.innerWidth > 1060) set(false); });
  }

  /* ---------- Reveal on scroll and belt animations ---------- */

  var io = null;
  function refreshReveal(ctx) {
    var targets = $all('.reveal:not(.in), .beltpath.anim:not(.play), .belt.anim:not(.play)', ctx);
    if (reduce.matches || !('IntersectionObserver' in window)) {
      targets.forEach(function (t) { t.classList.add('in', 'play'); });
      return;
    }
    if (!io) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.add('in', 'play'); io.unobserve(e.target); }
        });
      }, { threshold: 0.05, rootMargin: '0px 0px -4% 0px' });
    }
    targets.forEach(function (t) { io.observe(t); });
  }

  function initBeltReplay() {
    $all('[data-belt-replay]').forEach(function (b) {
      var target = document.getElementById(b.getAttribute('data-belt-replay'));
      if (!target) return;
      b.addEventListener('click', function () {
        if (reduce.matches) return;
        target.classList.remove('play');
        void target.offsetWidth;
        requestAnimationFrame(function () { target.classList.add('play'); });
      });
    });
  }

  /* ---------- Small render helpers ---------- */

  function groupTag(id) {
    var g = D.group(id);
    return g ? '<span class="tag tag-' + esc(g.id) + '">' + esc(g.label) + '</span>' : '';
  }
  function discLabel(id) { var x = D.discipline(id); return x ? x.label : ''; }
  function imgTag(id, sizes, lazy, extra) {
    var p = D.photo(id);
    if (!p) return '';
    return '<img src="' + D.photoSrc(id, 800, IMG) + '" srcset="' + D.photoSrcset(id, IMG) + '" sizes="' + (sizes || '(max-width: 700px) 100vw, 50vw') +
      '" width="' + p.w + '" height="' + p.h + '" alt="' + esc(p.alt) + '"' + (lazy === false ? '' : ' loading="lazy"') + ' decoding="async"' + (extra || '') + '>';
  }
  function query() {
    var q = {};
    location.search.replace(/^\?/, '').split('&').forEach(function (kv) {
      var p = kv.split('=');
      try { if (p[0]) q[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); } catch (e) { /* ignore bad input */ }
    });
    return q;
  }
  function trialLink(c) { return PAGES.site + 'trial.html?class=' + encodeURIComponent(c.id); }

  /* ---------- Home: this week's classes ---------- */

  function renderWeek(node, s) {
    var list = D.classesFromToday(s).slice(0, +(node.getAttribute('data-limit') || 8));
    if (!list.length) { node.innerHTML = '<li class="empty">No classes on the timetable yet.</li>'; return; }
    node.innerHTML = list.map(function (c) {
      var day = D.day(c.day);
      return '<li><span class="d">' + esc(day ? day.short : c.day) + '</span><span class="t">' + esc(D.fmtTime(c.time)) + '</span>' +
        '<span class="n">' + esc(c.name) + '<small>' + esc(discLabel(c.discipline)) + ' with ' + esc(c.coach) + '</small></span>' + groupTag(c.group) + '</li>';
    }).join('');
  }

  /* ---------- Classes page: timetable with filters ---------- */

  var tt = { group: 'all', discipline: 'all' };
  function renderTimetable(node, s) {
    var rows = D.classesSorted(s).filter(function (c) {
      return (tt.group === 'all' || c.group === tt.group) && (tt.discipline === 'all' || c.discipline === tt.discipline);
    });
    var body = $('tbody', node);
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="7"><p class="empty">No sample classes match. Try another group or class type.</p></td></tr>';
    } else {
      body.innerHTML = rows.map(function (c) {
        var day = D.day(c.day);
        return '<tr>' +
          '<th scope="row" class="cell-main" data-label="Class">' + esc(c.name) + '</th>' +
          '<td data-label="Day">' + esc(day ? day.label : c.day) + '</td>' +
          '<td data-label="Time"><span>' + esc(D.fmtTime(c.time)) + ' <span class="muted small">(' + esc(c.duration) + ' min)</span></span></td>' +
          '<td data-label="Group">' + groupTag(c.group) + '</td>' +
          '<td data-label="Type">' + esc(discLabel(c.discipline)) + '</td>' +
          '<td data-label="Coach">' + esc(c.coach) + '</td>' +
          '<td data-label="Try it"><a class="link-arrow" href="' + trialLink(c) + '">Try it<span class="sr-only">: ' + esc(c.name) + ', ' + esc(day ? day.label : '') + ' ' + esc(D.fmtTime(c.time)) + '</span></a></td>' +
          '</tr>';
      }).join('');
    }
    var count = $('[data-result-count]');
    if (count) {
      var g = tt.group === 'all' ? 'all groups' : D.group(tt.group).label.toLowerCase();
      var d = tt.discipline === 'all' ? 'all class types' : discLabel(tt.discipline);
      count.textContent = 'Showing ' + rows.length + ' of ' + s.classes.length + ' sample classes: ' + g + ', ' + d + '.';
    }
  }

  function initTimetableFilters() {
    var node = $('[data-render="timetable"]');
    if (!node) return;
    /* Links like classes.html?discipline=judo or ?group=kids start the table filtered. */
    var q = query();
    if (q.group && D.group(q.group)) tt.group = q.group;
    if (q.discipline && D.discipline(q.discipline)) tt.discipline = q.discipline;
    $all('[data-filter-group]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-filter-group') === tt.group)); });
    var sel0 = $('#filter-discipline');
    if (sel0) sel0.value = tt.discipline;
    $all('[data-filter-group]').forEach(function (b) {
      b.addEventListener('click', function () {
        tt.group = b.getAttribute('data-filter-group');
        $all('[data-filter-group]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderTimetable(node, D.load());
      });
    });
    var sel = $('#filter-discipline');
    if (sel) sel.addEventListener('change', function () { tt.discipline = sel.value; renderTimetable(node, D.load()); });
  }

  /* ---------- News ---------- */

  function renderNews(node, s) {
    var posts = D.newsSorted(s);
    var limit = +(node.getAttribute('data-limit') || 0);
    if (limit) posts = posts.slice(0, limit);
    if (!posts.length) { node.innerHTML = '<p class="empty">No news posts yet.</p>'; return; }
    var compact = node.getAttribute('data-style') === 'cards';
    node.innerHTML = posts.map(function (p) {
      if (compact) {
        return '<article class="card card-media lift">' + imgTag(p.photo, '(max-width: 700px) 100vw, 33vw') +
          '<div class="card-body"><p class="muted small"><time datetime="' + esc(p.date) + '">' + esc(D.fmtDate(p.date)) + '</time></p>' +
          '<h3>' + esc(p.title) + '</h3><p class="muted">' + esc(trim(p.body, 120)) + '</p>' +
          '<a class="link-arrow" href="' + PAGES.site + 'news.html#' + esc(p.id) + '">Read the post<span class="sr-only">: ' + esc(p.title) + '</span></a></div></article>';
      }
      return '<article class="card post" id="' + esc(p.id) + '">' + imgTag(p.photo, '(max-width: 680px) 100vw, 300px') +
        '<div class="post-body"><time datetime="' + esc(p.date) + '">' + esc(D.fmtDate(p.date, { long: true })) + '</time>' +
        '<h3>' + esc(p.title) + '</h3><p>' + esc(p.body) + '</p></div></article>';
    }).join('');
  }
  function trim(t, n) { t = String(t || ''); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '...' : t; }

  /* ---------- Grading and events ---------- */

  var MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  function renderEvents(node, s) {
    var list = D.eventsUpcoming(s);
    if (!list.length) { node.innerHTML = '<p class="empty">No upcoming events. Check back soon.</p>'; return; }
    node.innerHTML = list.map(function (e) {
      var d = D.parseDate(e.date);
      var btn = e.action === 'donate'
        ? '<button type="button" class="btn btn-sm" data-pay="donate" data-event="' + esc(e.id) + '">Donate</button>'
        : '<button type="button" class="btn btn-sm" data-pay="book" data-event="' + esc(e.id) + '">Book and pay</button>';
      var kind = e.type === 'grading' ? 'Grading day' : 'Event';
      return '<article class="card event lift">' +
        '<p class="dateblk" aria-hidden="true">' + MON[d.getMonth()] + '<b>' + d.getDate() + '</b>' + esc(['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()]) + '</p>' +
        '<div><p class="kicker">' + kind + ' <span class="sample-chip">Sample</span></p>' +
        '<h3>' + esc(e.title) + '</h3>' +
        '<p class="meta"><time datetime="' + esc(e.date) + '">' + esc(D.fmtDate(e.date, { long: true })) + '</time>, ' + esc(D.fmtTime(e.start)) + ' to ' + esc(D.fmtTime(e.end)) + '</p>' +
        '<div class="tags">' + (e.groups || []).map(groupTag).join('') + '</div>' +
        '<p>' + esc(e.description) + '</p>' + btn + '</div></article>';
    }).join('');
  }

  function initPayButtons() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-pay]') : null;
      if (!b) return;
      var ev = D ? D.find(D.load().events, b.getAttribute('data-event')) : null;
      var what = ev ? ev.title : 'this event';
      var isDonate = b.getAttribute('data-pay') === 'donate';
      dialog({
        title: 'Demo: no payment is taken',
        html: '<p>On a real gym website, this button would open a secure ' + (isDonate ? 'donation' : 'booking and payment') +
          ' page for <strong>' + esc(what) + '</strong>.</p><p>This is a demo, so nothing is charged and no card details are asked for.</p>',
        actions: [{ label: 'OK, got it', value: 'ok', primary: true }]
      });
    });
  }

  /* ---------- Gallery lightbox ---------- */

  function initGallery() {
    var links = $all('[data-lightbox]');
    if (!links.length || typeof HTMLDialogElement === 'undefined') return;
    var box = el('dialog', { class: 'modal lightbox', 'aria-label': 'Photo viewer' });
    box.innerHTML = '<button type="button" class="modal__close" data-close aria-label="Close photo">&times;</button>' +
      '<figure><img alt=""><figcaption></figcaption></figure>' +
      '<div class="modal__actions"><button type="button" class="btn btn-sm btn-quiet" data-step="-1">Previous photo</button>' +
      '<span class="muted small" data-pos></span>' +
      '<button type="button" class="btn btn-sm btn-quiet" data-step="1">Next photo</button></div>';
    document.body.appendChild(box);
    var img = $('img', box), cap = $('figcaption', box), pos = $('[data-pos]', box);
    var i = 0, opener = null, list = links;
    /* Only step through the photos the owner chose to show (stage 2 hook). */
    function visibleLinks() { return links.filter(function (a) { var li = a.closest('li'); return !(li && li.hidden); }); }
    function show(n) {
      i = (n + list.length) % list.length;
      var a = list[i], id = a.getAttribute('data-lightbox'), p = D.photo(id);
      img.src = D.photoSrc(id, 1600, IMG);
      img.alt = p ? p.alt : '';
      cap.textContent = (p ? p.alt + ' ' : '') + (p ? 'Photo: ' + p.by + ' on ' + p.source + '.' : '');
      pos.textContent = (i + 1) + ' of ' + list.length;
    }
    links.forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault(); opener = a; list = visibleLinks(); show(Math.max(0, list.indexOf(a))); box.showModal();
        $('[data-step="1"]', box).focus();
      });
    });
    box.addEventListener('click', function (e) {
      if (e.target === box || (e.target.closest && e.target.closest('[data-close]'))) box.close();
      var st = e.target.closest ? e.target.closest('[data-step]') : null;
      if (st) show(i + +st.getAttribute('data-step'));
    });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') show(i + 1);
      if (e.key === 'ArrowLeft') show(i - 1);
    });
    box.addEventListener('close', function () { if (opener) opener.focus(); });
  }

  /* ---------- Free trial form ---------- */

  function initTrialForm() {
    var form = $('#trial-form');
    if (!form || !D) return;
    var s = D.load();
    var classSel = $('#trial-class', form);
    var groupSel = $('#trial-group', form);
    var discSel = $('#trial-discipline', form);

    function fillClasses() {
      var keep = classSel.value;
      var g = groupSel.value, d = discSel.value;
      var list = D.classesSorted(D.load()).filter(function (c) { return (!g || c.group === g) && (!d || c.discipline === d); });
      classSel.innerHTML = '<option value="">Any class is fine</option>' + list.map(function (c) {
        var day = D.day(c.day);
        return '<option value="' + esc(c.id) + '">' + esc((day ? day.label : c.day) + ' ' + D.fmtTime(c.time) + ': ' + c.name) + '</option>';
      }).join('');
      if (keep && $('option[value="' + keep + '"]', classSel)) classSel.value = keep;
    }

    /* Pre-fill from the timetable's "Try it" links: trial.html?class=class-3 */
    var q = query();
    var picked = q['class'] ? D.find(s.classes, q['class']) : null;
    if (picked) { groupSel.value = picked.group; discSel.value = picked.discipline; }
    if (q.group && D.group(q.group)) groupSel.value = q.group;
    if (q.discipline && D.discipline(q.discipline)) discSel.value = q.discipline;
    fillClasses();
    if (picked) classSel.value = picked.id;
    groupSel.addEventListener('change', fillClasses);
    discSel.addEventListener('change', fillClasses);
    /* The submit button starts disabled in the HTML so the form can't be sent with JavaScript off. */
    $('button[type="submit"]', form).disabled = false;

    var summary = $('#trial-errors');

    function setError(field, msg) {
      var wrap = field.closest('.field');
      var errId = field.id + '-error';
      var err = document.getElementById(errId);
      if (msg) {
        wrap.classList.add('has-error');
        if (!err) { err = el('p', { class: 'field-error', id: errId }); wrap.appendChild(err); }
        err.textContent = msg;
        field.setAttribute('aria-invalid', 'true');
        var desc = (field.getAttribute('aria-describedby') || '').split(' ').filter(function (x) { return x && x !== errId; });
        desc.push(errId);
        field.setAttribute('aria-describedby', desc.join(' '));
      } else {
        wrap.classList.remove('has-error');
        if (err) err.parentNode.removeChild(err);
        field.removeAttribute('aria-invalid');
        var rest = (field.getAttribute('aria-describedby') || '').split(' ').filter(function (x) { return x && x !== errId; });
        if (rest.length) field.setAttribute('aria-describedby', rest.join(' ')); else field.removeAttribute('aria-describedby');
      }
    }

    function validate() {
      var f = form.elements, problems = [];
      var name = f['name'].value.trim(), email = f['email'].value.trim(), phone = f['phone'].value.trim();
      setError(f['name'], name ? '' : 'Please enter your name.');
      if (!name) problems.push([f['name'], 'Enter your name']);
      var emailOk = !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      var phoneOk = !phone || phone.replace(/\D/g, '').length >= 10;
      var oneWay = email || phone;
      setError(f['email'], !emailOk ? 'Please check the email address. It should look like name@example.com.' : (!oneWay ? 'Please give an email or a phone number.' : ''));
      setError(f['phone'], !phoneOk ? 'Please enter a 10-digit phone number.' : '');
      if (!emailOk) problems.push([f['email'], 'Check the email address']);
      if (!oneWay) problems.push([f['email'], 'Give an email or a phone number']);
      if (!phoneOk) problems.push([f['phone'], 'Check the phone number']);
      setError(groupSel, groupSel.value ? '' : 'Please choose who is training.');
      if (!groupSel.value) problems.push([groupSel, 'Choose who is training']);
      setError(discSel, discSel.value ? '' : 'Please choose a class type.');
      if (!discSel.value) problems.push([discSel, 'Choose a class type']);
      return problems;
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var problems = validate();
      if (problems.length) {
        summary.hidden = false;
        $('ul', summary).innerHTML = problems.map(function (p) { return '<li><a href="#' + p[0].id + '">' + esc(p[1]) + '</a></li>'; }).join('');
        summary.focus();
        return;
      }
      summary.hidden = true;
      var f = form.elements;
      var lead = D.addLead({
        name: f['name'].value, email: f['email'].value, phone: f['phone'].value,
        group: groupSel.value, discipline: discSel.value, classId: classSel.value, message: f['message'].value
      });
      showConfirm(lead);
    });

    summary.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a) return;
      e.preventDefault();
      var t = document.getElementById(a.getAttribute('href').slice(1));
      if (t) t.focus();
    });

    function showConfirm(lead) {
      var panel = $('#trial-done');
      var c = lead.classId ? D.find(D.load().classes, lead.classId) : null;
      $('[data-done-name]', panel).textContent = lead.name.split(' ')[0] || lead.name;
      var line = discLabel(lead.discipline) + ' for ' + (D.group(lead.group) ? D.group(lead.group).label.toLowerCase() : '');
      if (c) line += ', ' + D.day(c.day).label + ' at ' + D.fmtTime(c.time);
      $('[data-done-what]', panel).textContent = line + '.';
      form.hidden = true;
      $('#trial-intro').hidden = true;
      panel.hidden = false;
      $('h2', panel).focus();
      toast('Trial request saved in this browser.');
    }

    var again = $('[data-trial-again]');
    if (again) again.addEventListener('click', function () {
      form.reset(); fillClasses();
      $all('.has-error', form).forEach(function (w) { var i = $('input,select,textarea', w); if (i) setError(i, ''); });
      $('#trial-done').hidden = true; form.hidden = false; $('#trial-intro').hidden = false;
      form.elements['name'].focus();
    });
  }

  /* ---------- Gallery: show only the photos the owner picked (stage 2 hook) ---------- */

  /* The gallery markup stays in the HTML (it works without JS). With JS on,
     photos the owner switched off in the owner tools are hidden.
     state.gallery is a list of photo ids; if it is missing, every photo shows. */
  function applyGallery(s) {
    var list = $('.gallery');
    if (!list) return;
    var shown = Array.isArray(s.gallery) ? s.gallery : null;
    var count = 0;
    $all('[data-lightbox]', list).forEach(function (a) {
      var li = a.closest('li') || a;
      var on = !shown || shown.indexOf(a.getAttribute('data-lightbox')) > -1;
      li.hidden = !on;
      if (on) count += 1;
    });
    var empty = $('[data-gallery-empty]');
    if (!empty) {
      empty = el('p', { class: 'empty', 'data-gallery-empty': '' }, 'No photos in the gallery right now. Check back soon.');
      list.parentNode.insertBefore(empty, list.nextSibling);
    }
    empty.hidden = count > 0;
  }

  /* ---------- Render everything that reads the shared state ---------- */

  var renderers = {
    'week': renderWeek,
    'timetable': renderTimetable,
    'news': renderNews,
    'events': renderEvents,
    'lead-count': function (node, s) { node.textContent = String(s.leads.length); }
  };

  function renderAll() {
    if (!D) return;
    var s = D.load();
    $all('[data-render]').forEach(function (node) {
      var fn = renderers[node.getAttribute('data-render')];
      if (fn) fn(node, s);
    });
    applyGallery(s);
    refreshReveal();
  }

  function init() {
    initBanner();
    initNav();
    initTimetableFilters();
    renderAll();
    initBeltReplay();
    initPayButtons();
    initGallery();
    initTrialForm();
    refreshReveal();
    if (D) D.onChange(function () { renderAll(); });
  }

  window.GymSite = { dialog: dialog, notice: notice, toast: toast, refreshReveal: refreshReveal, renderAll: renderAll };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
