// Tour of Hirsel: runs the editor text on the live evaluator named by #tour[data-eval].
// Every server string (diagnostics, causes, output) is untrusted and enters the page as text only.
(() => {
  "use strict";
  const DONE_KEY = "hirsel-tour-done";
  const TIMEOUT_MS = 30000;
  const SLOW_MS = 1200;

  const readDone = () => {
    try {
      const v = JSON.parse(localStorage.getItem(DONE_KEY) || "[]");
      return new Set(Array.isArray(v) ? v.filter((n) => Number.isInteger(n)) : []);
    } catch (_) {
      return new Set();
    }
  };
  const markDone = (n) => {
    const s = readDone();
    s.add(n);
    try {
      localStorage.setItem(DONE_KEY, JSON.stringify([...s].sort((a, b) => a - b)));
    } catch (_) {}
    paintDone(s);
  };
  const paintDone = (s) => {
    for (const el of document.querySelectorAll(".tour-stop[data-ch], .tour-card[data-ch]")) {
      el.classList.toggle("is-done", s.has(Number(el.dataset.ch)));
    }
  };
  paintDone(readDone());

  const root = document.getElementById("tour");
  if (!root) return;

  const chapter = Number(root.dataset.chapter);
  const evalUrl = root.dataset.eval;
  const code = document.getElementById("tourCode");
  const gutter = document.getElementById("tourGutter");
  const run = document.getElementById("tourRun");
  const reset = document.getElementById("tourReset");
  const use = document.getElementById("tourUse");
  const out = document.getElementById("tourOut");
  const receipt = document.getElementById("tourReceipt");
  const pass = document.getElementById("tourPass");
  const keys = document.getElementById("tourKeys");
  const state = document.getElementById("tourState");
  const starter = code.defaultValue;
  const staticReceipt = receipt.textContent;

  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  keys.textContent = "";
  const k1 = document.createElement("kbd");
  k1.textContent = mac ? "⌘" : "Ctrl";
  const k2 = document.createElement("kbd");
  k2.textContent = "Enter";
  keys.append(k1, " + ", k2, " runs");

  let revision = 0; // bumped on every edit, reset and solution swap
  let inflight = null; // {rev, ctrl, slow, hard}
  let shown = -1; // revision the visible result belongs to

  const fmt = (n) => Number(n).toLocaleString("en-US");
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = String(text);
    return e;
  };

  // ---- gutter -------------------------------------------------------------------------------
  let lines = 0;
  const syncGutter = () => {
    const n = code.value.split("\n").length;
    if (n !== lines) {
      lines = n;
      let s = "1";
      for (let i = 2; i <= n; i++) s += "\n" + i;
      gutter.textContent = s;
    }
    gutter.scrollTop = code.scrollTop;
  };
  code.addEventListener("scroll", () => {
    gutter.scrollTop = code.scrollTop;
  });

  // ---- result rendering ---------------------------------------------------------------------
  const setState = (text, kind) => {
    state.textContent = text;
    state.className = "te-state" + (kind ? " is-" + kind : "");
  };

  const showCard = (kind, head, build) => {
    const card = el("div", "to-card is-" + kind);
    card.append(el("p", "to-head", head));
    if (build) build(card);
    out.replaceChildren(card);
    out.classList.remove("is-stale");
  };

  // 1-based Unicode scalar line/col -> UTF-16 offset into the textarea value.
  const offsetOf = (text, line, col) => {
    let i = 0;
    for (let l = 1; l < line; l++) {
      const nl = text.indexOf("\n", i);
      if (nl < 0) return text.length;
      i = nl + 1;
    }
    for (let c = 1; c < col && i < text.length && text[i] !== "\n"; c++) {
      const cp = text.codePointAt(i);
      i += cp > 0xffff ? 2 : 1;
    }
    return i;
  };
  const selectAt = (line, col) => {
    const text = code.value;
    const start = offsetOf(text, line, col);
    let end = start;
    const word = /[\p{L}\p{N}_]/u;
    while (end < text.length && word.test(text[end])) end++;
    if (end === start && end < text.length && text[end] !== "\n") end++;
    code.focus();
    code.setSelectionRange(start, end);
    // Bring the line into view: ~line-height per line.
    const lh = parseFloat(getComputedStyle(code).lineHeight) || 20;
    const top = (line - 1) * lh;
    if (top < code.scrollTop || top > code.scrollTop + code.clientHeight - lh) {
      code.scrollTop = Math.max(0, top - code.clientHeight / 3);
    }
  };

  const diagList = (card, diags, dropped) => {
    const ol = el("ol", "to-diags");
    for (const d of diags) {
      const li = el("li", "to-diag");
      const hasAt = Number.isInteger(d.line) && d.line > 0 && Number.isInteger(d.col) && d.col > 0;
      const row = hasAt ? el("button", "to-jump") : el("div", "to-row");
      if (hasAt) {
        row.type = "button";
        row.addEventListener("click", () => selectAt(d.line, d.col));
        row.setAttribute("aria-label", `${d.code || "Diagnostic"} at line ${d.line}, column ${d.col}: select in editor`);
      }
      row.append(el("span", "to-code", d.code || "ERROR"));
      if (hasAt) row.append(el("span", "to-at", `${d.line}:${d.col}`));
      row.append(el("span", "to-msg", d.message || ""));
      li.append(row);
      if (d.hint) li.append(el("p", "to-hint", d.hint));
      ol.append(li);
    }
    card.append(ol);
    if (dropped > 0) card.append(el("p", "to-note", `${fmt(dropped)} more not shown`));
  };

  const limitsLine = (r) =>
    `${fmt(r.step_limit)}-step limit · ${fmt(r.byte_limit)}-byte limit`;

  const setReceipt = (parts) => {
    receipt.replaceChildren();
    parts.forEach((p, i) => {
      if (i) receipt.append(el("span", "tr-sep", " · "));
      receipt.append(el("span", p.strong ? "tr-strong" : null, p.text));
    });
  };

  const executedReceipt = (r, extra) => {
    const parts = [
      { text: `Checked and run by Hirsel ${r.engine || "compiler.evaluate"}`, strong: true },
      { text: `${fmt(r.guest_grants ?? 0)} guest grants` },
      { text: "0 containers per run" },
      { text: limitsLine(r) },
    ];
    if (extra) parts.push({ text: extra });
    setReceipt(parts);
  };

  const render = (status, body, retryAfter) => {
    pass.hidden = true;
    if (status === 429) {
      const s = Number.parseInt(retryAfter, 10);
      setState("Rate limited", "warn");
      showCard("warn", "Too many runs in a row", (c) =>
        c.append(el("p", "to-note", Number.isFinite(s) && s > 0
          ? `The evaluator takes a few runs at a time. Try again in ${s} second${s === 1 ? "" : "s"}.`
          : "The evaluator takes a few runs at a time. Try again shortly.")));
      receipt.textContent = staticReceipt;
      return;
    }
    if (status === 503) {
      setState("Busy", "warn");
      showCard("warn", "The evaluator is busy", (c) =>
        c.append(el("p", "to-note", "It runs one program at a time and another run is in progress, or it is still starting. Press Run again in a moment.")));
      receipt.textContent = staticReceipt;
      return;
    }
    if (status !== 200 || !body || typeof body !== "object" || !("stage" in body)) {
      setState("Not run", "warn");
      const why = body && typeof body.error === "string" ? body.error : `HTTP ${status}`;
      showCard("warn", "The evaluator did not run this", (c) =>
        c.append(el("p", "to-note", `It answered ${why}. Your code is unchanged; try Run again.`)));
      receipt.textContent = staticReceipt;
      return;
    }
    const r = body.engine_receipt || {};
    const diags = Array.isArray(body.diagnostics) ? body.diagnostics : [];
    const dropped = Number(body.diagnostics_dropped) || 0;
    const first = diags[0] || {};
    if (body.ok && body.stage === "pass") {
      setState("Passed", "ok");
      showCard("ok", "Pass", (c) => {
        const p = el("p", "to-out");
        p.append("solve(", el("code", null, r.input ?? ""), ") returned ", el("code", null, body.output ?? ""));
        c.append(p);
      });
      executedReceipt(r);
      pass.hidden = false;
      markDone(chapter);
      return;
    }
    if (body.stage === "compile") {
      setState("Refused", "err");
      showCard("err", diags.length === 1 ? "Hirsel refused this program" : `Hirsel refused this program (${fmt(diags.length + dropped)} diagnostics)`, (c) => diagList(c, diags, dropped));
      setReceipt([{ text: "Checked by Hirsel", strong: true }, { text: "not run" }]);
      return;
    }
    if (body.stage === "limit") {
      if (first.code === "GUEST_STEP_LIMIT" || first.code === "GUEST_BYTE_LIMIT") {
        const steps = first.code === "GUEST_STEP_LIMIT";
        const at = steps ? r.step_limit : r.byte_limit;
        setState("Stopped", "err");
        showCard("err", steps ? `Step limit reached at ${fmt(at)}` : `Byte limit reached at ${fmt(at)}`, (c) => diagList(c, diags, dropped));
        executedReceipt(r);
        return;
      }
      setState("Stopped", "warn");
      showCard("warn", "The evaluator stopped this run", (c) => {
        c.append(el("p", "to-note", "A worker limit on the server side ended the run; it is not a guest step or byte count."));
        diagList(c, diags, dropped);
      });
      setReceipt([{ text: "Checked by Hirsel", strong: true }, { text: "stopped by the worker" }]);
      return;
    }
    if (first.code === "TOUR_EXPECTED") {
      setState("Wrong value", "err");
      showCard("err", "Ran, but returned a different value", (c) => {
        const p = el("p", "to-out");
        p.append("solve(", el("code", null, r.input ?? ""), ") returned ", el("code", null, body.output ?? "nothing"),
          "; this chapter expects ", el("code", null, root.dataset.expected), ".");
        c.append(p);
        diagList(c, diags.filter((d) => d !== first), 0);
      });
      executedReceipt(r);
      return;
    }
    setState("Failed", "err");
    showCard("err", "The program failed while running", (c) => diagList(c, diags, dropped));
    executedReceipt(r);
  };

  // ---- run ------------------------------------------------------------------------------------
  const stopInflight = () => {
    if (!inflight) return;
    clearTimeout(inflight.slow);
    clearTimeout(inflight.hard);
    inflight.ctrl.abort();
    inflight = null;
    run.removeAttribute("aria-busy");
  };

  const doRun = async () => {
    if (inflight && inflight.rev === revision) return; // this exact text is already running
    stopInflight();
    const rev = revision;
    const ctrl = new AbortController();
    const me = { rev, ctrl, slow: 0, hard: 0, timedOut: false };
    inflight = me;
    run.setAttribute("aria-busy", "true");
    setState("Running…", "busy");
    me.slow = setTimeout(() => {
      if (inflight === me) setState("Starting the evaluator…", "busy");
    }, SLOW_MS);
    me.hard = setTimeout(() => {
      me.timedOut = true;
      ctrl.abort();
    }, TIMEOUT_MS);
    let status = 0;
    let body = null;
    let retryAfter = null;
    let failure = null;
    try {
      const res = await fetch(evalUrl, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapter, code: code.value }),
        signal: ctrl.signal,
      });
      status = res.status;
      retryAfter = res.headers.get("Retry-After");
      try {
        body = await res.json();
      } catch (_) {
        body = null;
      }
    } catch (e) {
      failure = me.timedOut ? "timeout" : e && e.name === "AbortError" ? "aborted" : "offline";
    }
    if (inflight !== me) return; // superseded by an edit, reset or newer run
    clearTimeout(me.slow);
    clearTimeout(me.hard);
    inflight = null;
    run.removeAttribute("aria-busy");
    if (rev !== revision || failure === "aborted") return;
    shown = rev;
    if (failure === "timeout") {
      pass.hidden = true;
      setState("Timed out", "warn");
      showCard("warn", "No answer after 30 seconds", (c) =>
        c.append(el("p", "to-note", "The evaluator may be waking up or overloaded. Your code is unchanged; press Run to try again.")));
      receipt.textContent = staticReceipt;
      return;
    }
    if (failure === "offline") {
      pass.hidden = true;
      setState("Offline", "warn");
      showCard("warn", "Could not reach the evaluator", (c) =>
        c.append(el("p", "to-note", "Check your connection, or the evaluator may be down. The recorded results and the solution on this page still work without it.")));
      receipt.textContent = staticReceipt;
      return;
    }
    render(status, body, retryAfter);
  };

  const edited = () => {
    revision++;
    syncGutter();
    if (inflight) {
      stopInflight();
      setState("Edited; run again", "");
    }
    if (shown >= 0 && shown !== revision && !out.classList.contains("is-stale")) {
      out.classList.add("is-stale");
      pass.hidden = true;
      setState("Edited since this result", "");
    }
  };

  code.addEventListener("input", edited);
  code.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      doRun();
    }
  });

  run.addEventListener("click", doRun);
  reset.addEventListener("click", () => {
    stopInflight();
    code.value = starter;
    revision++;
    shown = -1;
    syncGutter();
    code.scrollTop = 0;
    out.replaceChildren(el("p", "to-empty", "Starter restored. Press Run to check it."));
    out.classList.remove("is-stale");
    receipt.textContent = staticReceipt;
    pass.hidden = true;
    setState("", "");
    code.focus();
    code.setSelectionRange(0, 0);
  });
  if (use) {
    use.hidden = false;
    use.addEventListener("click", () => {
      stopInflight();
      code.value = use.dataset.solution;
      edited();
      code.focus();
      code.setSelectionRange(0, 0);
      code.scrollTop = 0;
    });
  }

  // The recorded starter diagnostic becomes a jump into the editor, like a live one.
  for (const li of out.querySelectorAll(".to-diag")) {
    const at = li.querySelector(".to-at");
    const m = at && /^(\d+):(\d+)$/.exec(at.textContent);
    if (!m) continue;
    const btn = el("button", "to-jump");
    btn.type = "button";
    btn.append(...li.childNodes);
    btn.setAttribute("aria-label", `${btn.querySelector(".to-code").textContent} at line ${m[1]}, column ${m[2]}: select in editor`);
    btn.addEventListener("click", () => selectAt(Number(m[1]), Number(m[2])));
    li.append(btn);
  }

  syncGutter();
  run.disabled = false;
  reset.disabled = false;
  root.classList.add("is-live");
})();
