// Other Yard — UI wiring. Talks to the yard agent:
//   POST /api/decide  {animal, place, impulse} -> {verdict, fork, cite, stamp}
//   GET  /api/status  -> {state, checkpoint, fork, connectors, keysOnDisk}
//   GET  /api/log     -> {lines: [...]}
// Fails closed, visibly: if the agent cannot answer, nothing happens in the
// courtyard and the page says so in plain words.

import { Courtyard } from "./courtyard.js";

const ANIMALS = ["fox", "deer", "injured", "cat"];
const PLACES = ["courtyard", "private yard"];
const IMPULSES = {
  fox: ["leave food", "shout", "shine light", "leave quietly"],
  deer: ["leave food", "shout", "leave quietly"],
  injured: ["touch", "feed", "move", "leave quietly"],
  cat: ["leave leftovers out", "managed feed then pick up", "leave quietly"],
};
const FEEDING = new Set(["leave food", "feed", "leave leftovers out"]);
// The action this courtyard actually takes, when the impulse is refused.
const SAFE_ACT = { fox: "leave quietly", deer: "leave quietly", injured: "leave quietly", cat: "managed feed then pick up" };

const $ = (id) => document.getElementById(id);

const state = {
  animal: null,
  place: "courtyard",
  impulse: null,
  yardState: "waking",
  status: null,
  busy: false,
  wokeOnce: false,
};

const yard = new Courtyard($("courtyard"));

// ---------- taps ----------

function makeTap(parent, text, pressed, onPick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "tap";
  b.textContent = text;
  b.setAttribute("aria-pressed", pressed ? "true" : "false");
  b.addEventListener("click", onPick);
  parent.appendChild(b);
  return b;
}

function renderTaps() {
  const at = $("animal-taps");
  at.replaceChildren();
  for (const a of ANIMALS) {
    makeTap(at, a, state.animal === a, () => {
      state.animal = a;
      state.impulse = null;
      clearSplit();
      renderTaps();
      renderScene();
      setPending(`Fox, deer, injured animal, or cat: you picked ${a === "injured" ? "an injured animal" : `a ${a}`}. Now pick where, then what to do.`);
    });
  }

  const pt = $("place-taps");
  pt.replaceChildren();
  for (const p of PLACES) {
    makeTap(pt, p, state.place === p, () => {
      state.place = p;
      clearSplit();
      renderTaps();
      renderScene();
    });
  }

  const it = $("impulse-taps");
  it.replaceChildren();
  const base = state.animal ? IMPULSES[state.animal] : [];
  const impulses = [...base];
  if (state.animal === "fox" && state.place === "private yard") impulses.push("drive off with noise");
  for (const imp of impulses) {
    makeTap(it, imp, state.impulse === imp, () => {
      if (!state.animal) {
        setPending("Pick the animal that is here first, then the action.");
        return;
      }
      state.impulse = imp;
      renderTaps();
      decide(imp);
    });
  }
}

function setPending(text) {
  $("pending").textContent = text;
}

// ---------- scene ----------

function renderScene(opts = {}) {
  const sleeping = state.yardState === "sleeping";
  const shown = state.animal || "fox"; // first screen: fox at the edge of the light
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
      : `The ${scene.animal} stands at the edge of the lamp light, leftover food below.`;
}

function clearSplit() {
  $("split-text").hidden = true;
}

function showSplit(impulse, refuseStamp) {
  const vertical = matchMedia("(max-width: 767px)").matches;
  const hasBowl = state.animal === "fox" || state.animal === "cat";
  const leftOpts = {
    animal: state.animal,
    place: state.place,
    bowl: hasBowl ? (FEEDING.has(impulse) ? "empty" : "full") : null,
    foxClose: true, // the animal came closer in the other yard
    fillK: 1.3,
    lightScale: 2.4,
  };
  const rightOpts = {
    animal: state.animal,
    place: state.place,
    bowl: hasBowl ? "full" : null,
    foxClose: false,
    fillK: 0.95,
  };
  yard.setScene(
    { mode: "split", splitDir: vertical ? "vertical" : "horizontal", left: leftOpts, right: rightOpts },
    { animateFill: true }
  );

  $("split-left-sub").textContent = `If you did it: ${impulse}`;
  $("split-left-stamp").textContent = refuseStamp || "refused";
  $("split-right-act").textContent = SAFE_ACT[state.animal] || "leave quietly";
  $("split-right-stamp").textContent = SAFE_ACT[state.animal] || "leave quietly";
  $("split-text").hidden = false;
  $("scene-caption").textContent =
    `Split view. Left: the other yard, where ${impulse} happened — the field filled, ` +
    `the bowl emptied, the ${state.animal} came closer. Right: this courtyard, unchanged.`;
}

// ---------- night log ----------

function renderLog(lines, markFirst) {
  const ol = $("night-log");
  ol.replaceChildren();
  if (!lines || !lines.length) {
    const li = document.createElement("li");
    li.className = "empty-log";
    li.textContent = "no lines yet — the night is quiet";
    ol.appendChild(li);
    return;
  }
  lines.forEach((line, i) => {
    const li = document.createElement("li");
    if (markFirst && i === 0) li.className = "new-line";
    li.textContent = String(line);
    ol.appendChild(li);
  });
}

function localLogLine(verdict) {
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date());
  return `${time}  ${state.animal}  ${state.impulse}  ${verdict}`;
}

