// Durham Web Design: website assistant widget.
// Shows only when /assistant/chat.php reports enabled (an API key is set on the server).
// The conversation lives in this page's memory only; nothing is stored in the browser.
(function () {
  'use strict';
  var ENDPOINT = '/assistant/chat.php';
  var NAME = 'Epic'; // the assistant's name; also set in assistant/chat.php
  var MAX_CHARS = 600;
  var history = [];      // [{role, content}]
  var busy = false;
  var built = false;
  var els = {};

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }

  // Plain text, with web addresses and email turned into links. No HTML from the reply is trusted.
  function fillText(node, text) {
    var re = /(https?:\/\/[^\s<>()]+[^\s<>().,!?;:'"]|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
    var last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) node.appendChild(document.createTextNode(text.slice(last, m.index)));
      var isMail = m[0].indexOf('@') > -1 && m[0].indexOf('://') === -1;
      var a = el('a', { href: isMail ? 'mailto:' + m[0] : m[0] }, m[0]);
      if (!isMail && m[0].indexOf(location.origin) !== 0) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      node.appendChild(a);
      last = m.index + m[0].length;
    }
    if (last < text.length) node.appendChild(document.createTextNode(text.slice(last)));
  }

  function addMessage(role, text) {
    var p = el('p', { 'class': 'asst-msg ' + (role === 'user' ? 'them' : 'bot') });
    p.appendChild(el('span', { 'class': 'who' }, role === 'user' ? 'You' : NAME));
    fillText(p, text);
    els.log.appendChild(p);
    els.log.scrollTop = els.log.scrollHeight;
    return p;
  }

  function setBusy(on) {
    busy = on;
    els.send.disabled = on;
    els.typing.hidden = !on;
    if (on) els.log.scrollTop = els.log.scrollHeight;
  }

  function fail(kind) {
    var msg = kind === 'slow_down'
      ? "That's a lot of messages in a short time. Give it a few minutes, or use the quote form on this page."
      : kind === 'daily_limit'
        ? NAME + " has reached the limit for today. Please use the quote form on this page and Dane will reply."
        : "Sorry, " + NAME + " isn't available right now. Please use the quote form on this page, or email epicexpressions2021@gmail.com.";
    addMessage('assistant', msg);
  }

  function send(text) {
    if (busy) return;
    text = (text || '').trim().slice(0, MAX_CHARS);
    if (!text) return;
    addMessage('user', text);
    history.push({ role: 'user', content: text });
    els.input.value = '';
    setBusy(true);

    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history.slice(-12) })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, body: j }; });
    }).then(function (res) {
      if (!res.ok || !res.body.reply) { history.pop(); fail(res.body.error); return; }
      history.push({ role: 'assistant', content: res.body.reply });
      addMessage('assistant', res.body.reply);
      if (res.body.lead_sent) {
        if (typeof window.gtag === 'function') window.gtag('event', 'generate_lead', { event_category: 'Lead', event_label: 'AI assistant' });
        // Email Dane a heads-up. The details stay on the server (tools page, Inbox).
        fetch('https://api.web3forms.com/submit', {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, keepalive: true,
          body: JSON.stringify({
            access_key: '86be778f-1b8e-434d-95ed-16ac46065844',
            subject: '[Website chat] New lead',
            from_name: 'Durham Web Design Assistant',
            message: 'A visitor left their details in the website chat. Open the Inbox tab on https://durhamweb.design/ai/tools/ to see them.'
          })
        }).catch(function () {});
      }
    }).catch(function () {
      history.pop(); fail();
    }).then(function () {
      setBusy(false);
      els.input.focus();
    });
  }

  function open() {
    els.panel.hidden = false;
    els.launch.setAttribute('aria-expanded', 'true');
    document.documentElement.classList.add('asst-open');
    els.input.focus();
  }
  function close() {
    els.panel.hidden = true;
    els.launch.setAttribute('aria-expanded', 'false');
    document.documentElement.classList.remove('asst-open');
    els.launch.focus();
  }

  function build() {
    if (built) return; built = true;

    els.launch = el('button', { type: 'button', 'class': 'asst-launch', 'aria-expanded': 'false', 'aria-controls': 'asstPanel' });
    els.launch.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4V5Z"/></svg>';
    els.launch.appendChild(el('span', null, 'Ask ' + NAME));
    els.launch.setAttribute('aria-label', 'Ask ' + NAME + ', the AI assistant');

    els.panel = el('section', { id: 'asstPanel', 'class': 'asst-panel', role: 'dialog', 'aria-label': NAME + ', the Durham Web Design AI assistant' });
    els.panel.hidden = true;

    var head = el('div', { 'class': 'asst-head' });
    var title = el('div', { 'class': 'asst-title' });
    title.appendChild(el('b', null, NAME));
    title.appendChild(el('span', { 'class': 'asst-tag' }, 'AI assistant'));
    var x = el('button', { type: 'button', 'class': 'asst-close', 'aria-label': 'Close the chat' }, '×');
    head.appendChild(title); head.appendChild(x);

    els.log = el('div', { 'class': 'asst-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'Conversation' });
    els.typing = el('p', { 'class': 'asst-typing' }, NAME + ' is typing…');
    els.typing.hidden = true;

    var form = el('form', { 'class': 'asst-form' });
    var label = el('label', { 'for': 'asstInput', 'class': 'asst-sr' }, 'Your question');
    els.input = el('textarea', { id: 'asstInput', rows: '1', maxlength: String(MAX_CHARS), placeholder: 'Ask about websites, pricing, hosting…', autocomplete: 'off' });
    els.send = el('button', { type: 'submit', 'class': 'btn btn-primary asst-send' }, 'Send');
    form.appendChild(label); form.appendChild(els.input); form.appendChild(els.send);

    var note = el('p', { 'class': 'asst-note' });
    note.appendChild(document.createTextNode(NAME + ' is an AI assistant and can be wrong. Please don’t share passwords, card or health details. Chats are processed by an outside AI provider. '));
    note.appendChild(el('a', { href: '/privacy/#assistant' }, 'Privacy'));

    els.panel.appendChild(head); els.panel.appendChild(els.log); els.panel.appendChild(els.typing);
    els.panel.appendChild(form); els.panel.appendChild(note);
    document.body.appendChild(els.panel);
    document.body.appendChild(els.launch);

    addMessage('assistant', "Hi, I'm " + NAME + ", the AI assistant for Durham Web Design. I can answer questions about websites, pricing, hosting and how it works, or pass your details to Dane.");

    els.launch.addEventListener('click', function () { els.panel.hidden ? open() : close(); });
    x.addEventListener('click', close);
    form.addEventListener('submit', function (e) { e.preventDefault(); send(els.input.value); });
    els.input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(els.input.value); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !els.panel.hidden) close(); });

    // Anything marked data-assistant-open opens the panel; anything marked data-assistant-live is shown.
    document.querySelectorAll('[data-assistant-live]').forEach(function (n) { n.hidden = false; });
    document.querySelectorAll('[data-assistant-open]').forEach(function (n) {
      n.addEventListener('click', function (e) { e.preventDefault(); open(); });
    });
  }

  fetch(ENDPOINT + '?status=1', { headers: { 'Accept': 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : { enabled: false }; })
    .then(function (j) { if (j && j.enabled === true) build(); })
    .catch(function () { /* assistant stays hidden */ });
})();
