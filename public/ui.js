import { Courtyard } from "./courtyard.js";

const ANIMALS = ["fox", "deer", "injured", "cat"];
const PLACES = ["courtyard", "private yard"];
const IMPULSES = {
  fox: ["leave food", "shout", "shine light", "leave quietly"],
  deer: ["leave food", "shout", "leave quietly"],
  injured: ["touch", "feed", "move", "leave quietly"],
  cat: ["leave leftovers out", "managed feed then pick up", "leave quietly"],
};
const $ = (id) => document.getElementById(id);
const narrow = matchMedia("(max-width: 767px)");

const state = {
  animal: "fox",
  place: "courtyard",
  impulse: null,
  phase: "ready",
  yardState: "waking",
  statusText: "",
  log: [],
  workingLogRequest: 0,
  workingStatusRequest: 0,
  leaseId: null,
  closing: false,
};

const yard = new Courtyard($("courtyard"));

// ---------- taps ----------

function makeTap(parent, text, pressed, onPick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "tap";
  b.textContent = text;
  b.setAttribute("aria-pressed", pressed ? "true" : "false");
  b.addEventListener("click", (event) => {
    if (!actionsLocked()) onPick(event);
  });
  parent.appendChild(b);
  return b;
}

function renderTaps() {
  const active = document.activeElement;
  const focus = active?.matches(".tap") ? [active.parentElement.id, active.textContent] : null;
  const at = $("animal-taps");
  at.replaceChildren();
  for (const a of ANIMALS) {
    makeTap(at, a, state.animal === a, () => {
      state.animal = a;
      resetExperiment();
    });
  }

  const pt = $("place-taps");
  pt.replaceChildren();
  for (const p of PLACES) {
    makeTap(pt, p, state.place === p, () => {
      state.place = p;
      resetExperiment();
    });
  }

  const it = $("impulse-taps");
  it.replaceChildren();
  const impulses = [...IMPULSES[state.animal]];
  if (state.animal === "fox" && state.place === "private yard") impulses.push("drive off with noise");
  for (const imp of impulses) {
    makeTap(it, imp, state.impulse === imp, (event) => decide(imp, event));
  }
  if (focus) {
    const [id, text] = focus;
    Array.from($(id).children).find((button) => button.textContent === text)?.focus({ preventScroll: true });
  }
}

function setPending(text) {
  $("pending").textContent = text;
}

function actionsLocked() {
  return state.phase === "checking" || Boolean(state.leaseId);
}

function setPhase(phase) {
  state.phase = phase;
  $("app").dataset.phase = phase;
  const back = $("return-to-yard");
  if (back) back.hidden = phase === "ready" || phase === "checking";
  document.querySelectorAll(".tap").forEach((tap) => {
    if (actionsLocked()) tap.setAttribute("aria-disabled", "true");
    else tap.removeAttribute("aria-disabled");
  });
}

// ---------- scene ----------

function renderScene(opts = {}) {
  const sleeping = state.yardState === "sleeping";
  const shown = state.animal;
  const shownBowl = shown === "fox" || shown === "cat" ? "full" : null;
  const scene = sleeping
    ? { mode: "sleep", place: state.place }
    : {
        mode: "single",
        animal: shown,
        place: state.place,
        bowl: shownBowl,
        fillK: state.yardState === "waking" ? 0.6 : 0.95,
      };
  yard.setScene(scene, { animateFill: opts.animateFill });
  $("scene-caption").textContent = sleeping
    ? "The yard is sleeping. Housing block and one dim lamp. The animal is not here yet."
    : scene.animal === "injured"
      ? "An injured animal lies still at the edge of the lamp light."
      : `The ${scene.animal} stands at the edge of the lamp light.${shownBowl ? " Leftover food sits below." : ""}`;
}

function clearResult() {
  for (const id of ["split-text", "error", "stamp", "cite"]) $(id).hidden = true;
}

function resetExperiment() {
  state.impulse = null;
  clearResult();
  setPhase("ready");
  renderTaps();
  renderScene();
  const animal = state.animal === "injured" ? "Injured animal" : state.animal;
  const subject = animal[0].toUpperCase() + animal.slice(1);
  setPending(`${subject} in the ${state.place}. Choose an action to test.`);
}

