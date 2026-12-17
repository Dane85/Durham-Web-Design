// Durham Web Design: when Dane is signed in to /ai/tools/, add his private links to the menu on every page.
// Visitors never see this: nothing is asked of the server unless the signed-in marker is set in this browser,
// and the links only appear after the server confirms the sign-in. The tools themselves check the sign-in again.
(function () {
  if (!/(?:^|; )dwd_in=1(?:;|$)/.test(document.cookie)) return;
  var LINKS = [['Inbox', '/ai/tools/#inbox'], ['Lead replies', '/ai/tools/#leads'], ['Proposals', '/ai/tools/#proposal'], ['Prospect check', '/ai/tools/#audit'], ['Status', '/ai/tools/#status'], ['Brand builder', 'https://claude.ai/artifact/GnyyBS1ZV3RkRaTUDi3fi9']];
  // Links that leave the site open in a new tab.
  function ext(a) { if (/^https:/.test(a.getAttribute('href'))) { a.target = '_blank'; a.rel = 'noopener'; } }
  function post(body) {
    return fetch('/ai/tools.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  function forget() { document.cookie = 'dwd_in=; path=/; max-age=0; secure; samesite=lax'; }
  function signOut(e) {
    e.preventDefault();
    post({ action: 'sign_out' }).catch(function () {}).then(function () { forget(); location.href = '/'; });
  }
  function build() {
    var css = document.createElement('style');
    css.textContent =
      '.owner-menu{position:relative}' +
      '.owner-menu summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid var(--line);color:var(--ink);font-weight:600;font-size:.94rem}' +
      '.owner-menu summary::-webkit-details-marker{display:none}' +
      '.owner-menu summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}' +
      '.owner-menu ul{position:absolute;right:0;top:calc(100% + 8px);min-width:200px;margin:0;padding:8px;list-style:none;background:var(--bg);border:1px solid var(--line);border-radius:14px;box-shadow:0 12px 30px rgba(0,0,0,.25);z-index:60}' +
      '.owner-menu li a{display:block;padding:10px 12px;border-radius:10px;color:var(--ink);text-decoration:none;font-weight:500}' +
      '.owner-menu li a:hover{background:color-mix(in srgb,var(--accent) 12%,transparent)}' +
      '.owner-menu li.sep{border-top:1px solid var(--line);margin-top:6px;padding-top:6px}';
    document.head.appendChild(css);

    var actions = document.querySelector('.site-header .nav-actions');
    if (actions) {
      var d = document.createElement('details'); d.className = 'owner-menu';
      var s = document.createElement('summary'); s.textContent = 'My tools'; d.appendChild(s);
      var ul = document.createElement('ul');
      LINKS.forEach(function (l) { var li = document.createElement('li'), a = document.createElement('a'); a.href = l[1]; a.textContent = l[0]; ext(a); li.appendChild(a); ul.appendChild(li); });
      var out = document.createElement('li'); out.className = 'sep';
      var oa = document.createElement('a'); oa.href = '#'; oa.textContent = 'Sign out'; oa.addEventListener('click', signOut); out.appendChild(oa); ul.appendChild(out);
      d.appendChild(ul);
      ul.addEventListener('click', function (e) { if (e.target.closest('a')) d.open = false; });
      document.addEventListener('click', function (e) { if (d.open && !d.contains(e.target)) d.open = false; });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') d.open = false; });
      actions.insertBefore(d, actions.firstChild);
    }
    var mobile = document.getElementById('mobileNav');
    if (mobile) {
      LINKS.forEach(function (l) {
        var a = document.createElement('a'); a.href = l[1]; ext(a); a.textContent = l[0] + ' ';
        var sp = document.createElement('span'); sp.textContent = '\u2192'; a.appendChild(sp);
        mobile.insertBefore(a, mobile.firstChild);
      });
    }
  }
  post({ action: 'status' }).then(function (s) { if (s && s.signed_in) build(); else forget(); }).catch(function () {});
})();
