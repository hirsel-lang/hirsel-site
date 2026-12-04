/* Docs pages: the navigation drawer, the section scroll-spy, the current page in the
   sidebar, and the std module filter. Pages render complete without this script. */
(function () {
  "use strict";
  var doc = document;
  var sidebar = doc.getElementById("sidebar");

  /* ---- Drawer (narrow screens) ---------------------------------------------------------- */
  var backdrop = doc.getElementById("backdrop");
  var closeBtn = doc.getElementById("drawerClose");
  var openers = [doc.getElementById("menuBtn"), doc.getElementById("locStrip")].filter(Boolean);
  var opener = null;
  var narrow = window.matchMedia("(max-width: 960px)");

  function outside() {
    return [doc.querySelector("header.top"), doc.getElementById("locStrip"), doc.getElementById("content")]
      .filter(Boolean);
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
    if (e.key !== "Escape" || !isOpen()) return;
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
})();
