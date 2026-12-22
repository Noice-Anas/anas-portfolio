/**
 * Tilda, Anas's AI assistant: the drawing and the animation rig.
 * Owner-approved design (2026-12-09, ignored/guide-review/terminal-character.html):
 * a terminal window with a face, gloves that turn into an index-finger pointer,
 * elbows, hops and walking. Pure SVG + Web Animations, no dependencies.
 *
 *   const tilda = window.Tilda.create(containerEl);   // draws her, starts idling
 *   tilda.play('wave' | 'talk' | 'think' | 'typeKeys' | 'type' | 'explain' |
 *              'point' | 'walk' | 'celebrate' | 'oops' | 'sleepy' | 'idle' |
 *              'giggle' | 'twirl' | 'huff' | 'angry' |      // taps 1, 2, 3, then 4+
 *              'dangle' | 'land' | 'leap' | 'listen' |       // held, dropped, hopping up, mic on
 *              'peek', target?)                              // head out from behind the side of the screen
 *   tilda.setFace('happy' | 'proud' | 'sorry' | 'love' | 'wink' | ...)
 *
 * Every colour is a site token (style.css #GUIDE), so dark mode is automatic.
 * Under prefers-reduced-motion she changes pose without animating.
 */
(function () {
  'use strict';
  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function reduced() { return motionQuery.matches; }

  function glove(x, w, thumbSide) {
    // thumbSide: +1 puts the thumb on the right of the hand, -1 on the left.
    var tx = x + thumbSide * 8.5;
    return '<g class="g-hand" style="transform-origin:' + x + 'px ' + w + 'px">' +
      '<g class="glove-open">' +
        '<ellipse class="t-glove" cx="' + tx + '" cy="' + (w + 8) + '" rx="3.4" ry="5" transform="rotate(' + (thumbSide * -28) + ' ' + tx + ' ' + (w + 8) + ')"/>' +
        '<ellipse class="t-glove fing" cx="' + (x - 5.6) + '" cy="' + (w + 17.5) + '" rx="3.3" ry="5.4"/>' +
        '<ellipse class="t-glove fing" cx="' + x + '" cy="' + (w + 19.5) + '" rx="3.3" ry="5.6"/>' +
        '<ellipse class="t-glove fing" cx="' + (x + 5.6) + '" cy="' + (w + 17.5) + '" rx="3.3" ry="5.4"/>' +
        '<ellipse class="t-glove" cx="' + x + '" cy="' + (w + 10.5) + '" rx="9" ry="8.4"/>' +
        '<path class="t-crease" d="M' + (x - 3) + ' ' + (w + 12) + ' v4 M' + (x + 3) + ' ' + (w + 12) + ' v4"/>' +
      '</g>' +
      // Index point, drawn asymmetric on purpose so it can never read as a rude gesture:
      // the finger leaves the fist next to the thumb, the other three fingers sit
      // curled on the opposite side, and the thumb folds across them.
      '<g class="glove-point" style="display:none">' +
        '<rect class="t-glove" x="' + (x + thumbSide * 4 - 3.3) + '" y="' + (w + 8) + '" width="6.6" height="25" rx="3.3"/>' +
        '<ellipse class="t-glove" cx="' + x + '" cy="' + (w + 10.5) + '" rx="10.2" ry="8.8"/>' +
        '<ellipse class="t-glove" cx="' + (x - thumbSide * 0.8) + '" cy="' + (w + 17.6) + '" rx="3.1" ry="2.9"/>' +
        '<ellipse class="t-glove" cx="' + (x - thumbSide * 5) + '" cy="' + (w + 16.6) + '" rx="3.1" ry="2.9"/>' +
        '<ellipse class="t-glove" cx="' + (x - thumbSide * 8.6) + '" cy="' + (w + 13.8) + '" rx="2.9" ry="2.8"/>' +
        '<ellipse class="t-glove" cx="' + (x + thumbSide * 1.5) + '" cy="' + (w + 12.2) + '" rx="6.4" ry="2.9" transform="rotate(' + (thumbSide * 28) + ' ' + (x + thumbSide * 1.5) + ' ' + (w + 12.2) + ')"/>' +
        '<path class="t-accent sparkle" d="M' + (x + thumbSide * 4) + ' ' + (w + 37) + ' l1.8 4.2 l4.2 1.8 l-4.2 1.8 l-1.8 4.2 l-1.8 -4.2 l-4.2 -1.8 l4.2 -1.8 Z"/>' +
      '</g>' +
      '<rect class="t-glove" x="' + (x - 7) + '" y="' + (w - 2.5) + '" width="14" height="7" rx="3"/>' +
    '</g>';
  }
  function arm(side, x) {
    var sy = 106, ey = 128, wy = 147, thumb = side === 'l' ? 1 : -1;
    return '<g class="g-arm g-arm-' + side + '" style="transform-origin:' + x + 'px ' + sy + 'px">' +
      '<line class="t-gap" x1="' + x + '" y1="' + sy + '" x2="' + x + '" y2="' + ey + '" stroke-width="11"/>' +
      '<line class="t-limb" x1="' + x + '" y1="' + sy + '" x2="' + x + '" y2="' + ey + '" stroke-width="6"/>' +
      '<g class="g-fore g-fore-' + side + '" style="transform-origin:' + x + 'px ' + ey + 'px">' +
        '<line class="t-gap" x1="' + x + '" y1="' + ey + '" x2="' + x + '" y2="' + wy + '" stroke-width="11"/>' +
        '<line class="t-limb" x1="' + x + '" y1="' + ey + '" x2="' + x + '" y2="' + wy + '" stroke-width="6"/>' +
        '<circle class="t-ink" cx="' + x + '" cy="' + ey + '" r="3.4"/>' +
        glove(x, wy, thumb) +
      '</g></g>';
  }
  function leg(side, x) {
    var toe = side === 'l' ? -1 : 1;
    return '<g class="g-leg g-leg-' + side + '" style="transform-origin:' + x + 'px 148px">' +
      '<line class="t-limb" x1="' + x + '" y1="148" x2="' + x + '" y2="208" stroke-width="6"/>' +
      '<path class="t-ink" d="M' + (x - 8 + toe * 3) + ' 216 Q' + (x - 8 + toe * 3) + ' 206 ' + (x + toe * 2) + ' 206 Q' + (x + 9 + toe * 3) + ' 206 ' + (x + 9 + toe * 3) + ' 216 Z"/>' +
      '<rect class="t-accent" x="' + (x - 8 + toe * 3) + '" y="214" width="17" height="3" rx="1.5"/>' +
    '</g>';
  }
  function heartPath(cx, cy, s, cls) {
    s = s || 1;
    return '<path class="' + (cls || 't-accent') + '" d="M' + cx + ' ' + (cy + 7 * s) + ' C' + (cx - 11 * s) + ' ' + (cy - 1 * s) + ' ' + (cx - 6 * s) + ' ' + (cy - 9 * s) + ' ' + cx + ' ' + (cy - 4 * s) +
      ' C' + (cx + 6 * s) + ' ' + (cy - 9 * s) + ' ' + (cx + 11 * s) + ' ' + (cy - 1 * s) + ' ' + cx + ' ' + (cy + 7 * s) + ' Z"/>';
  }
  function keyboard() {
    // A small keyboard in front of the lower screen, drawn as a slight trapezoid
    // for depth. It sits between the window and the arms, so the gloves rest on it.
    var keys = '', rows = [[64, 156, 9], [67, 162.5, 8], [70, 169, 7]];
    rows.forEach(function (r) { for (var i = 0; i < r[2]; i++) keys += '<rect class="t-key" x="' + (r[0] + i * 9.2) + '" y="' + r[1] + '" width="7.4" height="4.6" rx="1.2"/>'; });
    keys += '<rect class="t-key" x="82" y="175" width="38" height="4.2" rx="1.4"/>';
    return '<g class="keyboard" style="display:none"><path class="t-kb" d="M60 151 H146 L152 183 H54 Z"/>' + keys + '</g>';
  }
  function terminalSVG() {
    var hearts = '';
    [[78, 46], [118, 40], [98, 34], [132, 52], [66, 54], [106, 46]].forEach(function (p) { hearts += heartPath(p[0], p[1], .55, 't-accent heart'); });
    return '<svg viewBox="0 0 200 240" aria-hidden="true" focusable="false">' +
      '<ellipse class="t-shadow g-shadow" cx="100" cy="226" rx="48" ry="6"/>' +
      '<g class="g-spin" style="transform-origin:100px 130px"><g class="g-shift">' +
      '<g class="g-root" style="transform-origin:100px 222px">' +
        leg('l', 84) + leg('r', 116) +
        '<g class="g-torso" style="transform-origin:100px 150px">' +
          '<rect class="t-ink" x="44" y="40" width="112" height="110" rx="15"/>' +
          '<rect class="t-screen" x="51" y="62" width="98" height="81" rx="9"/>' +
          '<circle class="t-dot-canvas" cx="59" cy="51" r="3.6"/><circle class="t-dot-canvas" cx="70" cy="51" r="3.6"/><circle class="t-accent" cx="81" cy="51" r="3.6"/>' +
          '<path class="t-tilde" d="M134 52 q3.5 -4 7 0 t7 0"/>' +
          '<g class="face">' +
            '<g class="g-look"><g class="g-blink">' +
              '<g data-eyes="cursor"><rect class="t-face-fill" x="75" y="86" width="9.5" height="16" rx="1.8"/><rect class="t-face-fill" x="115.5" y="86" width="9.5" height="16" rx="1.8"/></g>' +
              '<g data-eyes="squint"><polyline class="t-face" points="74,86.5 86,94 74,101.5"/><polyline class="t-face" points="126,86.5 114,94 126,101.5"/></g>' +
              '<g data-eyes="wide"><circle class="t-face-thin" cx="80" cy="94" r="7"/><circle class="t-face-thin" cx="120" cy="94" r="7"/><circle class="t-face-fill" cx="80" cy="94" r="2.6"/><circle class="t-face-fill" cx="120" cy="94" r="2.6"/></g>' +
              '<g data-eyes="heart">' + heartPath(80, 94) + heartPath(120, 94) + '</g>' +
              '<g data-eyes="closed"><path class="t-face" d="M73 96 Q80 101 87 96"/><path class="t-face" d="M113 96 Q120 101 127 96"/></g>' +
              // Wink: the left eye stays open; the right eye closes into a curve and reopens.
              '<g data-eyes="wink"><rect class="t-face-fill" x="75" y="86" width="9.5" height="16" rx="1.8"/>' +
                '<rect class="t-face-fill wink-open" x="115.5" y="86" width="9.5" height="16" rx="1.8"/>' +
                '<path class="t-face wink-closed" style="display:none" d="M113 95 Q120 101 127 95"/></g>' +
              '<g data-eyes="sad"><rect class="t-face-fill" x="75" y="92" width="9.5" height="10" rx="1.8"/><rect class="t-face-fill" x="115.5" y="92" width="9.5" height="10" rx="1.8"/><path class="t-face-thin" d="M72 84 L86 80"/><path class="t-face-thin" d="M114 80 L128 84"/></g>' +
              // Angry: short eyes under brows that slope down toward the middle (the mirror of sad).
              '<g data-eyes="angry"><rect class="t-face-fill" x="75" y="91" width="9.5" height="11" rx="1.8"/><rect class="t-face-fill" x="115.5" y="91" width="9.5" height="11" rx="1.8"/><path class="t-face-thin" d="M71 80 L88 87"/><path class="t-face-thin" d="M129 80 L112 87"/></g>' +
              // Annoyed: half-shut eyes, a flat lid on top.
              '<g data-eyes="flat"><rect class="t-face-fill" x="75" y="95" width="9.5" height="7" rx="1.5"/><rect class="t-face-fill" x="115.5" y="95" width="9.5" height="7" rx="1.5"/><path class="t-face-thin" d="M72 92 H88"/><path class="t-face-thin" d="M112 92 H128"/></g>' +
              '<g data-eyes="up"><rect class="t-face-fill" x="77" y="81" width="9.5" height="13" rx="1.8"/><rect class="t-face-fill" x="117.5" y="81" width="9.5" height="13" rx="1.8"/></g>' +
              '<g data-eyes="down"><rect class="t-face-fill" x="75" y="92" width="9.5" height="12" rx="1.8"/><rect class="t-face-fill" x="115.5" y="92" width="9.5" height="12" rx="1.8"/></g>' +
            '</g></g>' +
            '<g data-mouth="smile"><path class="t-face" d="M90 116 Q100 125 110 116"/></g>' +
            '<g data-mouth="grin"><path class="t-face-fill" d="M88 114 H112 Q112 130 100 130 Q88 130 88 114 Z"/></g>' +
            '<g data-mouth="talk-a"><ellipse class="t-face-fill" cx="100" cy="120" rx="7.5" ry="6"/></g>' +
            '<g data-mouth="talk-b"><ellipse class="t-face-fill" cx="100" cy="119" rx="5.5" ry="2.8"/></g>' +
            '<g data-mouth="o"><circle class="t-face-thin" cx="100" cy="121" r="5"/></g>' +
            '<g data-mouth="flat"><line class="t-face" x1="92" y1="120" x2="108" y2="120"/></g>' +
            '<g data-mouth="frown"><path class="t-face" d="M90 125 Q100 116 110 125"/></g>' +
            '<g data-mouth="dots" class="m-dots"><circle class="t-face-fill" cx="90" cy="121" r="3"/><circle class="t-face-fill" cx="100" cy="121" r="3"/><circle class="t-face-fill" cx="110" cy="121" r="3"/></g>' +
            '<g data-mouth="grit"><rect class="t-face-fill" x="88" y="114" width="24" height="10" rx="2.5"/><path class="t-teeth" d="M88 119 H112 M96 114 V124 M104 114 V124"/></g>' +
            '<g data-mouth="small-o"><ellipse class="t-face-thin" cx="100" cy="121" rx="3" ry="3.6"/></g>' +
            '<g class="blush" style="display:none"><ellipse class="t-blush" cx="66" cy="111" rx="6.5" ry="3.2"/><ellipse class="t-blush" cx="134" cy="111" rx="6.5" ry="3.2"/></g>' +
            '<g class="tear" style="display:none"><path class="t-accent" d="M124 104 q-4 6 0 8 q4 -2 0 -8 Z"/></g>' +
          '</g>' +
          keyboard() +
          arm('l', 44) + arm('r', 156) +
        '</g>' +
        '<g class="hearts" style="display:none">' + hearts + '</g>' +
        '<g class="steam" style="display:none">' +
          '<g class="puff puff-l"><circle class="t-steam" cx="40" cy="34" r="6"/><circle class="t-steam" cx="33" cy="27" r="4.5"/><circle class="t-steam" cx="44" cy="25" r="4"/></g>' +
          '<g class="puff puff-r"><circle class="t-steam" cx="160" cy="34" r="6"/><circle class="t-steam" cx="167" cy="27" r="4.5"/><circle class="t-steam" cx="156" cy="25" r="4"/></g>' +
        '</g>' +
        '<g class="zzz" style="display:none"><path class="t-z" d="M150 30 h8 l-8 8 h8"/><path class="t-z" d="M162 18 h6 l-6 6 h6"/><path class="t-z" d="M171 8 h5 l-5 5 h5"/></g>' +
      '</g></g></g></svg>';
  }

  /* ===================================================================== */
  var FACES = {
    happy:    { eyes: 'squint', mouth: 'grin',   blush: true },
    neutral:  { eyes: 'cursor', mouth: 'smile' },
    talking:  { eyes: 'cursor', mouth: 'talk' },
    thinking: { eyes: 'up',     mouth: 'dots' },
    surprised:{ eyes: 'wide',   mouth: 'o' },
    wink:     { eyes: 'wink',   mouth: 'smile' },
    love:     { eyes: 'heart',  mouth: 'grin',   blush: true, hearts: true },
    proud:    { eyes: 'cursor', mouth: 'grin',   blush: true },
    sorry:    { eyes: 'sad',    mouth: 'frown',  tear: true },
    sleepy:   { eyes: 'closed', mouth: 'small-o', zzz: true },
    focused:  { eyes: 'down',   mouth: 'smile' },
    annoyed:  { eyes: 'flat',   mouth: 'flat' },
    angry:    { eyes: 'angry',  mouth: 'grit',   steam: true },
    listening:{ eyes: 'wide',   mouth: 'small-o' },
    peeking:  { eyes: 'wide',   mouth: 'smile' }
  };

  /* =====================================================================
     The rig. Every joint keeps its current value; a gesture moves joints to
     new values, then may start small loops.
     ===================================================================== */
  var JOINTS = ['torso', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'legR'];
  function Rig(svg, opts) {
    opts = opts || {};
    this.svg = svg;
    var q = function (s) { return svg.querySelector(s); };
    var hands = svg.querySelectorAll('.g-hand');
    this.j = { spin: q('.g-spin'), shift: q('.g-shift'), root: q('.g-root'), torso: q('.g-torso'), armL: q('.g-arm-l'), foreL: q('.g-fore-l'), handL: hands[0],
               armR: q('.g-arm-r'), foreR: q('.g-fore-r'), handR: hands[1], legL: q('.g-leg-l'), legR: q('.g-leg-r'), look: q('.g-look'), blink: q('.g-blink') };
    this.cur = { torso: 0, armL: 8, foreL: -6, handL: 0, armR: -8, foreR: 6, handR: 0, legL: 0, legR: 0, shift: 0 };
    this.lookAt = { x: 0, y: 0 };
    this.steam = svg.querySelectorAll('.puff');
    this.anims = []; this.timers = []; this.face = 'neutral'; this.eyes = 'cursor';
    var self = this;
    JOINTS.forEach(function (k) { self.j[k].style.transform = 'rotate(' + self.cur[k] + 'deg)'; });
    this.setFace('neutral');
    if (!opts.still) this.scheduleBlink();
  }
  /* A one-shot squash, spin or puff on any part (not tracked as a loop, so it plays out). */
  Rig.prototype.once = function (el, frames, dur, ease) {
    if (reduced()) return;
    this.track(el.animate(frames, { duration: dur, easing: ease || 'ease-in-out' }));
  };
  /* Steam rising off her head while she is angry. */
  Rig.prototype.fume = function () {
    if (reduced()) return;
    var self = this;
    this.steam.forEach(function (p, i) {
      self.track(p.animate([{ transform: 'translateY(6px) scale(.5)', opacity: 0 }, { transform: 'translateY(-2px) scale(1)', opacity: 1, offset: .35 }, { transform: 'translateY(-14px) scale(1.25)', opacity: 0 }],
        { duration: 700, iterations: Infinity, delay: i * 350, easing: 'ease-out' }));
    });
  };
  Rig.prototype.track = function (a) { this.anims.push(a); return a; };
  Rig.prototype.later = function (fn, ms) { this.timers.push(setTimeout(fn, ms)); };
  Rig.prototype.stop = function () {
    this.anims.forEach(function (a) { a.cancel(); }); this.anims = [];
    this.timers.forEach(clearTimeout); this.timers = [];
    clearInterval(this.talkTimer); this.talkTimer = null;
    clearInterval(this.keyTimer); this.keyTimer = null;
  };
  Rig.prototype.rot = function (joint, deg, dur, ease) {
    var el = this.j[joint], from = this.cur[joint];
    this.cur[joint] = deg; el.style.transform = 'rotate(' + deg + 'deg)';
    if (reduced() || dur === 0 || from === deg) return;
    this.track(el.animate([{ transform: 'rotate(' + from + 'deg)' }, { transform: 'rotate(' + deg + 'deg)' }], { duration: dur || 320, easing: ease || 'cubic-bezier(.2,.8,.2,1.05)' }));
  };
  Rig.prototype.swing = function (joint, a, b, period, delay, ease) {
    if (reduced()) return;
    var el = this.j[joint], self = this;
    this.later(function () {
      self.track(el.animate([{ transform: 'rotate(' + a + 'deg)' }, { transform: 'rotate(' + b + 'deg)' }],
        { duration: period, direction: 'alternate', iterations: Infinity, easing: ease || 'ease-in-out' }));
    }, (delay || 0) + 330);
  };
  Rig.prototype.slide = function (px, dur) {
    var from = this.cur.shift; this.cur.shift = px;
    this.j.shift.style.transform = 'translateX(' + px + 'px)';
    if (reduced() || from === px) return;
    this.j.shift.animate([{ transform: 'translateX(' + from + 'px)' }, { transform: 'translateX(' + px + 'px)' }], { duration: dur || 380, easing: 'cubic-bezier(.3,.8,.3,1)' });
  };
  Rig.prototype.bob = function (px, period) {
    if (reduced()) return;
    this.track(this.j.root.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-' + px + 'px)' }],
      { duration: period, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' }));
  };
  Rig.prototype.hop = function (height, times) {
    if (reduced()) return;
    this.track(this.j.root.animate([
      { transform: 'translateY(0) scale(1,1)' }, { transform: 'translateY(0) scale(1.07,.9)', offset: .14 },
      { transform: 'translateY(-' + height + 'px) scale(.95,1.06)', offset: .45 }, { transform: 'translateY(0) scale(1.06,.93)', offset: .8 },
      { transform: 'translateY(0) scale(1,1)' }], { duration: 620, iterations: times || 1, easing: 'ease-in-out' }));
  };
  Rig.prototype.look = function (x, y, dur) {
    var from = this.lookAt; this.lookAt = { x: x, y: y };
    var to = 'translate(' + x + 'px,' + y + 'px)';
    this.j.look.style.transform = to;
    if (reduced()) return;
    this.j.look.animate([{ transform: 'translate(' + from.x + 'px,' + from.y + 'px)' }, { transform: to }], { duration: dur || 220, easing: 'ease-out' });
  };
  Rig.prototype.hand = function (side, kind) {
    var arm = this.j[side === 'l' ? 'armL' : 'armR'];
    arm.querySelector('.glove-open').style.display = kind === 'point' ? 'none' : '';
    arm.querySelector('.glove-point').style.display = kind === 'point' ? '' : 'none';
  };
  Rig.prototype.setFace = function (name) {
    var f = FACES[name], svg = this.svg;
    this.face = name; this.eyes = f.eyes;
    svg.querySelectorAll('[data-eyes]').forEach(function (g) { g.style.display = g.dataset.eyes === f.eyes ? '' : 'none'; });
    this.showMouth(f.mouth === 'talk' ? 'talk-a' : f.mouth);
    svg.querySelector('.blush').style.display = f.blush ? '' : 'none';
    svg.querySelector('.tear').style.display = f.tear ? '' : 'none';
    svg.querySelector('.zzz').style.display = f.zzz ? '' : 'none';
    svg.querySelector('.hearts').style.display = f.hearts ? '' : 'none';
    svg.querySelector('.steam').style.display = f.steam ? '' : 'none';
    clearInterval(this.talkTimer); this.talkTimer = null;
    if (f.mouth === 'talk') this.talk(true);
    if (name === 'wink') this.wink();
  };
  Rig.prototype.showMouth = function (m) {
    this.svg.querySelectorAll('[data-mouth]').forEach(function (g) { g.style.display = g.dataset.mouth === m ? '' : 'none'; });
  };
  Rig.prototype.talk = function (on) {
    var self = this, frames = ['talk-a', 'talk-b', 'talk-a', 'smile', 'talk-b'], i = 0;
    clearInterval(this.talkTimer); this.talkTimer = null;
    if (!on) { var m = FACES[this.face].mouth; this.showMouth(m === 'talk' ? 'smile' : m); return; }
    if (reduced()) { this.showMouth('talk-a'); return; }
    this.talkTimer = setInterval(function () { self.showMouth(frames[i++ % frames.length]); }, 105);
  };
  /* Her mouth follows the loudness of her voice (0 = silence). Changes at most every
     70 ms, so it reads as talking, not flicker. */
  Rig.prototype.speakLevel = function (level) {
    var now = Date.now();
    if (this.mouthAt && now - this.mouthAt < 70) return;
    this.mouthAt = now;
    var rest = FACES[this.face].mouth === 'talk' ? 'smile' : FACES[this.face].mouth;
    this.showMouth(level > 0.11 ? 'talk-a' : level > 0.035 ? 'talk-b' : rest);
  };
  /* The right eye squashes shut, shows a closed curve for a beat, then reopens. */
  Rig.prototype.wink = function () {
    var open = this.svg.querySelector('[data-eyes="wink"] .wink-open'), closed = this.svg.querySelector('[data-eyes="wink"] .wink-closed');
    if (reduced()) { open.style.display = 'none'; closed.style.display = ''; return; }
    open.style.display = ''; closed.style.display = 'none';
    var shut = open.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.1)' }], { duration: 110, easing: 'ease-in' });
    shut.onfinish = function () {
      open.style.display = 'none'; closed.style.display = '';
      setTimeout(function () {
        closed.style.display = 'none'; open.style.display = '';
        open.animate([{ transform: 'scaleY(.1)' }, { transform: 'scaleY(1)' }], { duration: 140, easing: 'ease-out' });
      }, 520);
    };
  };
  /* Blinks: a clear eyelid-style squash every 1.6–3.4s, sometimes a double blink,
     and every few blinks a terminal-cursor flicker instead. */
  Rig.prototype.scheduleBlink = function () {
    var self = this;
    this.blinks = (this.blinks || 0) + 1;
    setTimeout(function () {
      if (!reduced() && ['cursor', 'wide', 'up', 'down'].indexOf(self.eyes) !== -1) {
        var el = self.j.blink;
        if (self.blinks % 5 === 0) {
          el.animate([{ opacity: 1 }, { opacity: 0, offset: .2 }, { opacity: 1, offset: .4 }, { opacity: 0, offset: .6 }, { opacity: 1, offset: .8 }], { duration: 700, easing: 'steps(1)' });
        } else {
          var lid = [{ transform: 'scaleY(1)' }, { transform: 'scaleY(.06)', offset: .45 }, { transform: 'scaleY(.06)', offset: .55 }, { transform: 'scaleY(1)' }];
          var b = el.animate(lid, { duration: 230, easing: 'ease-in-out' });
          if (Math.random() < .3) b.onfinish = function () { setTimeout(function () { el.animate(lid, { duration: 200 }); }, 120); };
        }
      }
      self.scheduleBlink();
    }, 1600 + Math.random() * 1800);
  };
  Rig.prototype.keyboard = function (on) {
    var kb = this.svg.querySelector('.keyboard'), self = this;
    clearInterval(this.keyTimer); this.keyTimer = null;
    kb.querySelectorAll('.lit').forEach(function (k) { k.classList.remove('lit'); });
    if (!on) { kb.style.display = 'none'; return; }
    kb.style.display = '';
    if (!reduced()) kb.animate([{ transform: 'translateY(10px) scale(.7)', opacity: 0 }, { transform: 'translateY(0) scale(1)', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    var keys = kb.querySelectorAll('.t-key');
    if (reduced()) return;
    this.keyTimer = setInterval(function () {
      var k = keys[Math.floor(Math.random() * keys.length)];
      k.classList.add('lit'); setTimeout(function () { k.classList.remove('lit'); }, 130);
    }, 90);
  };
  Rig.prototype.base = function (dur) {
    this.rot('torso', 0, dur); this.rot('legL', 0, dur); this.rot('legR', 0, dur); this.rot('handL', 0, dur); this.rot('handR', 0, dur);
    this.hand('l', 'open'); this.hand('r', 'open'); this.keyboard(false); this.slide(0);
  };
  Rig.prototype.fingers = function () {
    if (reduced()) return;
    var self = this;
    this.svg.querySelectorAll('.glove-open .fing').forEach(function (f, i) {
      self.track(f.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(2.8px)' }],
        { duration: 140 + (i % 3) * 25, direction: 'alternate', iterations: Infinity, delay: (i * 53) % 160, easing: 'ease-in-out' }));
    });
  };

  /* ---- gestures ---- */
  var GESTURES = {
    idle: { run: function (r) {
      r.base(); r.setFace('neutral'); r.look(0, 0);
      r.rot('armL', 8); r.rot('foreL', -8); r.rot('armR', -8); r.rot('foreR', 8);
      r.bob(2.5, 1700); r.swing('armL', 8, 13, 1700); r.swing('armR', -8, -13, 1700); r.swing('torso', -1.5, 1.5, 2600);
      var glance = function () { r.look(Math.random() < .5 ? -3.5 : 3.5, 0); r.later(function () { r.look(0, 0); }, 900); r.later(glance, 3500 + Math.random() * 2500); };
      r.later(glance, 2500);
    } },
    wave: { run: function (r) {
      r.base(); r.setFace('happy'); r.look(0, 0); r.hop(16, 1);
      r.rot('armL', 10); r.rot('foreL', -6);
      r.rot('armR', -146, 420); r.rot('foreR', -22, 420);
      // Same period on every joint, phase-shifted: the movement travels shoulder → elbow → wrist.
      r.swing('armR', -140, -154, 300, 0); r.swing('foreR', -48, 22, 300, 60); r.swing('handR', -18, 18, 300, 120);
      r.swing('torso', -2.5, 2.5, 600, 200);
      r.later(function () { r.setFace('wink'); }, 1400); r.later(function () { r.setFace('happy'); }, 2300);
    } },
    talk: { run: function (r) {
      r.base(); r.setFace('talking'); r.look(0, 0);
      r.rot('armL', 35); r.rot('foreL', 55); r.rot('armR', -35); r.rot('foreR', -55);
      r.swing('foreL', 45, 70, 380); r.swing('foreR', -50, -75, 430, 120); r.swing('armL', 30, 42, 760); r.swing('armR', -30, -44, 820);
      r.swing('handL', -8, 8, 380); r.swing('handR', 8, -8, 430, 120);
      r.bob(1.5, 520); r.swing('torso', -2, 2, 900);
    } },
    think: { run: function (r) {
      r.base(); r.setFace('thinking'); r.look(2, -1);
      r.rot('armL', 10); r.rot('foreL', -6);
      r.rot('armR', -178, 420); r.rot('foreR', -42, 420); r.swing('foreR', -36, -52, 260, 80);
      r.rot('torso', -3); r.bob(1.2, 1300);
    } },
    typeKeys: { run: function (r) {
      r.base(); r.setFace('focused'); r.look(2, 3);
      r.slide(-8); r.rot('torso', 3); r.keyboard(true);
      r.rot('armL', -28); r.rot('foreL', -16); r.rot('armR', 24); r.rot('foreR', 18);
      r.swing('foreL', -12, -20, 170); r.swing('foreR', 14, 22, 190, 80); r.swing('handL', -6, 6, 170); r.swing('handR', 6, -6, 190, 80);
      r.fingers(); r.bob(1, 260);
    } },
    type: { run: function (r) {
      r.base(); r.setFace('talking'); r.look(0, 2);
      r.rot('armL', -22); r.rot('foreL', -62); r.rot('armR', 22); r.rot('foreR', 62);
      r.swing('foreL', -58, -70, 120); r.swing('foreR', 58, 70, 130, 60); r.fingers(); r.bob(1, 240);
    } },
    explain: { run: function (r) {
      r.base(); r.setFace('neutral'); r.talk(true); r.look(0, 0);
      r.rot('armL', 62); r.rot('foreL', 38); r.rot('armR', -62); r.rot('foreR', -38);
      r.swing('armL', 56, 70, 520); r.swing('armR', -56, -70, 600, 150); r.bob(1.5, 700);
    } },
    point: { run: function (r, target) { r.pointAt(target); } },
    walk: { run: function (r) {
      r.base(); r.setFace('neutral'); r.look(3, 0);
      r.rot('armL', 0); r.rot('foreL', -20); r.rot('armR', 0); r.rot('foreR', 20);
      if (!reduced()) ['legL', 'legR'].forEach(function (k, i) {
        r.track(r.j[k].animate([{ transform: 'translateY(0) rotate(0deg)' }, { transform: 'translateY(-9px) rotate(' + (i ? 6 : -6) + 'deg)', offset: .5 }, { transform: 'translateY(0) rotate(0deg)' }],
          { duration: 600, iterations: Infinity, delay: i * 300, easing: 'ease-in-out' }));
      });
      r.swing('armL', 18, -18, 300); r.swing('armR', 18, -18, 300);
      r.bob(3, 150); r.rot('torso', 3);
    } },
    celebrate: { run: function (r) {
      r.base(); r.setFace('happy'); r.look(0, -1);
      r.rot('armL', 160, 380); r.rot('foreL', 15, 380); r.rot('armR', -160, 380); r.rot('foreR', -15, 380);
      r.swing('foreL', 5, 30, 200); r.swing('foreR', -5, -30, 200, 100); r.swing('handL', -12, 12, 200); r.swing('handR', 12, -12, 200, 100); r.hop(22, 2);
    } },
    oops: { run: function (r) {
      r.base(); r.setFace('sorry'); r.look(0, 2);
      r.rot('armL', 38); r.rot('foreL', 105); r.rot('armR', -38); r.rot('foreR', -105);
      r.swing('armL', 34, 44, 900); r.swing('armR', -34, -44, 900); r.rot('torso', 2);
    } },
    /* ---- taps (owner, 2026-12-12): giggle, twirl, huff, then angry from the 4th tap ---- */
    giggle: { run: function (r) {
      r.base(); r.setFace('happy'); r.look(0, 0); r.hop(10, 1);
      // Gloves to her mouth, giggling.
      r.rot('armL', -30, 260); r.rot('foreL', -120, 260); r.rot('armR', 30, 260); r.rot('foreR', 120, 260);
      r.swing('torso', -5, 5, 110); r.swing('foreL', -112, -126, 140); r.swing('foreR', 112, 126, 140, 70);
    } },
    twirl: { run: function (r) {
      r.base(); r.setFace('surprised'); r.look(0, -1); r.hop(26, 1);
      r.rot('armL', 120, 260); r.rot('foreL', 20, 260); r.rot('armR', -120, 260); r.rot('foreR', -20, 260);
      // A full spin: squeeze to a sliver, show her back (mirrored), squeeze, face front.
      r.once(r.j.spin, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.08)', offset: .25 }, { transform: 'scaleX(-1)', offset: .5 },
        { transform: 'scaleX(-.08)', offset: .75 }, { transform: 'scaleX(1)' }], 620);
      r.later(function () { r.setFace('happy'); r.rot('armL', 10, 300); r.rot('foreL', -6, 300); r.rot('armR', -10, 300); r.rot('foreR', 6, 300); }, 640);
    } },
    huff: { run: function (r) {
      r.base(); r.setFace('annoyed'); r.look(-2, 0);
      // Hands on hips, tapping one foot.
      r.rot('armL', 40, 300); r.rot('foreL', -98, 300); r.rot('armR', -40, 300); r.rot('foreR', 98, 300);
      r.rot('torso', -3, 300); r.swing('legR', 0, -9, 170, 100); r.bob(1, 340);
    } },
    angry: { run: function (r) {
      r.base(); r.setFace('angry'); r.look(0, 1);
      r.rot('armL', 40, 200); r.rot('foreL', -98, 200); r.rot('armR', -40, 200); r.rot('foreR', 98, 200);
      // Stomping and shaking, steam off the top.
      r.hop(7, 3); r.swing('torso', -4, 4, 80); r.swing('legL', 0, 10, 160); r.swing('legR', 0, -10, 160, 80); r.fume();
    } },
    /* ---- picked up, dropped, hopping back up ---- */
    dangle: { run: function (r) {
      r.base(); r.setFace('surprised'); r.look(0, -2);
      r.rot('armL', 150, 220); r.rot('foreL', 25, 220); r.rot('armR', -150, 220); r.rot('foreR', -25, 220);
      r.swing('armL', 135, 165, 260); r.swing('armR', -135, -165, 260, 130); r.swing('handL', -15, 15, 200); r.swing('handR', 15, -15, 200);
      r.swing('legL', -16, 16, 240); r.swing('legR', 16, -16, 240, 120);
    } },
    land: { run: function (r) {
      r.base(); r.setFace('surprised'); r.look(0, 2);
      r.rot('armL', 60, 160); r.rot('foreL', 30, 160); r.rot('armR', -60, 160); r.rot('foreR', -30, 160);
      r.once(r.j.root, [{ transform: 'scale(1,1)' }, { transform: 'scale(1.16,.8)', offset: .3 }, { transform: 'scale(.96,1.05)', offset: .65 }, { transform: 'scale(1,1)' }], 380);
    } },
    leap: { run: function (r) {
      r.base(); r.setFace('happy'); r.look(0, -2);
      r.rot('armL', 155, 200); r.rot('foreL', 15, 200); r.rot('armR', -155, 200); r.rot('foreR', -15, 200);
      r.rot('legL', 22, 200); r.rot('legR', -22, 200);
    } },
    /* ---- the mic is on: a glove cupped to her ear ---- */
    listen: { run: function (r) {
      r.base(); r.setFace('listening'); r.look(3, -1);
      r.rot('armL', 10); r.rot('foreL', -6);
      r.rot('armR', -168, 380); r.rot('foreR', -58, 380); r.swing('handR', -6, 6, 600, 200);
      r.rot('torso', 5, 380); r.bob(1.2, 900);
    } },
    /* ---- phones: behind the side of the screen with her head out (guide.js peek()).
       `inward` is the side of her own drawing the page is on: +1 right, -1 left. ---- */
    peek: { run: function (r, inward) {
      var s = inward < 0 ? -1 : 1;
      r.base(); r.setFace('peeking'); r.look(4 * s, 0);
      // The glove on the page's side comes up beside her head for a small, shy wave
      // (never over her face: half of it is all there is to see). The other arm hangs behind the wall.
      if (s < 0) { r.rot('armL', 150, 300); r.rot('foreL', 24, 300); r.swing('foreL', 12, 38, 420); r.swing('handL', -12, 12, 420, 80); r.rot('armR', -8); r.rot('foreR', 8); }
      else { r.rot('armR', -150, 300); r.rot('foreR', -24, 300); r.swing('foreR', -12, -38, 420); r.swing('handR', 12, -12, 420, 80); r.rot('armL', 8); r.rot('foreL', -8); }
      r.bob(1.5, 900);
      // She watches the page go by: a look up or down it now and then.
      var glance = function () { r.look(4 * s, Math.random() < .5 ? -3 : 3); r.later(function () { r.look(4 * s, 0); }, 700); r.later(glance, 1600 + Math.random() * 1200); };
      r.later(glance, 900);
    } },
    sleepy: { run: function (r) {
      r.base(); r.setFace('sleepy'); r.look(0, 0);
      r.rot('armL', 2, 900); r.rot('foreL', 0, 900); r.rot('armR', -2, 900); r.rot('foreR', 0, 900);
      r.rot('torso', 4, 900); r.bob(1.5, 2200);
    } }
  };
  Rig.prototype.play = function (name, target) { this.stop(); this.gesture = name; GESTURES[name].run(this, target); };
  /* Where to aim: which arm (the side the target is on) and the shoulder angle
     that puts the fingertip on it. `target` is an element or a {x, y} point in
     viewport pixels. */
  Rig.prototype.aimGeometry = function (target) {
    var rect = target.getBoundingClientRect ? target.getBoundingClientRect() : null;
    var pt = this.svg.createSVGPoint();
    pt.x = rect ? rect.left + rect.width / 2 : target.x; pt.y = rect ? rect.top + rect.height / 2 : target.y;
    var local = pt.matrixTransform(this.svg.getScreenCTM().inverse());
    var R = local.x >= 100, s = R ? 1 : -1;               // s = +1 when pointing with the right arm
    var tilt = 4 * s, sx = R ? 156 : 44, sy = 106;
    var theta = Math.atan2(local.y - sy, local.x - sx) * 180 / Math.PI - 90 - tilt;
    while (theta > 180) theta -= 360; while (theta <= -180) theta += 360;
    // A soft elbow: the forearm bends slightly up and the upper arm compensates,
    // so the fingertip still aims at the target.
    var bend = -14 * s;
    return {
      R: R, s: s, tilt: tilt, bend: bend, upper: theta - bend * .55, localX: local.x,
      dx: Math.max(-1, Math.min(1, (local.x - 100) / 60)) * 4.5, dy: Math.max(-1, Math.min(1, (local.y - 94) / 80)) * 3
    };
  };
  Rig.prototype.pointAt = function (target) {
    var g = this.aimGeometry(target), R = g.R, s = g.s;
    this.pointSide = R;
    this.aimGoal = null;
    this.aimReadyAt = Date.now() + (reduced() ? 0 : 560);   // let the sweep-in finish before following
    this.base(); this.setFace('proud');
    this.rot('torso', g.tilt, 420);
    var arm = R ? 'armR' : 'armL', fore = R ? 'foreR' : 'foreL', hand = R ? 'handR' : 'handL';
    var oArm = R ? 'armL' : 'armR', oFore = R ? 'foreL' : 'foreR';
    // Sweep in with a little overshoot, then settle.
    this.rot(arm, g.upper, 520, 'cubic-bezier(.34,1.45,.5,1)'); this.rot(fore, g.bend, 520, 'cubic-bezier(.34,1.45,.5,1)'); this.rot(hand, 0);
    this.hand(R ? 'r' : 'l', 'point');
    // Other hand on the hip.
    this.rot(oArm, 40 * s, 420); this.rot(oFore, -98 * s, 420);   // elbow out, glove back on the hip
    this.look(g.dx, g.dy, 260);
    this.bob(1.5, 1300);
    // Friendly "tap tap" toward the target, from the elbow and the wrist (never stretches the arm).
    this.swing(fore, g.bend, g.bend + 7 * s, 300, 260); this.swing(hand, 0, 6 * s, 300, 300);
  };
  /* Keep pointing at a target that moves (the page scrolls). Only the shoulder
     and the eyes follow, and they glide there (eased a little each frame), so the
     arm never jumps and the elbow-and-wrist tap keeps going. She switches arms
     only once the target is well past her middle, so she never flickers. */
  Rig.prototype.aim = function (target) {
    if (this.gesture !== 'point') return;
    var g = this.aimGeometry(target);
    if (g.R !== this.pointSide) {
      if (Math.abs(g.localX - 100) > 24) this.pointAt(target);   // a fresh sweep with the other arm
      return;                                                   // inside the dead zone: hold the last angle
    }
    this.aimGoal = g;
    if (reduced()) { this.applyAim(g.upper, g.dx, g.dy); return; }
    if (!this.aimFrame) this.aimFrame = requestAnimationFrame(this.aimStep.bind(this));
  };
  Rig.prototype.applyAim = function (upper, dx, dy) {
    var arm = this.pointSide ? 'armR' : 'armL';
    this.cur[arm] = upper; this.j[arm].style.transform = 'rotate(' + upper + 'deg)';
    this.lookAt = { x: dx, y: dy }; this.j.look.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  };
  Rig.prototype.aimStep = function () {
    this.aimFrame = 0;
    var g = this.aimGoal;
    if (!g || this.gesture !== 'point') { this.aimGoal = null; return; }
    if (Date.now() < this.aimReadyAt) { this.aimFrame = requestAnimationFrame(this.aimStep.bind(this)); return; }
    var arm = this.pointSide ? 'armR' : 'armL';
    var d = g.upper - this.cur[arm];
    while (d > 180) d -= 360; while (d <= -180) d += 360;
    var lx = g.dx - this.lookAt.x, ly = g.dy - this.lookAt.y;
    if (Math.abs(d) < 0.15 && Math.abs(lx) < 0.05 && Math.abs(ly) < 0.05) { this.applyAim(g.upper, g.dx, g.dy); this.aimGoal = null; return; }
    this.applyAim(this.cur[arm] + d * 0.18, this.lookAt.x + lx * 0.2, this.lookAt.y + ly * 0.2);
    this.aimFrame = requestAnimationFrame(this.aimStep.bind(this));
  };


  window.Tilda = {
    /** Draw Tilda into `container` and return her rig. opts.crop = a viewBox for the head-and-shoulders button version. */
    create: function (container, opts) {
      opts = opts || {};
      container.innerHTML = terminalSVG();
      var svg = container.querySelector('svg');
      if (opts.crop) { svg.setAttribute('viewBox', opts.crop); svg.querySelector('.g-shadow').remove(); }
      var rig = new Rig(svg, opts);
      if (!opts.still) rig.play('idle');
      return rig;
    },
    FACES: FACES,
    GESTURES: Object.keys(GESTURES)
  };
})();