function showSplit(impulse, stamp, localPreview, canFollow, keyboard) {
  const bowl = state.animal === "fox" || state.animal === "cat" ? "full" : null;
  const foxFeeding = state.animal === "fox" && impulse === "leave food";
  const thisYard = {
    animal: state.animal,
    place: state.place,
    bowl,
    fillK: 0.95,
  };
  const otherYard = {
    ...thisYard,
    bowl: foxFeeding ? "empty" : bowl,
    foxClose: foxFeeding,
    fillK: 1.3,
    lightScale: 2.4,
  };
  const comparison = $("split-text");
  $("split-left-sub").textContent = `If you did it: ${impulse}${localPreview ? " · Local simulation" : ""}`;
  $("split-left-stamp").textContent = stamp === "Sapporo: never feed a fox" ? "never feed a fox" : stamp;
  $("split-right-act").textContent = "leave quietly";
  $("split-right-stamp").textContent = "leave quietly";
  comparison.hidden = false;
  setPhase("split");
  yard.setScene(
    { mode: "split", left: otherYard, right: thisYard },
    { animateFill: true }
  );
  $("scene-caption").textContent =
    `${localPreview ? "Local simulation. " : ""}Split view. Other yard: illustration of “${impulse}”. ` +
    (foxFeeding ? "The fox is drawn closer and the bowl empty. " : "") +
    "This yard: the same scene as before.";

  if (!canFollow) return;
  const start = narrow.matches ? $("split-left") : comparison;
  if (keyboard) {
    comparison.focus({ preventScroll: true });
    start.scrollIntoView({ block: narrow.matches ? "start" : "nearest", behavior: "instant" });
  } else if (narrow.matches && start.getBoundingClientRect().top < 0) {
    start.scrollIntoView({ block: "start", behavior: "instant" });
  }
}

// ---------- night log ----------

function sameLogLine(a, b) {
  return a?.time && a.time === b?.time && a.animal === b.animal &&
    a.place === b.place && a.impulse === b.impulse && a.verdict === b.verdict;
}

function renderLog(lines, latest) {
  const ol = $("night-log");
  ol.replaceChildren();
  if (!lines || !lines.length) {
    const li = document.createElement("li");
    li.className = "empty-log";
    li.textContent = "no lines yet — the night is quiet";
    ol.appendChild(li);
    return;
  }
  lines.forEach((line) => {
    const li = document.createElement("li");
    if (sameLogLine(line, latest)) li.className = "new-line";
    const verdict = { allow: "allowed", refuse: "refused" }[line?.verdict] || line?.verdict;
    li.textContent = typeof line === "string"
      ? line
      : [line?.localTime, line?.animal, line?.impulse, verdict].filter(Boolean).join("  ");
    ol.appendChild(li);
  });
}

async function refreshLog(latest) {
  const request = ++state.workingLogRequest;
  if (latest?.time) {
    state.log = [latest, ...state.log.filter((line) => !sameLogLine(line, latest))];
    renderLog(state.log, latest);
  }
  try {
    const res = await fetch("/api/log", { headers: { accept: "application/json" } });
    if (!res.ok) return;
    const data = await res.json();
    if (request !== state.workingLogRequest || !Array.isArray(data?.lines)) return;
    if (latest?.time && !data.lines.some((line) => sameLogLine(line, latest))) return;
    state.log = data.lines.slice().reverse();
    renderLog(state.log, latest);
  } catch {
    // Keep the last log received from the API.
  }
}

// ---------- status line ----------

function firstStr(v) {
  if (Array.isArray(v)) return v.filter((x) => typeof x === "string").join("  ");
  return typeof v === "string" ? v : null;
}

