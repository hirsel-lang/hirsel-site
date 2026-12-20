/* Docs pages: the navigation drawer, the section scroll-spy, the current page in the
   sidebar, and the std module filter. Pages render complete without this script. */
(function () {
  "use strict";
  var doc = document;
  var sidebar = doc.getElementById("sidebar");

  /* Rocket copy buttons and the replay link share denial recovery. Keep the
     original control focused, so another press retries the same action. */
  let manual;
  const copied = new WeakMap();
  function dismissCopy() {
    if (!manual) return;
    manual.note.remove();
    manual.button.removeAttribute("aria-describedby");
    manual.mark("idle");
    manual = null;
  }
  doc.addEventListener("hirsel:copy", async function (event) {
    const button = event.target;
    const {fromCode, text, mark} = event.detail;
    const code = button.closest(".code-block")?.querySelector("pre code");
    const raw = fromCode ? code.innerText : text;
    const value = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
    clearTimeout(copied.get(button));
    dismissCopy();
    try {
      await navigator.clipboard.writeText(value);
      mark("copied");
      copied.set(button, setTimeout(() => mark("idle"), 1600));
      return;
    } catch {
      // The Clipboard API can be missing or denied. Select the same bytes.
    }
    if (!button.isConnected) return;
    dismissCopy();
    const note = doc.createElement("div"), instructions = doc.createElement("span");
    instructions.id = "copy-instructions";
    instructions.setAttribute("role", "status");
    note.className = "copy-help";
    note.append(instructions);
    const bar = button.closest(".code-bar");
    let source = code;
    if (bar && code && code.innerText === value) {
      bar.after(note);
    } else {
      source = doc.createElement("pre");
      source.textContent = value;
      note.classList.add("copy-panel");
      const retry = doc.createElement("button");
      retry.type = "button";
      retry.textContent = "Retry copy";
      retry.addEventListener("click", () => { button.focus({preventScroll:true}); button.click(); });
      note.append(source, retry);
      doc.body.append(note);
    }
    const close = doc.createElement("button");
    close.type = "button";
    close.textContent = "Dismiss";
    close.addEventListener("click", () => { dismissCopy(); button.focus({preventScroll:true}); });
    note.append(close);
    manual = {note, button, mark};
    mark("failed");
    button.setAttribute("aria-describedby", instructions.id);
    instructions.textContent = "Text selected. Press Ctrl+C or Cmd+C, or touch and hold the text and choose Copy.";
    const range = doc.createRange();
    range.selectNodeContents(source);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  doc.addEventListener("keydown", event => {
    if (manual && event.key === "Escape") {
      event.preventDefault();
      dismissCopy();
    }
  });

  /* ---- Drawer (narrow screens) ---------------------------------------------------------- */
  var backdrop = doc.getElementById("backdrop");
  var closeBtn = doc.getElementById("drawerClose");
  var openers = [doc.getElementById("menuBtn")].filter(Boolean);
  var opener = null;
  var narrow = window.matchMedia("(max-width: 960px)");

  function outside() {
    return [
      doc.querySelector("header.top"),
      doc.getElementById("content"),
      doc.getElementById("heroStage"),
      doc.getElementById("hero"),
      doc.getElementById("proofs"),
      doc.getElementById("about"),
      doc.getElementById("homeFooter"),
    ].filter(Boolean);
  }
  function isOpen() {
    return !!sidebar && sidebar.classList.contains("open");
  }
  function setOpen(open, restore) {
    if (!sidebar) return;
    sidebar.classList.toggle("open", open);
    if (backdrop) backdrop.classList.toggle("open", open);
    openers.forEach(function (b) { b.setAttribute("aria-expanded", open ? "true" : "false"); });
    outside().forEach(function (el) { el.inert = open; });
    if (open) {
      var cur = sidebar.querySelector('a[aria-current="page"]');
      (cur || closeBtn || sidebar).focus();
    } else if (restore && opener && opener.focus) {
      opener.focus();
    }
    if (!open) opener = null;
  }
  openers.forEach(function (b) {
    b.addEventListener("click", function () {
      if (isOpen()) { setOpen(false, true); return; }
      opener = b;
      setOpen(true, false);
    });
  });
  if (closeBtn) closeBtn.addEventListener("click", function () { setOpen(false, true); });
  if (backdrop) backdrop.addEventListener("click", function () { setOpen(false, true); });
  if (sidebar) {
    sidebar.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href]");
      if (a && isOpen()) setOpen(false, false);
    });
  }
  doc.addEventListener("keydown", function (e) {
    if (e.defaultPrevented || e.key !== "Escape" || !isOpen()) return;
    var palette = doc.getElementById("cmdk");
    if (palette && palette.open) return;
    e.preventDefault();
    setOpen(false, true);
  });
  var onWidth = function () { if (!narrow.matches && isOpen()) setOpen(false, false); };
  if (narrow.addEventListener) narrow.addEventListener("change", onWidth);
  else if (narrow.addListener) narrow.addListener(onWidth);

  /* ---- The current page in the sidebar --------------------------------------------------- */
  if (sidebar) {
    var current = sidebar.querySelector('a[aria-current="page"]');
    if (current) {
      var box = sidebar.getBoundingClientRect();
      var at = current.getBoundingClientRect();
      if (at.top < box.top || at.bottom > box.bottom) {
        sidebar.scrollTop += at.top - box.top - box.height / 3;
      }
    }
  }

  /* ---- Scroll-spy over the current page's sections ---------------------------------------- */
  var links = sidebar ? Array.prototype.slice.call(sidebar.querySelectorAll('.toc-sub a[href^="#"]')) : [];
  var targets = [];
  links.forEach(function (a) {
    var id = decodeURIComponent(a.getAttribute("href").slice(1));
    var el = doc.getElementById(id);
    if (el) targets.push({ el: el, link: a });
  });
  if (targets.length && "IntersectionObserver" in window) {
    var visible = new Set();
    var mark = function () {
      var pick = null;
      for (var i = 0; i < targets.length; i++) {
        if (visible.has(targets[i].el)) { pick = targets[i]; break; }
      }
      if (!pick) {
        for (var j = targets.length - 1; j >= 0; j--) {
          if (targets[j].el.getBoundingClientRect().top < 120) { pick = targets[j]; break; }
        }
      }
      targets.forEach(function (t) {
        if (t === pick) t.link.setAttribute("aria-current", "location");
        else t.link.removeAttribute("aria-current");
      });
    };
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) visible.add(en.target); else visible.delete(en.target);
      });
      mark();
    }, { rootMargin: "-72px 0px -60% 0px" });
    targets.forEach(function (t) { io.observe(t.el); });
  }

  /* ---- Std module filter ----------------------------------------------------------------- */
  var filter = doc.getElementById("stdFilter");
  var table = doc.getElementById("stdTable");
  if (filter && table) {
    var pills = doc.getElementById("stdFilters");
    var count = doc.getElementById("stdCount");
    var empty = doc.getElementById("stdEmpty");
    var rows = Array.prototype.slice.call(table.tBodies[0].rows).map(function (tr) {
      return { tr: tr, text: (tr.textContent + " " + (tr.getAttribute("data-ops") || "")).toLowerCase(), ext: tr.getAttribute("data-ext") === "yes" };
    });
    var only = "all";
    var apply = function () {
      var q = filter.value.trim().toLowerCase().replace(/^std\./, "");
      var shown = 0;
      rows.forEach(function (r) {
        var hit = (only === "all" || r.ext) && (!q || r.text.indexOf(q) >= 0);
        r.tr.hidden = !hit;
        if (hit) shown++;
      });
      if (count) {
        count.textContent = shown === rows.length ? rows.length + " modules" : shown + " of " + rows.length + " modules";
      }
      if (empty) empty.hidden = shown !== 0;
    };
    filter.hidden = false;
    if (pills) {
      pills.hidden = false;
      pills.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("button[data-filter]");
        if (!b) return;
        only = b.getAttribute("data-filter");
        pills.querySelectorAll("button[data-filter]").forEach(function (x) {
          x.setAttribute("aria-pressed", x === b ? "true" : "false");
        });
        apply();
      });
    }
    filter.addEventListener("input", apply);
  }

  /* ---- Install selector (/docs/install/) -------------------------------------------------- */
  /* site.css already shows the cell for the checked radios. This adds what CSS cannot: the
     impossible pair (x86-64 on macOS) is disabled, options that lead to an unavailable cell are
     marked, a signed pointer past its expiry on this clock turns its cell unavailable, and each
     change is announced. */
  var im = doc.querySelector("[data-im]");
  if (im) {
    var dims = ["build", "os", "arch", "method"];
    var imStatus = im.querySelector("[data-im-status]");
    var cells = Array.prototype.slice.call(im.querySelectorAll(".im-cell"));
    var radios = Array.prototype.slice.call(im.querySelectorAll(".im-radio"));
    var x64 = doc.getElementById("im-arch-x64");
    var arm64 = doc.getElementById("im-arch-arm64");
    var picked = function () {
      var sel = {};
      dims.forEach(function (d) {
        var r = im.querySelector('input[name="im-' + d + '"]:checked');
        sel[d] = r ? r.value : "";
      });
      return sel;
    };
    var cellFor = function (sel) {
      for (var i = 0; i < cells.length; i++) {
        var c = cells[i], all = true;
        for (var k = 0; k < dims.length; k++) {
          if (!c.classList.contains("p-" + dims[k] + "-" + sel[dims[k]])) { all = false; break; }
        }
        if (all) return c;
      }
      return null;
    };
    var expire = function (c) {
      var until = Date.parse(c.getAttribute("data-valid-until") || "");
      if (isNaN(until) || Date.now() < until) return;
      c.setAttribute("data-available", "false");
      var live = c.querySelector("[data-im-live]");
      var gone = c.querySelector("[data-im-expired]");
      var head = c.querySelector(".im-h-txt");
      if (live) live.hidden = true;
      if (gone) gone.hidden = false;
      if (head) head.textContent = "Not available";
    };
    var update = function (announce) {
      var sel = picked();
      if (x64 && arm64) {
        x64.disabled = sel.os === "macos";
        x64.title = x64.disabled ? "macOS builds target Apple Silicon only" : "";
        if (x64.disabled && x64.checked) { arm64.checked = true; sel.arch = "arm64"; }
      }
      var cur = cellFor(sel);
      cells.forEach(function (c) { c.hidden = c !== cur; });
      radios.forEach(function (r) {
        var alt = {};
        dims.forEach(function (d) { alt[d] = sel[d]; });
        alt[r.name.slice(3)] = r.value;
        var c = cellFor(alt);
        var lbl = r.nextElementSibling;
        if (lbl) lbl.classList.toggle("is-off", !r.disabled && !!c && c.getAttribute("data-available") !== "true");
      });
      if (announce && imStatus && cur) {
        var ok = cur.getAttribute("data-available") === "true";
        imStatus.textContent = cur.getAttribute("data-label") + ": " +
          (ok ? "installs " + cur.getAttribute("data-tag") : "not available");
      }
    };
    /* Start on the visitor's own OS: the server defaults to the Linux pre-release tarball,
       while macOS visitors switch to the shell installer (when available). Phones and tablets keep the default. */
    var nav = window.navigator;
    var plat = (nav.userAgentData && nav.userAgentData.platform) || nav.platform || "";
    var own = /^mac/i.test(plat) && !(nav.maxTouchPoints > 1) ? "macos" : /^win/i.test(plat) ? "wsl" : "";
    var ownRadio = own && doc.getElementById("im-os-" + own);
    if (ownRadio) ownRadio.checked = true;
    if (own === "macos") {
      var shRadio = doc.getElementById("im-method-shell");
      if (shRadio) shRadio.checked = true;
    }
    cells.forEach(expire);
    im.addEventListener("change", function () { update(true); });
    window.addEventListener("pageshow", function () { update(false); });
    update(false);
  }
})();