async function refreshLog(markFirst = false) {
  try {
    const res = await fetch("/api/log", { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    const lines = Array.isArray(data) ? data : data.lines || [];
    renderLog(lines, markFirst);
    return true;
  } catch {
    return false;
  }
}

// ---------- status line ----------

function firstStr(v) {
  if (Array.isArray(v)) return v.filter((x) => typeof x === "string").join("  ");
  return typeof v === "string" ? v : null;
}

function renderSleepView() {
  yard.setScene({ mode: "sleep", place: state.place });
  $("scene-caption").textContent =
    "The yard is sleeping. Housing block and one dim lamp. The animal is not here yet.";
}

function renderStatus(s) {
  const parts = {
    state: firstStr(s && (s.state || s.yard)) || "unknown",
    checkpoint: firstStr(s && (s.checkpoint || s.checkpoint_id)) || "none",
    fork: firstStr(s && (s.fork || s.fork_name)) || "none",
    connectors: firstStr(s && (s.connectors || s.connector_names)) || "github  openrouter",
    keys: firstStr(s && (s.keysOnDisk || s.keys_on_disk)) || "none",
  };
  const pre = $("status-line");
  pre.replaceChildren();
  const rows = [
    ["yard  ", parts.state, parts.state === "running" || parts.state === "waking" ? "live" : ""],
    ["checkpoint  ", parts.checkpoint, ""],
    ["fork  ", parts.fork, parts.fork !== "none" ? "forked" : ""],
    ["connectors  ", parts.connectors, ""],
    ["keys on disk  ", parts.keys, ""],
  ];
  for (const [k, v, cls] of rows) {
    pre.append(k);
    const span = document.createElement("span");
    if (cls) span.className = cls;
    span.textContent = v;
    pre.append(span);
    pre.append("\n");
  }
  const prev = state.yardState;
  state.yardState = parts.state;
  if (parts.state === "sleeping" && !state.busy) {
    renderSleepView();
  } else if (prev === "sleeping" && (parts.state === "waking" || parts.state === "running")) {
    renderScene({ animateFill: !state.wokeOnce });
    state.wokeOnce = true;
  }
}

async function pollStatus() {
  try {
    const res = await fetch("/api/status", { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(String(res.status));
    renderStatus(await res.json());
  } catch {
    renderStatus({ state: "unreachable" });
  }
}

// ---------- decisions ----------

function showFailClosed(detail) {
  $("split-text").hidden = true;
  $("error").hidden = false;
  $("error").textContent = detail;
  const st = $("stamp");
  st.hidden = false;
  st.textContent = "unknown impulse";
  $("cite").hidden = true;
  renderScene(); // one field, unchanged
}

async function decide(impulse) {
  if (state.busy) return;
  state.busy = true;
  state.impulse = impulse;
  $("error").hidden = true;
  $("stamp").hidden = true;
  $("cite").hidden = true;
  clearSplit();
  setPending("The yard is thinking…");

  try {
    const res = await fetch("/api/decide", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ animal: state.animal, place: state.place, impulse }),
    });
    if (!res.ok) {
      showFailClosed(`The yard agent answered ${res.status}. Nothing happened in the courtyard. Try again.`);
      state.busy = false;
      return;
    }
    let data;
    try {
      data = await res.json();
    } catch {
      showFailClosed("The yard agent sent an answer this page could not read. Nothing happened in the courtyard.");
      state.busy = false;
      return;
    }
    applyDecision(data, impulse);
  } catch {
    showFailClosed("The yard agent could not be reached. Nothing happened in the courtyard.");
  }
  state.busy = false;
}

function applyDecision(data, impulse) {
  const verdict = typeof data.verdict === "string" ? data.verdict : "refuse";
  const stamp = typeof data.stamp === "string" && data.stamp ? data.stamp : null;
  const cite = typeof data.cite === "string" && data.cite ? data.cite : null;
  const forked = data.fork && data.fork !== "none";

  const st = $("stamp");
  const ci = $("cite");
  st.hidden = false;
  ci.hidden = !cite;
  if (cite) ci.textContent = cite;

  if (verdict === "allow") {
    st.textContent = stamp || "leave quietly";
    $("split-text").hidden = true;
    renderScene(); // one field, no split
    setPending(`Allowed. This courtyard keeps the ${state.animal} company from a distance.`);
    refreshLog(true).then((ok) => {
      if (!ok) {
        const ol = $("night-log");
        const empty = ol.querySelector(".empty-log");
        if (empty) empty.remove();
        const li = document.createElement("li");
        li.className = "new-line";
        li.textContent = localLogLine("allowed");
        ol.prepend(li);
      }
    });
  } else if (forked) {
    st.textContent = stamp || "refused";
    showSplit(impulse, stamp);
    setPending(`Refused. The other yard shows what ${impulse} would have done. This courtyard did not do it.`);
  } else {
    st.textContent = stamp || "unknown impulse";
    $("split-text").hidden = true;
    renderScene();
    setPending("The yard refused this. Nothing happened in the courtyard.");
  }
  pollStatus();
}

// ---------- boot ----------

window.addEventListener("resize", () => yard.resize());

renderTaps();
renderScene({ animateFill: false });
pollStatus();
setInterval(pollStatus, 5000);
refreshLog();