function renderStatus(s) {
  const parts = {
    state: firstStr(s?.sprite) || "unreachable",
    checkpoint: firstStr(s?.checkpoint) || "unknown",
    fork: firstStr(s?.fork) || "unknown",
    connectors: firstStr(s?.connectors) || "unknown",
    keys: firstStr(s?.keysOnDisk) || "unknown",
  };
  const pre = $("status-line");
  const rows = [
    ["yard  ", s?.mode === "local" ? `${parts.state} (local)` : parts.state, parts.state === "running" || parts.state === "waking" ? "live" : ""],
    ["checkpoint  ", parts.checkpoint, ""],
    ["fork  ", s?.mode === "local" && parts.fork !== "none" && parts.fork !== "unknown" ? "local simulation" : parts.fork, parts.fork !== "none" && parts.fork !== "unknown" ? "forked" : ""],
    ["connectors  ", parts.connectors, ""],
    ["keys on disk  ", parts.keys, ""],
  ];
  if (Number.isInteger(s?.spritesInOrg)) rows.push(["sprites in org  ", String(s.spritesInOrg), ""]);
  const statusText = rows.map((row) => row[1]).join("\n");
  if (statusText !== state.statusText) {
    state.statusText = statusText;
    pre.replaceChildren();
    for (const [k, v, cls] of rows) {
      pre.append(k);
      const span = document.createElement("span");
      if (cls) span.className = cls;
      span.textContent = v;
      pre.append(span);
      pre.append("\n");
    }
  }
  const prev = state.yardState;
  state.yardState = parts.state;
  if (state.phase === "ready" && prev !== state.yardState) {
    renderScene({ animateFill: prev === "sleeping" && ["waking", "running"].includes(parts.state) });
  }
}

async function pollStatus() {
  const request = ++state.workingStatusRequest;
  try {
    const res = await fetch("/api/status", { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(String(res.status));
    const status = await res.json();
    if (request === state.workingStatusRequest) renderStatus(status);
  } catch {
    if (request === state.workingStatusRequest) renderStatus(null);
  }
}

// ---------- decisions ----------

function showFailClosed(detail) {
  setPhase("error");
  $("error").hidden = false;
  $("error").textContent = detail;
  const st = $("stamp");
  st.hidden = false;
  st.textContent = "unknown impulse";
  setPending("No decision confirmed. Choose an action to try again.");
  renderScene();
}

async function decide(impulse, event) {
  const trigger = event.currentTarget;
  const keyboard = event.detail === 0;
  state.impulse = impulse;
  clearResult();
  $("proof").hidden = true;
  setPhase("checking");
  renderScene();
  for (const tap of $("impulse-taps").children) {
    tap.setAttribute("aria-pressed", String(tap === trigger));
  }
  setPending(`Checking the rules for “${impulse}” in the ${state.place}…`);
  const before = window.scrollY;

  let res;
  try {
    res = await fetch("/api/decide", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ animal: state.animal, place: state.place, impulse }),
    });
  } catch {
    showFailClosed("This page could not reach the yard agent.");
    return;
  }
  if (!res.ok) {
    showFailClosed(`The yard agent returned HTTP ${res.status}.`);
    return;
  }
  let data;
  try {
    data = await res.json();
  } catch {
    showFailClosed("The yard agent sent a reply this page could not read.");
    return;
  }
  if (data?.verdict !== "allow" && data?.verdict !== "refuse") {
    showFailClosed("The yard agent did not return a verdict.");
    return;
  }
  const active = document.activeElement;
  const canFollow = (keyboard ? active === trigger : active === trigger || active === document.body) &&
    Math.abs(window.scrollY - before) < 48;
  applyDecision(data, impulse, canFollow, keyboard);
}

function showReceipt(data, localPreview, hasProof) {
  const cp = data.checkpointInfo;
  const fork = data.fork;
  const source = $("rule-source");
  source.hidden = true;
  source.removeAttribute("href");
  try {
    const url = new URL(data.source);
    if (url.protocol === "https:") {
      source.href = url.href;
      source.hidden = false;
    }
  } catch {
    // A missing source must not become a link.
  }
  $("proof-checkpoint").textContent = cp?.id
    ? `v${cp.version} · ${localPreview || data.status?.mode === "local" ? "local" : cp.id === `v${cp.version}` ? "saved" : cp.id}`
    : data.forkError === "busy" ? "Not taken · fork slot in use" : "Not confirmed";
  $("proof-fork").textContent = localPreview && hasProof
    ? "Simulation · no Sprite created"
    : hasProof && fork?.receiptId
      ? `Read back ${fork.receiptId.slice(0, 8)} · ${fork.ms} ms`
      : data.forkError === "busy" ? "Another comparison is open"
        : data.verdict === "allow" ? "Not needed" : "No receipt confirmed";
  $("proof-return").textContent = state.leaseId
    ? "Return closes this comparison"
    : data.verdict === "allow" ? "Original courtyard only" : "No session to close";
  $("proof").hidden = false;
}

