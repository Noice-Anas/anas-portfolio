/**
 * Tilda, Anas's AI assistant: the site guide (owner-approved 2026-12-09).
 *
 * A corner button (a live mini Tilda) opens a chat panel with the full-body Tilda
 * standing on top of it. She answers through /api/chat (the Cloudflare Worker,
 * streamed word by word), then acts on the site: opens the right page, scrolls,
 * rings the section and points at it with her glove. Without the chat (no Worker,
 * an error, the switch off) she still greets, offers three intents and runs a
 * scripted tour, so a visitor never hits a dead end.
 *
 * Safety: every action from the server is checked again here against
 * guide-map.js (generated from the built pages) and routes.js; anything else is
 * ignored. Model text is rendered as text, never as HTML.
 *
 * State lives in sessionStorage (the conversation, open/closed, a pending
 * point-at after a page change); the anonymous visitor id in localStorage.
 * Fixed lines live in TXT below (EN + Saudi Arabic), like the lightbox's labels.
 */
(function () {
  'use strict';
  if (!window.Tilda || !window.PORTFOLIO_ROUTES) return;

  var html = document.documentElement;
  var lang = html.lang === 'ar' ? 'ar' : 'en';
  var routes = window.PORTFOLIO_ROUTES;
  var MAP = window.GUIDE_MAP || { pages: {}, technologies: [] };
  var currentPage = html.getAttribute('data-page-default') || 'about';
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var touch = window.matchMedia && window.matchMedia('(hover: none)').matches;
  /* Phones and tablets (the 1000px shell breakpoint): the chat is a full-screen
     chat and Tilda never walks the visitor around the site from it (owner,
     2026-12-10: moving the page under a phone chat was jumpy and got in the way
     of typing). Checked at call time, since a rotation can cross it. */
  var phone = window.matchMedia('(max-width: 1000px)');
  var API = 'api/chat';                      // relative to <base href>, so it works on every route
  var STORE = 'tilda-state-v1';
  var MAX_HISTORY = 12;

  var TXT = {
    en: {
      name: 'Tilda', role: "Anas's AI assistant", launcher: "Ask Tilda, Anas's AI assistant", close: 'Close', restart: 'Start a new chat',
      showMe: 'Show me on the site', send: 'Send', input: "Ask about Anas's work…",
      small: 'Tilda is an AI and can get things wrong. Chats are saved and analysed (with PostHog) so Anas can improve her; please don’t share sensitive details.',
      greet: "Hi! I'm Tilda, Anas's AI assistant. What brings you here?",
      back: 'Welcome back! Ask me anything about Anas’s work.',
      salam: 'Salam! Let me help you.',
      intentAbilities: 'What can you do, Tilda?', intentCV: 'Give me his CV',
      replyCV: "Here's Anas's CV. Want me to show you his strongest projects too?",
      replyAbilities: 'I can help you get to know Anas and his work:\n• Answer questions about his experience and projects, and which part of each was his\n• Take you to any page and point at the part you want\n• Show his projects by technology, like Swift or Next.js\n• Hand you his CV\n• If you have an idea or a role, get a WhatsApp message ready so you can reach him directly\nGo ahead, ask me anything!',
      intentHiring: "I'm hiring", intentClient: 'I need something built', intentBrowsing: 'Just looking around',
      replyHiring: 'Great! Let me show you his experience first, then his strongest work.',
      replyClient: "Nice! Here's what Anas can take on. Tell me about your idea any time.",
      replyBrowsing: 'Welcome! Want the 60-second tour?',
      tourStart: 'Give me the 60-second tour', tourNext: 'Next', tourStop: 'Stop the tour',
      tour1: 'This is Anas, a forward deployed engineer in Riyadh. Every project here says exactly which part was his.',
      tour2: "Here's some of his best work. Tap any card for the full story.",
      tour3: 'And this is what he can build for you, from AI tools to iOS and Android apps, web and backend.',
      tour4: 'Like what you see? WhatsApp is the fastest way to reach him.',
      tourDone: "That's the tour! Ask me anything, or say hi to Anas on WhatsApp.",
      nudgeHome: 'Want a 60-second tour?', nudgeProject: 'Want the 30-second version of this project?',
      nudgeProjects: 'Looking for something specific? Ask me.', nudgeServices: 'Not sure which service fits? I can help.',
      nudgeContact: 'Prefer WhatsApp? I can open it for you.', nudgeClose: 'Dismiss',
      askProject: 'Give me the 30-second version of this project.', askBest: 'What are his strongest projects?',
      askFit: 'Which service fits my idea?', askBuilt: 'What has Anas built?',
      whatsapp: 'Message Anas on WhatsApp', cv: "Download Anas's CV", going: 'Taking you there…',
      waIntro: 'Hi Anas, I was chatting with Tilda on your site.', waHiring: "I'm hiring and I'd like to talk to you about a role.",
      waClient: "I have a project idea and I'd like to talk about it.", waDefault: "I'd like to talk to you.",
      errBusy: 'I need a short breather. Try again in a minute, or take the quick tour.',
      errDown: "I can't think straight right now. Want the quick tour instead?",
      errRefused: "That's outside what I know. I only know Anas and his work.",
      sleepy: 'Still here if you need me…', you: 'You'
    },
    ar: {
      name: 'تيلدا', role: 'مساعدة أنس الذكية', launcher: 'اسأل تيلدا، مساعدة أنس الذكية', close: 'إغلاق', restart: 'محادثة جديدة',
      showMe: 'وريني في الموقع', send: 'إرسال', input: 'اسأل عن شغل أنس…',
      small: 'تيلدا ذكاء اصطناعي وممكن تغلط. نحفظ المحادثات ونحللها (عن طريق PostHog) عشان أنس يطوّرها، فلا تشارك معلومات حساسة.',
      greet: 'هلا والله! أنا تيلدا، مساعدة أنس الذكية. وش اللي جابك هنا؟',
      back: 'هلا فيك مرة ثانية! اسألني أي شي عن شغل أنس.',
      salam: 'السلام عليكم! خلني أساعدك.',
      intentAbilities: 'وش تقدرين تسوين يا تيلدا؟', intentCV: 'أبي سيرته الذاتية',
      replyCV: 'تفضّل، هذي سيرة أنس الذاتية. تبي أوريك أقوى مشاريعه بعد؟',
      replyAbilities: 'أقدر أعرّفك على أنس وشغله:\n• أجاوبك عن خبرته ومشاريعه، ووش الجزء اللي سواه في كل مشروع\n• آخذك لأي صفحة وأأشّر لك على الجزء اللي تبيه\n• أطلع لك مشاريعه حسب التقنية، مثل Swift أو Next.js\n• أعطيك سيرته الذاتية\n• وإذا عندك فكرة أو فرصة عمل، أجهّز لك رسالة واتساب توصل له مباشرة\nتفضّل، اسألني أي شي!',
      intentHiring: 'أبي أوظف أنس', intentClient: 'عندي مشروع', intentBrowsing: 'أتفرج بس',
      replyHiring: 'حلو! خلني أوريك خبرته أول، وبعدها أقوى أعماله.',
      replyClient: 'يا هلا! هذي الخدمات اللي يقدر أنس يسويها. وقت ما تبي، علّمني عن فكرتك.',
      replyBrowsing: 'حيّاك! تبي جولة سريعة في دقيقة؟',
      tourStart: 'أبي الجولة السريعة', tourNext: 'التالي', tourStop: 'وقّف الجولة',
      tour1: 'هذا أنس، Forward Deployed Engineer في الرياض. كل مشروع هنا مكتوب فيه وش الجزء اللي سواه بالضبط.',
      tour2: 'هذي من أقوى أعماله، اضغط على أي مشروع وتشوف القصة كاملة.',
      tour3: 'وهذي الأشياء اللي يقدر يبنيها لك، من أدوات الذكاء الاصطناعي إلى تطبيقات iOS و Android والويب والـ backend.',
      tour4: 'عجبك اللي شفته؟ أسرع طريقة توصل له هي الواتساب.',
      tourDone: 'خلصت الجولة! اسألني أي شي، أو سلّم على أنس بالواتساب.',
      nudgeHome: 'تبي جولة سريعة؟', nudgeProject: 'تبي خلاصة هالمشروع في ٣٠ ثانية؟',
      nudgeProjects: 'تدوّر شي معيّن؟ اسألني.', nudgeServices: 'محتار أي خدمة تناسبك؟ أساعدك.',
      nudgeContact: 'تفضّل الواتساب؟ أفتحه لك.', nudgeClose: 'إخفاء',
      askProject: 'عطني خلاصة هالمشروع في ٣٠ ثانية.', askBest: 'وش أقوى مشاريعه؟',
      askFit: 'أي خدمة تناسب فكرتي؟', askBuilt: 'وش الأشياء اللي بناها أنس؟',
      whatsapp: 'راسل أنس على واتساب', cv: 'حمّل سيرة أنس الذاتية', going: 'آخذك إلى هناك…',
      waIntro: 'هلا أنس، كنت أسولف مع تيلدا في موقعك.', waHiring: 'أدوّر موظف وحاب أكلمك عن فرصة عمل.',
      waClient: 'عندي فكرة مشروع وحاب نتكلم عنها.', waDefault: 'حاب أتواصل معك.',
      errBusy: 'أحتاج استراحة قصيرة، جرّب بعد دقيقة أو خذ الجولة السريعة.',
      errDown: 'ما أقدر أفكر الحين، تبي الجولة السريعة بدالها؟',
      errRefused: 'هذا خارج اللي أعرفه، أنا أعرف أنس وشغله بس.',
      sleepy: 'موجودة إذا احتجتني…', you: 'أنت'
    }
  }[lang];

  var TOUR = [
    { page: 'about', anchor: '', line: 'tour1', gesture: 'explain' },
    { page: 'about', anchor: 'key:home.selected', line: 'tour2' },
    { page: 'skills', anchor: 'key:svc.title', line: 'tour3' },
    { page: 'contact', anchor: '', line: 'tour4' }
  ];

  /* ------------------------------------------------------------ state */
  function randomId() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch (e) { /* ignore */ }
    return (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 32);
  }
  function readJSON(storage, key) { try { return JSON.parse(storage.getItem(key)) || null; } catch (e) { return null; } }
  function writeJSON(storage, key, value) { try { storage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage denied */ } }
  var visitorId = (function () {
    try { var id = localStorage.getItem('tilda-visitor'); if (!id) { id = randomId(); localStorage.setItem('tilda-visitor', id); } return id; } catch (e) { return randomId(); }
  })();
  var state = readJSON(sessionStorage, STORE) || {};
  state.messages = Array.isArray(state.messages) ? state.messages.slice(-30) : [];
  state.sessionId = state.sessionId || randomId();
  function save() { writeJSON(sessionStorage, STORE, state); }
  function track(event, props) { if (typeof window.siteTrack === 'function') window.siteTrack(event, props || {}); }

  /* ------------------------------------------------------------ DOM */
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') node.textContent = attrs[k];
      else if (k === 'class') node.className = attrs[k];
      else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }
  function icon(name) {
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use');
    svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    use.setAttribute('href', '#i-' + name); svg.appendChild(use); return svg;
  }

  var root = el('div', { class: 'tilda', 'data-nosnippet': '' });
  var launcher = el('button', { class: 'tilda-launcher', type: 'button', 'aria-label': TXT.launcher, 'aria-expanded': 'false', 'aria-controls': 'tilda-panel' });
  var launcherFace = el('span', { class: 'tilda-launcher-face', 'aria-hidden': 'true' });
  launcher.appendChild(launcherFace);
  var nudge = el('div', { class: 'tilda-nudge', hidden: '' });
  var nudgeText = el('button', { type: 'button', class: 'tilda-nudge-text' });
  var nudgeClose = el('button', { type: 'button', class: 'tilda-nudge-close', 'aria-label': TXT.nudgeClose }, [icon('close-outline')]);
  nudge.appendChild(nudgeText); nudge.appendChild(nudgeClose);

  var panel = el('section', { class: 'tilda-panel', id: 'tilda-panel', role: 'dialog', 'aria-labelledby': 'tilda-title', tabindex: '-1', hidden: '' });
  // In the header: on desktop CSS stands her on the panel's top edge, on phones she sits beside her name.
  var figure = el('div', { class: 'tilda-figure', 'aria-hidden': 'true' });
  var restartBtn = el('button', { type: 'button', class: 'tilda-icon-btn', 'aria-label': TXT.restart, title: TXT.restart }, [icon('refresh-outline')]);
  var closeBtn = el('button', { type: 'button', class: 'tilda-icon-btn', 'aria-label': TXT.close, title: TXT.close }, [icon('close-outline')]);
  var head = el('header', { class: 'tilda-head' }, [
    figure,
    el('div', { class: 'tilda-title' }, [el('strong', { id: 'tilda-title', text: TXT.name }), el('span', { text: TXT.role })]),
    el('div', { class: 'tilda-head-actions' }, [restartBtn, closeBtn])
  ]);
  var log = el('div', { class: 'tilda-log', role: 'log', 'aria-live': 'off' });
  var live = el('div', { class: 'tilda-live', 'aria-live': 'polite' });
  var input = el('textarea', { class: 'tilda-input', rows: '1', maxlength: '500', placeholder: TXT.input, 'aria-label': TXT.input, enterkeyhint: 'send' });
  var sendBtn = el('button', { type: 'submit', class: 'tilda-send', 'aria-label': TXT.send }, [icon('chevron-forward')]);
  var form = el('form', { class: 'tilda-form' }, [input, sendBtn]);
  var small = el('p', { class: 'tilda-small', text: TXT.small });
  [head, log, live, form, small].forEach(function (n) { panel.appendChild(n); });
  // The walker carries the corner Tilda and her hint bubble together (she strolls on phones).
  var walker = el('div', { class: 'tilda-walker' }, [nudge, launcher]);
  [panel, walker].forEach(function (n) { root.appendChild(n); });
  document.body.appendChild(root);

  // The corner Tilda is the full standing character, never a face in a circle (owner, 2026-12-09).
  var mini = window.Tilda.create(launcherFace, {});
  var tilda = null;   // the full-body Tilda is drawn the first time the panel opens

  /* ------------------------------------------------------------ messages */
  // Text only: URLs and emails become links; nothing from the model is parsed as HTML.
  /* Text only: nothing from the model is parsed as HTML. Three things become links:
     - [[page-key|label]] or [[page-key#anchor|label]]: a page of this site Tilda
       mentions (prompt.ts asks for this). Tapping it makes her walk the visitor
       there and point, like her own navigation. Unknown pages show as plain text.
     - plain URLs (live sites) and emails.
     While an answer is still streaming, a half-written [[… is held back. */
  var LINK_TOKEN = /\[\[([a-z0-9-]+)(?:#([a-z]+:[\w.-]+))?\|([^\]\n]{1,80})\]\]/g;
  function appendPlain(node, text) {
    var re = /(https?:\/\/[^\s)]+|[\w.+-]+@[\w-]+\.[\w.]+)/g, last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) node.appendChild(document.createTextNode(text.slice(last, m.index)));
      var href = m[0].indexOf('@') > 0 && m[0].indexOf('http') !== 0 ? 'mailto:' + m[0] : m[0];
      node.appendChild(el('a', { href: href, target: '_blank', rel: 'noopener', text: m[0] }));
      last = m.index + m[0].length;
    }
    if (last < text.length) node.appendChild(document.createTextNode(text.slice(last)));
  }
  function fillText(node, text) {
    node.textContent = '';
    var open = text.lastIndexOf('[['), close = text.lastIndexOf(']]');
    if (open > close) text = text.slice(0, open);           // an unfinished link while streaming
    var last = 0, m;
    LINK_TOKEN.lastIndex = 0;
    while ((m = LINK_TOKEN.exec(text))) {
      if (m.index > last) appendPlain(node, text.slice(last, m.index));
      var page = m[1], anchor = m[2] || '', label = m[3];
      if (validPage(page) && validAnchor(page, anchor)) {
        var link = el('a', { class: 'tilda-link', href: pageURL(page).href, text: label });
        link.addEventListener('click', (function (p, a) {
          return function (e) {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;   // let new-tab clicks through
            e.preventDefault();
            track('guide-link-click', { page: p, lang: lang });
            visitorMoved = true;      // her own move for this answer (if it arrives later) is skipped
            if (phone.matches) leaveFor(p, a); else show(p, a);
          };
        })(page, anchor));
        node.appendChild(link);
      } else {
        node.appendChild(document.createTextNode(label));
      }
      last = m.index + m[0].length;
    }
    if (last < text.length) appendPlain(node, text.slice(last));
  }
  /** The same text without link markup (screen-reader announcements). */
  function plainText(text) { return String(text || '').replace(LINK_TOKEN, '$3'); }
  function whatsappHref(message) {
    var text = TXT.waIntro + '\n' + (message || TXT.waDefault);
    return typeof window.portfolioWhatsAppURL === 'function' ? window.portfolioWhatsAppURL(text) : new URL(routes.contact[lang] || 'contact/', document.baseURI).href;
  }
  function renderMessage(msg, index) {
    var wrap = el('div', { class: 'tilda-msg ' + (msg.role === 'user' ? 'is-user' : 'is-bot'), dir: 'auto' });
    var body = el('p', { class: 'tilda-bubble' });
    fillText(body, msg.text || '');
    wrap.appendChild(body);
    var isLast = index === state.messages.length - 1;
    var extras = el('div', { class: 'tilda-extras' });
    if (msg.go) extras.appendChild(goButton(msg.go));
    if (msg.whatsapp !== undefined) {
      var wa = el('a', { class: 'tilda-action is-wa', href: whatsappHref(msg.whatsapp), target: '_blank', rel: 'noopener' }, [icon('logo-whatsapp'), el('span', { text: TXT.whatsapp })]);
      wa.addEventListener('click', function () { track('guide-whatsapp-click', { page: currentPage, lang: lang }); if (tilda) { tilda.play('celebrate'); tilda.setFace('love'); } });
      extras.appendChild(wa);
    }
    if (msg.cv) {
      var cv = el('a', { class: 'tilda-action', href: lang === 'ar' ? 'assets/cv/Anas_Alhalabi_CV_AR.pdf' : 'assets/cv/Anas_Alhalabi_CV.pdf', download: lang === 'ar' ? 'Anas_Alhalabi_CV_AR.pdf' : 'Anas_Alhalabi_CV.pdf' }, [icon('download-outline'), el('span', { text: TXT.cv })]);
      cv.addEventListener('click', function () { track('guide-cv-click', { page: currentPage, lang: lang }); });
      extras.appendChild(cv);
    }
    if (isLast && Array.isArray(msg.chips) && msg.chips.length) {
      var chips = el('div', { class: 'tilda-chips' });
      msg.chips.forEach(function (chip) {
        var b = el('button', { type: 'button', class: 'tilda-chip', text: chip.label, dir: 'auto' });
        b.addEventListener('click', function () { onChip(chip); });
        chips.appendChild(b);
      });
      extras.appendChild(chips);
    }
    if (extras.childNodes.length) wrap.appendChild(extras);
    return wrap;
  }
  function renderLog() {
    log.textContent = '';
    state.messages.forEach(function (m, i) { log.appendChild(renderMessage(m, i)); });
    log.scrollTop = log.scrollHeight;
  }
  function addMessage(msg) {
    // Chips belong to the latest message only.
    state.messages.forEach(function (m) { delete m.chips; });
    state.messages.push(msg);
    state.messages = state.messages.slice(-30);
    save(); renderLog();
    return msg;
  }
  /* Every new Tilda line streams in, the pre-written ones too (owner: "all answers
     should be streamed, fast"): about 250 characters a second, never longer than
     about a second, with her mouth moving. Buttons and chips appear when it ends.
     The full text is saved at once, so a page change mid-line loses nothing. */
  var typing = null;
  function finishTyping() { if (typing) { var t = typing; typing = null; clearInterval(t.timer); t.done(); } }
  function say(text, extra) {
    finishTyping();
    var msg = Object.assign({ role: 'assistant', text: text }, extra || {});
    addMessage(msg);
    live.textContent = text;
    if (reduced || !text) return msg;
    var wrap = log.lastChild, bubble = wrap.querySelector('.tilda-bubble');
    var shown = 0, step = Math.max(3, Math.ceil(text.length / 70));
    wrap.classList.add('is-typing');
    bubble.textContent = '';
    if (tilda) tilda.talk(true);
    typing = {
      done: function () { fillText(bubble, text); wrap.classList.remove('is-typing'); if (tilda) tilda.talk(false); log.scrollTop = log.scrollHeight; },
      timer: setInterval(function () {
        shown += step;
        if (shown >= text.length) { finishTyping(); return; }
        bubble.textContent = text.slice(0, shown);
        log.scrollTop = log.scrollHeight;
      }, 12)
    };
    return msg;
  }

  /* ------------------------------------------------------------ open / close */
  function ensureFigure() {
    if (!tilda) tilda = window.Tilda.create(figure, {});
  }
  function open(source) {
    if (!state.open) track('guide-open', { page: currentPage, lang: lang, source: source || 'button' });
    state.open = true; save();
    hideNudge();
    root.classList.add('is-open'); html.classList.add('tilda-open');
    panel.hidden = false; launcher.setAttribute('aria-expanded', 'true');
    fitPhoneViewport();
    ensureFigure();
    if (!state.greeted) { state.greeted = true; greet(); tilda.play('wave'); }
    else { renderLog(); if (!state.pending) tilda.play('idle'); }
    // On touch screens, focusing the box would pop the keyboard over the page.
    if (!touch) input.focus({ preventScroll: true }); else panel.focus({ preventScroll: true });
    armSleep();
  }
  function close() {
    state.open = false; save();
    root.classList.remove('is-open'); html.classList.remove('tilda-open');
    panel.hidden = true; launcher.setAttribute('aria-expanded', 'false');
    clearHighlight(); stopFollowing();
    launcher.focus();
    track('guide-close', { page: currentPage });
  }
  /* Phones: the full-screen chat follows the visual viewport, so the box stays above
     the on-screen keyboard (iOS keeps the layout viewport, and so 100dvh, full size
     behind it). The panel is a modal there: the page behind it doesn't scroll. */
  var vv = window.visualViewport;
  function fitPhoneViewport() {
    var full = phone.matches && state.open;
    panel.setAttribute('aria-modal', full ? 'true' : 'false');
    if (!full || !vv) { root.style.removeProperty('--tilda-vh'); root.style.removeProperty('--tilda-vtop'); return; }
    root.style.setProperty('--tilda-vh', Math.round(vv.height) + 'px');
    root.style.setProperty('--tilda-vtop', Math.round(vv.offsetTop) + 'px');
    log.scrollTop = log.scrollHeight;
  }
  if (vv) { vv.addEventListener('resize', fitPhoneViewport); vv.addEventListener('scroll', fitPhoneViewport); }

  function greet() {
    say(state.messages.length ? TXT.back : TXT.greet, { chips: [
      { label: TXT.intentAbilities, kind: 'intent', value: 'abilities' },
      // The formal link (?formal) ships no CV, so it gets no CV chip either.
      html.classList.contains('is-formal') ? null : { label: TXT.intentCV, kind: 'intent', value: 'cv' },
      { label: TXT.intentHiring, kind: 'intent', value: 'hiring' },
      { label: TXT.intentClient, kind: 'intent', value: 'client' },
      { label: TXT.intentBrowsing, kind: 'intent', value: 'browsing' }
    ].filter(Boolean) });
  }

  /* ------------------------------------------------------------ chips, intents, tour */
  function onChip(chip) {
    wake();
    if (chip.kind === 'ask') return ask(chip.label);
    if (chip.kind === 'intent') return intent(chip.value, chip.label);
    if (chip.kind === 'tour') return tourStep(chip.value);
    if (chip.kind === 'tour-stop') { state.tour = null; save(); if (tilda) tilda.play('idle'); return say(TXT.back); }
  }
  function intent(kind, label) {
    track('guide-intent', { intent: kind, page: currentPage, lang: lang });
    addMessage({ role: 'user', text: label });
    if (kind === 'hiring') {
      var hasResume = !html.classList.contains('is-formal');
      say(TXT.replyHiring, { cv: hasResume || undefined, whatsapp: TXT.waHiring, chips: [{ label: TXT.askBest, kind: 'ask' }] });
      return show(hasResume ? 'resume' : 'projects', hasResume ? 'key:resume.experience' : '');
    }
    if (kind === 'abilities') {
      // Pre-written (no model call): what she can do, then two easy next steps.
      say(TXT.replyAbilities, { chips: [{ label: TXT.tourStart, kind: 'tour', value: 0 }, { label: TXT.askBuilt, kind: 'ask' }] });
      if (tilda) tilda.play('explain');
      return;
    }
    if (kind === 'cv') {
      say(TXT.replyCV, { cv: true, chips: [{ label: TXT.askBest, kind: 'ask' }] });
      if (tilda) tilda.play('explain');
      return;
    }
    if (kind === 'client') {
      say(TXT.replyClient, { whatsapp: TXT.waClient, chips: [{ label: TXT.askFit, kind: 'ask' }] });
      return show('skills', 'key:svc.title');
    }
    say(TXT.replyBrowsing, { chips: [{ label: TXT.tourStart, kind: 'tour', value: 0 }, { label: TXT.askBuilt, kind: 'ask' }] });
    if (tilda) tilda.play('wave');
  }
  function tourStep(i) {
    i = Number(i) || 0;
    if (i >= TOUR.length) {
      state.tour = null;
      say(TXT.tourDone, { whatsapp: TXT.waDefault, chips: [{ label: TXT.askBuilt, kind: 'ask' }] });
      track('guide-tour-done', { lang: lang });
      if (tilda) { tilda.play('celebrate'); }
      return;
    }
    var step = TOUR[i];
    state.tour = i; save();
    track('guide-tour-step', { step: i + 1, lang: lang });
    say(TXT[step.line], { chips: [{ label: TXT.tourNext, kind: 'tour', value: i + 1 }, { label: TXT.tourStop, kind: 'tour-stop' }], whatsapp: i === TOUR.length - 1 ? TXT.waDefault : undefined });
    show(step.page, step.anchor, null, step.gesture);
  }

  /* ------------------------------------------------------------ site actions */
  function validPage(page) { return Object.prototype.hasOwnProperty.call(routes, page) && (!MAP.pages || !Object.keys(MAP.pages).length || MAP.pages[page]); }
  function validAnchor(page, anchor) {
    if (!anchor) return true;
    var entry = MAP.pages && MAP.pages[page];
    return !!(entry && entry.anchors.some(function (a) { return a.id === anchor; }));
  }
  function pageURL(page, technology) {
    var url = new URL(routes[page][lang] || './', document.baseURI);
    if (technology) url.searchParams.set('tech', technology);
    return url;
  }
  var navTimer = null, visitorMoved = false, leaving = false, current = null;
  /** Go to a page (if it isn't this one) and point at a section on it. */
  function show(page, anchor, technology, gesture) {
    if (!validPage(page) || !validAnchor(page, anchor)) return;
    if (technology && (page !== 'projects' || MAP.technologies.indexOf(technology) === -1)) return;
    track('guide-action', { type: technology ? 'filter' : 'show', page: page, lang: lang });
    // Phones: stay in the chat and offer the place as a button on her latest message.
    if (phone.matches && state.open) { offerGo({ page: page, anchor: anchor || '', technology: technology || '' }); return; }
    var currentTech = new URL(location.href).searchParams.get('tech');
    if (page === currentPage && (!technology || technology === currentTech)) { pointAt(anchor, gesture); return; }
    state.pending = { page: page, anchor: anchor || '', gesture: gesture || '' };
    save();
    if (tilda) { tilda.play('walk'); }
    var going = el('p', { class: 'tilda-going', text: TXT.going });
    log.appendChild(going); log.scrollTop = log.scrollHeight;
    // The next page reads this flag in its <head> and crossfades more softly.
    try { sessionStorage.setItem('tilda-nav', '1'); } catch (e) { /* storage denied */ }
    // Still answering? The next page collects the rest (GET api/chat/result).
    if (busy && current) { current.msg.exchange = current.id; current.msg.streaming = true; state.resume = { exchange: current.id }; save(); }
    // The latest move wins: a link the visitor taps replaces a move Tilda queued herself.
    clearTimeout(navTimer);
    navTimer = setTimeout(function () {
      leaving = true;
      // Remember how much of the answer was on screen, so the next page types on from there.
      if (current && current.msg.streaming) current.msg.typed = current.typed();
      save(); location.href = pageURL(page, technology).href;
    }, reduced ? 250 : 850);
  }
  /** Phones: put a "Show me on the site" button on Tilda's latest message. While an
      answer streams, runActions draws it when the answer ends; otherwise draw it now. */
  function offerGo(go) {
    var msg = null;
    for (var i = state.messages.length - 1; i >= 0 && !msg; i--) if (state.messages[i].role !== 'user') msg = state.messages[i];
    if (!msg) return;
    msg.go = go; save();
    if (busy) return;
    if (tilda) tilda.play('explain');
    var wrap = log.children[state.messages.indexOf(msg)];
    if (!wrap) return;
    var extras = wrap.querySelector('.tilda-extras');
    if (!extras) { extras = el('div', { class: 'tilda-extras' }); wrap.appendChild(extras); }
    var old = extras.querySelector('.tilda-go'); if (old) old.remove();
    extras.insertBefore(goButton(go), extras.firstChild);
  }
  function goButton(go) {
    var b = el('button', { type: 'button', class: 'tilda-action tilda-go' }, [icon('eye-outline'), el('span', { text: TXT.showMe })]);
    b.addEventListener('click', function () { leaveFor(go.page, go.anchor, go.technology); });
    return b;
  }
  /** Phones: the visitor chose to see a place. Close the chat, then go there (or
      scroll to it on this page) and ring the section; nothing covers the page. */
  function leaveFor(page, anchor, technology) {
    if (!validPage(page) || !validAnchor(page, anchor)) return;
    if (technology && (page !== 'projects' || MAP.technologies.indexOf(technology) === -1)) return;
    track('guide-go', { page: page, lang: lang });
    var currentTech = new URL(location.href).searchParams.get('tech');
    if (page === currentPage && (!technology || technology === currentTech)) { close(); pointAt(anchor); return; }
    state.open = false;
    state.pending = { page: page, anchor: anchor || '', gesture: '' };
    // Still answering? The next page collects the rest, so the chat holds it when reopened.
    if (busy && current) { current.msg.exchange = current.id; current.msg.streaming = true; current.msg.typed = current.typed(); state.resume = { exchange: current.id }; }
    leaving = true; save();
    try { sessionStorage.setItem('tilda-nav', '1'); } catch (e) { /* storage denied */ }
    location.href = pageURL(page, technology).href;
  }
  function resolveTarget(anchor) {
    var article = document.querySelector('article[data-page].active') || document.querySelector('article[data-page]');
    if (!anchor) return article && article.querySelector('h1');
    var cut = anchor.indexOf(':'), kind = anchor.slice(0, cut), key = anchor.slice(cut + 1);
    var esc = window.CSS && CSS.escape ? CSS.escape(key) : key.replace(/"/g, '\\"');
    var node = kind === 'card'
      ? document.querySelector('[data-project-open="' + esc + '"]')
      : document.querySelector('[data-i18n="' + esc + '"], [data-i18n-html="' + esc + '"]');
    if (!node) return null;
    return node.closest('.pd-section, details, .timeline-item, .feat, .project-item, .more-item, .offer, .offer-tile, li, section.view-sec, figure') || node;
  }
  /** Where a section should sit: centred, or from its top when it is tall. */
  function scrollToTarget(target, behavior) {
    var rect = target.getBoundingClientRect();
    var top;
    if (rect.height > window.innerHeight * 0.6) top = rect.top + window.scrollY - 24;
    else top = rect.top + window.scrollY - (window.innerHeight - rect.height) / 2;
    window.scrollTo({ top: Math.max(0, top), behavior: behavior });
  }
  var highlighted = null, highlightTimer = null;
  /* While she points, the finger follows the section as the page scrolls (owner,
     2026-12-10). Only her shoulder moves (rig.aim), once per frame at most. */
  var pointTarget = null, aimFrame = 0;
  function aimPoint(target) {
    // Aim at the section's heading area: the centre of a tall section can be off screen.
    var r = target.getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 160), y: r.top + Math.min(r.height / 2, 48) };
  }
  function followPointer() {
    if (aimFrame) return;
    aimFrame = requestAnimationFrame(function () {
      aimFrame = 0;
      if (!pointTarget || !tilda || tilda.gesture !== 'point' || !state.open || !pointTarget.isConnected) { stopFollowing(); return; }
      tilda.aim(aimPoint(pointTarget));
    });
  }
  function startFollowing(target) {
    pointTarget = target;
    window.addEventListener('scroll', followPointer, { passive: true });
    window.addEventListener('resize', followPointer);
  }
  function stopFollowing() {
    pointTarget = null;
    window.removeEventListener('scroll', followPointer);
    window.removeEventListener('resize', followPointer);
  }
  function clearHighlight() {
    if (highlighted) highlighted.classList.remove('tilda-highlight');
    highlighted = null; clearTimeout(highlightTimer);
  }
  function pointAt(anchor, gesture) {
    var target = resolveTarget(anchor);
    if (!target) return;
    clearHighlight();
    scrollToTarget(target, reduced ? 'auto' : 'smooth');
    var done = false;
    var settle = function () {
      if (done) return; done = true;
      highlighted = target; target.classList.add('tilda-highlight');
      highlightTimer = setTimeout(clearHighlight, 9000);
      if (tilda && state.open) {
        if (gesture && gesture !== 'point') tilda.play(gesture);
        else { tilda.play('point', aimPoint(target)); startFollowing(target); }
      }
    };
    window.addEventListener('scrollend', settle, { once: true });
    setTimeout(settle, reduced ? 50 : 700);
  }

  /* ------------------------------------------------------------ chat */
  var busy = false;
  function history() {
    return state.messages.filter(function (m) { return m.text && !m.local && !m.streaming; }).slice(-MAX_HISTORY)
      .map(function (m) { return { role: m.role === 'user' ? 'user' : 'assistant', text: m.text }; });
  }
  function ask(text) {
    text = String(text || '').trim().slice(0, 500);
    if (!text || busy) return;
    busy = true; wake(); visitorMoved = false;
    addMessage({ role: 'user', text: text });
    var msg = addMessage({ role: 'assistant', text: '' });
    var bubbleWrap = log.lastChild, bubble = bubbleWrap.querySelector('.tilda-bubble');
    bubbleWrap.classList.add('is-thinking');
    ensureFigure(); tilda.play('think');
    track('guide-question', { page: currentPage, lang: lang });
    var started = Date.now(), firstWord = null, actions = [], errorCode = null, gotDone = false, movedNow = false;
    current = { id: randomId(), msg: msg };
    /* The words go on screen through a small typing buffer at a steady, fast pace,
       so an answer types out evenly even when the server sends a big chunk at once
       (the part after her walk often arrives in one piece). */
    var shownLength = 0, typer = null;
    var typeOut = function () {
      if (reduced) { fillText(bubble, msg.text); log.scrollTop = log.scrollHeight; return; }
      if (typer) return;
      typer = setInterval(function () {
        var backlog = msg.text.length - shownLength;
        if (backlog <= 0) { clearInterval(typer); typer = null; return; }
        shownLength += Math.max(2, Math.ceil(backlog / 45));
        fillText(bubble, msg.text.slice(0, shownLength));
        log.scrollTop = log.scrollHeight;
      }, 14);
    };
    // Buttons, chips and her next move wait until the words have finished typing.
    current.typed = function () { return reduced ? msg.text.length : shownLength; };
    var finishWhenTyped = function () { if (typer && !leaving) { setTimeout(finishWhenTyped, 40); return; } finish(); };
    var typingGesture = Math.random() < 0.75 ? 'typeKeys' : 'type';   // owner: "mostly with the keyboard"

    var finish = function () {
      if (leaving) return;   // walking to another page: that page collects the rest
      // The stream ended early while a walk to another page is queued: let that page collect it.
      if (!gotDone && !errorCode && state.resume && state.resume.exchange === current.id) { busy = false; return; }
      busy = false;
      if (state.resume && state.resume.exchange === current.id) state.resume = null;
      delete msg.streaming; delete msg.exchange;
      bubbleWrap.classList.remove('is-thinking');
      if (errorCode && !msg.text) {
        msg.text = errorCode === 'rate_limited' ? TXT.errBusy : errorCode === 'refused' ? TXT.errRefused : TXT.errDown;
        msg.local = true;
        msg.chips = [{ label: TXT.tourStart, kind: 'tour', value: 0 }];
        tilda.play('oops');
      } else if (errorCode === 'refused') {
        msg.text += (msg.text ? '\n' : '') + TXT.errRefused;
      }
      if (errorCode) track('guide-error', { code: errorCode, page: currentPage });
      track('guide-answer', { ms: Date.now() - started, firstWordMs: firstWord, actions: actions.map(function (a) { return a.type; }).join(',') || 'none', lang: lang });
      live.textContent = plainText(msg.text);
      runActions(actions, msg, movedNow);
    };

    fetch(API, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ page: currentPage, lang: lang, visitorId: visitorId, sessionId: state.sessionId, exchangeId: current.id, messages: history() })
    }).then(function (res) {
      if (!res.ok || !res.body) { errorCode = res.status === 429 ? 'rate_limited' : 'unavailable'; return; }
      var reader = res.body.getReader(), decoder = new TextDecoder(), buffer = '';
      var pump = function () {
        return reader.read().then(function (chunk) {
          if (chunk.done) return;
          buffer += decoder.decode(chunk.value, { stream: true });
          var frames = buffer.split('\n\n'); buffer = frames.pop();
          frames.forEach(function (frame) {
            var ev = /^event: (\w+)/m.exec(frame), data = /^data: (.*)$/m.exec(frame);
            if (!ev || !data) return;
            var payload; try { payload = JSON.parse(data[1]); } catch (e) { return; }
            if (ev[1] === 'text') {
              if (firstWord === null) {
                firstWord = Date.now() - started; bubbleWrap.classList.remove('is-thinking');
                if (tilda.gesture === 'think') tilda.play(typingGesture);   // already walking or pointing: keep it
              }
              msg.text += payload.t;
              typeOut();
            } else if (ev[1] === 'action' && payload && typeof payload.type === 'string') {
              actions.push(payload);
              // Walk and point right away, while the answer is still coming (owner, 2026-12-10).
              if (!movedNow && !visitorMoved && validMove(payload)) { movedNow = true; runMove(payload); }
            } else if (ev[1] === 'done') {
              gotDone = true;
            } else if (ev[1] === 'error') {
              errorCode = payload.code || 'unavailable';
            }
          });
          return pump();
        });
      };
      return pump();
    }).catch(function () { errorCode = errorCode || 'unavailable'; })
      .then(finishWhenTyped);
  }
  function validMove(a) {
    if (a.type === 'show') return validPage(String(a.page || '')) && validAnchor(String(a.page || ''), String(a.anchor || ''));
    if (a.type === 'filter') return MAP.technologies.indexOf(String(a.technology || '')) !== -1;
    return false;
  }
  function runMove(move) {
    if (move.type === 'filter') show('projects', '', String(move.technology || ''));
    else show(String(move.page || ''), String(move.anchor || ''));
  }
  function runActions(actions, msg, alreadyMoved) {
    var move = null, mood = null;
    actions.forEach(function (a) {
      if (a.type === 'mood' && window.Tilda.FACES[a.mood]) mood = a.mood;
      else if (a.type === 'replies' && Array.isArray(a.replies)) msg.chips = a.replies.slice(0, 3).map(function (r) { return { label: String(r).slice(0, 48), kind: 'ask' }; });
      else if (a.type === 'whatsapp') msg.whatsapp = String(a.message || '').slice(0, 320);
      else if (a.type === 'cv' && !html.classList.contains('is-formal')) msg.cv = true;
      // The first VALID move wins; anything not on the whitelist is skipped.
      else if ((a.type === 'show' || a.type === 'filter') && !move && validMove(a)) move = a;
    });
    save(); renderLog();
    if (!tilda) return;   // collected on a page where the chat is closed (a phone link tap)
    if (move && (visitorMoved || alreadyMoved)) move = null;   // the visitor chose already, or she moved mid-answer
    if (move) runMove(move);
    if (phone.matches) {   // she stays in the chat: no walk or point to keep going
      tilda.play(msg.whatsapp !== undefined || msg.go ? 'explain' : 'idle');
      if (mood) tilda.setFace(mood);
      return;
    }
    if (!move && (!alreadyMoved || (tilda.gesture !== 'point' && tilda.gesture !== 'walk'))) tilda.play(msg.whatsapp ? 'explain' : 'idle');
    if (mood && !move && !alreadyMoved) tilda.setFace(mood);
  }

  /* An answer that was still coming when she walked the visitor here: collect the
     saved answer (polling until the server has written it), then type out the rest. */
  function resumeAnswer() {
    var r = state.resume, msg = null;
    state.messages.forEach(function (m) { if (m.exchange === r.exchange) msg = m; });
    if (!msg) { state.resume = null; save(); return; }
    busy = true;
    var wrapFor = function () { var w = log.children[state.messages.indexOf(msg)]; return w || null; };
    var w0 = wrapFor(); if (w0) w0.classList.add('is-thinking');
    var typedBefore = typeof msg.typed === 'number' ? Math.min(msg.typed, (msg.text || '').length) : (msg.text || '').length;
    delete msg.typed;
    var b0 = w0 && w0.querySelector('.tilda-bubble'); if (b0) fillText(b0, (msg.text || '').slice(0, typedBefore));
    if (tilda && state.open && !state.pending && tilda.gesture !== 'point') tilda.play('typeKeys');
    var tries = 0, ended = false;
    var end = function (data) {
      if (ended) return; ended = true;
      busy = false; state.resume = null;
      delete msg.streaming; delete msg.exchange;
      var before = (msg.text || '').slice(0, typedBefore);
      if (data && data.answer) msg.text = data.answer;
      if (data && data.error === 'refused') msg.text += (msg.text ? '\n' : '') + TXT.errRefused;
      if (!msg.text) { msg.text = TXT.errDown; msg.local = true; msg.chips = [{ label: TXT.tourStart, kind: 'tour', value: 0 }]; }
      var actions = data && Array.isArray(data.actions) ? data.actions : [];
      save();
      var w = wrapFor(), bubble = w && w.querySelector('.tilda-bubble');
      if (w) w.classList.remove('is-thinking');
      live.textContent = plainText(msg.text);
      var wrapUp = function () { runActions(actions, msg, true); };
      if (!bubble || reduced || msg.text.length <= before.length) { wrapUp(); return; }
      // Type the new part at the same fast pace as her pre-written lines.
      var shown = before.length, step = Math.max(3, Math.ceil((msg.text.length - shown) / 70));
      w.classList.add('is-typing');
      var timer = setInterval(function () {
        shown += step;
        if (shown >= msg.text.length) { clearInterval(timer); w.classList.remove('is-typing'); wrapUp(); return; }
        fillText(bubble, msg.text.slice(0, shown));   // hides a half-typed [[link]] like the live stream does
        log.scrollTop = log.scrollHeight;
      }, 12);
    };
    var poll = function () {
      fetch('api/chat/result?exchange=' + encodeURIComponent(r.exchange) + '&session=' + encodeURIComponent(state.sessionId), { cache: 'no-store' })
        .then(function (res) {
          if (res.status === 200) return res.json().then(end);
          if (res.status === 404 && ++tries < 50) { setTimeout(poll, 500); return; }
          end(null);
        })
        .catch(function () { end(null); });
    };
    poll();
  }

  /* ------------------------------------------------------------ nudge */
  function nudgeLine() {
    if (currentPage.indexOf('project-') === 0) return TXT.nudgeProject;
    return { about: TXT.nudgeHome, projects: TXT.nudgeProjects, skills: TXT.nudgeServices, contact: TXT.nudgeContact, resume: TXT.nudgeHome }[currentPage] || TXT.nudgeHome;
  }
  var salamShowing = false, salamTimer = null;
  function hideNudge() { nudge.hidden = true; salamShowing = false; clearTimeout(salamTimer); }
  /* Her first-arrival wave comes with a speech bubble (owner, 2026-12-10). Tapping it opens the chat. */
  function sayHello() {
    if (state.open || !nudge.hidden) return;
    nudgeText.textContent = TXT.salam;
    nudge.hidden = false; salamShowing = true;
    clearTimeout(salamTimer);
    salamTimer = setTimeout(function () { if (salamShowing && !state.open) hideNudge(); }, 6000);
  }
  function maybeNudge() {
    if (salamShowing) { nudgeTimer = setTimeout(maybeNudge, 3000); return; }   // let the hello bubble finish first
    try { if (sessionStorage.getItem('tilda-nudged') || state.open || state.greeted) return; sessionStorage.setItem('tilda-nudged', '1'); } catch (e) { return; }
    nudgeText.textContent = nudgeLine();
    nudge.hidden = false;
    mini.setFace('wink');
    track('guide-nudge-shown', { page: currentPage, lang: lang });
    // On phones the bubble rides along with her; let it go after a while so she can stroll.
    if (phone.matches) setTimeout(function () { if (!state.open) { hideNudge(); mini.setFace('neutral'); } }, 10000);
  }
  nudgeText.addEventListener('click', function () {
    var wasSalam = salamShowing;
    track('guide-nudge-click', { page: currentPage, lang: lang, kind: wasSalam ? 'salam' : 'nudge' });
    open('nudge');
    if (wasSalam) return;
    if (currentPage.indexOf('project-') === 0) ask(TXT.askProject);
    else if (currentPage === 'about' || currentPage === 'resume') { addMessage({ role: 'user', text: TXT.tourStart }); tourStep(0); }
  });
  nudgeClose.addEventListener('click', function () { hideNudge(); mini.setFace('neutral'); });
  var nudgeTimer = setTimeout(maybeNudge, 8000);
  window.addEventListener('scroll', function onScroll() {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (max > 0 && window.scrollY / max > 0.4) { window.removeEventListener('scroll', onScroll); clearTimeout(nudgeTimer); maybeNudge(); }
  }, { passive: true });

  /* ------------------------------------------------------------ idle: doze off */
  var sleepTimer = null, asleep = false;
  function armSleep() { clearTimeout(sleepTimer); sleepTimer = setTimeout(function () { if (state.open && tilda && !busy) { asleep = true; tilda.play('sleepy'); } }, 60000); }
  function wake() { if (asleep && tilda) { asleep = false; tilda.play('wave'); } armSleep(); }

  /* ------------------------------------------------------------ events */
  launcher.addEventListener('click', function () { mini.setFace('surprised'); open('button'); setTimeout(function () { mini.setFace('neutral'); }, 600); });
  launcher.addEventListener('mouseenter', function () { mini.setFace('wink'); });
  launcher.addEventListener('mouseleave', function () { mini.setFace('neutral'); });
  closeBtn.addEventListener('click', close);
  restartBtn.addEventListener('click', function () {
    track('guide-restart', { page: currentPage });
    state = { open: true, messages: [], sessionId: randomId(), greeted: true };
    save(); clearHighlight(); greet(); if (tilda) tilda.play('wave');
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); var v = input.value; input.value = ''; autoGrow(); ask(v); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit')); }
  });
  function autoGrow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; }
  input.addEventListener('input', function () { autoGrow(); wake(); });
  panel.addEventListener('pointerdown', wake);
  // Esc closes the panel first (the lightbox, when open, still wins).
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.open && !html.classList.contains('lb-open')) { e.stopPropagation(); close(); return; }
    if (e.key === '/' && !state.open && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') && !(document.activeElement || {}).isContentEditable) {
      e.preventDefault(); open('shortcut');
    }
  }, true);
  /* Hello wave: once when a visitor first arrives (per visit), then again after 30 s
     without any scrolling, tapping or typing, at most every 45 s and 4 times a page. */
  var lastActivity = Date.now(), lastWave = 0, waves = 0;
  function hello(first) {
    if (state.open || document.visibilityState !== 'visible') return;
    if (first) sayHello();
    if (reduced) return;
    stopWalking();
    lastWave = Date.now(); waves++;
    mini.play('wave');
    track('guide-hello', { page: currentPage, idle: waves > 1 });
    setTimeout(function () { if (!state.open && mini.gesture === 'wave') mini.play('idle'); }, 4200);
  }
  ['scroll', 'pointerdown', 'keydown'].forEach(function (type) {
    window.addEventListener(type, function () { lastActivity = Date.now(); }, { passive: true, capture: true });
  });
  try {
    if (!sessionStorage.getItem('tilda-hello')) { sessionStorage.setItem('tilda-hello', '1'); setTimeout(function () { hello(true); }, 400); }
  } catch (e) { setTimeout(function () { hello(true); }, 400); }
  setInterval(function () {
    var now = Date.now();
    if (waves < 4 && now - lastActivity > 30000 && now - lastWave > 45000) hello();
  }, 5000);

  /* ------------------------------------------------------------ phones: on the tab bar
     At 1000px and below the tab bar floats at the bottom; Tilda stands on its top
     edge and strolls back and forth along it (owner, 2026-12-09), pausing to idle
     between strolls. She stops while the chat is open, while she waves, and for
     reduced motion; automated browsers (tests) never start her walking. */
  var navbar = document.querySelector('.navbar');
  var walkAnim = null, walkTimer = null, walkX = 0;
  function standOnTabBar() {
    if (!navbar || !phone.matches) { root.style.removeProperty('--tilda-bottom'); return; }
    var top = navbar.getBoundingClientRect().top;
    // Her shoe soles sit at about 91% of her drawing's height.
    var feetGap = launcher.offsetHeight * 0.09;
    root.style.setProperty('--tilda-bottom', Math.max(0, window.innerHeight - top - feetGap) + 'px');
  }
  function walkRange() {
    // How far the walker may move from its home corner and stay over the bar.
    var bar = navbar.getBoundingClientRect(), home = launcher.getBoundingClientRect();
    var homeLeft = home.left - walkX, inset = 6;
    return { min: bar.left + inset - homeLeft, max: bar.right - inset - home.width - homeLeft };
  }
  /** Stop mid-stroll where she is. The schedule keeps running (stroll() re-checks its
      conditions each time), so she walks again once the chat closes or the wave ends. */
  function stopWalking() {
    if (walkAnim) { try { walkAnim.commitStyles(); } catch (e) { /* detached */ } walkAnim.cancel(); walkAnim = null; }
  }
  function scheduleWalk(delay) {
    clearTimeout(walkTimer);
    walkTimer = setTimeout(stroll, delay);
  }
  function stroll() {
    if (!navbar || !phone.matches || reduced || navigator.webdriver || state.open || !nudge.hidden || document.visibilityState !== 'visible' || mini.gesture === 'wave') { scheduleWalk(4000); return; }
    var range = walkRange();
    if (range.max - range.min < 40) { scheduleWalk(6000); return; }
    var target = range.min + Math.random() * (range.max - range.min);
    if (Math.abs(target - walkX) < 50) target = walkX > (range.min + range.max) / 2 ? range.min : range.max;
    var from = walkX, duration = Math.abs(target - from) / 45 * 1000;   // about 45 px a second
    walkX = target;
    mini.play('walk');
    walkAnim = walker.animate([{ transform: 'translateX(' + from + 'px)' }, { transform: 'translateX(' + target + 'px)' }], { duration: duration, easing: 'ease-in-out', fill: 'forwards' });
    walkAnim.onfinish = function () {
      try { walkAnim.commitStyles(); } catch (e) { /* ignore */ }
      walkAnim.cancel(); walkAnim = null;
      if (!state.open) mini.play('idle');
      scheduleWalk(3500 + Math.random() * 4500);
    };
  }
  function onLayout() {
    standOnTabBar();
    fitPhoneViewport();
    if (!phone.matches) { stopWalking(); clearTimeout(walkTimer); walkX = 0; walker.style.transform = ''; scheduleWalk(8000); }
    else if (walkX) { var r = walkRange(); if (walkX < r.min || walkX > r.max) { stopWalking(); walkX = Math.min(Math.max(walkX, r.min), r.max); walker.style.transform = 'translateX(' + walkX + 'px)'; } }
  }
  standOnTabBar();
  window.addEventListener('resize', onLayout);
  if (phone.addEventListener) phone.addEventListener('change', onLayout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(standOnTabBar);
  launcher.addEventListener('click', stopWalking);
  scheduleWalk(6500);

  /* ------------------------------------------------------------ resume after a page change */
  var pending = state.pending;
  if (pending && pending.page !== currentPage) { state.pending = null; save(); pending = null; }
  if (state.open) open('restore');
  if (state.resume) resumeAnswer();
  if (pending) {
    state.pending = null; save();
    // Arrive already at the section (instant, before the page is shown), so the page
    // fades in in place instead of loading at the top and then scrolling down.
    var early = resolveTarget(pending.anchor);
    if (early) scrollToTarget(early, 'instant');
    var go = function () { setTimeout(function () { pointAt(pending.anchor, pending.gesture); }, 120); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
  }
})();
