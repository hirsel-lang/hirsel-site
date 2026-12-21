/* Site search: owns the server-rendered dialog#cmdk. The scorer is the former
   src/search.hirsel score_entry and split_words, weight for weight. Rows are built with
   createElement and textContent only. */
(function () {
  "use strict";
  var doc = document;
  var dlg = doc.getElementById("cmdk");
  if (!dlg || typeof dlg.showModal !== "function") return;
  var input = doc.getElementById("cmdkInput");
  var list = doc.getElementById("cmdk-list");
  var label = doc.getElementById("cmdk-label");
  var none = doc.getElementById("cmdk-none");
  var live = doc.getElementById("cmdkLive");
  var pills = doc.getElementById("cmdkPills");
  var closeBtn = doc.getElementById("cmdkClose");
  var indexUrl = dlg.getAttribute("data-index");
  var triggers = Array.prototype.slice.call(doc.querySelectorAll("[data-search-open]"));
  var jumps = Array.prototype.slice.call(list.children);

  var MAX = 40;
  var KIND = { docs: "Docs", std: "Std", spec: "Spec", blog: "Blog", gallery: "Gallery" };
  var index = null;
  var loading = null;
  var failed = false;
  var cat = "all";
  var active = 0;
  var opener = null;
  var typeTimer = 0;
  var liveTimer = 0;
  var slowTimer = 0;

  /* ---- Index ------------------------------------------------------------------------------ */
  function load() {
    if (index || loading) return loading;
    failed = false;
    loading = fetch(indexUrl, { credentials: "same-origin" })
      .then(function (r) {
        if (!r.ok) throw new Error("status " + r.status);
        return r.json();
      })
      .then(function (data) {
        if (!data || data.v !== 2 || !Array.isArray(data.p) || !Array.isArray(data.e)) {
          throw new Error("index version");
        }
        index = prepare(data);
      })
      .catch(function () { failed = true; })
      .then(function () {
        loading = null;
        clearTimeout(slowTimer);
        if (dlg.open) render();
      });
    return loading;
  }

  function prepare(data) {
    // On the homepage the feature explorer shares this search and its keyboard shortcut.
    var tiles = window.HIRSEL_TILES;
    if (tiles) {
      var start = data.p.length;
      tiles.chapters.forEach(function (chapter) {
        data.p.push(["/", chapter.name, "gallery", "Features"]);
      });
      tiles.cards.forEach(function (card) {
        var topics = tiles.chapters.filter(function (chapter, i) {
          return card.ch === i || chapter.also.includes(card.n);
        }).map(function (chapter) { return chapter.name; });
        var terms = String(card.n).padStart(3, "0") + " " + card.detail + " " + topics.join(" ");
        data.e.push([start + card.ch, "tile/" + card.id, card.title, card.what, terms, 0, "", ""]);
      });
    }
    var pages = data.p.map(function (p) {
      return { url: p[0], title: p[1], cat: p[2], crumb: p[3], ops: [] };
    });
    // The operation anchors also supply each module's search terms. Frozen v2
    // editions can carry explicit symbols, module terms and complete signatures.
    data.e.forEach(function (e) {
      if (e[5] === 1 && e[1].startsWith("op-")) pages[e[0]].ops.push(e[1].slice(3));
    });
    var entries = data.e.map(function (e, i) {
      var page = pages[e[0]];
      var code = (e[5] & 1) !== 0;
      var excerpt = e[3];
      var symbol = e[7];
      var terms = e[4];
      if (code && e[1].startsWith("op-")) {
        symbol = symbol || e[1].slice(3);
        if (!excerpt.startsWith(symbol)) excerpt = symbol + excerpt;
      }
      if (e[5] === 3 && !terms) terms = page.ops.join(" ");
      return {
        order: i,
        page: page,
        url: page.url + (e[1] ? "#" + e[1] : ""),
        title: e[2],
        excerpt: excerpt,
        code: code,
        top: (e[5] & 2) !== 0,
        rule: e[6],
        crumb: page.crumb + (e[1] && !code ? " › " + page.title : ""),
        l: {
          title: e[2].toLowerCase(),
          excerpt: excerpt.toLowerCase(),
          terms: terms.toLowerCase(),
          crumb: page.crumb.toLowerCase(),
          rule: e[6].toLowerCase(),
          sym: symbol.toLowerCase(),
          url: page.url
        }
      };
    });
    return { entries: entries };
  }

  /* ---- Ranking ---------------------------------------------------------------------------- */
  function splitWords(q) {
    return q.split(/[ \t]+/).filter(Boolean).map(function (w) {
      return w.indexOf("std.") === 0 && w.length > 4 ? w.slice(4) : w;
    });
  }

  function score(e, q, terms) {
    var l = e.l;
    var total = 0;
    if (l.rule && l.rule === q) total += 1000;
    else if (l.rule && l.rule.indexOf(q) === 0) total += 160;
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i];
      var best = 0;
      if (l.sym === t) best = 70;
      else if (l.title === t) best = 60;
      else if (l.title.indexOf(t) === 0) best = 40;
      else if (l.title.indexOf(t) >= 0) best = 26;
      else if (l.terms && l.terms.indexOf(t) >= 0) best = 16;
      else if (l.excerpt.indexOf(t) >= 0) best = 8;
      else if (l.crumb.indexOf(t) >= 0) best = 6;
      else if (l.url.indexOf(t) >= 0) best = 4;
      if (best === 0) return 0;
      total += best;
    }
    if (l.title === q) total += 50;
    else if (l.title.indexOf(q) === 0) total += 20;
    if (e.top) total += 6;
    return total;
  }

  /* ---- Rows ------------------------------------------------------------------------------- */
  function span(cls, text) {
    var s = doc.createElement("span");
    s.className = cls;
    if (text) s.textContent = text;
    return s;
  }

  function marked(el, text, terms) {
    var lower = text.toLowerCase();
    var i = 0;
    while (i < text.length) {
      var at = -1;
      var len = 0;
      for (var k = 0; k < terms.length; k++) {
        var j = lower.indexOf(terms[k], i);
        if (j >= 0 && (at < 0 || j < at || (j === at && terms[k].length > len))) {
          at = j;
          len = terms[k].length;
        }
      }
      if (at < 0 || len === 0) {
        el.appendChild(doc.createTextNode(text.slice(i)));
        return;
      }
      if (at > i) el.appendChild(doc.createTextNode(text.slice(i, at)));
      var m = doc.createElement("mark");
      m.textContent = text.slice(at, at + len);
      el.appendChild(m);
      i = at + len;
    }
  }

  function row(e, n, terms) {
    var a = doc.createElement("a");
    a.className = "cmdk-opt";
    a.id = "cmdk-o-" + n;
    a.setAttribute("role", "option");
    a.tabIndex = -1;
    a.href = e.url;
    var kind = e.rule ? "rule" : e.page.cat;
    var k = span("cmdk-k " + kind, e.rule ? "Rule" : KIND[e.page.cat] || "Docs");
    var m = span("cmdk-m");
    var t = span(e.code ? "cmdk-t code" : "cmdk-t");
    marked(t, e.title, terms);
    m.appendChild(t);
    if (e.excerpt) m.appendChild(span(e.code ? "cmdk-d code" : "cmdk-d", e.excerpt));
    if (e.crumb) m.appendChild(span("cmdk-c", e.crumb));
    var g = span("cmdk-g", "↵");
    g.setAttribute("aria-hidden", "true");
    a.appendChild(k);
    a.appendChild(m);
    a.appendChild(g);
    return a;
  }

  function bold(text) {
    var b = doc.createElement("b");
    b.textContent = text;
    return b;
  }

  /* ---- Render ----------------------------------------------------------------------------- */
  function clearNone() {
    none.hidden = true;
    none.textContent = "";
  }

  function setLabel(text) {
    label.textContent = text;
    clearTimeout(liveTimer);
    liveTimer = setTimeout(function () { live.textContent = text; }, 400);
  }

  function showJumps() {
    list.textContent = "";
    jumps.forEach(function (j) { list.appendChild(j); });
    setLabel("Quick jumps");
  }

  function showFailure() {
    list.textContent = "";
    setLabel("Search could not load");
    none.hidden = false;
    none.textContent = "Search could not load. Check your connection and try again. ";
    var retry = doc.createElement("button");
    retry.type = "button";
    retry.className = "cmdk-retry";
    retry.textContent = "Try again";
    retry.addEventListener("click", function () {
      failed = false;
      render();
      input.focus();
    });
    none.appendChild(retry);
  }

  function render() {
    var raw = input.value.trim();
    var q = raw.toLowerCase();
    active = 0;
    clearNone();
    if (!q && cat === "all") {
      showJumps();
      select();
      return;
    }
    if (!index) {
      if (failed) {
        showFailure();
        select();
        return;
      }
      load();
      showJumps();
      clearTimeout(slowTimer);
      slowTimer = setTimeout(function () {
        if (!index && !failed && dlg.open) setLabel("Loading the index");
      }, 150);
      select();
      return;
    }
    var hits = [];
    var terms = [];
    if (!q) {
      index.entries.forEach(function (e) {
        if (e.top && e.page.cat === cat) hits.push(e);
      });
    } else {
      terms = splitWords(q);
      var scored = [];
      index.entries.forEach(function (e) {
        if (cat !== "all" && e.page.cat !== cat) return;
        var s = score(e, q, terms);
        if (s > 0) scored.push([s, e]);
      });
      scored.sort(function (x, y) { return y[0] - x[0] || x[1].order - y[1].order; });
      hits = scored.map(function (h) { return h[1]; });
    }
    var total = hits.length;
    list.textContent = "";
    hits.slice(0, MAX).forEach(function (e, n) { list.appendChild(row(e, n, terms)); });
    if (!q) setLabel("Browse " + cat);
    else if (total > MAX) setLabel("Top " + MAX + " of " + total);
    else setLabel(total + (total === 1 ? " result" : " results"));
    if (total === 0 && q) {
      none.hidden = false;
      none.appendChild(doc.createTextNode("No results for "));
      none.appendChild(bold(raw));
      none.appendChild(doc.createTextNode(". Try a rule ID such as "));
      none.appendChild(bold("OWN-8"));
      none.appendChild(doc.createTextNode(" or a module such as "));
      none.appendChild(bold("wsock"));
      none.appendChild(doc.createTextNode("."));
    }
    select();
  }

  function options() {
    return list.querySelectorAll(".cmdk-opt");
  }

  function select() {
    var opts = options();
    if (active >= opts.length) active = 0;
    for (var i = 0; i < opts.length; i++) {
      opts[i].setAttribute("aria-selected", i === active ? "true" : "false");
    }
    if (opts[active]) {
      input.setAttribute("aria-activedescendant", opts[active].id);
      opts[active].scrollIntoView({ block: "nearest" });
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  /* ---- Actions ---------------------------------------------------------------------------- */
  function activate(opt, newTab) {
    if (!opt) return;
    var href = opt.getAttribute("href");
    if (!href) return;
    if (newTab) {
      window.open(href, "_blank", "noopener");
      return;
    }
    close();
    window.location.assign(href);
  }

  function setCat(next) {
    cat = next;
    pills.querySelectorAll("button[data-cat]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-cat") === cat ? "true" : "false");
    });
    render();
  }

  function stepCat(delta) {
    var keys = Array.prototype.map.call(pills.querySelectorAll("button[data-cat]"), function (b) {
      return b.getAttribute("data-cat");
    });
    var at = keys.indexOf(cat);
    setCat(keys[(at + delta + keys.length) % keys.length]);
  }

  /* ---- Open and close --------------------------------------------------------------------- */
  function open() {
    if (dlg.open) return;
    opener = doc.activeElement;
    dlg.showModal();
    doc.documentElement.classList.add("cmdk-on");
    input.select();
    render();
    load();
  }

  function close() {
    if (dlg.open) dlg.close();
  }

  dlg.addEventListener("close", function () {
    doc.documentElement.classList.remove("cmdk-on");
    clearTimeout(slowTimer);
    if (opener && opener.focus) opener.focus();
    opener = null;
  });
  dlg.addEventListener("click", function (e) {
    if (e.target === dlg) {
      close();
      return;
    }
    var opt = e.target.closest && e.target.closest(".cmdk-opt");
    if (!opt) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    close();
  });
  closeBtn.addEventListener("click", close);
  pills.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button[data-cat]");
    if (!b) return;
    setCat(b.getAttribute("data-cat"));
    input.focus();
  });
  input.addEventListener("input", function () {
    clearTimeout(typeTimer);
    typeTimer = setTimeout(render, 60);
  });
  dlg.addEventListener("keydown", function (e) {
    // A native search input otherwise consumes the first Escape to clear its text.
    if (e.key === "Escape" && !e.isComposing) {
      e.preventDefault();
      close();
      return;
    }
    if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      stepCat(e.key === "ArrowDown" ? 1 : -1);
    }
  });
  input.addEventListener("keydown", function (e) {
    var opts = options();
    if (e.altKey) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!opts.length) return;
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length;
      select();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      clearTimeout(typeTimer);
      activate(opts[active], e.metaKey || e.ctrlKey);
    }
  });

  function editable(el) {
    if (!el) return false;
    var tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
  }

  doc.addEventListener("keydown", function (e) {
    if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      if (dlg.open) close(); else open();
      return;
    }
    if (e.key === "/" && !dlg.open && !e.metaKey && !e.ctrlKey && !e.altKey && !editable(doc.activeElement)) {
      e.preventDefault();
      open();
    }
  });

  /* ---- Trigger ---------------------------------------------------------------------------- */
  var apple = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || "");
  triggers.forEach(function (t) {
    var kbd = t.querySelector("kbd");
    if (kbd && apple) kbd.textContent = "⌘K";
    t.addEventListener("pointerenter", load, { once: true });
    t.addEventListener("focus", load, { once: true });
    t.addEventListener("click", open);
    t.hidden = false;
  });
})();