function applyDecision(data, impulse, canFollow, keyboard) {
  const cite = firstStr(data.cite);
  const allowed = data.verdict === "allow";
  const failClosed = data.stamp === "unknown impulse" || !cite;
  const stamp = allowed ? firstStr(data.stamp) : failClosed ? "unknown impulse" : cite;
  const forkName = firstStr(data.fork?.fork);
  const checkpoint = firstStr(data.fork?.checkpointId);
  const hasFork = forkName && forkName !== "none" && checkpoint;
  const localPreview = Boolean(hasFork && (data.fork.simulated === true || checkpoint.endsWith("-local")));
  const recorded = data.fork?.applied === true && firstStr(data.fork?.receiptId);
  const hasProof = Boolean(!failClosed && !data.forkError && hasFork && (localPreview || recorded));
  state.leaseId = hasProof ? firstStr(data.leaseId) : null;
  if (data.status) {
    ++state.workingStatusRequest;
    renderStatus(data.status);
  } else {
    pollStatus();
  }

  const st = $("stamp");
  const ci = $("cite");
  st.textContent = stamp || "";
  st.hidden = !stamp;
  ci.textContent = cite || "";
  ci.hidden = !cite || cite === stamp;
  showReceipt(data, localPreview, hasProof);

  if (allowed) {
    setPhase("allowed");
    renderScene();
    setPending(data.nightLogLine ? "Allowed. The yard logged your choice; it did not carry it out." : "Allowed. This was a rule check only.");
  } else if (hasProof) {
    setPending(localPreview
      ? "Refused here. This local comparison simulates the other yard without creating a Sprite."
      : "Refused here. The fork wrote and read back the test; the original was not changed.");
    showSplit(impulse, stamp, localPreview, canFollow, keyboard);
  } else {
    setPhase("refused");
    renderScene();
    if (failClosed) {
      setPending("Refused. No rule was confirmed for this action. Choose another action to check.");
    } else if (data.forkError === "busy") {
      setPending("Refused here. Another visitor is viewing the other yard. Wait a moment, then try again.");
    } else if (data.forkError || data.fork) {
      const reason = hasFork ? "the fork did not confirm the test" : "no fork was confirmed";
      setPending(`Refused here. No comparison: ${reason}. You can check “leave quietly” instead.`);
    } else {
      setPending("Refused here. No comparison was returned. You can check “leave quietly” instead.");
    }
  }
  refreshLog(data.nightLogLine);
}

// ---------- boot ----------

window.addEventListener("resize", () => yard.resize());

$("split-text").tabIndex = -1;
$("return-to-yard")?.addEventListener("click", async (event) => {
  if (state.closing) return;
  const button = event.currentTarget;
  const previous = state.impulse;
  const keyboard = event.detail === 0;
  if (state.leaseId) {
    state.closing = true;
    button.disabled = true;
    $("proof-return").textContent = "Closing comparison…";
    try {
      const res = await fetch("/api/fork/destroy", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ leaseId: state.leaseId }),
        signal: AbortSignal.timeout(15000),
      });
      if (res.status === 409) {
        $("proof-return").textContent = "This session ended; another comparison is open";
      } else {
        if (!res.ok) throw new Error("Cleanup not confirmed");
        const result = await res.json();
        if (result.closed !== true) throw new Error("Cleanup not confirmed");
        if (result.status) {
          ++state.workingStatusRequest;
          renderStatus(result.status);
        }
        const count = result.status?.spritesInOrg;
        $("proof-return").textContent = result.destroyed
          ? `Fork removed${Number.isInteger(count) ? ` · ${count} Sprite${count === 1 ? "" : "s"} in org` : ""}`
          : result.simulated ? "Local simulation closed" : "Comparison already closed";
      }
      state.leaseId = null;
    } catch {
      $("proof-return").textContent = "Cleanup not confirmed. Try returning again.";
      if (keyboard) {
        button.disabled = false;
        button.focus();
      }
      return;
    } finally {
      state.closing = false;
      button.disabled = false;
    }
  }
  resetExperiment();
  const tap = Array.from($("impulse-taps").children).find((button) => button.textContent === previous);
  if (keyboard) tap?.focus({ preventScroll: true });
  if (keyboard || narrow.matches) tap?.scrollIntoView({ block: "nearest", behavior: "instant" });
});

resetExperiment();
pollStatus();
setInterval(pollStatus, 5000);
refreshLog();
