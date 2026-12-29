// Google Analytics for this conference, in one place.
//
// Every public page loads this file from its <head>. The measurement ID is
// public by design: it only says which property to count a visit in.
//
// What is deliberately switched off: many visitors are students, so Google's
// advertising features (ad cookies, Google signals, ad personalization) are
// denied here in code, whatever the property's own settings say. privacy.html
// promises this to visitors - change one and the other has to change with it.
//
// Sponsors: give a sponsor's link two attributes and it is counted.
//
//   <a href="https://..." data-sponsor="Smith Orthopedics" data-sponsor-slot="home-top">
//
// A view is counted once per page load, when at least half of the ad has been
// on screen for a full second. A click is counted each time. Both arrive under
// Google's own promotion event names, view_promotion and select_promotion, so
// Analytics' Promotions report can show them by name with nothing to set up.
(function () {
    var ID = 'G-9CFSB3KEEL';
    var HOSTS = ['njicschedules.com', 'www.njicschedules.com'];
    var OPT_OUT = 'analyticsOptOut';

    // privacy.html uses these for its "don't count my visits" button.
    function optedOut() {
        try { return localStorage.getItem(OPT_OUT) === '1'; } catch (e) { return false; }
    }
    window.siteAnalytics = {
        optedOut: optedOut,
        setOptOut: function (on) {
            window['ga-disable-' + ID] = !!on;
            try {
                if (on) localStorage.setItem(OPT_OUT, '1');
                else localStorage.removeItem(OPT_OUT);
                return true;
            } catch (e) { return false; }
        }
    };

    // Previews and local copies must not inflate the real numbers.
    if (HOSTS.indexOf(location.hostname) === -1) return;
    if (optedOut()) { window['ga-disable-' + ID] = true; return; }

    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    window.gtag = window.gtag || gtag;

    window.gtag('consent', 'default', {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'granted'
    });
    window.gtag('js', new Date());
    window.gtag('config', ID, {
        allow_google_signals: false,
        allow_ad_personalization_signals: false
    });

    var tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
    document.head.appendChild(tag);

    // ---- sponsors ----------------------------------------------------------

    function send(eventName, el) {
        var name = el.getAttribute('data-sponsor');
        if (!name) return;
        var slot = el.getAttribute('data-sponsor-slot') || 'unspecified';
        var id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        window.gtag('event', eventName, {
            promotion_id: id,
            promotion_name: name,
            creative_slot: slot,
            items: [{ item_id: id, item_name: name, promotion_id: id, promotion_name: name, creative_slot: slot }]
        });
    }

    function onClick(e) {
        if (e.type === 'auxclick' && e.button !== 1) return;     // middle click only
        var el = e.target && e.target.closest && e.target.closest('[data-sponsor]');
        if (el) send('select_promotion', el);
    }
    document.addEventListener('click', onClick, true);
    document.addEventListener('auxclick', onClick, true);

    function watchViews() {
        if (!('IntersectionObserver' in window)) return;
        var watched = [], timers = new Map();

        var seen = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                var el = entry.target;
                if (entry.intersectionRatio >= 0.5) {
                    if (timers.has(el)) return;
                    timers.set(el, setTimeout(function () {
                        seen.unobserve(el);
                        send('view_promotion', el);
                    }, 1000));
                } else {
                    clearTimeout(timers.get(el));
                    timers.delete(el);
                }
            });
        }, { threshold: [0, 0.5] });

        function scan() {
            document.querySelectorAll('[data-sponsor]').forEach(function (el) {
                if (watched.indexOf(el) !== -1) return;
                watched.push(el);
                seen.observe(el);
            });
        }
        scan();
        // Much of this site is drawn by script after the page loads.
        new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchViews);
    else watchViews();
})();
