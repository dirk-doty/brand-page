/* DOTY: the Meta Pixel for doty.media (dataset "Dad of the Year", 3008122299534568).
   PageView on every page that loads this file. ViewContent on the sales page. One Purchase per order on the thank-you page, matched to the server Purchase by the Stripe session id.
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
  fbq('init', '3008122299534568');
  fbq('track', 'PageView');
  var path = location.pathname.replace(/\/$/, '').replace(/\.html$/, '');
  if (path === '/deck' || path === '/deck-preview') fbq('track', 'ViewContent', { content_name: 'Dad Shift sales page' });
  if (path === '/saturdays') fbq('track', 'ViewContent', { content_name: '52 Saturday Mornings sales page', value: 29, currency: 'USD' });
  /* The Saturday System sends buyers to /council first (the offer after checkout), so its Purchase fires there. */
  if (path === '/thanks' || path === '/council' || path === '/start') {
    var p = path === '/council' ? 'all' : (new URLSearchParams(location.search).get('p') || 'all');
    var order = p === 'phone-talk' ? { value: 19, content_name: 'The Phone Talk' }
      : p === '52' ? { value: 29, content_name: '52 Saturday Mornings' }
      : p === 'both' ? { value: 39, content_name: 'Dad Shift and The Phone Talk' }
      : p === 'all' ? (/[?&]r=1(&|$)/.test(location.search) ? { value: 41, content_name: '52 Saturday Mornings with bonuses and The Rainy Day' } : { value: 29, content_name: '52 Saturday Mornings with bonuses' })
      : p === 'council' ? { value: 39, content_name: 'The Dad Council' }
      : { value: 29, content_name: 'Dad Shift' };
    order.currency = 'USD';
    /* A reload of the thank-you page must not count as a second order. */
    /* Links we open to check the page carry review=1 and are not orders. */
    if (/[?&]review=1(&|$)/.test(location.search)) return;
    var sid = new URLSearchParams(location.search).get('session_id');
    var key = 'doty_fb_purchase_' + (p === 'council' ? 'council_' : '') + (sid || p || 'deck');
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch (e) {}
    /* Same id as the server event from /api/stripe-webhook, so Meta counts the order once. */
    /* Our own test orders are not sent to Meta (9 Dec 2026): /api/ours checks the order's email. */
    if (sid && /^cs_[A-Za-z0-9_]+$/.test(sid)) {
      var send = function () { fbq('track', 'Purchase', order, { eventID: (p === 'council' ? 'purchase_council_' : 'purchase_') + sid }); };
      fetch('/api/ours?session_id=' + encodeURIComponent(sid)).then(function (r) { return r.json(); })
        .then(function (j) {
          if (j && j.ours) { try { localStorage.setItem('doty-internal', '1'); } catch (e) {} return; }
          /* A free order (100 percent off code) is not a Purchase (9 Dec 2026). */
          if (j && j.free) return;
          /* The Dad Council upsell is its own charge, so its value stays 39; otherwise use what Stripe charged. */
          if (j && p !== 'council' && typeof j.value === 'number' && j.value > 0) order.value = j.value;
          send();
        }, send);
    }
    else fbq('track', 'Purchase', order);
  }
})();
