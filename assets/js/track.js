/**
 * One tracking helper for every analytics tool on the site.
 *
 *   window.siteTrack('event-name', { prop: 'value' })
 *
 * Sends the event to every tool that is loaded: Umami, PostHog (EU cloud) and
 * Google Analytics 4 (owner's choice, 2026-12-09: "both"). Loaded on every page:
 * the index.html template (all generated routes) and the standalone pages
 * (/portfolio-pricing/, /working-with-me/, 404.html).
 *
 * PostHog and GA4 load LATE, like Clarity: after `load` plus an idle moment (3s
 * timeout), so they never compete with fonts and images, and the home page's
 * regional redirect (which leaves before `load`) never opens a session. Events
 * sent before they load still reach Umami; PostHog's stub queues its own.
 *
 * Event names use kebab-case (Umami style); GA4 receives them with underscores.
 * Never put a visitor's message text in an event: Tilda's conversations are
 * stored separately in D1 (see CLAUDE.md, "Every chat exchange is saved").
 * To switch a tool off, empty its id below.
 */
(function () {
  'use strict';
  var CONFIG = {
    posthogKey: 'phc_woXYvnyddX72uTyzPhesftPShBB5sAssaxELHHAa7n9r',  // public project key (meant for browsers)
    // First-party proxy on this site's Worker (worker/src/analytics-proxy.ts), so ad blockers
    // that drop *.posthog.com still let events and replays through. The project is in the EU cloud.
    posthogHost: '/relay',
    posthogUiHost: 'https://eu.posthog.com',
    ga4Id: 'G-GWHC04N6HS'
  };

  window.siteTrack = function (event, props) {
    props = props || {};
    try { if (window.umami && typeof window.umami.track === 'function') window.umami.track(event, props); } catch (e) { /* never break the page */ }
    try { if (window.posthog && typeof window.posthog.capture === 'function') window.posthog.capture(event, props); } catch (e) { /* ignore */ }
    try { if (typeof window.gtag === 'function') window.gtag('event', String(event).replace(/-/g, '_'), props); } catch (e) { /* ignore */ }
  };
  window.siteAnalyticsConfig = CONFIG;

  // Automated browsers (crawlers that run JS, test runners) are not visitors.
  if (navigator.webdriver || /bot|crawl|spider|slurp|headless|lighthouse/i.test(navigator.userAgent)) return;

  function loadGA4(id) {
    // Google's standard gtag.js snippet.
    var s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id);
  }

  function loadPostHog(key, host) {
    // PostHog's official web snippet (docs: posthog.com/docs/getting-started/install, defaults 2026-08-30).
    /* eslint-disable */
    !function(t,e){var o,n,p,r;e.__SV||(window.posthog && window.posthog.__loaded)||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}p||((p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",p.onerror=function(){p=null},(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r));var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],Object.defineProperty(u,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e}}),Object.defineProperty(u.people,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(){return u.toString(1)+".people (stub)"}}),o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
    /* eslint-enable */
    window.posthog.init(key, {
      api_host: host,
      ui_host: CONFIG.posthogUiHost,
      defaults: '2026-08-30'
      // Session replay is on (owner, 2026-12-15) alongside Clarity: PostHog's recordings carry
      // tilda_visitor_id, so a visit can be watched next to its Tilda chat. The on/off switch and
      // sampling live in the PostHog project settings (Session replay), not here.
    });
    // Join PostHog journeys with Tilda's chat log (same anonymous id as in D1).
    try { var tildaId = localStorage.getItem('tilda-visitor'); if (tildaId) window.posthog.register({ tilda_visitor_id: tildaId }); } catch (e) { /* storage denied */ }
  }

  function start() {
    if (CONFIG.ga4Id) loadGA4(CONFIG.ga4Id);
    if (CONFIG.posthogKey) loadPostHog(CONFIG.posthogKey, CONFIG.posthogHost);
  }
  function whenIdle() { if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 3000 }); else setTimeout(start, 1500); }
  if (document.readyState === 'complete') whenIdle(); else window.addEventListener('load', whenIdle, { once: true });
})();
