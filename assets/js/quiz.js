/* 50 States Quiz: game logic */
(function () {
  "use strict";
  var root = document.getElementById("quiz");
  if (!root || !window.STATES) return;
  var $ = function (id) { return document.getElementById(id); };
  var S = window.STATES.map(function (x) {
    return { a: x[0], name: x[1], cap: x[2], big: x[3], nick: x[4], order: x[5], date: x[6], region: x[7], nb: x[8], at: x[9] };
  });
  var by = {}; S.forEach(function (s) { by[s.a] = s; });
  var stage = $("qStage"), map = $("usMap"), world = $("world"), sign = $("qSign"), input = $("qInput");
  var NS = "http://www.w3.org/2000/svg";

  /* ---------- Saved settings ---------- */
  var mem = { best: {}, sound: true, borders: true };
  try { var old = JSON.parse(localStorage.getItem("states_quiz_v1") || "{}"); for (var k in old) mem[k] = old[k]; } catch (e) { /* storage is off */ }
  function save() { try { localStorage.setItem("states_quiz_v1", JSON.stringify(mem)); } catch (e) { /* storage is off */ } }

  /* ---------- Enlarged Northeast for phones ---------- */
  (function () {
    var box = $("qInset"), svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "782 112 228 166");
    svg.setAttribute("aria-hidden", "true");
    var h = '<path class="abroad" d="' + map.querySelector(".abroad").getAttribute("d") + '"/><g id="qIn">';
    "VT NH ME MA RI CT NY NJ PA DE MD VA WV OH".split(" ").forEach(function (a) {
      h += '<path class="state" data-s="' + a + '" d="' + map.querySelector('.states [data-s="' + a + '"]').getAttribute("d") + '"/>';
    });
    h += "</g>";
    var t = { NY: [828, 163], PA: [814, 211], VT: [861, 133], NH: [882.500, 142], MA: [879, 172.500], ME: [908, 120], VA: [800, 272] };
    var txt = "";
    Object.keys(t).forEach(function (a) { txt += '<text data-l="' + a + '" x="' + t[a][0] + '" y="' + (t[a][1] + 2) + '" font-size="6.500">' + a + "</text>"; });
    ["RI", "CT", "NJ", "DE", "MD"].forEach(function (a, i) {
      var p = by[a].at, x = 966, y = 136 + i * 27;
      h += '<path class="lead" d="M' + p[0] + " " + p[1] + "L" + x + " " + (y + 11) + '"/><circle class="dot" cx="' + p[0] + '" cy="' + p[1] + '" r="1.200"/><rect class="state box" data-s="' + a + '" x="' + x + '" y="' + y + '" width="38" height="22" rx="4"/>';
      txt += '<text data-l="' + a + '" x="' + (x + 19) + '" y="' + (y + 14.500) + '" font-size="9">' + a + "</text>";
    });
    svg.innerHTML = h + '<g class="labels">' + txt + "</g>";
    box.insertBefore(svg, box.firstChild);
  })();
  function parts(a) { return root.querySelectorAll('.state[data-s="' + a + '"]'); }
  function labels(a) { return root.querySelectorAll('[data-l="' + a + '"]'); }

  /* ---------- Sound ---------- */
  var ac;
  function tone(freqs, len, type, vol) {
    if (!mem.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === "suspended") ac.resume();
      freqs.forEach(function (f, i) {
        var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * len * .55;
        o.type = type || "triangle"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || .16, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + len + .02);
      });
    } catch (e) { /* no sound available */ }
  }
  var snd = {
    ok: function () { tone([587, 880], .17); }, again: function () { tone([523], .15); },
    bad: function () { tone([196, 156], .16, "sine", .22); }, win: function () { tone([523, 659, 784, 1047, 1319], .32); }
  };

  /* ---------- Game state ---------- */
  var mode = root.dataset.mode, g, tick;
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pool() { var r = $("qRegion").value; return S.filter(function (s) { return r === "all" || s.region === r; }); }
  function fmt(ms) { var s = Math.floor(ms / 1000); return Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2); }
  function elapsed() { return !g || !g.t0 ? 0 : (g.t1 || Date.now()) - g.t0; }
  function clock() { if (g && !g.t0) g.t0 = Date.now(); }

  function start(list, practice) {
    clearTimeout(g && g.wait);
    var end = root.querySelector(".q-end"); if (end) end.remove();
    root.querySelectorAll(".star,.ghost,.q-tip").forEach(function (e) { e.remove(); });
    list = list || pool();
    g = { all: list, queue: shuffle(list.slice()), i: 0, miss: 0, res: {}, practice: !!practice, hints: false };
    root.querySelectorAll(".state").forEach(function (e) {
      e.classList.remove("s1", "s2", "s3", "s4", "beat", "wrong", "pick", "near", "dim");
      if (!list.some(function (s) { return s.a === e.dataset.s; })) e.classList.add("dim");
    });
    root.querySelectorAll(".labels text").forEach(function (e) { e.classList.remove("on", "l2"); });
    root.className = root.className.replace(/mode-\w+/, "mode-" + mode);
    var type = mode === "type", learn = mode === "learn", shapes = mode === "shapes";
    $("qMap").hidden = $("qZoom").hidden = shapes; $("qShape").hidden = !shapes;
    $("qTypeBox").hidden = !type; $("qNums").hidden = $("qBar").hidden = learn; $("qCard").hidden = !learn;
    $("qActs").hidden = $("qRegion").parentNode.hidden = learn; $("qKey").hidden = learn || type; $("qBorders").hidden = shapes;
    $("qHint").textContent = "Hint"; $("qSkip").textContent = type ? "Give up" : "Skip";
    root.classList.toggle("show-labels", learn);
    root.querySelectorAll(".q-tabs button").forEach(function (b) {
      var on = b.dataset.mode === mode; b.setAttribute("aria-selected", on);
      if (on) b.parentNode.scrollLeft = b.offsetLeft - 60;
    });
    resetZoom();
    if (learn) { say("Tap any state", "Learn the map"); card(null); }
    else if (type) { say("You have named", "0 of " + list.length); input.value = ""; }
    else ask();
    nums();
  }
  function say(small, big) {
    sign.innerHTML = "<small></small><strong></strong>";
    sign.firstChild.textContent = small; sign.lastChild.textContent = big;
    sign.classList.toggle("long", big.length > 13);
    sign.classList.remove("flip"); void sign.offsetWidth; sign.classList.add("flip");
  }
  function cur() { return g.queue[g.i]; }
  function ask() {
    g.miss = 0; g.hinted = false; g.lock = false;
    root.querySelectorAll(".beat").forEach(function (e) { e.classList.remove("beat"); });
    if (g.i >= g.queue.length) return finish();
    var s = cur();
    if (mode === "find") say("Find", s.name);
    else if (mode === "capitals") say("Which state has the capital", s.cap);
    else if (mode === "shapes") { say("State shapes", "Which state is this?"); shape(s); }
  }
  function nums() {
    if (mode === "learn") return;
    var n = Object.keys(g.res).length, one = 0, c = [0, 0, 0, 0, 0];
    Object.keys(g.res).forEach(function (a) { c[g.res[a]]++; }); one = c[1];
    $("qDone").textContent = n + "/" + g.all.length;
    $("qAcc").textContent = n ? Math.round(one / n * 100) + "%" : "–";
    $("qAcc").parentNode.hidden = mode === "type";
    $("qBar").innerHTML = ["", "#2fa56d", "#f6bd35", "#ef8239", "#d9433f"].map(function (col, i) {
      return i && c[i] ? '<i style="width:' + c[i] / g.all.length * 100 + "%;background:" + col + '"></i>' : "";
    }).join("");
  }
  function mark(a, r) {
    g.res[a] = r;
    parts(a).forEach(function (e) {
      e.classList.remove("beat", "wrong"); e.classList.add("s" + r);
      if (e.classList.contains("box")) return;
      var c = e.cloneNode(false); c.classList.add("ghost"); c.removeAttribute("data-s"); c.classList.remove("state");
      (e.closest("#world") || $("qIn") || e.parentNode).appendChild(c); setTimeout(function () { c.remove(); }, 620);
    });
    labels(a).forEach(function (e) { e.classList.add("on"); if (r === 2) e.classList.add("l2"); });
  }
  function tip(text, ev, good) {
    var r = stage.getBoundingClientRect(), t = document.createElement("div");
    t.className = "q-tip" + (good ? " good" : ""); t.textContent = text;
    stage.querySelectorAll(".q-tip").forEach(function (x) { x.remove(); });
    stage.appendChild(t);
    var w = t.offsetWidth / 2 + 8;
    var y = Math.min(r.height - 10, Math.max(74, ev.clientY - r.top));
    t.style.left = Math.min(r.width - w, Math.max(w, ev.clientX - r.left)) + "px"; t.style.top = y + "px";
    setTimeout(function () { t.remove(); }, 1500);
  }

  /* ---------- Map answers ---------- */
  function pickState(a, ev) {
    if (mode === "learn") return card(a);
    if (mode === "type") { if (!g.res[a]) tip("Type the name to fill this state", ev, true); return; }
    if (mode === "shapes" || g.lock || g.done) return;
    clock();
    var s = cur();
    if (a === s.a) {
      var r = Math.min(4, g.miss + 1); mark(a, r);
      if (r === 1) snd.ok(); else snd.again();
      g.i++; nums(); ask(); return;
    }
    if (g.miss >= 3) return;
    g.miss++; snd.bad();
    var other = by[a];
    tip(mode === "capitals" ? other.cap + " is in " + other.name : "That's " + other.name, ev);
    parts(a).forEach(function (e) { e.classList.remove("wrong"); void e.getBoundingClientRect(); e.classList.add("wrong"); });
    if (g.miss >= 3) { parts(s.a).forEach(function (e) { e.classList.add("beat"); }); if (mode === "capitals") say(s.cap + " is the capital of", s.name); }
  }
  $("qHint").addEventListener("click", function () {
    if (g.done || g.lock) return;
    clock();
    if (mode === "type") {
      var left = g.all.filter(function (s) { return !g.res[s.a]; }); if (!left.length) return;
      var h = left[Math.floor(Math.random() * left.length)];
      say("Starts with " + h.name[0] + ", capital", h.cap); g.hints = true;
      root.querySelectorAll(".pick").forEach(function (e) { e.classList.remove("pick"); });
      parts(h.a).forEach(function (e) { e.classList.add("pick"); }); input.focus({ preventScroll: true }); return;
    }
    if (g.hinted) return; g.hinted = true; g.miss = Math.max(1, g.miss);
    var s = cur();
    if (mode === "shapes") { say("Hint: its capital is", s.cap); return; }
    var near = g.all.slice().sort(function (x, y) { return d(x, s) - d(y, s); }).slice(0, g.all.length < 20 ? 3 : 5).map(function (x) { return x.a; });
    root.querySelectorAll(".states .state, .box, .q-inset .state").forEach(function (e) {
      if (near.indexOf(e.dataset.s) > -1 && !g.res[e.dataset.s]) { e.classList.add("near"); setTimeout(function () { e.classList.remove("near"); }, 2600); }
    });
  });
  function d(a, b) { return Math.pow(a.at[0] - b.at[0], 2) + Math.pow(a.at[1] - b.at[1], 2); }
  $("qSkip").addEventListener("click", function () {
    if (g.done || g.lock) return;
    clock();
    if (mode === "type") return finish(true);
    var s = cur(); g.lock = true; mark(s.a, 4); snd.bad(); nums();
    if (mode === "shapes") reveal(s.a); else say("This is", s.name);
    g.i++; g.wait = setTimeout(ask, 1300);
  });

  /* ---------- Name all 50 ---------- */
  function norm(t) { return t.toLowerCase().replace(/[^a-z]/g, "").replace(/^n(?=carolina|dakota)/, "north").replace(/^s(?=carolina|dakota)/, "south").replace(/^w(?=virginia$)/, "west"); }
  input.addEventListener("input", function () {
    if (g.done || mode !== "type") return;
    var v = norm(input.value); if (v) clock();
    var s = g.all.filter(function (x) { return norm(x.name) === v; })[0];
    if (!s) return;
    if (g.res[s.a]) { return; }
    input.value = ""; input.classList.remove("hit"); void input.offsetWidth; input.classList.add("hit");
    parts(s.a).forEach(function (e) { e.classList.remove("pick"); });
    mark(s.a, 1); snd.ok(); nums();
    var n = Object.keys(g.res).length;
    say("You have named", n + " of " + g.all.length);
    if (n === g.all.length) finish();
  });
  input.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" || !input.value) return;
    e.preventDefault(); var v = norm(input.value), s = S.filter(function (x) { return norm(x.name) === v; })[0];
    say(s ? (g.res[s.a] ? "You already have" : "Not in this region") : "Not a state name", s ? s.name : input.value.slice(0, 18)); input.select();
  });

  /* ---------- Shapes ---------- */
  function shape(s) {
    var opts = S.filter(function (x) { return x.a !== s.a; });
    var same = shuffle(opts.filter(function (x) { return x.region === s.region; })).slice(0, 2);
    var rest = shuffle(opts.filter(function (x) { return same.indexOf(x) < 0; })).slice(0, 3 - same.length);
    var list = shuffle([s].concat(same, rest)), p = window.SHAPES[s.a];
    $("qShape").innerHTML = '<svg class="in" viewBox="0 0 400 326" role="img" aria-label="Outline of a mystery state"><path class="sh-s" d="' + p + '" transform="translate(0 15)"/>' +
      [9, 7, 5, 3].map(function (y) { return '<path class="sh-d" d="' + p + '" transform="translate(0 ' + y + ')"/>'; }).join("") +
      '<path class="sh-t" d="' + p + '"/><path d="' + p + '" fill="url(#sheen)"/></svg><div class="q-opts">' +
      list.map(function (x, i) { return '<button type="button" data-o="' + x.a + '"><kbd>' + (i + 1) + "</kbd>" + x.name + "</button>"; }).join("") + "</div>";
  }
  function reveal(a) {
    var b = root.querySelector('.q-opts [data-o="' + a + '"]'); if (b) b.classList.add("right");
    root.querySelectorAll(".sh-t").forEach(function (e) { e.style.fill = ["", "#2fa56d", "#f6bd35", "#ef8239", "#d9433f"][g.res[a]]; });
    say("This is", by[a].name);
  }
  $("qShape").addEventListener("click", function (e) {
    var b = e.target.closest("[data-o]"); if (!b || g.lock || g.done || b.disabled) return;
    clock(); var s = cur();
    if (b.dataset.o !== s.a) { b.classList.add("bad"); b.disabled = true; g.miss++; snd.bad(); return; }
    g.lock = true; mark(s.a, Math.min(4, g.miss + 1)); if (g.miss) snd.again(); else snd.ok();
    reveal(s.a); g.i++; nums(); g.wait = setTimeout(ask, 950);
  });
  document.addEventListener("keydown", function (e) {
    if (mode !== "shapes" || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    var b = root.querySelectorAll(".q-opts button")[+e.key - 1]; if (b) b.click();
  });

  /* ---------- Learn ---------- */
  function card(a) {
    var c = $("qCard");
    root.querySelectorAll(".pick").forEach(function (e) { e.classList.remove("pick"); });
    if (!a) { c.innerHTML = '<p>See the capital, nickname and neighbors of each state. You can also choose one here:</p><select aria-label="Choose a state"><option value="">Choose a state</option>' + S.map(function (s) { return '<option value="' + s.a + '">' + s.name + "</option>"; }).join("") + "</select>"; c.querySelector("select").onchange = function () { if (this.value) card(this.value); }; return; }
    var s = by[a]; say(s.nick, s.name);
    parts(a).forEach(function (e) { e.classList.add("pick"); });
    c.innerHTML = "<dl><div><dt>Capital</dt><dd>" + s.cap + "</dd></div><div><dt>Largest city</dt><dd>" + s.big + "</dd></div><div><dt>Short form and region</dt><dd>" + s.a + ", " + s.region + "</dd></div><div><dt>Joined the Union</dt><dd>" + s.date + " (no. " + s.order + ")</dd></div><div><dt>Neighbors</dt><dd class=\"nb\">" + (s.nb.length ? s.nb.map(function (n) { return '<button type="button" data-n="' + n + '">' + by[n].name + "</button>"; }).join("") : "No other state") + "</dd></div></dl>";
  }
  $("qCard").addEventListener("click", function (e) { var b = e.target.closest("[data-n]"); if (b) card(b.dataset.n); });

  /* ---------- Results ---------- */
  function finish(gaveUp) {
    g.t1 = Date.now(); g.done = true;
    var missed;
    if (gaveUp) { g.all.forEach(function (s) { if (!g.res[s.a]) { mark(s.a, 4); } }); }
    root.querySelectorAll(".pick").forEach(function (e) { e.classList.remove("pick"); });
    nums();
    var n = g.all.length, good = g.all.filter(function (s) { return g.res[s.a] === 1; }).length, t = elapsed();
    missed = g.all.filter(function (s) { return g.res[s.a] !== 1; });
    var key = mode + "-" + $("qRegion").value, b = mem.best[key], rec = false;
    if (!g.practice && !g.hints && (!b || good > b[0] || (good === b[0] && t < b[1]))) { rec = !!b || good === n; mem.best[key] = [good, t]; save(); b = mem.best[key]; }
    var pct = good / n, title = pct === 1 ? (n === 50 ? "Perfect! All 50 states" : "Perfect score!") : pct >= .9 ? "So close to perfect" : pct >= .7 ? "Great work" : pct >= .4 ? "Good start" : "Every try helps";
    say("Finished", good + " of " + n);
    var el = document.createElement("div"); el.className = "q-end";
    el.innerHTML = '<div role="dialog" aria-label="Your result"><h3>' + title + "</h3><p>" + (rec ? "This is your new best result." : b && !g.practice ? "Your best: " + b[0] + " of " + n + " in " + fmt(b[1]) + "." : "Practice round finished.") +
      '</p><div class="big"><div><strong>' + good + "/" + n + "</strong><span>" + (mode === "type" ? "Named" : "First try") + "</span></div><div><strong>" + Math.round(pct * 100) + "%</strong><span>Score</span></div><div><strong>" + fmt(t) + "</strong><span>Time</span></div></div>" +
      (missed.length ? "<p><strong>To practice:</strong> " + missed.slice(0, 14).map(function (s) { return s.name + (mode === "capitals" ? " (" + s.cap + ")" : ""); }).join(", ") + (missed.length > 14 ? " and " + (missed.length - 14) + " more" : "") + "</p>" : "") +
      '<div class="acts">' + (missed.length ? '<button type="button" class="qb main" data-e="miss">Practice ' + (missed.length === 1 ? "this one" : "these " + missed.length) + "</button>" : "") + '<button type="button" class="qb' + (missed.length ? "" : " main") + '" data-e="again">Play again</button><button type="button" class="qb" data-e="share">Share result</button><button type="button" class="qb" data-e="map">See the map</button></div></div>';
    root.appendChild(el);
    el.addEventListener("click", function (e) {
      var x = e.target.closest("[data-e]"); if (!x) return; x = x.dataset.e;
      if (x === "miss") start(missed, true); else if (x === "again") start(); else if (x === "map") el.remove();
      else share(good, n, t, e.target.closest("button"));
    });
    el.querySelector("button").focus({ preventScroll: true });
    if (pct >= .9) { snd.win(); stars(); }
  }
  function stars() {
    for (var i = 0; i < 34; i++) {
      var s = document.createElement("i"); s.className = "star";
      s.style.cssText = "left:" + Math.random() * 100 + "%;background:" + ["#fff", "#f6bd35", "#e9625d", "#7cc4ec"][i % 4] + ";animation-duration:" + (1.8 + Math.random() * 1.8) + "s;animation-delay:" + Math.random() * .7 + "s";
      root.appendChild(s); setTimeout(function (x) { x.remove(); }, 4500, s);
    }
  }
  function share(good, n, t, btn) {
    var what = { find: "found", type: "named", capitals: "matched the capitals of", shapes: "knew the shapes of" }[mode];
    var text = "I " + what + " " + good + " of " + n + " US states in " + fmt(t) + ". Can you beat me?", url = location.origin + location.pathname;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) { navigator.share({ title: "50 States Quiz", text: text, url: url }).catch(function () { /* closed */ }); return; }
    var done = function () { btn.textContent = "Copied"; };
    if (navigator.clipboard) navigator.clipboard.writeText(text + " " + url).then(done, function () { prompt("Copy your result:", text + " " + url); });
    else prompt("Copy your result:", text + " " + url);
  }

  /* ---------- Zoom, drag and tap ---------- */
  var W = 975, H = 610, v = { x: 0, y: 0, k: 1 }, pts = {}, moved = 0, pinch = 0, down = null;
  function draw() {
    v.k = Math.min(6, Math.max(1, v.k)); var w = W / v.k, h = H / v.k;
    v.x = Math.min(W - w, Math.max(0, v.x)); v.y = Math.min(H - h, Math.max(0, v.y));
    map.setAttribute("viewBox", v.x.toFixed(1) + " " + v.y.toFixed(1) + " " + w.toFixed(1) + " " + h.toFixed(1));
    root.classList.toggle("zoomed", v.k > 1.01);
  }
  function resetZoom() {
    v = { x: 0, y: 0, k: 1 };
    var z = { Northeast: [562, 50, 2.350], Midwest: [380, 60, 1.700], South: [420, 200, 1.500], West: [0, 0, 1] }[$("qRegion").value];
    if (z && mode !== "shapes") v = { x: z[0], y: z[1], k: z[2] };
    draw();
  }
  function zoomAt(f, px, py) { var r = map.getBoundingClientRect(), fx = (px - r.left) / r.width, fy = (py - r.top) / r.height, ow = W / v.k, oh = H / v.k; v.k = Math.min(6, Math.max(1, v.k * f)); v.x += fx * (ow - W / v.k); v.y += fy * (oh - H / v.k); draw(); }
  $("qZoom").addEventListener("click", function (e) { var b = e.target.closest("[data-z]"); if (!b) return; var r = map.getBoundingClientRect(); zoomAt(b.dataset.z === "in" ? 1.600 : 1 / 1.600, r.left + r.width / 2, r.top + r.height / 2); });
  map.addEventListener("wheel", function (e) { if (!e.ctrlKey && v.k <= 1.01) return; e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.180 : 1 / 1.180, e.clientX, e.clientY); }, { passive: false });
  map.addEventListener("pointerdown", function (e) { pts[e.pointerId] = [e.clientX, e.clientY]; var n = Object.keys(pts).length; if (n === 1) { moved = 0; down = e.target; } pinch = 0; });
  window.addEventListener("pointermove", function (e) {
    var p = pts[e.pointerId]; if (!p) return;
    var ids = Object.keys(pts), r = map.getBoundingClientRect(), dx = e.clientX - p[0], dy = e.clientY - p[1];
    if (ids.length === 2) {
      pts[e.pointerId] = [e.clientX, e.clientY]; var a = pts[ids[0]], b = pts[ids[1]], dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoomAt(dist / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = dist; moved = 99;
    } else {
      moved += Math.abs(dx) + Math.abs(dy); pts[e.pointerId] = [e.clientX, e.clientY];
      if (v.k > 1.01 && moved > 7) { v.x -= dx / r.width * W / v.k; v.y -= dy / r.height * H / v.k; draw(); }
    }
  });
  ["pointerup", "pointercancel"].forEach(function (n) { window.addEventListener(n, function (e) { delete pts[e.pointerId]; pinch = 0; }); });
  function tap(e) { var s = e.target.closest && e.target.closest(".state"); if (!s || moved > 9 || s.classList.contains("dim")) return; pickState(s.dataset.s, e); }
  map.addEventListener("click", tap);
  $("qInset").addEventListener("click", function (e) { moved = 0; tap(e); });

  /* ---------- Buttons ---------- */
  root.querySelector(".q-tabs").addEventListener("click", function (e) { var b = e.target.closest("[data-mode]"); if (!b) return; mode = b.dataset.mode; start(); if (mode === "type" && matchMedia("(hover: hover)").matches) input.focus({ preventScroll: true }); });
  $("qRegion").addEventListener("change", function () { start(); });
  $("qNew").addEventListener("click", function () { start(); });
  function flags() { root.classList.toggle("no-borders", !mem.borders); $("qBorders").setAttribute("aria-pressed", mem.borders); $("qSound").setAttribute("aria-pressed", mem.sound); }
  $("qBorders").addEventListener("click", function () { mem.borders = !mem.borders; flags(); save(); });
  $("qSound").addEventListener("click", function () { mem.sound = !mem.sound; flags(); save(); if (mem.sound) snd.ok(); });
  $("qFull").addEventListener("click", function () {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (root.requestFullscreen) root.requestFullscreen().catch(function () { root.classList.toggle("pinned"); });
    else root.classList.toggle("pinned");
  });
  document.querySelectorAll("[data-play]").forEach(function (b) { b.addEventListener("click", function () { mode = b.dataset.play; start(); }); });
  clearInterval(tick); tick = setInterval(function () { if (mode !== "learn") $("qTime").textContent = fmt(elapsed()); }, 250);
  flags(); start();
  window.__quiz = { target: function () { return g && !g.done && cur() ? cur().a : null; }, state: function () { return g; } };
})();
