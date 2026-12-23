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
      small: 'Tilda is an AI and can get things wrong. Chats are saved.',
      greet: "Hi! I'm Tilda, Anas's AI assistant. What brings you here?",
      back: 'Welcome back! Ask me anything about Anas’s work.',
      salam: 'Salam! Let me help you.',
      intentAbilities: 'What can you do, Tilda?', intentCV: 'Give me his CV',
      replyCV: "Here's Anas's CV. Want me to show you his strongest projects too?",
      replyAbilities: 'I can help you get to know Anas and his work:\n• Answer questions about his experience and projects, and which part of each was his\n• Take you to any page and point at the part you want\n• Show his projects by technology, like Swift or Next.js\n• Hand you his CV\n• Show you a short film of how I was built\n• If you have an idea or a role, get a WhatsApp message ready so you can reach him directly\nGo ahead, ask me anything!',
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
      sleepy: 'Still here if you need me…', you: 'You',
      micStart: 'Talk to Tilda', micStop: 'Stop listening', listening: 'Listening… go ahead',
      micBlocked: "I can't hear you: the microphone is blocked. You can allow it in your browser's site settings.",
      micMissing: "I can't find a microphone on this device. You can type instead.",
      micNetwork: "Voice isn't working right now. You can type instead.",
      quipTap1: 'Hehe, that tickles!', quipTap2: 'Wheee!', quipTap3: 'Okay, okay… that’s enough.',
      quipAngry: 'Hey! Stop poking me!', quipAngrier: "I'm serious!", quipForgive: 'Hmph. Fine, I forgive you.',
      quipGrab: 'Whoa! Put me down!', quipLand: 'Ouch!',
      intentFilm: 'Show me your film', nudgeFilm: "Want to see how I was built? It's right here.",
      replyFilm: 'This is how I was built, starting from an empty screen! Tap “Watch full screen with sound” to see it big.',
      voiceBtn: 'Voice replies', tapToListen: 'Tap me to keep listening'
    },
    ar: {
      name: 'تيلدا', role: 'مساعدة أنس الذكية', launcher: 'اسأل تيلدا، مساعدة أنس الذكية', close: 'إغلاق', restart: 'محادثة جديدة',
      showMe: 'وريني في الموقع', send: 'إرسال', input: 'اسأل عن شغل أنس…',
      small: 'تيلدا ذكاء اصطناعي وممكن تغلط. والمحادثات تنحفظ.',
      greet: 'هلا والله! أنا تيلدا، مساعدة أنس الذكية. وش اللي جابك هنا؟',
      back: 'هلا فيك مرة ثانية! اسألني أي شي عن شغل أنس.',
      salam: 'السلام عليكم! خلني أساعدك.',
      intentAbilities: 'وش تقدرين تسوين يا تيلدا؟', intentCV: 'أبي سيرته الذاتية',
      replyCV: 'تفضّل، هذي سيرة أنس الذاتية. تبي أوريك أقوى مشاريعه بعد؟',
      replyAbilities: 'أقدر أعرّفك على أنس وشغله:\n• أجاوبك عن خبرته ومشاريعه، ووش الجزء اللي سواه في كل مشروع\n• آخذك لأي صفحة وأأشّر لك على الجزء اللي تبيه\n• أطلع لك مشاريعه حسب التقنية، مثل Swift أو Next.js\n• أعطيك سيرته الذاتية\n• أوريك فيلم قصير كيف انبنيت\n• وإذا عندك فكرة أو فرصة عمل، أجهّز لك رسالة واتساب توصل له مباشرة\nتفضّل، اسألني أي شي!',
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
      sleepy: 'موجودة إذا احتجتني…', you: 'أنت',
      micStart: 'كلّم تيلدا بصوتك', micStop: 'وقّف الاستماع', listening: 'أسمعك… تكلّم',
      micBlocked: 'ما أقدر أسمعك، المايك مقفول. تقدر تسمح له من إعدادات الموقع في متصفحك.',
      micMissing: 'ما لقيت مايك في هالجهاز، تقدر تكتب لي بدال الصوت.',
      micNetwork: 'الصوت ما يشتغل الحين، تقدر تكتب لي بدال الصوت.',
      quipTap1: 'هههه، تدغدغني!', quipTap2: 'ووييي!', quipTap3: 'طيب طيب… يكفي كذا.',
      quipAngry: 'بس عاد! لا تنغزني!', quipAngrier: 'ترا جد زعلت!', quipForgive: 'هممم… خلاص، سامحتك.',
      quipGrab: 'يا ساتر! نزّلني!', quipLand: 'Ouch!',
      intentFilm: 'وريني فيلمك', nudgeFilm: 'تبي تشوف كيف انبنيت؟ الفيلم هنا.',
      replyFilm: 'هذي قصتي، من شاشة فاضية لين صرت تيلدا! اضغط زر الشاشة الكاملة وشغّله بالصوت.',
      voiceBtn: 'الرد بالصوت', tapToListen: 'اضغط عليّ وأكمّل لك'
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
  // A drag that ends on the corner Tilda is not a click: don't open the chat for it.
  // Registered first, so it runs before every other click handler on the button.
  // The same goes for a tap that finds her peeking from behind the side of the screen
  // (phones, see peek()): that tap brings her out, and only the next one opens the chat.
  var justDragged = false, tapFoundHerPeeking = false;
  launcher.addEventListener('pointerdown', function () { tapFoundHerPeeking = !!peeking; }, true);
  launcher.addEventListener('click', function (e) {
    var found = tapFoundHerPeeking; tapFoundHerPeeking = false;
    if (!justDragged && !found) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (justDragged) justDragged = false; else comeOutOfHiding();
  }, true);
  var nudge = el('div', { class: 'tilda-nudge', hidden: '' });
  var nudgeText = el('button', { type: 'button', class: 'tilda-nudge-text' });
  var nudgeClose = el('button', { type: 'button', class: 'tilda-nudge-close', 'aria-label': TXT.nudgeClose }, [icon('close-outline')]);
  nudge.appendChild(nudgeText); nudge.appendChild(nudgeClose);

  var panel = el('section', { class: 'tilda-panel', id: 'tilda-panel', role: 'dialog', 'aria-labelledby': 'tilda-title', tabindex: '-1', hidden: '' });
  // In the header: on desktop CSS stands her on the panel's top edge, on phones she sits beside her name.
  var figure = el('div', { class: 'tilda-figure', 'aria-hidden': 'true' });
  var restartBtn = el('button', { type: 'button', class: 'tilda-icon-btn', 'aria-label': TXT.restart, title: TXT.restart }, [icon('refresh-outline')]);
  // Her voice on or off. Hidden until her recorded voice exists (assets/audio/tilda/manifest.json).
  var speakerBtn = el('button', { type: 'button', class: 'tilda-icon-btn tilda-speaker', 'aria-label': TXT.voiceBtn, title: TXT.voiceBtn, 'aria-pressed': 'false', hidden: '' }, [icon('volume-off')]);
  var closeBtn = el('button', { type: 'button', class: 'tilda-icon-btn', 'aria-label': TXT.close, title: TXT.close }, [icon('close-outline')]);
  var head = el('header', { class: 'tilda-head' }, [
    figure,
    el('div', { class: 'tilda-title' }, [el('strong', { id: 'tilda-title', text: TXT.name }), el('span', { text: TXT.role })]),
    el('div', { class: 'tilda-head-actions' }, [speakerBtn, restartBtn, closeBtn])
  ]);
  var log = el('div', { class: 'tilda-log', role: 'log', 'aria-live': 'off' });
  var live = el('div', { class: 'tilda-live', 'aria-live': 'polite' });
  var input = el('textarea', { class: 'tilda-input', rows: '1', maxlength: '500', placeholder: TXT.input, 'aria-label': TXT.input, enterkeyhint: 'send' });
  var sendBtn = el('button', { type: 'submit', class: 'tilda-send', 'aria-label': TXT.send }, [icon('chevron-forward')]);
  // Voice input, where the browser can turn speech into text (not Firefox): see "voice" below.
  var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  var micBtn = Recognition ? el('button', { type: 'button', class: 'tilda-mic', 'aria-label': TXT.micStart, 'aria-pressed': 'false', title: TXT.micStart }, [icon('mic-outline')]) : null;
  var form = el('form', { class: 'tilda-form' }, [input, micBtn, sendBtn]);
  var small = el('p', { class: 'tilda-small', text: TXT.small });
  var quipEl = el('div', { class: 'tilda-quip', 'aria-hidden': 'true', dir: 'auto', hidden: '' });
  [head, log, live, form, small].forEach(function (n) { panel.appendChild(n); });
  // The walker carries the corner Tilda and her hint bubble together (she strolls on phones).
  var walker = el('div', { class: 'tilda-walker' }, [nudge, launcher]);
  [panel, walker, quipEl].forEach(function (n) { root.appendChild(n); });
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
    speakLine(text);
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
    if (tilda) return;
    tilda = window.Tilda.create(figure, {});
    figureDir = director(tilda);
    figureBody = new Body({
      el: figure, flipEl: figure, dir: figureDir, resume: resumeFigure, plan: planFigure,
      enabled: function () { return state.open; },
      onTap: onFigureTap, onGrab: onFigureGrab, onLand: function (b) { quip(TXT.quipLand, b); }
    });
    figureBody.bind(figure);
    scheduleFigureStroll(9000);
  }
  function open(source) {
    if (!state.open) track('guide-open', { page: currentPage, lang: lang, source: source || 'button' });
    state.open = true; save();
    hideNudge();
    if (peeking) peek(false, 'chat');
    if (miniBody) miniBody.reset();
    if (queue && queue.blocked && source !== 'restore') { unlockAudio(); queue.blocked(); }
    root.classList.add('is-open'); html.classList.add('tilda-open');
    panel.hidden = false; launcher.setAttribute('aria-expanded', 'true');
    lockPage(); fitPhoneViewport();
    ensureFigure();
    loadVoice();
    if (!state.greeted) { state.greeted = true; greet(); waveHello(); }
    else { renderLog(); if (!state.pending) tilda.play('idle'); }
    // On touch screens, focusing the box would pop the keyboard over the page.
    if (!touch) input.focus({ preventScroll: true }); else panel.focus({ preventScroll: true });
    armSleep();
  }
  function close() {
    state.open = false; save();
    root.classList.remove('is-open'); html.classList.remove('tilda-open');
    panel.hidden = true; launcher.setAttribute('aria-expanded', 'false');
    unlockPage(); fitPhoneViewport();   // before anything scrolls: leaveFor() points at a section right after this
    clearHighlight(); stopFollowing(); cancelVoice(); stopSpeaking();
    if (figureBody) figureBody.reset();
    clearTimeout(calmTimer); figure.removeAttribute('data-mood'); taps = 0;
    launcher.focus({ preventScroll: true });
    track('guide-close', { page: currentPage });
  }
  /* Phones: the full-screen chat follows the visual viewport, so the box stays above
     the on-screen keyboard (iOS keeps the layout viewport, and so 100dvh, full size
     behind it). Fitting the panel is not enough on its own: iOS 26 draws its glass
     keyboard bar BELOW what visualViewport reports, and the page showed through that
     strip. So while the chat is open the page behind it is hidden (style.css) and
     held still (lockPage): overflow: hidden alone does not stop iOS from scrolling
     it once the keyboard is up. Both are phones only. */
  var vv = window.visualViewport, lockedAt = null, fittedHeight = 0, tallest = { width: 0, height: 0 };
  function lockPage() {
    if (!phone.matches || lockedAt !== null) return;
    lockedAt = window.scrollY;
    document.body.style.top = -lockedAt + 'px';
    html.classList.add('tilda-locked');
    document.dispatchEvent(new CustomEvent('tilda-chat-cover', { detail: { covered: true } }));   // script.js pauses the film
  }
  function unlockPage() {
    if (lockedAt === null) return;
    var y = lockedAt; lockedAt = null;
    html.classList.remove('tilda-locked');
    document.body.style.top = '';
    scrollingMyself(300);
    window.scrollTo({ top: y, behavior: 'instant' });
    document.dispatchEvent(new CustomEvent('tilda-chat-cover', { detail: { covered: false } }));
  }
  function fitPhoneViewport() {
    var full = phone.matches && state.open;
    panel.setAttribute('aria-modal', full ? 'true' : 'false');
    if (!full || !vv) {
      root.style.removeProperty('--tilda-vh'); root.style.removeProperty('--tilda-vtop');
      root.classList.remove('is-keyboard'); fittedHeight = 0; return;
    }
    if (vv.scale > 1.01) return;   // pinch-zoomed to read: leave the layout alone
    var height = Math.ceil(vv.height), resized = height !== fittedHeight;
    var atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    // Keyboard up = much shorter than the tallest seen at this width. Not innerHeight:
    // with the page pinned, iOS shrinks that together with the visual viewport.
    if (tallest.width !== vv.width) tallest = { width: vv.width, height: 0 };
    tallest.height = Math.max(tallest.height, vv.height);
    var keyboardUp = tallest.height - vv.height > 120;
    if (!keyboardUp && roomTimer) return;   // room already made, the keyboard is on its way
    if (keyboardUp) { clearTimeout(roomTimer); roomTimer = null; keyboardRoom = { width: vv.width, height: height }; }
    root.style.setProperty('--tilda-vh', height + 'px');
    root.style.setProperty('--tilda-vtop', Math.floor(vv.offsetTop) + 'px');
    root.classList.toggle('is-keyboard', keyboardUp);
    // Keep the last message in view when the keyboard opens, but never pull back a
    // visitor who scrolled up to read.
    if (resized && (atEnd || !fittedHeight)) log.scrollTop = log.scrollHeight;
    fittedHeight = height;
  }
  /* iOS slides the whole window up to reveal a box the keyboard is about to cover, over
     about 250 ms, while visualViewport jumps to its final numbers at once: the chat's
     header fell to mid-screen and slid back. So make room the moment the box gets focus
     (last keyboard's size, or a little under half the screen the first time): the box is
     already clear, iOS has nothing to slide, and the real size follows with the resize.
     iPhones only: an iPad's keyboard covers far less, and is often a hardware one.
     No keyboard after all: back to full height, and not tried again. */
  var isIOS = !!(window.CSS && CSS.supports && CSS.supports('-webkit-touch-callout', 'none'));
  var keyboardRoom = null, roomTimer = null, hardwareKeyboard = false;
  function makeRoomForKeyboard() {
    if (!isIOS || !vv || vv.width > 600 || !phone.matches || !state.open || hardwareKeyboard || root.classList.contains('is-keyboard') || vv.scale > 1.01) return;
    var room = keyboardRoom && keyboardRoom.width === vv.width ? keyboardRoom.height : Math.round(vv.height * .47);
    root.style.setProperty('--tilda-vh', room + 'px');
    root.classList.add('is-keyboard');
    log.scrollTop = log.scrollHeight;
    clearTimeout(roomTimer);
    roomTimer = setTimeout(function () { roomTimer = null; fittedHeight = 0; fitPhoneViewport(); hardwareKeyboard = !root.classList.contains('is-keyboard') && document.activeElement === input; }, 900);
  }
  input.addEventListener('focus', makeRoomForKeyboard);
  // Safari also centres a tapped box on its own; only focus({ preventScroll }) skips that.
  // The first tap is taken over for it; once focused, taps place the caret as usual.
  var tapStart = null;
  input.addEventListener('touchstart', function (e) { tapStart = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  input.addEventListener('touchend', function (e) {
    var end = e.changedTouches[0], start = tapStart; tapStart = null;
    if (!isIOS || !phone.matches || !start || document.activeElement === input || !e.cancelable) return;
    if (Math.abs(end.clientX - start.x) > 10 || Math.abs(end.clientY - start.y) > 10) return;
    e.preventDefault(); input.focus({ preventScroll: true });
  }, { passive: false });
  input.addEventListener('blur', function () {
    if (!roomTimer) return;   // the keyboard came: its own resize gives the room back
    clearTimeout(roomTimer); roomTimer = null; fittedHeight = 0; fitPhoneViewport();
  });
  if (vv) { vv.addEventListener('resize', fitPhoneViewport); vv.addEventListener('scroll', fitPhoneViewport); }
  /* With the keyboard up iOS lets a finger slide the whole chat around inside the
     window. Only the conversation (and a long message in the box) may scroll. */
  panel.addEventListener('touchmove', function (e) {
    if (!phone.matches || e.touches.length > 1 || (vv && vv.scale > 1.01)) return;
    var area = e.target.closest && (e.target.closest('.tilda-log') || e.target.closest('.tilda-input'));
    if ((!area || area.scrollHeight <= area.clientHeight) && e.cancelable) e.preventDefault();
  }, { passive: false });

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
      say(TXT.replyAbilities, { chips: [{ label: TXT.tourStart, kind: 'tour', value: 0 }, filmChip(), { label: TXT.askBuilt, kind: 'ask' }] });
      if (tilda) tilda.play('explain');
      return;
    }
    if (kind === 'film') {
      // Her film on her own case study (owner, 2026-12-22): walk there and point at it.
      say(TXT.replyFilm);
      return show('project-tilda', 'key:pd.tilda.filmT', null, 'point');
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
    say(TXT.replyBrowsing, { chips: [{ label: TXT.tourStart, kind: 'tour', value: 0 }, filmChip(), { label: TXT.askBuilt, kind: 'ask' }] });
    if (tilda) waveHello();
  }
  function filmChip() { return { label: TXT.intentFilm, kind: 'intent', value: 'film' }; }
  function tourStep(i) {
    i = Number(i) || 0;
    if (i >= TOUR.length) {
      state.tour = null;
      say(TXT.tourDone, { whatsapp: TXT.waDefault, chips: [filmChip(), { label: TXT.askBuilt, kind: 'ask' }] });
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
    if (busy && current) { current.msg.exchange = current.id; current.msg.streaming = true; state.resume = { exchange: current.id, speak: !!current.speak, heard: heardSoFar(current.id) }; save(); }
    // The latest move wins: a link the visitor taps replaces a move Tilda queued herself.
    clearTimeout(navTimer);
    var go = function () {
      leaving = true;
      // Remember how much of the answer was on screen, so the next page types on from there,
      // and which of her sentences were heard and which audio is already here, so it talks on.
      if (current && current.msg.streaming) current.msg.typed = current.typed();
      if (state.resume && current && state.resume.exchange === current.id) state.resume.heard = heardSoFar(current.id);
      rememberVoice();
      save(); location.href = pageURL(page, technology).href;
    };
    // Talk, then walk (owner, 2026-12-14): a page change unloads the page and her voice with it,
    // so while she is talking she finishes her sentence first, then goes.
    if (queue && current && queue.exchange === current.id) leaveAtSentenceEnd(go);
    else navTimer = setTimeout(go, reduced ? 250 : 850);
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
    if (busy && current) { current.msg.exchange = current.id; current.msg.streaming = true; current.msg.typed = current.typed(); state.resume = { exchange: current.id, speak: !!current.speak, heard: heardSoFar(current.id) }; }
    rememberVoice();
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
    return node.closest('.pd-section, details, .timeline-item, .feat, .project-item, .more-item, .door, li, section.view-sec, figure') || node;
  }
  /* A scroll the guide makes herself (to the section she points at, or back to where
     the page was when the phone chat closes) is not the visitor reading on: she does
     not hide from it (peekWhileReading). */
  var ownScrollUntil = 0;
  function scrollingMyself(ms) { ownScrollUntil = Date.now() + ms; }
  /** Where a section should sit: centred, or from its top when it is tall. */
  function scrollToTarget(target, behavior) {
    scrollingMyself(behavior === 'smooth' ? 1500 : 300);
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
      if (figureDir && figureDir.held) return;   // carried or reacting: she points again when she is back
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
    if (window.portfolioReveal) window.portfolioReveal(target);   // it may sit in a folded part
    // She brought the visitor to her film: it starts with its voice on (owner, 2026-12-23;
    // script.js tildaFilm), at once, while the visitor's tap still counts. A visitor who
    // switched her voice off keeps it silent, with the film's own sound button.
    if (target.querySelector('[data-tilda-film]') && voicePref() !== 'off') document.dispatchEvent(new CustomEvent('tilda-film-play'));
    clearHighlight();
    scrollToTarget(target, reduced ? 'auto' : 'smooth');
    var done = false;
    var settle = function () {
      if (done) return; done = true;
      highlighted = target; target.classList.add('tilda-highlight');
      highlightTimer = setTimeout(function () {
        clearHighlight();
        // The ring is gone: stop pointing too, so she can stroll again.
        if (tilda && tilda.gesture === 'point' && pointTarget === target) { stopFollowing(); tilda.play('idle'); }
      }, 9000);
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
  function ask(text, byVoice) {
    text = String(text || '').trim().slice(0, 500);
    if (!text || busy) return;
    busy = true; wake(); visitorMoved = false; stopSpeaking();
    addMessage(byVoice ? { role: 'user', text: text, voice: true } : { role: 'user', text: text });
    var msg = addMessage({ role: 'assistant', text: '' });
    var bubbleWrap = log.lastChild, bubble = bubbleWrap.querySelector('.tilda-bubble');
    bubbleWrap.classList.add('is-thinking');
    ensureFigure(); tilda.play('think');
    track('guide-question', { page: currentPage, lang: lang });
    var started = Date.now(), firstWord = null, actions = [], errorCode = null, gotDone = false, movedNow = false;
    current = { id: randomId(), msg: msg, speak: speakerOn() };
    var exchange = current;
    if (exchange.speak) voiceQueueStart(exchange.id, 0);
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

    var finished = false;
    var finish = function () {
      if (finished) return;
      if (leaving) return;   // walking to another page: that page collects the rest
      finished = true;
      // The stream ended early while a walk to another page is queued: let that page collect it.
      if (!gotDone && !errorCode && state.resume && state.resume.exchange === current.id) { busy = false; return; }
      busy = false;
      if (state.resume && state.resume.exchange === current.id) state.resume = null;
      delete msg.streaming; delete msg.exchange;
      bubbleWrap.classList.remove('is-thinking');
      if (errorCode && !msg.text) {
        msg.text = errorCode === 'rate_limited' ? TXT.errBusy : errorCode === 'refused' ? TXT.errRefused : TXT.errDown;
        msg.local = true;
        msg.whatsapp = '';   // every dead end offers WhatsApp too
        msg.chips = [{ label: TXT.tourStart, kind: 'tour', value: 0 }];
        tilda.play('oops');
      } else if (errorCode === 'refused') {
        msg.text += (msg.text ? '\n' : '') + TXT.errRefused;
      }
      if (errorCode) track('guide-error', { code: errorCode, page: currentPage });
      track('guide-answer', { ms: Date.now() - started, firstWordMs: firstWord, actions: actions.map(function (a) { return a.type; }).join(',') || 'none', lang: lang });
      live.textContent = plainText(msg.text);
      runActions(actions, msg, movedNow);
      if (exchange.speak && msg.local) speakLine(msg.text);   // a fixed error line (her answers are spoken as they stream)
    };

    fetch(API, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ page: currentPage, lang: lang, visitorId: visitorId, sessionId: state.sessionId, exchangeId: current.id, messages: history(), voice: !!exchange.speak })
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
            } else if (ev[1] === 'audio' && payload && typeof payload.i === 'number') {
              voiceQueueAdd(exchange.id, payload);   // one more sentence in her voice, ready to play
            } else if (ev[1] === 'done') {
              gotDone = true;
              // The words are all here; her last sentences may still be coming on the stream.
              finishWhenTyped();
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
      var wrapUp = function () {
        runActions(actions, msg, true);
        // Finish the spoken answer here too (silently skipped if this page may not play sound yet).
        if (r.speak && voicePref() === 'on' && data && Array.isArray(data.voice) && data.voice.length) {
          if (!queue || queue.exchange !== r.exchange) voiceQueueStart(r.exchange, r.heard || 0);
          data.voice.forEach(function (item) { voiceQueueAdd(r.exchange, item); });   // duplicates are ignored
        }
      };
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
    if (currentPage === 'project-tilda') return TXT.nudgeFilm;
    if (currentPage.indexOf('project-') === 0) return TXT.nudgeProject;
    return { about: TXT.nudgeHome, projects: TXT.nudgeProjects, skills: TXT.nudgeServices, contact: TXT.nudgeContact, resume: TXT.nudgeHome }[currentPage] || TXT.nudgeHome;
  }
  var salamShowing = false, salamTimer = null;
  function hideNudge() { nudge.hidden = true; salamShowing = false; clearTimeout(salamTimer); }
  /* Her first-arrival wave comes with a speech bubble (owner, 2026-12-10). Tapping it opens the chat. */
  /* The bubble sits beside her, but she may have strolled to the other end of the tab
     bar: keep it on the screen, and above her head when it has to move over her. */
  function placeNudge() {
    nudge.style.translate = ''; nudge.style.bottom = '';
    var box = nudge.getBoundingClientRect(), edge = 10;
    var shift = box.left < edge ? edge - box.left : Math.min(0, window.innerWidth - edge - box.right);
    if (shift) { nudge.style.translate = shift + 'px 0'; nudge.style.bottom = launcher.offsetHeight + 4 + 'px'; }
  }
  /* On a phone's first screen her bubble sat on the WhatsApp button, and on Services on
     the cards that open it (owner, 2026-12-23), so on those two she only waves; she speaks once the visitor has scrolled past it. */
  function coversFirstScreen() { return phone.matches && (currentPage === 'about' || currentPage === 'skills') && window.scrollY < 240; }
  function sayHello() {
    if (state.open || !nudge.hidden) return;
    if (coversFirstScreen()) {
      var onScroll = function () {
        if (coversFirstScreen()) return;
        window.removeEventListener('scroll', onScroll);
        setTimeout(sayHello, 900);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      return;
    }
    stopWalking(); peek(false, 'bubble');
    nudgeText.textContent = TXT.salam;
    nudge.hidden = false; salamShowing = true; placeNudge();
    clearTimeout(salamTimer);
    salamTimer = setTimeout(function () { if (salamShowing && !state.open) hideNudge(); }, 6000);
  }
  function maybeNudge() {
    if (coversFirstScreen()) { nudgeTimer = setTimeout(maybeNudge, 3000); return; }
    if (salamShowing || (miniBody && miniBody.moving)) { nudgeTimer = setTimeout(maybeNudge, 3000); return; }   // let the hello bubble finish first
    try { if (sessionStorage.getItem('tilda-nudged') || state.open || state.greeted) return; sessionStorage.setItem('tilda-nudged', '1'); } catch (e) { return; }
    stopWalking();
    nudgeText.textContent = nudgeLine();
    peek(false, 'bubble'); nudge.hidden = false; placeNudge();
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
    if (currentPage === 'project-tilda') intent('film', TXT.intentFilm);
    else if (currentPage.indexOf('project-') === 0) ask(TXT.askProject);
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
  function wake() { if (asleep && tilda) { asleep = false; waveHello(); } armSleep(); }
  /** Wave, then settle to idle (a wave loops forever, and only an idle Tilda strolls). */
  function waveHello() {
    tilda.play('wave');
    setTimeout(function () { if (tilda.gesture === 'wave' && !figureDir.held) tilda.play('idle'); }, 4000);
  }

  /* ------------------------------------------------------------ events */
  launcher.addEventListener('click', function () { mini.setFace('surprised'); open('button'); setTimeout(function () { mini.setFace('neutral'); }, 600); });
  launcher.addEventListener('mouseenter', function () { if (!miniBody.moving) mini.setFace('wink'); });
  launcher.addEventListener('mouseleave', function () { if (!miniBody.moving) mini.setFace('neutral'); });
  closeBtn.addEventListener('click', close);
  // Any "Talk to Tilda" link on the site (her case study) opens her chat.
  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('[data-tilda-open]');
    if (!link) return;
    e.preventDefault();
    if (!state.open) open('link');
    else if (!touch) input.focus({ preventScroll: true });
    if (tilda && !busy) waveHello();
  });
  restartBtn.addEventListener('click', function () {
    track('guide-restart', { page: currentPage });
    state = { open: true, messages: [], sessionId: randomId(), greeted: true };
    stopSpeaking(); save(); clearHighlight(); greet(); if (tilda) waveHello();
  });
  /* Send what is in the box. While an answer is still coming, the text stays in the
     box (ask() would drop it), so a voice order or an early Enter is never lost. */
  function submit(fromVoice) {
    if (busy || !input.value.trim()) return;
    var v = input.value; input.value = ''; autoGrow(); ask(v, fromVoice === true);
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); cancelVoice(); submit(); });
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
    if (state.open || document.visibilityState !== 'visible' || miniBody.moving || peeking) return;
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
    if (!walkAnim) return;
    try {
      walkAnim.commitStyles();
      // Where she really stopped (walkX already holds the stroll's goal).
      walkX = new DOMMatrixReadOnly(getComputedStyle(walker).transform).m41;
    } catch (e) { /* detached */ }
    walkAnim.cancel(); walkAnim = null; launcherFace.style.transform = '';
  }
  function scheduleWalk(delay) {
    clearTimeout(walkTimer);
    walkTimer = setTimeout(stroll, delay);
  }
  function stroll() {
    if (!navbar || !phone.matches || reduced || navigator.webdriver || state.open || !nudge.hidden || document.visibilityState !== 'visible' || mini.gesture === 'wave' || miniBody.moving || peeking) { scheduleWalk(4000); return; }
    var range = walkRange();
    if (range.max - range.min < 40) { scheduleWalk(6000); return; }
    var target = range.min + Math.random() * (range.max - range.min);
    if (Math.abs(target - walkX) < 50) target = walkX > (range.min + range.max) / 2 ? range.min : range.max;
    var from = walkX, duration = Math.abs(target - from) / 45 * 1000;   // about 45 px a second
    walkX = target;
    mini.play('walk');
    launcherFace.style.transform = (target > from ? 1 : -1) * natural() < 0 ? 'scaleX(-1)' : '';   // face the way she walks
    walkAnim = walker.animate([{ transform: 'translateX(' + from + 'px)' }, { transform: 'translateX(' + target + 'px)' }], { duration: duration, easing: 'ease-in-out', fill: 'forwards' });
    walkAnim.onfinish = function () {
      try { walkAnim.commitStyles(); } catch (e) { /* ignore */ }
      walkAnim.cancel(); walkAnim = null; launcherFace.style.transform = '';
      if (!state.open) mini.play('idle');
      scheduleWalk(3500 + Math.random() * 4500);
    };
  }
  /* Reading: while the page scrolls down she slips behind the nearer side of the
     screen and peeks out from it, so she is not standing on the words being read
     (owner, 2026-12-17; for a few hours she ducked behind the tab bar instead).
     Scrolling up, stopping for a moment, or either end of the page brings her back.
     So does a tap on her: that tap only brings her out (she waves), the next one
     opens the chat. Never while a hint bubble is up, she is carried, or the chat is
     open; a button focused from the keyboard is never hidden. The hello bubble goes
     away once the visitor scrolls on. The CSS is in style.css (.is-peeking): the
     button runs to the wall first (translate), then leans her head out (rotate). */
  var PEEK_SHOWS = 0.36;               // the share of her width left on the screen before she leans out
  var PEEK_LEAN = 24;                  // degrees her head leans back into the screen
  var lastY = window.scrollY, turnY = lastY, peekTimer = null, peekArrival = null, peeking = false, peekInward = 1, peekMs = 0;
  function keyboardFocused() {
    try { return launcher.matches(':focus-visible'); } catch (e) { return document.activeElement === launcher; }
  }
  /** Her face while she runs: `screenDir` is +1 toward the right of the screen. */
  function faceRunning(screenDir) { launcherFace.style.transform = screenDir * natural() < 0 ? 'scaleX(-1)' : ''; }
  function peek(on, why) {
    if (on === peeking) return;
    peeking = on; clearTimeout(peekArrival);
    if (on) {
      stopWalking(); clearTimeout(walkTimer);
      // The walker's box is where she stands now (her stroll included, the peek not).
      var box = walker.getBoundingClientRect(), screenWidth = html.clientWidth;
      var toRight = box.left + box.width / 2 > screenWidth / 2;
      var offset = toRight ? screenWidth - box.width * PEEK_SHOWS - box.left : -(box.left + box.width * (1 - PEEK_SHOWS));
      peekInward = toRight ? -1 : 1;   // the page is on this side of her (screen direction)
      peekMs = reduced ? 0 : Math.round(Math.min(650, Math.max(220, Math.abs(offset) * 2.4)));
      root.style.setProperty('--tilda-peek-x', offset.toFixed(1) + 'px');
      root.style.setProperty('--tilda-peek-lean', (peekInward * PEEK_LEAN) + 'deg');
      root.style.setProperty('--tilda-peek-ms', peekMs + 'ms');
      root.classList.add('is-peeking');
      if (peekMs) { mini.play('walk'); faceRunning(-peekInward); }
      peekArrival = setTimeout(function () {
        launcherFace.style.transform = '';
        mini.play('peek', peekInward * natural());   // the rig's own left and right are mirrored in RTL
      }, peekMs);
      return;
    }
    root.classList.remove('is-peeking');
    launcherFace.style.transform = '';
    if (why === 'grab' || why === 'chat') return;   // carried from here, or the chat takes over: no walk back
    if (peekMs) { mini.play('walk'); faceRunning(peekInward); }
    peekArrival = setTimeout(function () {
      launcherFace.style.transform = '';
      if (state.open || miniBody.moving) return;
      mini.play(why === 'tap' && !reduced ? 'wave' : 'idle');
      if (why === 'tap') setTimeout(function () { if (!state.open && !peeking && mini.gesture === 'wave') mini.play('idle'); }, 2200);
      scheduleWalk(5000 + Math.random() * 3000);
    }, peekMs);
  }
  /** A tap found her: she comes out, and scrolling on has to go a little further to send her back. */
  function comeOutOfHiding() {
    clearTimeout(peekTimer); turnY = lastY;
    peek(false, 'tap');
    track('guide-tilda-found', { page: currentPage });
  }
  function peekWhileReading() {
    var y = window.scrollY, max = html.scrollHeight - window.innerHeight;
    if (!phone.matches || state.open) { lastY = turnY = y; if (peeking) peek(false, 'chat'); return; }
    if (Date.now() < ownScrollUntil) { lastY = turnY = y; return; }   // her own scroll
    if ((y > lastY) !== (lastY > turnY)) turnY = lastY;   // changed direction: measure from here
    var moved = y - turnY; lastY = y;
    clearTimeout(peekTimer);
    if (y < 60 || y > max - 60 || moved < -24) { peek(false, 'scroll'); return; }
    if (moved > 24) {
      if (salamShowing) hideNudge();
      if (nudge.hidden && !miniBody.moving && !keyboardFocused()) peek(true);
    }
    peekTimer = setTimeout(function () { peek(false, 'still'); turnY = lastY; }, 1400);
  }
  window.addEventListener('scroll', peekWhileReading, { passive: true });
  launcher.addEventListener('focus', function () { if (keyboardFocused()) peek(false, 'focus'); });
  function onLayout() {
    if (peeking) peek(false, 'chat');   // the wall moved (rotated or resized): she is measured again next time
    standOnTabBar();
    if (state.open) { if (phone.matches) lockPage(); else unlockPage(); }   // rotated or resized across 1000px
    fitPhoneViewport();
    if (miniBody.moving) return;   // carried or walking back: she finds her own way home
    if (!phone.matches) { stopWalking(); clearTimeout(walkTimer); walkX = 0; walker.style.transform = ''; scheduleWalk(8000); }
    else if (walkX) { var r = walkRange(); if (walkX < r.min || walkX > r.max) { stopWalking(); walkX = Math.min(Math.max(walkX, r.min), r.max); walker.style.transform = 'translateX(' + walkX + 'px)'; } }
  }
  standOnTabBar();
  window.addEventListener('resize', onLayout);
  if (phone.addEventListener) phone.addEventListener('change', onLayout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(standOnTabBar);
  launcher.addEventListener('click', stopWalking);
  scheduleWalk(6500);

  /* ------------------------------------------------------------ play: taps, carrying, walking home (owner, 2026-12-12)
     Both Tildas can be picked up and carried from the very spot the visitor grabs:
     the corner one (chat closed) and the one standing on the chat (chat open). She
     dangles and swings while carried; dropped, she falls to the floor, walks along
     it and hops up to her place (on a phone's full-screen chat she just hops back).
     Taps only count while the chat is open: three cute reactions, then from the
     fourth tap she gets angry, and calms down a few seconds later. On the desktop
     chat she also strolls along the top of the panel when she has nothing to do.
     While she is carried, walking home or reacting to a tap, the guide's own
     gestures wait in a queue (the director) and play once she is back. */
  var FEET = 0.905;                    // her shoe soles, as a share of her drawing's height
  var figureDir = null, figureBody = null;
  function natural() { return html.dir === 'rtl' ? -1 : 1; }   // RTL draws her mirrored (style.css)

  /** Wrap a rig's play(): while held, outside calls are queued (the latest wins). */
  function director(rig) {
    var raw = rig.play, d = { held: false, queued: null, saved: null };
    rig.play = function (name, target) { if (d.held) { d.queued = [name, target]; return; } raw.call(rig, name, target); };
    d.act = function (name, target) { raw.call(rig, name, target); };
    d.hold = function () { if (!d.held) { d.saved = rig.gesture; d.queued = null; d.held = true; } };
    d.release = function (pick) {
      if (!d.held) return;
      d.held = false;
      var next = d.queued || pick(d.saved);
      d.queued = null;
      if (next) raw.call(rig, next[0], next[1]);
    };
    return d;
  }
  var PLAY_GESTURES = /^(walk|sleepy|dangle|land|leap|giggle|twirl|huff|angry|listen|wave)$/;
  function resumeFigure(saved) {
    if (saved === 'point' && pointTarget && pointTarget.isConnected) return ['point', aimPoint(pointTarget)];
    if (!saved || PLAY_GESTURES.test(saved)) return [listening ? 'listen' : busy ? 'typeKeys' : 'idle'];
    return [saved];
  }

  /** One carried, falling, walking Tilda: `el` moves, `flipEl` faces left or right. */
  function Body(o) { this.o = o; this.x = 0; this.y = 0; this.rot = 0; this.face = 1; this.vx = 0; this.run = 0; this.moving = false; }
  Body.prototype.baseX = function () { return this.o.baseX ? this.o.baseX() : 0; };
  Body.prototype.apply = function () {
    var o = this.o, bx = this.baseX(), t = '';
    if (bx || this.x || this.y) t = 'translate(' + (bx + this.x).toFixed(1) + 'px,' + this.y.toFixed(1) + 'px)';
    if (this.rot) t += ' rotate(' + this.rot.toFixed(2) + 'deg)';
    var flip = this.face < 0 ? 'scaleX(-1)' : '';
    if (o.flipEl === o.el) o.el.style.transform = (t + ' ' + flip).trim();
    else { o.el.style.transform = t; o.flipEl.style.transform = flip; }
    if (quipBody === this) placeQuip();
  };
  /** Her feet at home, in viewport pixels (measured with the move taken off). */
  Body.prototype.home = function () {
    var el = this.o.el, keep = el.style.transform, bx = this.baseX();
    el.style.transform = bx ? 'translateX(' + bx + 'px)' : '';
    var r = el.getBoundingClientRect();
    el.style.transform = keep;
    return { x: r.left + r.width / 2, y: r.top + r.height * FEET, rect: r };
  };
  Body.prototype.bind = function (handle) {
    var self = this, press = null;
    handle.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || !self.o.enabled()) return;
      press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, drag: false };
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    handle.addEventListener('pointermove', function (e) {
      if (!press || e.pointerId !== press.id) return;
      var dx = e.clientX - press.x0, dy = e.clientY - press.y0;
      if (!press.drag) { if (dx * dx + dy * dy < 36) return; press.drag = true; self.grab(press); }   // 6px: a tap stays a tap
      self.drag(press, e);
    });
    var up = function (e) {
      if (!press || e.pointerId !== press.id) return;
      var p = press; press = null;
      if (p.drag) { if (speakerOn()) unlockAudio(); justDragged = true; setTimeout(function () { justDragged = false; }, 400); self.drop(); }
      else if (e.type === 'pointerup' && self.o.onTap) self.o.onTap();
    };
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  };
  Body.prototype.grab = function (press) {
    if (this.o.beforeGrab) this.o.beforeGrab(this);
    var o = this.o, r = o.el.getBoundingClientRect();
    this.run++;                                   // stops a walk home or a stroll
    this.moving = true; this.face = 1; this.rot = 0; this.vx = 0;
    o.dir.hold(); o.dir.act('dangle');
    press.sx = this.x; press.sy = this.y; press.lastX = press.x0; press.lastT = performance.now();
    // She hangs from the point the visitor took hold of.
    o.el.style.transformOrigin = (press.x0 - r.left).toFixed(1) + 'px ' + (press.y0 - r.top).toFixed(1) + 'px';
    o.el.classList.add('is-held', 'is-moving'); html.classList.add('tilda-grabbing');
    this.apply();
    playEffect('lift');
    if (o.onGrab) o.onGrab(this);
    this.sway();
  };
  Body.prototype.drag = function (press, e) {
    var cx = Math.min(Math.max(e.clientX, 0), window.innerWidth), cy = Math.min(Math.max(e.clientY, 0), window.innerHeight);
    var now = performance.now(), dt = Math.max(8, now - press.lastT);
    this.vx = this.vx * 0.6 + ((cx - press.lastX) / dt) * 0.4;   // px per ms, smoothed
    press.lastX = cx; press.lastT = now;
    this.x = press.sx + cx - press.x0; this.y = press.sy + cy - press.y0;
    this.apply();
  };
  /** While she hangs: her body trails behind the pull, then settles when still. */
  Body.prototype.sway = function () {
    if (reduced) return;
    var self = this, run = this.run;
    var step = function () {
      if (run !== self.run || !self.o.el.classList.contains('is-held')) return;
      self.vx *= 0.9;
      self.rot += (Math.max(-35, Math.min(35, self.vx * 28)) - self.rot) * 0.2;
      self.apply();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  Body.prototype.drop = function () {
    var o = this.o;
    o.el.classList.remove('is-held'); html.classList.remove('tilda-grabbing');
    track('guide-tilda-drop', { page: currentPage, open: !!state.open });
    if (reduced) { this.arrive(); return; }
    this.runSteps(o.plan(this));
  };
  Body.prototype.runSteps = function (steps, done) {
    var self = this, run = ++this.run, i = 0;
    var next = function () {
      if (run !== self.run) return;
      var s = steps[i++];
      if (!s) { if (done) done(); else self.arrive(); return; }
      self[s.kind](s, run, next);
    };
    next();
  };
  /* Steps. Each one moves her with requestAnimationFrame and gives up as soon as
     `run` changes (she was grabbed again, or the chat closed). */
  Body.prototype.settle = function (s, run, next) {       // stop swinging before the fall
    var self = this;
    var f = function () {
      if (run !== self.run) return;
      self.rot *= 0.7;
      if (Math.abs(self.rot) < 0.5) { self.rot = 0; self.o.el.style.transformOrigin = ''; self.apply(); next(); return; }
      self.apply(); requestAnimationFrame(f);
    };
    f();
  };
  Body.prototype.fall = function (s, run, next) {
    var self = this, v = 0, last = performance.now();
    var air = s.to - this.y > 160 ? playEffect('fall') : null;   // a real drop, not a small step down
    this.o.el.classList.add('is-airborne');
    var f = function (now) {
      if (run !== self.run) { stopEffect(air); return; }
      var dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now;
      v += 2600 * dt; self.y += v * dt;               // gravity, px/s²
      if (self.y < s.to) { self.apply(); requestAnimationFrame(f); return; }
      self.y = s.to; self.apply();
      self.o.el.classList.remove('is-airborne');
      self.o.dir.act('land');
      stopEffect(air);
      if (v > 700) playEffect('land', Math.min(1, 0.55 + v / 4000)); else playEffect('land-small');
      if (v > 700 && self.o.onLand) self.o.onLand(self);
      setTimeout(function () { if (run === self.run) next(); }, 380);
    };
    requestAnimationFrame(f);
  };
  Body.prototype.walk = function (s, run, next) {
    var self = this, from = this.x, dist = s.to - from;
    if (Math.abs(dist) < 2) { this.x = s.to; this.apply(); next(); return; }
    var dur = Math.abs(dist) / (s.speed || 150) * 1000, t0 = performance.now();
    this.face = (dist > 0 ? 1 : -1) * natural();
    this.o.dir.act('walk');
    var f = function (now) {
      if (run !== self.run) return;
      if (s.stopIf && s.stopIf()) { self.face = 1; self.apply(); return; }   // a stroll the guide interrupted: stay put
      var k = Math.min(1, Math.max(0, now - t0) / dur);
      self.x = from + dist * k; self.apply();
      if (k < 1) { requestAnimationFrame(f); return; }
      self.face = 1; self.apply(); next();
    };
    requestAnimationFrame(f);
  };
  Body.prototype.jump = function (s, run, next) {
    var self = this, x0 = this.x, y0 = this.y, dx = s.x - x0, dy = s.y - y0;
    var arc = Math.max(0, -dy) / 4 + 36;               // high enough to come down onto the ledge
    var dur = (0.42 + Math.sqrt(Math.abs(dy)) / 55) * 1000, t0 = performance.now();
    if (Math.abs(dx) > 2) this.face = (dx > 0 ? 1 : -1) * natural();
    this.o.el.classList.add('is-airborne');
    this.o.dir.act('leap');
    playEffect('hop');
    var f = function (now) {
      if (run !== self.run) return;
      var k = Math.min(1, Math.max(0, now - t0) / dur);
      self.x = x0 + dx * k; self.y = y0 + dy * k - 4 * arc * k * (1 - k); self.apply();
      if (k < 1) { requestAnimationFrame(f); return; }
      self.face = 1; self.apply(); self.o.el.classList.remove('is-airborne'); self.o.dir.act('land');
      playEffect('land-small');
      setTimeout(function () { if (run === self.run) next(); }, 300);
    };
    requestAnimationFrame(f);
  };
  /** Home: clear the move and let the guide's queued gesture (or the one from before) play. */
  Body.prototype.arrive = function () {
    var o = this.o;
    this.x = this.y = this.rot = 0; this.face = 1; this.moving = false;
    o.el.style.transformOrigin = ''; o.el.classList.remove('is-held', 'is-moving', 'is-airborne'); html.classList.remove('tilda-grabbing');
    this.apply();
    o.dir.release(o.resume);
    if (o.onHome) o.onHome(this);
  };
  /** Back home at once (the chat opened or closed under her). */
  Body.prototype.reset = function () {
    this.run++;
    if (this.moving || this.x || this.y || this.rot) this.arrive();
  };

  /* The way home. `surface(home)` gives where her feet can stand at home level
     ({ left, right } in viewport px) and the page floor below it (`floor`, px below
     home; 0 when home is the floor). */
  function planReturn(body, surface) {
    var home = body.home(), span = surface(home), x = body.x, y = body.y, fx = home.x + x;
    var steps = [{ kind: 'settle' }];
    if (span.floor <= 0 || (y <= 0 && fx >= span.left && fx <= span.right)) {
      if (y < 0) steps.push({ kind: 'fall', to: 0 });
      else if (y > 0) steps.push({ kind: 'jump', x: x, y: 0 });
      steps.push({ kind: 'walk', to: 0 });
      return steps;
    }
    // Off the side of the chat, or dropped in front of it: down to the floor, along it
    // to below the chat, a big hop up onto it, then home along the top.
    if (y < span.floor) steps.push({ kind: 'fall', to: span.floor });
    else if (y > span.floor) steps.push({ kind: 'jump', x: x, y: span.floor });
    var under = Math.min(Math.max(fx, span.left), span.right) - home.x;
    steps.push({ kind: 'walk', to: under });
    steps.push({ kind: 'jump', x: under - Math.sign(under) * Math.min(60, Math.abs(under)), y: 0 });
    steps.push({ kind: 'walk', to: 0 });
    return steps;
  }
  function planFigure(body) {
    if (phone.matches) return [{ kind: 'settle' }, { kind: 'jump', x: 0, y: 0 }];   // full-screen chat: hop back to the app bar
    return planReturn(body, function (home) {
      var p = panel.getBoundingClientRect();
      return { left: p.left + 30, right: p.right - 30, floor: window.innerHeight - 10 - home.y };
    });
  }
  function planMini(body) {
    return planReturn(body, function () {
      var bar = phone.matches && navbar ? navbar.getBoundingClientRect() : { left: 0, right: window.innerWidth };
      return { left: bar.left + 24, right: bar.right - 24, floor: 0 };
    });
  }

  /* Her little speech bubble for taps and carrying (decorative: the chat log stays the record). */
  var quipBody = null, quipTimer = null;
  function quip(text, body, ms) {
    if (!text) return;
    quipEl.textContent = text; quipEl.hidden = false; quipBody = body;
    speakLine(text);
    quipEl.classList.remove('is-pop'); void quipEl.offsetWidth; quipEl.classList.add('is-pop');
    placeQuip();
    clearTimeout(quipTimer);
    quipTimer = setTimeout(function () { quipEl.hidden = true; quipBody = null; }, ms || 1800);
  }
  function placeQuip() {
    if (!quipBody || quipEl.hidden) return;
    var r = quipBody.o.el.getBoundingClientRect(), half = quipEl.offsetWidth / 2 + 8;
    var x = Math.min(Math.max(r.left + r.width / 2, half), window.innerWidth - half);
    quipEl.style.left = x + 'px';
    quipEl.style.top = Math.max(quipEl.offsetHeight + 8, r.top - 4) + 'px';
  }

  /* Taps on the open chat's Tilda: giggle, twirl, huff, then angry from the 4th. */
  var taps = 0, tapTimer = null, calmTimer = null;
  var TAP_MOODS = ['giggle', 'twirl', 'huff'];
  function onFigureTap() {
    if (!tilda || figureBody.moving) return;
    if (queue && queue.blocked) { unlockAudio(); queue.blocked(); return; }   // 'tap me to keep listening'
    wake();
    taps++;
    var mood = taps <= 3 ? TAP_MOODS[taps - 1] : 'angry';
    figureDir.hold(); figureDir.act(mood);
    figure.setAttribute('data-mood', mood);
    playEffect('poke');
    quip(taps <= 3 ? TXT['quipTap' + taps] : taps === 4 ? TXT.quipAngry : TXT.quipAngrier, figureBody);
    if (taps === 4) track('guide-tilda-angry', { page: currentPage, lang: lang });
    clearTimeout(tapTimer); clearTimeout(calmTimer);
    if (mood !== 'angry') tapTimer = setTimeout(function () { taps = 0; }, 3000);   // a pause starts the count again
    calmTimer = setTimeout(calmDown, mood === 'angry' ? 3200 : mood === 'twirl' ? 1300 : 1500);
  }
  function calmDown() {
    if (figure.getAttribute('data-mood') === 'angry') { taps = 0; quip(TXT.quipForgive, figureBody); }
    figure.removeAttribute('data-mood');
    if (!figureBody.moving) figureDir.release(resumeFigure);
  }
  function onFigureGrab(body) {
    clearTimeout(calmTimer); figure.removeAttribute('data-mood');
    quip(TXT.quipGrab, body);
    wake();
    track('guide-tilda-drag', { page: currentPage, open: true });
  }

  /* Desktop chat: she strolls along the top of the panel when she has nothing to do. */
  var figureStrollTimer = null;
  function scheduleFigureStroll(delay) { clearTimeout(figureStrollTimer); figureStrollTimer = setTimeout(figureStroll, delay); }
  function figureStroll() {
    scheduleFigureStroll(6000 + Math.random() * 6000);
    if (!tilda || !state.open || phone.matches || reduced || navigator.webdriver || busy || listening || asleep ||
        figureBody.moving || figureDir.held || document.visibilityState !== 'visible' || tilda.gesture !== 'idle') return;
    var home = figureBody.home().rect, p = panel.getBoundingClientRect();
    var min = p.left + 6 - home.left, max = p.right - 6 - home.right;
    if (max - min < 60) return;
    var to = min + Math.random() * (max - min);
    if (Math.abs(to - figureBody.x) < 50) to = Math.abs(min - figureBody.x) > Math.abs(max - figureBody.x) ? min : max;
    figureBody.runSteps([{ kind: 'walk', to: to, speed: 45, stopIf: function () { return tilda.gesture !== 'walk'; } }],
      function () { if (tilda.gesture === 'walk') figureDir.act('idle'); });
  }

  // The corner Tilda (chat closed): carried by the whole button, faces with the drawing inside.
  var miniDir = director(mini);
  var miniBody = new Body({
    el: walker, flipEl: launcherFace, dir: miniDir, plan: planMini,
    baseX: function () { return walkX; },
    resume: function () { return ['idle']; },
    enabled: function () { return !state.open; },
    // Pulled out from behind the wall: the carry starts where she is, not at her place on the bar.
    beforeGrab: function (body) {
      if (!peeking) return;
      body.x += parseFloat(getComputedStyle(launcher).translate) || 0;
      clearTimeout(peekTimer); peek(false, 'grab');
    },
    onGrab: function (body) { hideNudge(); stopWalking(); clearTimeout(walkTimer); quip(TXT.quipGrab, body); track('guide-tilda-drag', { page: currentPage, open: false }); },
    onLand: function (body) { quip(TXT.quipLand, body); },
    onHome: function () { scheduleWalk(3000); }
  });
  miniBody.bind(launcher);

  /* ------------------------------------------------------------ voice (owner, 2026-12-12)
     A mic button, like an AI chat site. Tap it and speak: the words appear in the box
     as they are recognised, and when the visitor stops talking the message is sent
     (a voice order). Tapping the mic again stops listening and leaves the words in
     the box to edit (dictation). Recognition is the browser's own speech service
     (Chrome sends the audio to Google, Safari to Apple); this site only ever sees
     the text, and no analytics event carries it. No button where the browser has no
     speech recognition (Firefox). */
  var recognizer = null, listening = false;
  function setMic(on) {
    listening = on;
    if (!micBtn) return;
    micBtn.classList.toggle('is-listening', on);
    micBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    micBtn.setAttribute('aria-label', on ? TXT.micStop : TXT.micStart);
    micBtn.title = on ? TXT.micStop : TXT.micStart;
    input.placeholder = on ? TXT.listening : TXT.input;
  }
  /* Listening, improved (owner, 2026-12-13). Chrome's recognition ends at the first
     short pause, so a visitor who stops to think was cut off and sent half a
     sentence. Now one "listen" spans several recognition sessions: Chrome runs in
     continuous mode, and any session that ends on its own (Chrome's pause rule, or
     touch devices, where continuous mode stays off: iOS is unreliable and Android
     repeats earlier words in each result) is restarted with the words so far kept,
     at most MAX_RESTARTS times, and never after a session that died at once. Listening ends when WE decide: SILENCE_MS after the last
     word (then it is sent), NO_SPEECH_MS with nothing heard, MAX_LISTEN_MS in all,
     or the visitor tapping the mic (then the words stay in the box to edit).
     The language follows what the visitor last typed (Arabic letters: ar-SA), then
     the page. Contextual biasing (`phrases`) is left out on purpose: Chrome only
     supports it on-device and fails the whole session otherwise. */
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var SILENCE_MS = 1800, NO_SPEECH_MS = 8000, MAX_LISTEN_MS = 45000, MAX_RESTARTS = 8;
  var micErrorSaid = false;
  var listen = null;   // the current listen: { before, committed, current, heard, failed, endBy, started, timer, rec }
  function speechLang() {
    for (var i = state.messages.length - 1; i >= 0; i--) {
      var m = state.messages[i];
      if (m.role === 'user' && m.text) return /[\u0600-\u06FF]/.test(m.text) ? 'ar-SA' : (/[A-Za-z]/.test(m.text) ? 'en-US' : (lang === 'ar' ? 'ar-SA' : 'en-US'));
    }
    return lang === 'ar' ? 'ar-SA' : 'en-US';
  }
  function heardText(l) { return [l.before, l.committed, l.current].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 500); }
  function listenTimer(l, ms, why) {
    clearTimeout(l.timer);
    l.timer = setTimeout(function () { if (listen === l) endListen(l, why); }, ms);
  }
  function endListen(l, why) {
    l.endBy = l.endBy || why;
    if (!l.rec) { finishListen(l); return; }
    try { l.rec.stop(); } catch (e) { finishListen(l); }
  }
  function startVoice() {
    if (listening || !Recognition) return;
    stopSpeaking();   // never record her own voice
    var l = { before: input.value.trim(), committed: '', current: '', heard: false, failed: null, endBy: null, started: Date.now(), timer: null, rec: null, lang: speechLang(), restarts: 0 };
    listen = l;
    setMic(true);
    track('guide-voice-start', { page: currentPage, lang: lang });
    wake();
    if (tilda && !busy) tilda.play('listen');   // mid-answer she keeps typing
    listenTimer(l, NO_SPEECH_MS, 'nospeech');
    l.maxTimer = setTimeout(function () { if (listen === l) endListen(l, 'max'); }, MAX_LISTEN_MS);   // a hard stop, even in one long session
    if (!openSession(l)) finishListen(l);
  }
  /** One recognition session inside a listen. Returns false if it could not start. */
  function openSession(l) {
    var rec;
    try { rec = new Recognition(); } catch (e) { return false; }
    l.rec = rec; recognizer = rec;
    rec.lang = l.lang;
    rec.interimResults = true; rec.continuous = !touch && !IOS; rec.maxAlternatives = 1;
    var opened = Date.now(), gotResult = false;
    rec.onresult = function (e) {
      if (listen !== l || l.rec !== rec) return;
      var text = '';
      for (var i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      l.current = text.trim();
      if (!l.current) return;
      gotResult = true;
      l.heard = true;
      input.value = heardText(l);
      autoGrow();
      listenTimer(l, SILENCE_MS, 'silence');   // the visitor is still talking: wait for the next pause
    };
    rec.onerror = function (e) {
      var code = (e && e.error) || 'unknown';
      // The exact error, for whoever debugs a mic that "doesn't work" (no words are logged).
      if (window.console && console.info) console.info('[Tilda voice] recognition error:', code, (e && e.message) || '', 'session', l.restarts, 'heard', l.heard);
      if (code !== 'no-speech' && code !== 'aborted') l.failed = code;
    };
    rec.onend = function () {
      if (listen !== l || l.rec !== rec) return;   // cancelled
      l.committed = [l.committed, l.current].filter(Boolean).join(' ');
      l.current = ''; l.rec = null;
      // Ended on its own (a pause, or iOS's one-shot mode): keep listening in a new session.
      var diedAtOnce = !gotResult && Date.now() - opened < 300;   // e.g. the mic is busy in another tab
      // Google's speech service drops a session now and then ("network"): try once more, quietly.
      if (l.failed === 'network' && !l.retriedNetwork && !l.endBy) { l.retriedNetwork = true; l.failed = null; diedAtOnce = false; }
      if (!l.endBy && !l.failed && !diedAtOnce && l.restarts < MAX_RESTARTS && Date.now() - l.started < MAX_LISTEN_MS) {
        l.restarts++;
        // A short gap first: Chrome can refuse a session started the instant the last one ended.
        setTimeout(function () { if (listen === l && !l.rec && !l.endBy) { if (!openSession(l)) finishListen(l); } }, 250);
        return;
      }
      finishListen(l);
    };
    try { rec.start(); } catch (e) { l.rec = null; return false; }
    return true;
  }
  function finishListen(l) {
    if (listen !== l) return;
    listen = null; recognizer = null; clearTimeout(l.timer); clearTimeout(l.maxTimer); setMic(false);
    if (tilda && tilda.gesture === 'listen') tilda.play('idle');
    // Words already heard win over a late error: send them (a blocked mic hears nothing, so it still reports).
    if (l.failed && l.heard && l.failed !== 'not-allowed' && l.failed !== 'service-not-allowed') l.failed = null;
    if (l.failed) {
      track('guide-voice-error', { code: l.failed, page: currentPage });
      var line = l.failed === 'not-allowed' || l.failed === 'service-not-allowed' ? TXT.micBlocked : l.failed === 'audio-capture' ? TXT.micMissing : TXT.micNetwork;
      // Mid-answer, a new chat line would cut into the bubble being typed, and the same
      // error twice is noise: her speech bubble says it then. Once per page in the chat.
      if (busy || micErrorSaid) { if (figureBody) quip(line, figureBody); return; }
      micErrorSaid = true;
      say(line, { local: true });
      if (tilda) tilda.play('oops');
      return;
    }
    if (l.heard && l.endBy !== 'visitor' && !busy && input.value.trim()) {
      track('guide-voice-send', { page: currentPage, lang: lang, why: l.endBy || 'end' });
      submit(true);
    } else if (!touch) input.focus({ preventScroll: true });
  }
  /** The visitor tapped the mic again: stop, keep the words in the box (dictation). */
  function stopVoice() { if (listen) endListen(listen, 'visitor'); }
  function cancelVoice() {
    if (!listen) return;
    var l = listen; listen = null; recognizer = null; clearTimeout(l.timer); clearTimeout(l.maxTimer); setMic(false);
    if (l.rec) { try { l.rec.abort(); } catch (e) { /* ignore */ } }
    if (tilda && tilda.gesture === 'listen') tilda.play('idle');
  }
  if (micBtn) micBtn.addEventListener('click', function () {
    if (listening) { stopVoice(); return; }
    // Spoken to, she answers aloud (unless the visitor switched her voice off). The tap
    // is also the gesture browsers need before a page may play sound.
    if (voiceReady && voicePref() !== 'off') { unlockAudio(); setVoicePref('on'); }
    startVoice();
  });
  window.addEventListener('pagehide', cancelVoice);


  /* ------------------------------------------------------------ her voice (owner, 2026-12-13)
     Tilda speaks in her own voice ("Sara", Arabic and English, a little faster than
     recorded; owner 2026-12-22): when the visitor talked to her (the
     mic turns her voice on) or when the speaker button in the header is on (saved
     in localStorage 'tilda-voice': 'on' / 'off'). Her fixed lines (greeting, tour,
     tap lines, errors) are static mp3s made once by scripts/build-tilda-voice.mjs
     and listed with a hash of their text in assets/audio/tilda/manifest.json, so a
     line whose text changed is skipped until it is recorded again. Live answers
     stream with the answer: the Worker voices each sentence as it is written and
     sends an `audio` event with its saved file (R2, GET api/voice/…), see the queue below. Sound plays through Web Audio, which the mic, speaker,
     send and panel taps unlock (Safari plays nothing that wasn't started by a
     gesture); a page reached by her mid-answer walk may stay silent, quietly.
     Her mouth follows the loudness of what she says. No manifest = no voice at
     all (no button, no requests). */
  var VOICE_PREF = 'tilda-voice';
  var voiceReady = false, voiceManifest = null, audioCtx = null, playing = null, voiceRun = 0, voiceLoading = false;
  function noop() {}
  function voicePref() { try { return localStorage.getItem(VOICE_PREF); } catch (e) { return null; } }
  function setVoicePref(value) { try { localStorage.setItem(VOICE_PREF, value); } catch (e) { /* storage denied */ } updateSpeakerBtn(); }
  function speakerOn() { return voiceReady && voicePref() === 'on'; }
  function updateSpeakerBtn() {
    speakerBtn.hidden = !voiceReady;
    var on = voicePref() === 'on';
    speakerBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    speakerBtn.textContent = ''; speakerBtn.appendChild(icon(on ? 'volume-high' : 'volume-off'));
  }
  function loadVoice() {
    if (voiceReady || voiceLoading) return;
    voiceLoading = true;
    fetch('assets/audio/tilda/manifest.json', { cache: 'no-cache' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (m) {
        if (!m || !m.voice || !m.lines) return;
        voiceManifest = m; voiceReady = true;
        updateSpeakerBtn();
      })
      .catch(noop);
  }
  /** Inside a tap or key press: let this page play sound. */
  function unlockAudio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) { try { audioCtx = new AC(); } catch (e) { return; } }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(noop);
    try {   // iOS also wants a sound started inside the gesture: one silent frame
      var src = audioCtx.createBufferSource(); src.buffer = audioCtx.createBuffer(1, 1, 22050);
      src.connect(audioCtx.destination); src.start(0);
    } catch (e) { /* ignore */ }
    if (speakerOn()) loadEffects();
  }
  /** Ready to play? Without an earlier gesture on this page, try once and give up quietly. */
  function withAudio(run, then) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) { try { audioCtx = new AC(); } catch (e) { return; } }
    if (audioCtx.state === 'running') { then(); return; }
    var done = false;
    audioCtx.resume().then(function () { if (!done && run === voiceRun && audioCtx.state === 'running') { done = true; then(); } }).catch(noop);
    setTimeout(function () { done = true; }, 400);
  }
  function speakingRig() { return state.open && tilda ? tilda : mini; }
  /** The same speech `speed` times faster at the same pitch: 20 ms steps, each one joined
      where its wave fits best with what was playing (WSOLA). playbackRate would raise her pitch. */
  function atSpeed(buffer, speed) {
    if (!(speed > 0.5 && speed < 2) || Math.abs(speed - 1) < 0.01) return buffer;
    var from = buffer.getChannelData(0), rate = buffer.sampleRate;
    var step = Math.round(rate * 0.02), reach = Math.round(rate * 0.008), length = Math.floor(from.length / speed);
    if (length < step * 2) return buffer;
    var out = audioCtx.createBuffer(1, length, rate), to = out.getChannelData(0);
    to.set(from.subarray(0, step));
    for (var at = step, last = 0; at < length; at += step) {
      var follow = last + step, target = Math.round(at * speed), best = target, bestFit = -Infinity;
      for (var c = Math.max(0, target - reach); c <= target + reach && c + step < from.length; c += 2) {
        var both = 0, power = 1e-9;
        for (var j = 0; j < step; j += 4) { both += (from[follow + j] || 0) * from[c + j]; power += from[c + j] * from[c + j]; }
        var fit = both / Math.sqrt(power);
        if (fit > bestFit) { bestFit = fit; best = c; }
      }
      for (var i = 0; i < step && at + i < length; i++) {
        var mix = i / step;
        to[at + i] = (from[follow + i] || 0) * (1 - mix) + (from[best + i] || 0) * mix;
      }
      last = best;
    }
    return out;
  }
  function playBuffer(bytes, run, onEnded, onBlocked, speed) {
    var done = onEnded || noop;
    var given = false;
    // No sound allowed on this page yet (a page she walked to, before any tap): the queue waits
    // for a tap (onBlocked); a fixed line just moves on.
    var gaveUp = setTimeout(function () { if (!given) (onBlocked || done)(); }, 1500);
    withAudio(run, function () {
      given = true; clearTimeout(gaveUp);
      audioCtx.decodeAudioData(bytes.slice(0)).then(function (buffer) {
        if (run !== voiceRun) return;
        stopSource();
        var src = audioCtx.createBufferSource(), analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        src.buffer = atSpeed(buffer, speed || 1); src.connect(analyser); analyser.connect(audioCtx.destination);
        var rig = speakingRig(), me = { src: src, rig: rig };
        playing = me;
        src.onended = function () { if (playing === me) { playing = null; rig.talk(false); done(); } };
        src.start(0);
        rig.talk(false);
        var samples = new Uint8Array(analyser.fftSize);
        var frame = function () {
          if (playing !== me) return;
          analyser.getByteTimeDomainData(samples);
          var sum = 0;
          for (var i = 0; i < samples.length; i++) { var v = (samples[i] - 128) / 128; sum += v * v; }
          rig.speakLevel(Math.sqrt(sum / samples.length));
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      }).catch(function () { done(); });
    });
  }
  function stopSource() {
    if (!playing) return;
    var p = playing; playing = null;
    try { p.src.stop(); } catch (e) { /* already stopped */ }
    p.rig.talk(false);
  }
  function stopSpeaking() { voiceRun++; queue = null; stopSource(); leaveNow(); }
  /** The same 32-bit FNV-1a hash scripts/build-tilda-voice.mjs writes in the manifest. */
  function textHash(text) {
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  var lineKeys = null;
  function lineKey(text) {
    if (!lineKeys) { lineKeys = {}; Object.keys(TXT).forEach(function (k) { if (typeof TXT[k] === 'string') lineKeys[TXT[k]] = k; }); }
    return lineKeys[text] || null;
  }
  /** A fixed line's file, kept once fetched, so "Ouch!" comes at the moment she lands. */
  var lineFiles = {};
  function lineAudio(key) {
    if (!lineFiles[key]) lineFiles[key] = fetch('assets/audio/tilda/' + lang + '/' + key + '.mp3')
      .then(function (res) { return res.ok ? res.arrayBuffer() : null; })
      .catch(function () { delete lineFiles[key]; return null; });
    return lineFiles[key];
  }
  /* A few small sound effects while she is played with (owner, 2026-12-23): picked up,
     falling, landing, hopping, poked. Same family as her film, made only from CC0
     recordings (the film's own files must stay private). They follow her speaker
     button: no voice, no effects. They play beside her voice, never instead of it. */
  var EFFECTS = ['lift', 'fall', 'land', 'land-small', 'hop', 'poke'], effects = null;
  function loadEffects() {
    if (effects || !audioCtx) return;
    effects = {};
    EFFECTS.forEach(function (name) {
      fetch('assets/audio/tilda/effects/' + name + '.mp3')
        .then(function (res) { return res.ok ? res.arrayBuffer() : null; })
        .then(function (bytes) { return bytes && audioCtx.decodeAudioData(bytes); })
        .then(function (buffer) { if (buffer) effects[name] = buffer; })
        .catch(noop);
    });
    lineAudio('quipLand');
  }
  /** Plays at once or not at all: a late thud is worse than none. */
  function playEffect(name, volume) {
    if (!speakerOn() || !audioCtx || audioCtx.state !== 'running' || !effects || !effects[name]) return null;
    var src = audioCtx.createBufferSource(), gain = audioCtx.createGain();
    src.buffer = effects[name]; gain.gain.value = volume || 1;
    src.playbackRate.value = 0.96 + Math.random() * 0.08;   // never exactly the same twice
    src.connect(gain); gain.connect(audioCtx.destination); src.start(0);
    return { src: src, gain: gain };
  }
  function stopEffect(effect) {
    if (!effect) return;
    try { effect.gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.015); effect.src.stop(audioCtx.currentTime + 0.08); } catch (e) { /* already over */ }
  }
  /** One of her fixed lines, if it was recorded with this exact text. */
  function speakLine(text) {
    if (!speakerOn() || !voiceManifest) return;
    var key = lineKey(text), lines = voiceManifest.lines[lang] || {};
    if (!key || lines[key] !== textHash(text)) return;
    var run = ++voiceRun;
    lineAudio(key)
      .then(function (bytes) { if (bytes && run === voiceRun) playBuffer(bytes, run); })
      .catch(noop);
  }
  /* Her answer, sentence by sentence, while it is still being written (owner,
     2026-12-14: "it should speak as the text is being written and as the user is
     being guided"). The Worker sends an `audio` event {i, key} for each sentence
     the moment its audio is ready (saved in R2, so a sentence she said before
     costs nothing); each file is fetched at once and played strictly in order. */
  var queue = null;   // { exchange, next, items: { i: Promise<bytes> | 'skip' }, received, busy, blocked, run }
  function voiceQueueStart(exchangeId, from) {
    stopSource();
    leaveNow();   // a walk waiting for her sentence goes now
    queue = { exchange: exchangeId, next: from || 0, items: {}, received: [], busy: false, blocked: null, run: ++voiceRun };
  }
  function voiceQueueAdd(exchangeId, item) {
    if (!queue || queue.exchange !== exchangeId || item.i < queue.next || queue.items[item.i]) return;
    if (item.key) queue.received.push({ i: item.i, key: item.key });
    queue.items[item.i] = item.skip || typeof item.key !== 'string' || !/^v1\/[0-9a-f]{64}\.(wav|mp3)$/.test(item.key) ? 'skip'
      : fetch('api/voice/' + item.key).then(function (res) { return res.ok ? res.arrayBuffer() : null; }).catch(function () { return null; });
    voicePump();
  }
  function voicePump() {
    var q = queue;
    if (!q || q.busy || q.items[q.next] === undefined) return;
    var item = q.items[q.next];
    var advance = function () {
      if (queue !== q) return;
      q.busy = false; q.next++;
      if (pendingLeave) { leaveNow(); return; }   // her sentence is done: now she walks
      voicePump();
    };
    q.busy = true;
    if (item === 'skip') { advance(); return; }
    item.then(function (bytes) {
      if (queue !== q || q.run !== voiceRun) return;
      if (!bytes) { advance(); return; }
      var attempt = function () {
        q.blocked = null;
        playBuffer(bytes, q.run, advance, function () {
          if (queue !== q) return;
          q.blocked = attempt;   // the next tap in the chat, or on her, plays it
          var body = state.open ? figureBody : miniBody;
          if (body) quip(TXT.tapToListen, body, 8000);
        }, voiceManifest && voiceManifest.speed);   // her recorded lines are already at this speed
      };
      attempt();
    });
  }
  /* Talk, then walk: run `go` when the sentence she is saying ends (right away if she is
     between sentences after her first one), and never later than LEAVE_MAX_MS, so a
     slow voice never strands the visitor. The latest move wins. */
  var pendingLeave = null, leaveTimer = null, LEAVE_MAX_MS = 9000;
  function leaveAtSentenceEnd(go) {
    var started = Date.now();
    pendingLeave = function () {
      var wait = (reduced ? 250 : 850) - (Date.now() - started);   // let her walk a few steps first
      if (wait > 0) setTimeout(go, wait); else go();
    };
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(leaveNow, LEAVE_MAX_MS);
    // No audio has come at all (her voice is off on the server, or slow): don't hold the walk long.
    setTimeout(function () { if (pendingLeave && (!queue || !queue.received.length)) leaveNow(); }, 3000);
    if (queue && !queue.busy && queue.next >= 1) leaveNow();
  }
  /** Before any page change: what she still has to say goes with the visitor to the next page. */
  function rememberVoice() {
    if (!queue || voicePref() !== 'on') return;
    var left = queue.received.filter(function (item) { return item.i >= queue.next; });
    if (left.length || busy) state.voiceResume = { exchange: queue.exchange, heard: queue.next, voice: left };
  }
  function leaveNow() {
    if (!pendingLeave) return;
    var go = pendingLeave; pendingLeave = null; clearTimeout(leaveTimer);
    go();
  }
  /** How many of this answer's sentences were heard in full (the next page goes on from there). */
  function heardSoFar(exchangeId) { return queue && queue.exchange === exchangeId ? queue.next : 0; }

  speakerBtn.addEventListener('click', function () {
    unlockAudio();
    var on = voicePref() !== 'on';
    setVoicePref(on ? 'on' : 'off');
    if (on) loadEffects(); else stopSpeaking();
    track('guide-voice-toggle', { on: on, page: currentPage });
  });
  if (voicePref() === 'on') loadVoice();   // she can be carried before the chat is opened
  launcher.addEventListener('pointerdown', function () { if (speakerOn()) unlockAudio(); });
  // Any tap or key in the chat counts as the gesture that lets her speak later.
  ['pointerup', 'keydown'].forEach(function (type) {
    panel.addEventListener(type, function () {
      if (!voiceReady || voicePref() !== 'on') return;
      unlockAudio();
      if (queue && queue.blocked) queue.blocked();   // sound was blocked on this page: this tap lets her go on
    });
  });
  window.addEventListener('pagehide', stopSpeaking);
  // Her film starting with sound (script.js, tildaFilm): she stops talking over it.
  document.addEventListener('tilda-film-sound', stopSpeaking);

  /* ------------------------------------------------------------ resume after a page change */
  var pending = state.pending;
  if (pending && pending.page !== currentPage) { state.pending = null; save(); pending = null; }
  /* Back/Forward can bring this page back exactly as it was left: on a phone that is
     the chat still covering a page the visitor had already chosen to go and see. */
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    leaving = false;
    if (phone.matches && !state.open && !panel.hidden) close();
  });
  if (state.open) open('restore');
  if (state.voiceResume) {   // she was still talking when the page changed: go on from the next sentence
    var carried = state.voiceResume;
    state.voiceResume = null; save();
    if (voicePref() === 'on') {
      voiceQueueStart(carried.exchange, carried.heard || 0);
      (carried.voice || []).forEach(function (item) { voiceQueueAdd(carried.exchange, item); });
    }
  }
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
