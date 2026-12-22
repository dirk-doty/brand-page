/* DOTY: the Meta Pixel for doty.media (dataset "Dad of the Year", 3008122299534568).
   PageView on every page that loads this file. ViewContent on the sales page. One Purchase per sale on the order pages, matched to the server Purchase by the Stripe session id.
   The scorecard on ScoreApp carries the same Pixel and sends Lead and CompleteRegistration from there. */
(function () {
  if (window.fbq) return;
  /* Our own review links never reach the Pixel (4 Dec 2026). */
  try { if (/[?&](review|internal)=1(&|$)/.test(location.search) || localStorage.getItem('doty-internal') === '1') return; } catch (e) {}
  !function (f, b, e, v, n, t, s) {
    if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
    t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
  }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  var PIXEL = '3008122299534568';
  var path = location.pathname.replace(/\/$/, '').replace(/\.html$/, '');
  var sid = new URLSearchParams(location.search).get('session_id') || '';
  var order = /^\/(thanks|council|summit|summit-monthly|start)$/.test(path) && /^cs_[A-Za-z0-9_]+$/.test(sid);
  /* Plain pages: start the Pixel right away. An order page opened with no order in its link is a visit, never a Purchase (22 Dec 2026). */
  if (!order) {
    fbq('init', PIXEL);
    fbq('track', 'PageView');
    if (path === '/deck' || path === '/deck-preview') fbq('track', 'ViewContent', { content_name: 'Dad Shift sales page' });
    if (path === '/saturdays') fbq('track', 'ViewContent', { content_name: '52 Saturday Mornings sales page', value: 29, currency: 'USD' });
    return;
  }
  /* Order pages: ask /api/ours about the order first, then start the Pixel with the buyer's details (hashed on our server) so Meta can match
     the Purchase to a person (11 Dec 2026: Meta flagged Purchases without email). The answer lists the sales this page may count: the order itself and
     any one click offer charged on it. Only the first tab to ask gets them, and it sends each one once, so a reload, a second phone or a shared link
     counts nothing (22 Dec 2026). Our own test orders and free ones are left out. The server sends the same sales with the same ids, so Meta joins the two copies. */
  var started = false, asked = Date.now();
  function start(ud) {
    if (started) return; started = true;
    var am = {};
    ['em', 'ph', 'fn', 'ln', 'ct', 'st', 'zp', 'country', 'external_id'].forEach(function (k) { if (ud && /^[a-f0-9]{64}$/.test(ud[k])) am[k] = ud[k]; });
    fbq('init', PIXEL, am);
    fbq('track', 'PageView');
  }
  function go(j) {
    if (j.ours) { started = true; try { localStorage.setItem('doty-internal', '1'); } catch (e) {} return; }
    start(j.ud);
    if (Date.now() - asked > 60000) return; /* the phone slept on it, and by now the server's copy counts alone */
    (j.sales || []).forEach(function (s) {
      var k = 'doty_fb_' + s.id;
      try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch (e) {}
      fbq('track', 'Purchase', { value: s.value, currency: 'USD', content_name: s.name }, { eventID: s.id });
    });
  }
  /* A random word this tab keeps. The server gives the order to the first one that asks, and the next order page in this tab shows the same one. */
  var key = '';
  try { key = sessionStorage.getItem('doty_order_key') || ''; } catch (e) {}
  while (key.length < 24) key += Math.random().toString(36).slice(2);
  try { sessionStorage.setItem('doty_order_key', key); } catch (e) {}
  /* If the answer is slow, count the visit after 4 seconds. The sales still go out when it comes. */
  setTimeout(start, 4000);
  fetch('/api/ours', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id: sid, key: key }) })
    .then(function (r) { return r.json(); }).then(go, function () { start(); });
})();
