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
      doc.getElementById("docContents"),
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
      var cur = sidebar.querySelector('.side-group:not(.side-site-nav) a[aria-current="page"]') || sidebar.querySelector('a[aria-current="page"]');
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
    var current = sidebar.querySelector('.side-group:not(.side-site-nav) a[aria-current="page"]');
    if (current) {
      var box = sidebar.getBoundingClientRect();
      var at = current.getBoundingClientRect();
      if (at.top < box.top || at.bottom > box.bottom) {
        sidebar.scrollTop += at.top - box.top - box.height / 3;
      }
    }
  }

  /* One list of real section targets drives both the desktop rail and the
     compact Contents menu. Keep the active heading until the next reaches
     the sticky controls, even across a long listing or an anchor jump. */
  const sections = [];
  sidebar?.querySelectorAll('.toc-sub a[href^="#"]').forEach(link => {
    const heading = doc.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (heading) sections.push({heading, link});
  });
  if (sections.length) {
    const contents = doc.createElement("details"), summary = doc.createElement("summary");
    const title = doc.createElement("span"), nav = doc.createElement("nav");
    contents.id = "docContents";
    summary.append("Contents ", title);
    nav.setAttribute("aria-label", "On this page");
    for (const section of sections) {
      section.jump = section.link.cloneNode(true);
      nav.append(section.jump);
    }
    contents.append(summary, nav);
    doc.querySelector("header.top").after(contents);
    let active;
    function markSection() {
      const threshold = narrow.matches ? 124 : 86;
      let lo = 0, hi = sections.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (sections[mid].heading.getBoundingClientRect().top <= threshold) lo = mid + 1;
        else hi = mid;
      }
      const last = window.scrollY + innerHeight >= doc.documentElement.scrollHeight - 1;
      const next = last ? sections.at(-1) : sections[Math.max(0, lo - 1)];
      if (next === active) return;
      active?.link.removeAttribute("aria-current");
      active?.jump.removeAttribute("aria-current");
      active = next;
      active.link.setAttribute("aria-current", "location");
      active.jump.setAttribute("aria-current", "location");
      title.textContent = active.link.textContent;
    }
    markSection();
    window.addEventListener("scroll", markSection, {passive:true});
    window.addEventListener("resize", markSection);
    doc.fonts.ready.then(markSection);
    contents.addEventListener("toggle", () => {
      if (contents.open) nav.scrollTop = active.jump.offsetTop - nav.clientHeight / 3;
    });
    nav.addEventListener("click", e => {
      const link = e.target.closest("a");
      if (!link) return;
      contents.open = false;
      const heading = sections.find(s => s.jump === link).heading;
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
    });
    doc.addEventListener("keydown", e => {
      if (e.key !== "Escape" || !contents.open || e.defaultPrevented) return;
      contents.open = false;
      summary.focus({preventScroll:true});
    });
    const closeOutside = e => { if (!contents.contains(e.target)) contents.open = false; };
    doc.addEventListener("pointerdown", closeOutside);
    doc.addEventListener("focusin", closeOutside);
  }

  /* Keep a terminal command on one line. Show a cue only if more text lies
     beyond an edge, including after a tab switch or font load. */
  const commands = doc.querySelectorAll("main.doc .terminal pre");
  if (commands.length && "ResizeObserver" in window) {
    function cue(pre) {
      const more = pre.scrollLeft + pre.clientWidth < pre.scrollWidth - 1;
      const before = pre.scrollLeft > 1, block = pre.closest(".terminal");
      block.classList.toggle("more-right", more);
      block.classList.toggle("more-left", before);
      if (before || more) pre.tabIndex = 0;
      else pre.removeAttribute("tabindex");
    }
    const observer = new ResizeObserver(entries => entries.forEach(e => cue(e.target)));
    commands.forEach(pre => {
      observer.observe(pre);
      pre.addEventListener("scroll", () => cue(pre), {passive:true});
    });
    doc.fonts.ready.then(() => commands.forEach(cue));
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

/* A schematic beside the Store's adoption contract. The original guide is complete on its own. */
(() => {
  const section = document.getElementById('branches-pins-and-exact-version-forks');
  if (!section || location.pathname !== '/docs/place-store/') return;
  const figure = document.createElement('div');
  figure.className = 'branch-study';
  figure.innerHTML = `
    <div><div class="branch-tag">Interactive diagram · store.adopt</div>
      <h3>Adopt a branch</h3>
      <div class="options" role="group" aria-label="Change main after the fork">
        <button type="button">Leave main</button><button type="button">Write to main</button>
      </div>
      <p aria-live="polite"></p>
    </div>
    <div>
      <svg viewBox="0 0 365 172" aria-hidden="true">
        <path d="M20 50H100Q130 50 145 87T190 126H327"/>
        <text x="14" y="28">main</text><text x="185" y="157">try-reprice</text>
        <circle cx="90" cy="50" r="7"/><circle cx="215" cy="126" r="7"/><circle cx="327" cy="126" r="7"/>
        <g><path d="M100 50H327"/><circle class="new-order" cx="327" cy="50" r="7"/>
          <text x="226" y="28">new order</text><path d="M327 68V108" stroke-dasharray="3 4"/>
          <path class="new-order" d="M320 81l14 14m-14 0 14-14"/></g>
        <g><path d="M100 50H278Q327 50 327 112M319 104l8 8 8-8" stroke-dasharray="4 3"/>
          <text x="198" y="28">fast-forward</text></g>
      </svg><output></output>
    </div>`;
  const [leave, write] = figure.querySelectorAll('button');
  const [blocked, allowed] = figure.querySelectorAll('g');
  function choose(moved) {
    leave.setAttribute('aria-pressed', String(!moved));
    write.setAttribute('aria-pressed', String(moved));
    blocked.setAttribute('display', moved ? 'inline' : 'none');
    allowed.setAttribute('display', moved ? 'none' : 'inline');
    figure.querySelector('p').textContent = moved
      ? 'An order landed on main while you changed prices on the branch. The Store refuses to discard that order.'
      : 'Main has stayed put since the fork. The Store can advance it to the new price list in one step.';
    figure.querySelector('output').textContent = moved ? 'Diverged(branch)' : 'Main advances to try-reprice';
  }
  leave.addEventListener('click', () => choose(false));
  write.addEventListener('click', () => choose(true));
  choose(true);
  section.after(figure);
})();
