/* ============================================================
   Capability Compass — Current State

   One screen, three parts, in the order the work happens:
     Compare   where the countries differ, and why
     Findings  what the other three apps sent back
     Readout   six pages for EXCO, assembled from the two above

   The logic is in compare.js; this file only draws and binds.
   ============================================================ */

let currentTab = "compare";

const CS_TABS = [
  { key: "compare", label: "Compare countries" },
  { key: "findings", label: "Findings from the other apps" },
  { key: "readout", label: "EXCO readout" }
];

/* The workspaces in the comparison: this one, every other built from
   the same frame, plus any added by hand — less any left out by hand.
   Shown in workspace-list order, so the columns do not move when a
   different country is opened. */
function currentFrames() {
  const cmp = state.comparison || defaultComparison();
  const list = wsReadIndex().list;
  const others = list.filter(w => w.id !== state.workspaceId);
  const family = w => !!state.frameId && w.frameId === state.frameId;
  const inSet = w => cmp.skip.indexOf(w.id) === -1 && (family(w) || cmp.with.indexOf(w.id) !== -1);
  const frames = [];
  (list.length ? list : [{ id: state.workspaceId }]).forEach(w => {
    if (w.id === state.workspaceId) { frames.push({ id: w.id, label: state.country || state.workspaceName, state }); return; }
    if (!inSet(w)) return;
    const st = wsPeek(w.id);
    if (st && Array.isArray(st.clusters)) frames.push({ id: w.id, label: st.country || w.name, state: migrateState(st) });
  });
  if (!frames.some(f => f.id === state.workspaceId)) frames.unshift({ id: state.workspaceId, label: state.country || state.workspaceName, state });
  return { frames, others, inSet };
}

function lvClass(v) { return "lv" + Math.max(1, Math.min(4, Math.round(v))); }

/* ---------- The variation map: countries × capabilities ---------- */
function csMap(cmp, forPrint) {
  const head = cmp.frames.map(f => `<th>${esc(f.label)}</th>`).join("");
  const maxSpread = Math.max(0, ...cmp.rows.map(r => r.spread || 0));
  const rows = cmp.rows.map(r => {
    const cells = cmp.frames.map(f => {
      const c = r.cells[f.id];
      if (!c) return `<td><span class="cs-none">Not in this country</span></td>`;
      if (c.avg === null) return `<td><span class="cs-unscored">Not scored</span></td>`;
      const dots = cmp.lensKeys.map(lk => c.levels[lk] === null || c.levels[lk] === undefined
        ? `<i class="cs-dot none" title="${esc(lk)}: not scored">·</i>`
        : `<i class="cs-dot ${lvClass(c.levels[lk])}" title="${esc(lk)}: level ${c.levels[lk]}">${c.levels[lk]}</i>`).join("");
      return `<td><div class="cs-cell"><span class="lvl-pill ${lvClass(c.avg)}">${fmt1(c.avg)}</span>
        <span class="cs-dots" aria-label="Level by lens: ${esc(cmp.lensKeys.map(lk => lk + " " + (c.levels[lk] || "not scored")).join(", "))}">${dots}</span>
        ${c.trajectory ? `<span class="cs-traj" title="Direction">${c.trajectory.sym} ${esc(c.trajectory.word)}</span>` : ""}</div></td>`;
    }).join("");
    const sp = r.spread;
    const wide = sp !== null && sp >= 1;
    return `<tr class="${wide ? "is-wide" : ""}">
      <td><span class="ref-chip">${esc(r.ref)}</span> <strong>${esc(r.name)}</strong></td>${cells}
      <td>${sp === null ? `<span class="cs-none">needs two scored</span>`
        : `<div class="cs-spread"><span class="cs-bar"><i style="width:${maxSpread ? Math.round((sp / 3) * 100) : 0}%"></i></span><strong>${fmt1(sp)}</strong>${wide ? ` <span class="cs-flag">⚑ wide</span>` : ""}</div>`}</td></tr>`;
  }).join("");
  return `<table class="delta-table cs-map"><thead><tr><th>${state.unit === "value-stream" ? "Value stream" : "Capability"}</th>${head}<th>Gap between countries</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <p class="ch-note cs-key">The large number is the average level (1 Absent to 4 Established) across the lenses scored in that country. The four small squares are ${esc(cmp.lensKeys.join(", "))}, in that order. “Not scored” means nobody has assessed it yet; it is never counted as weak. ${forPrint ? "" : "A gap of one level or more is flagged ⚑ wide."}</p>`;
}

const ROLE_WORD = {
  exists: { sym: "●", word: "Exists" }, thin: { sym: "◐", word: "Thin bench" }, absent: { sym: "○", word: "Absent" },
  unconfirmed: { sym: "?", word: "To confirm" }, none: { sym: "—", word: "Not listed" }
};
function csRoleTable(frames, rows) {
  if (!rows.length) return "";
  return `<table class="delta-table cs-roles"><thead><tr><th>Role</th><th>Kind</th>${frames.map(f => `<th>${esc(f.label)}</th>`).join("")}</tr></thead><tbody>
    ${rows.map(r => `<tr class="${r.differs ? "is-wide" : ""}"><td><span class="ref-chip">${esc(r.ref)}</span> <strong>${esc(r.title)}</strong><span class="cs-sub">${esc(r.cluster)}</span></td>
      <td><span class="route-pill rt-${r.route}">${esc(ROUTE_META[r.route].label)}</span></td>
      ${frames.map(f => { const w = ROLE_WORD[r.cells[f.id] || "none"]; return `<td><span class="cs-role rs-${r.cells[f.id] || "none"}">${w.sym} ${w.word}</span></td>`; }).join("")}</tr>`).join("")}
    </tbody></table>`;
}

/* ---------- Tab 1: compare ---------- */
function csCompare(ctx) {
  const { frames, others, inSet } = ctx;
  const picker = `<div class="cs-pick">
      <span class="cs-pick-k">In this comparison</span>
      <span class="cs-chip on">${esc(state.country || state.workspaceName)} <em>open now</em></span>
      ${others.map(w => `<label class="cs-chip ${inSet(w) ? "on" : ""}"><input type="checkbox" data-cs-with="${esc(w.id)}" ${inSet(w) ? "checked" : ""}> ${esc(w.country || w.name)}</label>`).join("")}
      <button class="mini-btn" id="cs-add">＋ Add another country…</button>
    </div>`;
  if (frames.length < 2) {
    return picker + `<div class="cs-start">
      <h2>Compare the same organisation, country by country</h2>
      <p>To see how roles, decisions and ways of working differ from one country to the next, each country needs its own workspace built from the <strong>same frame</strong>, so the same ID means the same thing everywhere.</p>
      <ol>
        <li><strong>Finish the frame here first.</strong> Settle the ${esc(unitWord(state, true))}, the money levers and the anchor roles. They are copied to every country.</li>
        <li><strong>Add each country.</strong> Use “Add another country” above. It copies the frame and every ID, and leaves all scores, evidence and amounts blank.</li>
        <li><strong>Score each country from its own evidence.</strong> Someone in that country can do it: open the country, press <em>Export</em>, send them the file, and <em>Import</em> what they send back.</li>
        <li><strong>Come back here.</strong> The differences appear as soon as two countries are scored.</li>
      </ol>
      ${state.country ? "" : `<p class="ch-note">This workspace does not say which country it covers yet. “Add another country” will ask.</p>`}
      ${isDemoState(state) ? `<div class="cs-demo"><button class="btn-navy" id="cs-demo">▶ Show me with the demo's three countries</button>
        <span>Adds two fictional countries, Belmar and Caldera, beside this one (named Arden), with fictional findings from the other three apps.</span></div>` : ""}
    </div>`;
  }
  const cmp = compareFrames(frames);
  const diffs = compareDifferences(cmp);
  const classes = state.comparison.classes || {};
  const roles = compareRoles(frames);
  const roleDiff = roles.filter(r => r.differs), roleSame = roles.filter(r => !r.differs);
  const classed = diffs.filter(d => (classes[d.key] || {}).cls).length;
  const unscored = frames.filter(f => !f.state.clusters.some(cl => Object.values(cl.cells).some(cellAssessed))).map(f => f.label);

  const diffRow = d => {
    const c = classes[d.key] || {};
    const meta = diffClassMeta(c.cls);
    return `<tr class="${d.material ? "is-wide" : ""}">
      <td><span class="ref-chip">${esc(d.ref)}</span> <strong>${esc(d.cluster)}</strong> · ${esc(d.lens)}</td>
      <td>${d.values.map(v => `<span class="cs-lv"><span class="lvl-pill ${lvClass(v.level)}">L${v.level}</span> ${esc(v.label)}</span>`).join("")}</td>
      <td><strong>${d.gap}</strong> level${d.gap > 1 ? "s" : ""}${d.material ? ` <span class="cs-flag">⚑ material</span>` : ""}</td>
      <td><select data-cs-class="${esc(d.key)}">
        <option value="">Not yet classed</option>
        ${DIFF_CLASSES.map(k => `<option value="${k.key}" ${c.cls === k.key ? "selected" : ""}>${k.label}</option>`).join("")}</select>
        ${meta ? `<span class="cs-ask ask-${meta.key}">→ ${esc(meta.ask)}</span>` : ""}</td>
      <td><input type="text" class="vc-in" data-cs-note="${esc(d.key)}" value="${esc(c.note || "")}" title="${esc(c.note || "")}" placeholder="The reason, in a line"></td></tr>`;
  };
  /* Material gaps and anything already classed stay in view; the
     one-level differences nobody has classed are one click away. */
  const front = diffs.filter(d => d.material || (classes[d.key] || {}).cls);
  const back = diffs.filter(d => !(d.material || (classes[d.key] || {}).cls));
  const diffHead = `<thead><tr><th>Cell</th><th>Level in each country</th><th>Gap</th><th>Why it differs</th><th>Reason</th></tr></thead>`;

  return picker + `
    ${unscored.length ? `<div class="cs-warn">⚑ <strong>${esc(unscored.join(", "))}</strong> ${unscored.length > 1 ? "have" : "has"} no scores yet, so ${unscored.length > 1 ? "they appear" : "it appears"} as “Not scored” below and ${unscored.length > 1 ? "are" : "is"} left out of every gap.</div>` : ""}
    <div class="vc-tablewrap">
      <div class="sig-brief-head"><h2>Where the countries differ</h2>
        <span class="sig-meta">${cmp.rows.length} ${esc(unitWord(state, true))} × ${frames.length} countries, matched by ID</span></div>
      ${csMap(cmp)}
      <p class="ch-note cs-key"><strong>Read a small gap with care.</strong> Different people score different countries, and one may simply be stricter. Before treating a gap as real, have the country leads look at each other's evidence for the widest ones.</p>
    </div>

    <div class="vc-tablewrap" style="margin-top:18px">
      <div class="sig-brief-head"><h2>Why each difference exists</h2>
        <span class="sig-meta">${diffs.length} difference${diffs.length === 1 ? "" : "s"} between scored countries · ${diffs.filter(d => d.material).length} material · ${classed} classed</span></div>
      <div class="cs-classkey">${DIFF_CLASSES.map(k => `<div class="cs-classcard ask-${k.key}"><strong>${k.label}</strong><span>${esc(k.means)}</span><em>→ ${esc(k.ask)}</em></div>`).join("")}</div>
      ${diffs.length ? `${front.length ? `<table class="delta-table cs-diffs">${diffHead}<tbody>${front.map(diffRow).join("")}</tbody></table>` : ""}
        ${back.length ? `<details class="ho-preview cs-minor" ${front.length ? "" : "open"}><summary>${back.length} smaller difference${back.length > 1 ? "s" : ""}, one level apart, not yet classed</summary>
          <table class="delta-table cs-diffs">${diffHead}<tbody>${back.map(diffRow).join("")}</tbody></table></details>` : ""}
        <p class="ch-note">This is your judgement, made with the evidence in view. A difference left unclassed goes to EXCO as “still to classify”, not as a recommendation.</p>`
        : `<div class="alert-empty">No cell is scored at a different level in two countries yet.</div>`}
    </div>

    <div class="vc-tablewrap" style="margin-top:18px">
      <div class="sig-brief-head"><h2>Which roles exist where</h2>
        <span class="sig-meta">${roles.length} role${roles.length === 1 ? "" : "s"}, matched by ID · ${roleDiff.length} differ between countries</span></div>
      ${roleDiff.length ? csRoleTable(frames, roleDiff) : `<div class="alert-empty">${roles.length ? "No role has a different status in two countries." : "No roles are listed yet. Add them under Roles."}</div>`}
      ${roleSame.length ? `<details class="ho-preview" style="margin-top:10px"><summary>${roleSame.length} more — the same in every country, or still to confirm</summary>${csRoleTable(frames, roleSame)}</details>` : ""}
      <p class="ch-note">Why a role exists in one country and not another is recorded in Org Modeling and comes back here as a finding.</p>
    </div>`;
}

/* ---------- Tab 2: findings ---------- */
const RETURN_SOURCES = [
  { app: "Process Map Studio", gives: "How work really runs: steps, who decides, where practice departs from the documents, and how this country's way differs from another's.", where: "Open the published map → Export → “Findings for the Compass”." },
  { app: "Org Modeling", gives: "Which roles and layers exist in each country, the reason each role is there, and the hypotheses about why.", where: "Export → “Findings for the Compass”, one file per country." },
  { app: "Workbench", gives: "What each role's tasks become with AI, and the capacity that frees.", where: "Engagement → Export → “Findings for the Compass”." }
];

/* Why it is so, and against which country — when the sending app says. */
function whyChip(f) {
  const r = REASON_CLASSES[f.reason_class];
  return (r ? `<span class="cs-why why-${f.reason_class}">${esc(r.label)}</span>` : "") +
    (f.compared_with ? `<span class="cs-vs">vs ${esc(f.compared_with)}</span>` : "");
}

function csFindingRow(f) {
  const kind = FINDING_KINDS[f.kind] || { label: f.kind || "Finding" };
  const cells = findingCells(state, f);
  const cite = cells.map(c => (f.cited || {})[c.ref]
    ? `<span class="applied-note">✓ cited on ${esc(c.ref)}</span>`
    : `<button class="mini-btn" data-cs-cite="${esc(f.return_id)}|${f._i}|${esc(c.ref)}">Cite on ${esc(c.ref)}</button>`).join(" ");
  return `<tr><td><span class="ref-chip">${esc(f.ref || "—")}</span><span class="cs-sub">${esc(kind.label)}</span></td>
    <td><strong>${esc(f.title)}</strong> ${whyChip(f)}${f.detail ? `<div class="cs-detail">${esc(f.detail)}</div>` : ""}${f.source_note ? `<div class="cs-src">${esc(f.source_note)}</div>` : ""}</td>
    <td>${f.grade ? `<span class="grade-pill g-${f.grade}">${esc(gradeMeta(f.grade).label)}</span>` : `<span class="cs-none">No grade</span>`}${f.figure ? `<div class="cs-fig">${esc(f.figure)}</div>` : ""}</td>
    <td>${cite || `<span class="cs-none">${(f.relates_to || []).length ? esc(f.relates_to.join(", ")) : "Not tied to a cell"}</span>`}${findingPage(f) === "decisions" ? decisionEditor(f) : ""}</td></tr>`;
}

/* Who decides and who is accountable, as the sending app said, with room
   for the owner to correct or fill it. A typed value wins and is marked. */
function decisionEditor(f) {
  const d = decisionView(f), o = f.owner_edit || {};
  const inp = (k, label, ph) => `<label>${label}<input type="text" data-cs-dec="${esc(f.return_id)}|${f._i}|${k}" value="${esc(o[k] !== undefined ? o[k] : (f[k] || ""))}" placeholder="${ph}"></label>`;
  return `<details class="cs-dec"${d.known ? "" : ""}><summary>${d.known ? "Who decides · accountable" : "Add who decides · accountable"}${d.edited ? " (edited)" : ""}</summary>
    ${inp("on_paper", "On paper", "role the documents name")}${inp("decided_by", "Decides in practice", "role that actually decides")}${inp("accountable", "Accountable", "role answerable for the outcome")}
    <label class="cs-dec-c"><input type="checkbox" data-cs-dec="${esc(f.return_id)}|${f._i}|accountable_contested" ${d.contested ? "checked" : ""}> Sources disagree on who is accountable</label></details>`;
}

function csFindings() {
  const rets = state.returns || [];
  const key = state.charter.engagementKey;
  const files = rets.map(r => {
    const offCountry = r.country && state.country && r.country.toLowerCase() !== state.country.toLowerCase();
    const off = (r.engagement_key && r.engagement_key !== key) || offCountry;
    return `<div class="cs-file ${off ? "off" : ""}">
      <div><strong>${esc(sourceAppName(r.source_app))}</strong> · ${r.findings.length} finding${r.findings.length === 1 ? "" : "s"} · imported ${new Date(r.imported_at).toLocaleDateString()}
        ${off ? `<div class="cs-fileflag">⚑ This file is for ${offCountry ? esc(r.country) + " " : ""}<span class="ref-chip">${esc(r.engagement_key)}</span>; this workspace is ${state.country ? esc(state.country) + " " : ""}<span class="ref-chip">${esc(key)}</span>. Check it was imported into the right country.</div>` : ""}</div>
      <button class="mini-btn danger" data-cs-drop="${esc(r.id)}">Remove</button></div>`;
  }).join("");
  const groups = rets.map(r => {
    const rows = r.findings.map((f, i) => Object.assign({}, f, { return_id: r.id, _i: i }));
    const strong = strongestFirst(rows);
    return `<div class="vc-tablewrap" style="margin-top:14px">
      <div class="sig-brief-head"><h2>${esc(sourceAppName(r.source_app))}</h2><span class="sig-meta">strongest evidence first</span></div>
      <table class="delta-table cs-find"><thead><tr><th>ID · kind</th><th>Finding</th><th>Grade · figure</th><th>Use it</th></tr></thead>
      <tbody>${strong.slice(0, 12).map(csFindingRow).join("")}</tbody></table>
      ${strong.length > 12 ? `<details class="ho-preview" style="margin-top:8px"><summary>${strong.length - 12} more</summary>
        <table class="delta-table cs-find"><tbody>${strong.slice(12).map(csFindingRow).join("")}</tbody></table></details>` : ""}</div>`;
  }).join("");
  return `<div class="vc-tablewrap">
      <div class="sig-brief-head"><h2>Findings for ${esc(state.country || state.workspaceName)}</h2>
        <span class="sig-meta">engagement key <span class="ref-chip">${esc(key)}</span></span>
        <button class="btn-navy" id="cs-import">Import a findings file (.json)</button></div>
      <p class="ho-note">Each of the other three apps can send back what it found as a small file. Importing one never changes a score: it lists the findings here, and you decide which to cite on a cell. Import each file into the workspace of the country it describes.</p>
      <div class="cs-sources">${RETURN_SOURCES.map(s => `<div class="cs-source"><strong>${s.app}</strong><span>${s.gives}</span><em>${s.where}</em></div>`).join("")}</div>
      ${files ? `<div class="cs-files">${files}</div>` : `<div class="alert-empty" style="margin-top:12px">No findings file imported into this workspace yet.</div>`}
    </div>${csDataCard()}${csProcessCard()}${csDecisionCard()}${csStructureCard()}${csFamilyCard()}${csSopCard()}${groups}`;
}

/* ---------- This unit's structure figures: Org Modeling's, or typed ----------
   A typed figure always wins. Clearing it brings Org Modeling's back. */
const STRUCT_EDIT = [["headcount", "Head-count"], ["managers", "Managers"], ["layers", "Layers"], ["median_span", "Median span"],
  ["spans_within", "Spans within benchmark"], ["spans_below", "Below benchmark"], ["spans_above", "Above benchmark"],
  ["single_report_managers", "One-report managers"], ["health_score", "Health /100"], ["supervisors_no_reports", "Supervisory roles with no reports"]];
function csStructureCard() {
  const st = unitStructure(state), ov = ensureStructureOverride(state), imp = (st && st.imported) || {};
  const who = state.country || state.workspaceName;
  return `<div class="vc-tablewrap cs-unitcard" id="cs-struct">
    <div class="sig-brief-head"><h2>Spans and layers: ${esc(who)}</h2><span class="sig-meta">for readout page 4</span></div>
    <p class="ho-note">From this unit's Org Modeling file when one is imported. Type a figure to use your own (for example from an HR system); clear it to go back to Org Modeling's.</p>
    <div class="econ-grid">${STRUCT_EDIT.map(([k, l]) => `<div class="econ-f"><label for="st-${k}">${l}</label>
      <input type="number" min="0" step="any" id="st-${k}" data-st="${k}" value="${typeof ov[k] === "number" ? ov[k] : ""}" placeholder="${typeof imp[k] === "number" ? imp[k] : "—"}">
      <span class="econ-from">${typeof ov[k] === "number" ? (typeof imp[k] === "number" && imp[k] !== ov[k] ? "typed · Org Modeling says " + imp[k] : "typed") : typeof imp[k] === "number" ? "from Org Modeling" : "not known"}</span></div>`).join("")}</div>
    <div class="econ-foot"><input type="text" id="st-note" value="${esc(ov.note || "")}" placeholder="Note: where typed figures come from"></div></div>`;
}

/* ---------- This unit's value streams: process owner, steps and handoffs ----------
   Figures from Process Map Studio's process summary, or typed (for example
   read off its leadership view). A typed figure wins; clear it to go back. */
const PROC_EDIT = [["steps", "Steps"], ["decisions", "Decisions"], ["approvals", "Approvals"], ["handoffs", "Handoffs"],
  ["roles", "Roles involved"], ["rework_loops", "Rework loops"], ["work_h", "Work time (hours)"], ["wait_h", "Waiting time (hours)"],
  ["steps_differing", "Steps run differently from the reference unit"],
  ["systems", "Systems used"], ["handoffs_manual", "Handoffs done by hand (re-keyed, email, paper, verbal)"], ["off_system_steps", "Steps done off-system"], ["no_record_steps", "Steps that leave no record"]];
function setProcessOwner(ref, value) {
  const v = String(value || "").trim().slice(0, 80);
  const pf = state.processFacts[ref] = Object.assign({}, state.processFacts[ref] || {});
  if (v) pf.process_owner = v; else delete pf.process_owner;
  if (!Object.keys(pf).length) delete state.processFacts[ref];
  state.changeLog.push({ at: nowIso(), cluster: ref, lens: "—", from: 0, to: 0, rationale: v ? "Process owner set: " + v : "Process owner cleared", by: state.actor || "You" });
}
function csProcessCard() {
  const list = unitProcesses(state), who = state.country || state.workspaceName;
  const hrs = m => typeof m === "number" ? Math.round(m / 60 * 10) / 10 : null;
  const box = (x, k) => {
    const mk = k === "work_h" ? "work_min" : k === "wait_h" ? "wait_min" : k;
    const conv = v => (k === "work_h" || k === "wait_h") ? hrs(v) : v;
    const t = conv(x.typed[mk]), im = conv(x.imported[mk]);
    return `<div class="econ-f"><label for="pf-${esc(x.ref)}-${k}">${(PROC_EDIT.find(e => e[0] === k) || [])[1]}</label>
      <input type="number" min="0" step="any" id="pf-${esc(x.ref)}-${k}" data-pf="${esc(x.ref)}|${k}" value="${t === null || t === undefined ? "" : t}" placeholder="${im === null || im === undefined ? "—" : im}">
      <span class="econ-from">${t !== null && t !== undefined ? (im !== null && im !== undefined && im !== t ? "typed · " + esc(x.source || "file") + " says " + im : "typed") : im !== null && im !== undefined ? "from " + esc(x.source) : "not known"}</span></div>`;
  };
  const blocks = list.map(x => `<div class="pf-block"><h3><span class="ref-chip">${esc(x.ref)}</span> ${esc(x.name || "Value stream")}</h3>
    ${stagesOf(state, x.ref).length ? `<p class="pf-stages">Stages: ${stagesOf(state, x.ref).map(s => `<span class="ref-chip">${esc(s.ref)}</span> ${esc(s.name)}`).join(" → ")}</p>` : ""}
    <div class="econ-grid"><div class="econ-f pf-owner"><label for="pf-${esc(x.ref)}-owner">Process owner (role)</label>
      <input type="text" id="pf-${esc(x.ref)}-owner" data-pf-owner="${esc(x.ref)}" value="${esc(x.typed.process_owner || "")}" placeholder="${esc(x.imported.process_owner || "role accountable end to end")}">
      <span class="econ-from">${x.typed.process_owner ? (x.imported.process_owner && x.imported.process_owner !== x.typed.process_owner ? "typed · " + esc(x.source) + " says " + esc(x.imported.process_owner) : "typed") : x.imported.process_owner ? "from " + esc(x.source) : "⚑ no process owner named"}</span></div>
      ${PROC_EDIT.map(([k]) => box(x, k)).join("")}</div></div>`).join("");
  return `<div class="vc-tablewrap cs-unitcard" id="cs-proc">
    <div class="sig-brief-head"><h2>Value streams: owner, steps and handoffs in ${esc(who)}</h2><span class="sig-meta">for readout page 5</span></div>
    <p class="ho-note">One block per value stream this unit has chosen to map (Hand-off) or has figures for. A handoff is a step passing the work to a different role. Figures come from Process Map Studio's findings file when it carries them; type a figure to use your own, clear it to go back.</p>
    ${blocks || `<div class="alert-empty">No value stream chosen in this unit yet. Choose one on Hand-off (Pilot now), or import Process Map Studio's findings.</div>`}</div>`;
}

/* ---------- Data and systems: three facts per unit (design choice 4) ---------- */
function csDataCard() {
  const d = ensureDataFacts(state), who = state.country || state.workspaceName;
  return `<div class="vc-tablewrap cs-unitcard" id="cs-data">
    <div class="sig-brief-head"><h2>Data and systems: ${esc(who)}</h2><span class="sig-meta">design choice 4 · for readout page 2</span></div>
    <p class="ho-note">Three facts about this unit's data backbone. How data moves along the mapped value stream (systems, handoffs done by hand, steps off-system) is under Value streams below.</p>
    <div class="econ-grid">
      <div class="econ-f"><label for="df-cargo">Core cargo system</label><input type="text" id="df-cargo" data-df="cargo_system" value="${esc(d.cargo_system || "")}" placeholder="the system of record for shipments"></div>
      <div class="econ-f"><label for="df-eawb">e-AWB share (%)</label><input type="number" min="0" max="100" step="any" id="df-eawb" data-df="eawb_pct" value="${typeof d.eawb_pct === "number" ? d.eawb_pct : ""}" placeholder="—"></div>
      <div class="econ-f"><label for="df-one">ONE Record readiness</label><select id="df-one" data-df="one_record">${Object.keys(ONE_RECORD).map(k => `<option value="${k}" ${(d.one_record || "") === k ? "selected" : ""}>${ONE_RECORD[k]}</option>`).join("")}</select></div>
    </div>
    <div class="econ-foot"><input type="text" id="df-note" data-df="note" value="${esc(d.note || "")}" placeholder="Note: source and date of these facts"></div></div>`;
}

/* ---------- Decisions typed by the owner (design choice 3) ---------- */
function csDecisionCard() {
  const list = ensureDecisions(state), who = state.country || state.workspaceName;
  const gsel = x => `<select data-dec="${esc(x.id)}|grade"><option value="" ${!x.grade ? "selected" : ""}>No grade</option>${["confirmed", "indicated", "hypothesis"].map(g => `<option value="${g}" ${x.grade === g ? "selected" : ""}>${esc(gradeMeta(g).label)}</option>`).join("")}</select>`;
  const inp = (x, k, ph, type) => `<input type="${type || "text"}" ${type === "number" ? 'min="0" step="any"' : ""} data-dec="${esc(x.id)}|${k}" value="${esc(x[k] === null || x[k] === undefined ? "" : x[k])}" placeholder="${ph}">`;
  const rows = list.map(x => `<tr><td>${inp(x, "title", "the decision")}</td><td>${inp(x, "on_paper", "role on paper")}</td><td>${inp(x, "decided_by", "role in practice")}</td>
    <td>${inp(x, "accountable", "role accountable")}</td><td>${inp(x, "days", "days", "number")}</td>
    <td><label class="dec-c"><input type="checkbox" data-dec="${esc(x.id)}|contested" ${x.contested ? "checked" : ""}> disputed</label></td><td>${gsel(x)}</td>
    <td><button class="mini-btn danger" data-dec-del="${esc(x.id)}" title="Remove">✕</button></td></tr>`).join("");
  return `<div class="vc-tablewrap cs-unitcard" id="cs-dec">
    <div class="sig-brief-head"><h2>Decisions you add: ${esc(who)}</h2><span class="sig-meta">design choice 3 · for readout page 3</span><button class="mini-btn" id="dec-add">＋ Add a decision</button></div>
    <p class="ho-note">For a decision no app has mapped, for example who approves a local deviation from a standard, and how many days it takes. Roles only. Grade it like any other evidence.</p>
    <div class="sop-wrap"><table class="delta-table sop-table dec-table"><thead><tr><th>Decision</th><th>On paper</th><th>Decides in practice</th><th>Accountable</th><th>Days</th><th></th><th>Grade</th><th></th></tr></thead>
    <tbody>${rows || `<tr><td colspan="8" class="cs-none" style="text-align:center">None added.</td></tr>`}</tbody></table></div></div>`;
}

/* ---------- Role families in this unit (design choice 3) ---------- */
function csFamilyCard() {
  const list = unitFamilies(state), who = state.country || state.workspaceName;
  const frames = currentFrames().frames || [];
  const cmp = frames.length > 1 ? familyComparison(frames) : null;
  const status = x => { const r = cmp && cmp.rows.find(y => y.key === x.key); return r ? ({ common: "in every unit", some: "in some units", unique: "only in " + r.present[0], none: "in no unit" })[r.status] : ""; };
  const rcSel = (x, attr) => `<select ${attr}><option value="" ${!x.reason_class ? "selected" : ""}>Why? not said</option>${["required", "chosen", "inherited", "unknown"].map(k => `<option value="${k}" ${x.reason_class === k ? "selected" : ""}>${esc(REASON_CLASSES[k].label)}</option>`).join("")}</select>`;
  const rows = list.map(x => {
    const imp = x.source !== "manual";
    const attr = k => imp ? `data-fam-imp="${esc(x.return_id)}|${x.index}|${k}"` : `data-fam="${esc(x.id)}|${k}"`;
    return `<tr><td>${x.ref ? `<span class="ref-chip">${esc(x.ref)}</span> ` : ""}${imp ? `<strong>${esc(x.name)}</strong>` : `<input type="text" ${attr("name")} value="${esc(x.name)}">`}</td>
      <td><input type="number" min="0" step="1" ${attr("headcount")} value="${x.headcount === null ? "" : x.headcount}" placeholder="${imp && typeof x.imported_headcount === "number" ? x.imported_headcount : "to confirm"}"></td>
      <td><span class="fam-status">${esc(status(x))}</span></td><td>${rcSel(x, attr("reason_class"))}</td><td><input type="text" ${attr("reason")} value="${esc(x.reason || "")}" placeholder="why it is here, or not"></td>
      <td>${imp ? `<span class="cs-sub">${esc(x.source)}${x.edited ? " · corrected" : ""}</span>` : `<button class="mini-btn danger" data-fam-del="${esc(x.id)}" title="Remove">✕</button>`}</td></tr>`;
  }).join("");
  return `<div class="vc-tablewrap cs-unitcard" id="cs-fam">
    <div class="sig-brief-head"><h2>Role families: ${esc(who)}</h2><span class="sig-meta">design choice 3 · for readout page 4</span><button class="mini-btn" id="fam-add">＋ Add a family</button></div>
    <p class="ho-note">All roles, grouped into families so units can be compared despite different job titles. Org Modeling defines them once for the whole org file (RF-nn); you can add your own. Head-count 0 means absent here. Say why a family exists in only some units.</p>
    <div class="sop-wrap"><table class="delta-table sop-table fam-table"><thead><tr><th>Family</th><th>Head-count</th><th>Across units</th><th>Why</th><th>Reason</th><th></th></tr></thead>
    <tbody>${rows || `<tr><td colspan="6" class="cs-none" style="text-align:center">No role families yet.</td></tr>`}</tbody></table></div></div>`;
}

/* ---------- This unit's SOPs: who owns them and who updates them ----------
   The owner's own entries are edited in place. Process Map Studio's are
   corrected in place: its value is kept, the correction is marked. */
const SOP_COLS = [["title", "SOP", "e.g. Load planning procedure"], ["governs", "Governs", "VS-01 or CAP-01"], ["owner_role", "Owner (role)", "role accountable for it"],
  ["updated_by", "Updated by (role)", "role that keeps it current"], ["version_date", "Version date", "YYYY-MM"], ["last_reviewed", "Last reviewed", "YYYY-MM"], ["review_due", "Review due", "YYYY-MM"]];
function csSopCard() {
  const list = unitSops(state);
  const who = state.country || state.workspaceName;
  const ctl = (v, attr) => `<select ${attr}><option value="" ${v === null ? "selected" : ""}>Not known</option><option value="yes" ${v === true ? "selected" : ""}>Yes</option><option value="no" ${v === false ? "selected" : ""}>No</option></select>`;
  const rows = list.map(x => {
    const flags = sopFlags(x);
    const imp = x.source !== "manual";
    const attr = k => imp ? `data-sop-imp="${esc(x.return_id)}|${x.index}|${k}"` : `data-sop="${esc(x.id)}|${k}"`;
    const cells = SOP_COLS.map(([k, , ph]) => imp && k === "governs"
      ? `<td><span class="cs-sub">${esc(x.governs || "—")}</span></td>`
      : `<td><input type="text" ${attr(k === "title" && imp ? "sop_title" : k)} value="${esc(x[k] || "")}" placeholder="${ph}"></td>`).join("");
    return `<tr>${cells}<td>${ctl(x.controlled, attr(imp ? "controlled_copy" : "controlled"))}</td>
      <td class="sop-flags">${flags.length ? flags.map(f => `<span class="sop-flag">⚑ ${esc(f)}</span>`).join("") : `<span class="sop-ok">✓ in order</span>`}</td>
      <td>${imp ? `<span class="ref-chip">${esc(x.ref)}</span><span class="cs-sub">${esc(x.source)}${x.edited ? " · corrected" : ""}</span>` : `<button class="mini-btn danger" data-sop-del="${esc(x.id)}" title="Remove this SOP">✕</button>`}</td></tr>`;
  }).join("");
  return `<div class="vc-tablewrap cs-unitcard" id="cs-sops">
    <div class="sig-brief-head"><h2>SOPs: who owns and updates them in ${esc(who)}</h2><span class="sig-meta">for readout page 5</span>
      <button class="mini-btn" id="sop-add">＋ Add an SOP</button></div>
    <p class="ho-note">List the SOPs that govern the work you are examining. Name roles, never people. Process Map Studio's SOPs appear here when its findings file carries them; you can correct them. Dates as YYYY-MM.</p>
    <div class="sop-wrap"><table class="delta-table sop-table"><thead><tr>${SOP_COLS.map(c => `<th>${c[1]}</th>`).join("")}<th>Controlled copy</th><th>Needs attention</th><th></th></tr></thead>
    <tbody>${rows || `<tr><td colspan="10" class="cs-none" style="text-align:center">No SOPs listed for this unit yet.</td></tr>`}</tbody></table></div></div>`;
}

/* ---------- Tab 3: the EXCO readout ---------- */
function roFindingList(list, n, empty) {
  if (!list.length) return `<p class="ro-empty">${empty}</p>`;
  const top = strongestFirst(list).slice(0, n);
  return `<ul class="ro-finds">${top.map(f => `<li>${f.grade ? `<span class="grade-pill g-${f.grade}">${esc(gradeMeta(f.grade).label)}</span>` : ""}
      <strong>${esc(f.title)}</strong>${f.figure ? ` <span class="ro-fig">${esc(f.figure)}</span>` : ""} ${whyChip(f)}
      ${f.detail ? `<span class="ro-detail">${esc(f.detail)}</span>` : ""}<span class="ref-chip">${esc(f.ref || "")}</span></li>`).join("")}</ul>
    ${list.length > n ? `<p class="ro-more">and ${list.length - n} more in the findings register</p>` : ""}`;
}

function roDecisionList(list, n, empty) {
  if (!list.length) return `<p class="ro-empty">${empty}</p>`;
  const top = strongestFirst(list).slice(0, n);
  return `<ul class="ro-finds">${top.map(f => {
    const d = decisionView(f);
    const who = d.known ? `<span class="ro-who"><span>On paper: <strong>${esc(d.on_paper || "not stated")}</strong></span><span>Decides: <strong>${esc(d.decided_by || "not stated")}</strong>${d.offPaper ? " ⚑" : ""}</span><span>Accountable: <strong>${esc(d.accountable || "not stated")}</strong>${d.contested ? " (sources disagree)" : ""}${d.split ? " ⚑ not the one who decides" : ""}</span>${d.edited ? `<em>entered by the owner</em>` : ""}</span>` : "";
    return `<li>${f.grade ? `<span class="grade-pill g-${f.grade}">${esc(gradeMeta(f.grade).label)}</span>` : ""}
      <strong>${esc(f.title)}</strong>${f.figure ? ` <span class="ro-fig">${esc(f.figure)}</span>` : ""} ${whyChip(f)}${who}${f.typed ? "" : `<span class="ref-chip">${esc(f.ref || "")}</span>`}</li>`;
  }).join("")}</ul>${list.length > n ? `<p class="ro-more">and ${list.length - n} more in the findings register</p>` : ""}`;
}

/* Readout page 1: each unit's economics side by side. Amounts are only
   lined up when every unit uses the same currency and unit. */
function roEconomics(m, frames) {
  if (!m.econAny) return "";
  const cols = m.countries;
  const st = id => (frames.find(f => f.id === id) || {}).state || state;
  const colsE = [
    ["Revenue", c => econFmt(c.econ.e.revenue, "money", st(c.id))],
    ["Manpower cost", c => econFmt(c.econ.e.manpower_cost, "money", st(c.id))],
    ["Non-manpower cost", c => econFmt(c.econ.e.non_manpower_cost, "money", st(c.id))],
    ["Manpower share of cost", c => econFmt(c.econ.r.mp_share_cost, "pct")],
    ["Manpower ÷ revenue", c => econFmt(c.econ.r.mp_to_revenue, "pct")],
    ["Head-count", c => econFmt(c.econ.e.headcount, "num")],
    ["Revenue per head", c => econFmt(c.econ.r.revenue_per_head, "moneyper", st(c.id))],
    ["Manpower cost per head", c => econFmt(c.econ.r.mp_cost_per_head, "moneyper", st(c.id))],
    ["Volume per head", c => econFmt(c.econ.r.volume_per_head, "num")],
    ["Cost per unit of volume", c => econFmt(c.econ.r.cost_per_volume, "moneyper", st(c.id))],
    ["Revenue per unit of volume", c => econFmt(c.econ.r.revenue_per_volume, "moneyper", st(c.id))]
  ];
  const notes = [];
  if (!m.econSameMoney) notes.push("The units use different currencies or units, so amounts and amounts per head cannot be compared directly. Percentages and volume per head can.");
  if (m.econLabels.length > 1) notes.push("The units measure volume differently (" + m.econLabels.join(", ") + "), so volume per head and cost per unit are not comparable.");
  const est = cols.filter(c => c.econ && !c.econ.e.validated).map(c => c.label);
  const periods = Array.from(new Set(cols.filter(c => c.econ).map(c => c.econ.e.period || "period not stated")));
  if (periods.length > 1) notes.push("The units report different periods (" + periods.join(", ") + ").");
  return `<h3 class="ro-sub">Cost and productivity${periods.length === 1 ? " · " + esc(periods[0]) : ""}</h3>
    <table class="ro-econ"><thead><tr><th></th>${colsE.map(x => `<th>${x[0]}${x[0] === "Volume per head" && m.econLabels.length === 1 ? " (" + esc(m.econLabels[0]) + ")" : ""}</th>`).join("")}</tr></thead>
    <tbody>${cols.map(c => `<tr><td><strong>${esc(c.label)}</strong>${c.econ && !c.econ.e.validated ? ` <span class="est-tag">est.</span>` : ""}</td>${c.econ ? colsE.map(x => `<td>${x[1](c)}</td>`).join("") : `<td colspan="${colsE.length}"><span class="cs-none">not entered</span></td>`}</tr>`).join("")}</tbody></table>
    <p class="ro-foot">${notes.map(esc).join(" ")} ${est.length ? "Estimates until finance validates them: " + esc(est.join(", ")) + "." : "Validated by finance."}</p>`;
}

/* Readout page 4: spans and layers per unit, from Org Modeling. The highest
   and lowest are marked with a symbol, not colour alone. */
const STRUCT_COLS = [["headcount", "Head-count"], ["managers", "Managers"], ["manager_ratio_pct", "Managers %"], ["layers", "Layers"],
  ["median_span", "Median span"], ["spans_within", "Spans within benchmark"], ["single_report_managers", "One-report managers"], ["health_score", "Health /100"]];
function roStructure(m) {
  if (!m.structureAny) return `<p class="ro-empty">No structure figures imported. Import each unit's Org Modeling findings file to see head-count, layers and spans side by side.</p>`;
  const cols = STRUCT_COLS.filter(([k]) => m.countries.some(c => c.structure && typeof c.structure.metrics[k] === "number"));
  const ext = {};
  cols.forEach(([k]) => {
    const vals = m.countries.filter(c => c.structure && typeof c.structure.metrics[k] === "number").map(c => c.structure.metrics[k]);
    if (vals.length > 1 && Math.max(...vals) !== Math.min(...vals)) ext[k] = { hi: Math.max(...vals), lo: Math.min(...vals) };
  });
  const fmtv = (k, v) => k === "manager_ratio_pct" ? v + "%" : k === "spans_within" ? v : (Math.round(v * 100) / 100).toLocaleString("en-US");
  const val = (c, k) => {
    if (!c.structure) return `<span class="cs-none">—</span>`;
    const v = c.structure.metrics[k];
    if (typeof v !== "number") return `<span class="cs-none">—</span>`;
    const e = ext[k];
    const mark = e ? (v === e.hi ? ` <span class="ro-hi" title="Highest">▲</span>` : v === e.lo ? ` <span class="ro-lo" title="Lowest">▽</span>` : "") : "";
    const of = k === "spans_within" && typeof c.structure.metrics.managers === "number" ? " of " + c.structure.metrics.managers : "";
    return fmtv(k, v) + of + mark;
  };
  const missing = m.countries.filter(c => !c.structure && c.tier !== "scored").map(c => c.label);
  const broken = m.countries.filter(c => c.structure && typeof c.structure.metrics.supervisors_no_reports === "number" && c.structure.metrics.supervisors_no_reports > 0);
  return `<h3 class="ro-sub">Spans and layers</h3>
    <table class="ro-econ"><thead><tr><th></th>${cols.map(([, l]) => `<th>${l}</th>`).join("")}</tr></thead>
    <tbody>${m.countries.map(c => `<tr><td><strong>${esc(c.label)}</strong></td>${cols.map(([k]) => `<td>${val(c, k)}</td>`).join("")}</tr>`).join("")}</tbody></table>
    <p class="ro-foot">▲ highest · ▽ lowest. Counted by Org Modeling from each unit's org file; a manager's span counts direct reports in any unit.${missing.length ? " No org file imported for " + esc(missing.join(", ")) + "." : ""}</p>
    ${broken.length ? `<p class="ro-call">⚑ Reporting lines incomplete in ${esc(broken.map(c => c.label + " (" + c.structure.metrics.supervisors_no_reports + " supervisory roles with no reports)").join(", "))}: spans there are not reliable until the org file is fixed.</p>` : ""}`;
}

/* Keep the brief editor open while the owner works in it, including after a refused value. */
function reopenBrief() { const d = document.querySelector(".br-edit"); if (d) d.open = true; }

/* Readout page 6: the design brief, the foundation design starts from
   (the board's design brief). Bars are the owner's judgement; the rest is
   assembled from the pages before. */
function roBrief(m, cmp) {
  const b = ensureBrief(cmp), bm = briefModel(m);
  const set = [1, 2, 3, 4].filter(c => b.choices[c] && ["today", "norm", "ambition"].some(k => typeof b.choices[c][k] === "number"));
  const bar = c => { const x = b.choices[c] || {}; return `<div class="br-row"><span class="br-l"><strong>${c}</strong> ${esc(DESIGN_CHOICES[c])}${x.note ? ` <em>· ${esc(x.note)}</em>` : ""}</span>
      <span class="br-track">${typeof x.today === "number" ? `<i class="br-now" style="width:${x.today}%"></i>` : ""}${typeof x.norm === "number" ? `<b class="br-norm" style="left:${x.norm}%" title="Industry norm"></b>` : ""}${typeof x.ambition === "number" ? `<b class="br-amb" style="left:${x.ambition}%" title="Leapfrog ambition"></b>` : ""}</span></div>`; };
  const box = (h, items, empty) => `<div class="br-box"><h4>${h}</h4>${items.length ? `<ul>${items.join("")}</ul>` : `<p class="ro-empty">${empty}</p>`}</div>`;
  const practice = (b.practice || "").split("\n").map(x => x.trim()).filter(Boolean).slice(0, 3);
  const editor = `<details class="br-edit no-print"><summary>Set the design brief: today, norm and ambition per design choice, and practice worth scaling</summary>
      <table class="delta-table"><thead><tr><th>Design choice</th><th>Today</th><th>Industry norm</th><th>Leapfrog ambition</th><th>Note</th></tr></thead><tbody>
      ${[1, 2, 3, 4].map(c => { const x = b.choices[c] || {}; return `<tr><td>${c} ${esc(DESIGN_CHOICES[c])}</td>${["today", "norm", "ambition"].map(k => `<td><input type="number" min="0" max="100" step="1" data-brief="${c}|${k}" value="${typeof x[k] === "number" ? x[k] : ""}" placeholder="0–100"></td>`).join("")}<td><input type="text" data-brief="${c}|note" value="${esc(x.note || "")}" placeholder="optional"></td></tr>`; }).join("")}
      </tbody></table>
      <p class="ho-note">Your judgement on one scale from 0 to 100: where the units sit today (the weakest, or a typical unit), where the industry norm sits, and the leapfrog ambition. Catching up means reaching the norm; leapfrogging means designing for the ambition.</p>
      <label for="br-practice">Proven practice to scale, one per line</label><textarea id="br-practice" rows="3" placeholder="e.g. Belmar's reusable bid pack and one-day price approval">${esc(b.practice || "")}</textarea></details>`;
  return `<div class="br-head"><h3 class="ro-sub">The design brief: what design starts from</h3>${set.length ? `<div class="br-legend"><span><i class="br-now"></i>Today</span><span><b class="br-norm"></b>Industry norm</span><span><b class="br-amb"></b>Leapfrog ambition</span></div>` : ""}</div>${editor}
    ${set.length ? [1, 2, 3, 4].map(bar).join("")
      : `<p class="ro-empty">Today, norm and ambition per design choice are not set yet.</p>`}
    <div class="br-boxes">
      ${box("Fixed constraints (Required)", bm.constraints.map(x => `<li>${esc(x.text)}</li>`), "No difference classed Required yet.")}
      ${box("Proven practice to scale", practice.map(x => `<li>${esc(x)}</li>`), "Not written yet.")}
      ${box("Hypotheses to test in design", bm.hypotheses.map(f => `<li><span class="ref-chip">${esc(f.ref || "")}</span> ${esc(f.title)}</li>`), "None imported yet. They come from Org Modeling and Process Map Studio.")}
      ${box("Baseline the scoreboard will track", bm.baseline.map(x => `<li>${esc(x)}</li>`), "Nothing scored yet.")}
    </div>`;
}

/* Readout page 2: the data backbone and the deviation share, per unit, on
   the value stream most units have mapped (design choices 1 and 4). */
function roBackbone(m) {
  const vs = m.sharedVS;
  const anyData = m.countries.some(c => Object.keys(c.data).some(k => k !== "note"));
  if (!vs && !anyData) return `<h3 class="ro-sub">Data backbone and deviation from the reference</h3><p class="ro-empty">No data-and-systems facts yet. Add them per unit under Findings.</p>`;
  const f = (c, k) => { const x = c.processes.find(p => p.ref === vs); return x && typeof x.facts[k] === "number" ? x.facts[k] : null; };
  const pct = c => { const d = f(c, "steps_differing"), n = f(c, "steps"); return d !== null && n ? Math.round(d / n * 100) + "%" : "—"; };
  const dash = v => v === null || v === undefined ? "—" : v;
  const rows = m.countries.map(c => `<tr><td><strong>${esc(c.label)}</strong></td><td>${esc(c.data.cargo_system || "—")}</td><td>${typeof c.data.eawb_pct === "number" ? c.data.eawb_pct + "%" : "—"}</td><td>${esc(ONE_RECORD[c.data.one_record || ""])}</td>
    <td>${dash(f(c, "systems"))}</td><td>${dash(f(c, "handoffs_manual"))}${f(c, "handoffs") ? " of " + f(c, "handoffs") : ""}</td><td>${dash(f(c, "off_system_steps"))}</td><td>${dash(f(c, "no_record_steps"))}</td><td>${pct(c)}</td></tr>`).join("");
  return `<h3 class="ro-sub">Data backbone and deviation from the reference${vs ? " · " + esc(vs) : ""}</h3>
    <table class="ro-econ"><thead><tr><th></th><th>Core cargo system</th><th>e-AWB</th><th>ONE Record</th><th>Systems</th><th>Handoffs by hand</th><th>Off-system steps</th><th>Steps with no record</th><th>Steps run differently</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="ro-foot">Steps run differently: share of the value stream's steps a unit runs differently from the reference unit. For scale: ${esc(DEVIATION_REFERENCE)}.</p>`;
}

/* Readout page 4: role families common to every unit, in some, or unique. */
function roFamilies(m) {
  const F = m.families;
  if (!F.rows.length) return "";
  const uniq = F.unique.concat(F.some).slice(0, 2).map(r => {
    const whoWhy = Object.keys(r.reasons).find(u => r.reasons[u].cls && r.reasons[u].cls !== "unknown");
    const why = whoWhy ? Object.assign({ unit: whoWhy }, r.reasons[whoWhy]) : null;
    return `<li><strong>${esc(r.name)}</strong>${r.ref ? ` <span class="ref-chip">${esc(r.ref)}</span>` : ""}: ${r.status === "unique" ? "only in " + esc(r.present[0]) : "in " + esc(r.present.join(", "))}${why ? ` · ${esc(why.unit)}: <span class="cs-why why-${why.cls}">${esc(REASON_CLASSES[why.cls].label)}</span> ${esc(why.text || "")}` : ` · <span class="am">⚑ why not said</span>`}</li>`;
  }).join("");
  return `<h3 class="ro-sub">Role families across ${F.units.length} units</h3>
    <p class="ro-line"><strong>${F.common.length}</strong> in every unit · <strong>${F.some.length}</strong> in some · <strong>${F.unique.length}</strong> in one only${F.unexplained.length ? ` · <span class="am">${F.unexplained.length} not yet explained</span>` : ""}</p>
    ${uniq ? `<ul class="ro-pilots ro-sopnotes">${uniq}</ul>` : ""}`;
}

/* Readout page 5: the same value stream in each unit, side by side. */
function roProcesses(m) {
  if (!m.processAny) return `<h3 class="ro-sub">Steps, handoffs and process owners</h3><p class="ro-empty">No value stream chosen or measured yet.</p>`;
  const rows = [];
  m.countries.forEach(c => c.processes.forEach(x => rows.push({ c, x })));
  rows.sort((a, b) => a.x.ref.localeCompare(b.x.ref, undefined, { numeric: true }));
  const ext = {};
  ["steps", "handoffs"].forEach(k => {
    const byRef = {};
    rows.forEach(r => { if (typeof r.x.facts[k] === "number") (byRef[r.x.ref] = byRef[r.x.ref] || []).push(r.x.facts[k]); });
    Object.keys(byRef).forEach(ref => { const v = byRef[ref]; if (v.length > 1 && Math.max(...v) !== Math.min(...v)) ext[ref + k] = { hi: Math.max(...v), lo: Math.min(...v) }; });
  });
  const num = (r, k) => { const v = r.x.facts[k]; if (typeof v !== "number") return `<span class="cs-none">—</span>`; const e = ext[r.x.ref + k]; return v + (e ? (v === e.hi ? ` <span class="ro-hi" title="Most">▲</span>` : v === e.lo ? ` <span class="ro-lo" title="Fewest">▽</span>` : "") : ""); };
  const hrs = v => typeof v === "number" ? (Math.round(v / 60 * 10) / 10) + " h" : "—";
  const body = rows.map(r => `<tr><td><span class="ref-chip">${esc(r.x.ref)}</span> ${esc(r.x.name)}</td><td><strong>${esc(r.c.label)}</strong></td>
    <td>${r.x.process_owner ? esc(r.x.process_owner) : `<span class="am">⚑ none named</span>`}</td><td>${num(r, "steps")}</td>
    <td>${typeof r.x.facts.decisions === "number" || typeof r.x.facts.approvals === "number" ? (r.x.facts.decisions || 0) + " / " + (r.x.facts.approvals || 0) : "—"}</td>
    <td>${num(r, "handoffs")}</td><td>${typeof r.x.facts.roles === "number" ? r.x.facts.roles : "—"}</td><td>${hrs(r.x.facts.work_min)} / ${hrs(r.x.facts.wait_min)}</td></tr>`).join("");
  return `<h3 class="ro-sub">Steps, handoffs and process owners</h3>
    <table class="ro-econ"><thead><tr><th>Value stream</th><th></th><th>Process owner</th><th>Steps</th><th>Decisions / approvals</th><th>Handoffs</th><th>Roles</th><th>Work / waiting</th></tr></thead><tbody>${body}</tbody></table>`;
}

/* Readout page 5: who owns and updates the SOPs, per unit. */
function roSops(m) {
  if (!m.sopAny) return `<h3 class="ro-sub">Who owns and updates the SOPs</h3><p class="ro-empty">No SOPs listed. Add them per unit under Findings, or import Process Map Studio's findings.</p>`;
  const pct = (a, n) => n ? Math.round(a / n * 100) + "%" : "—";
  const rows = m.countries.map(c => { const x = c.sops; return `<tr><td><strong>${esc(c.label)}</strong></td>${x.n ? `<td>${x.n}</td><td>${x.owned} (${pct(x.owned, x.n)})</td><td>${x.ownerUpdates}</td><td>${x.current} (${pct(x.current, x.n)})</td><td>${x.controlled}</td><td>${x.departing || "—"}</td><td>${x.attention}</td>` : `<td colspan="7"><span class="cs-none">no SOPs listed</span></td>`}</tr>`; }).join("");
  const worst = [];
  m.countries.forEach(c => c.sops.list.filter(r => r.flags.length).slice(0, 2).forEach(r => worst.push(`<li><strong>${esc(c.label)}</strong>: ${esc(r.x.title)}${r.x.owner_role ? " (" + esc(r.x.owner_role) + ")" : ""} · ${esc(r.flags.join(", "))}</li>`)));
  const diffs = m.sopOwnerDiffs.slice(0, 2).map(d => `<li><strong>${esc(d.title)}</strong> is owned by ${esc(Object.keys(d.owners).map(u => d.owners[u] + " in " + u).join(", "))}</li>`);
  return `<h3 class="ro-sub">Who owns and updates the SOPs</h3>
    <table class="ro-econ"><thead><tr><th></th><th>SOPs</th><th>With an owner</th><th>Owner also updates</th><th>Reviewed on time</th><th>Controlled copies</th><th>Steps done differently</th><th>Need attention</th></tr></thead><tbody>${rows}</tbody></table>
    ${worst.length || diffs.length ? `<ul class="ro-pilots ro-sopnotes">${diffs.join("")}${worst.slice(0, 4).join("")}</ul>` : ""}`;
}

function roPerCountry(m, pick, n, emptyFor, list) {
  const tierOf = id => (m.countries.find(c => c.id === id) || {}).tier;
  return `<div class="ro-cols">${m.finds.per.map(p => `<div class="ro-col"><h4>${esc(p.label)}</h4>${
    !pick(p).length && tierOf(p.id) === "scored" ? `<p class="ro-empty">Scored only: not mapped, by design.</p>` : (list || roFindingList)(pick(p), n, emptyFor)}</div>`).join("")}</div>`;
}

function csReadout(ctx) {
  const { frames } = ctx;
  const m = readoutModel(state, frames);
  const cmp = state.comparison;
  const choiceLine = n => PAGE_CHOICES[n].length === 4 ? "All four design choices" : (PAGE_CHOICES[n].length > 1 ? "Design choices " : "Design choice ") + PAGE_CHOICES[n].map(c => c + " " + DESIGN_CHOICES[c]).join(" · ");
  const evLine = ev => { if (!ev) return ""; const t = ev.confirmed + ev.indicated + ev.hypothesis + ev.none; return t ? `<p class="ro-ev">Evidence on this page: <strong>${ev.confirmed}</strong> Confirmed · <strong>${ev.indicated}</strong> Indicated · <strong>${ev.hypothesis}</strong> Hypothesis${ev.none ? " · " + ev.none + " not graded" : ""}</p>` : `<p class="ro-ev">Evidence on this page: none yet.</p>`; };
  const page = (n, title, lede, body, ev) => `<section class="ro-page print-section">
      <header class="ro-head"><span class="ro-n">${n}</span><div><span class="ro-choice">${esc(choiceLine(n))}</span><h2>${title}</h2><p>${lede}</p></div></header>${body}${evLine(ev)}</section>`;
  const sumEv = list => list.reduce((a, c) => ({ confirmed: a.confirmed + c.confirmed, indicated: a.indicated + c.indicated, hypothesis: a.hypothesis + c.hypothesis, none: a.none + c.none }), { confirmed: 0, indicated: 0, hypothesis: 0, none: 0 });
  const cellEv = sumEv(m.countries.map(c => c.cellGrades));
  const findEv = pick => gradeCounts(m.finds.per.reduce((a, p) => a.concat(pick(p)), []));
  const single = frames.length < 2;

  /* What would weaken the paper, said before it is printed. */
  const gaps = [];
  if (single) gaps.push("Only one country is in the comparison, so pages 2 and 6 have nothing to compare.");
  if (m.unscored.length) gaps.push(m.unscored.join(", ") + " not scored yet.");
  if (m.partScored.length) gaps.push("Only partly scored: " + m.partScored.join(", ") + ". The unscored cells are left out, not counted as weak.");
  const unclassedMaterial = m.byClass.unclassified.filter(d => d.material).length;
  if (unclassedMaterial) gaps.push(unclassedMaterial + " material difference(s) not yet classed as Required, Chosen or Inherited.");
  const noFinds = m.finds.per.filter(p => !p.total && (m.countries.find(c => c.id === p.id) || {}).tier !== "scored").map(p => p.label);
  if (noFinds.length) gaps.push("No findings imported for " + noFinds.join(", ") + ", so pages 3 to 5 are thin there.");
  if (!(cmp.verdict || "").trim()) gaps.push("The one-line verdict on page 1 is not written.");
  { const b = ensureBrief(cmp); if (![1, 2, 3, 4].some(c => b.choices[c])) gaps.push("The design brief on page 6 has no today, norm and ambition set for any design choice."); }
  if (!m.econAny) gaps.push("No unit economics entered (Value Chain → Unit economics), so page 1 shows no cost or productivity.");
  else if (m.econMissing.length) gaps.push("Unit economics not entered for " + m.econMissing.join(", ") + ".");
  const decs = m.finds.per.reduce((a, p) => a.concat(p.decisions), []);
  const noWho = decs.filter(f => !decisionView(f).accountable).length;
  if (noWho) gaps.push(noWho + " decision finding(s) do not say who is accountable. Add it in the findings register if you know it.");
  const noSteps = m.countries.filter(c => c.tier !== "scored" && !c.processes.some(x => x.known)).map(c => c.label);
  if (noSteps.length) gaps.push("No steps and handoffs for " + noSteps.join(", ") + ". Import Process Map Studio's findings or type them under Findings.");
  const noOwner = m.countries.reduce((a, c) => a.concat(c.processes.filter(x => !x.process_owner).map(x => c.label + " " + x.ref)), []);
  if (noOwner.length) gaps.push("No process owner named for " + noOwner.join(", ") + ".");
  const noData = m.countries.filter(c => !Object.keys(c.data).some(k => k !== "note")).map(c => c.label);
  if (noData.length) gaps.push("No data-and-systems facts for " + noData.join(", ") + " (design choice 4).");
  if (m.families.unexplained.length) gaps.push(m.families.unexplained.length + " role famil" + (m.families.unexplained.length > 1 ? "ies exist" : "y exists") + " in only some units with no reason given.");
  const noSops = m.countries.filter(c => !c.sops.n && c.tier !== "scored").map(c => c.label);
  if (!m.sopAny) gaps.push("No SOPs listed for any unit, so page 5 cannot say who owns and updates them.");
  else if (noSops.length) gaps.push("No SOPs listed for " + noSops.join(", ") + ".");

  const tiles = m.countries.map(c => `<div class="ro-tile">
      <h4>${esc(c.label)} <span class="ref-chip">${esc(c.key)}</span></h4>
      ${c.assessed ? `<div class="ro-big"><span class="lvl-pill ${lvClass(c.avg)}">${fmt1(c.avg)}</span><span>average level of 4</span></div>
        <div class="ro-line"><strong>${c.weak}</strong> of ${c.assessed} scored cells need action</div>
        <div class="ro-line">${c.money ? `<strong>≈ ${esc(c.money.text)}</strong> at risk (estimate)` : "Money at risk: not estimated"}</div>`
        : `<div class="ro-big"><span class="cs-unscored">Not scored</span></div>`}
      <div class="ro-line muted">${c.scoredPct}% of cells scored · ${c.grounded}% cite a source</div></div>`).join("");
  const total = m.moneyComparable ? m.countries.reduce((a, c) => a + c.money.atRisk, 0) : null;

  const p1 = page(1, "Where we stand", "One line, then each country on the same scale.",
    `<div class="ro-own"><label for="ro-verdict">The verdict, in one or two sentences <span class="no-print">— yours to write; nothing here is generated</span></label>
      <textarea id="ro-verdict" class="no-print" placeholder="For example: The three countries run the same business on three different operating models. Two of the differences are required by regulation; the rest are inherited and cost us speed.">${esc(cmp.verdict || "")}</textarea>
      <p class="ro-quote">${(cmp.verdict || "").trim() ? esc(cmp.verdict) : "<em>Not written yet.</em>"}</p></div>
    <div class="ro-tiles">${tiles}</div>
    <p class="ro-foot">${total !== null ? `Across the countries: ≈ ${esc(fmtMoney(frames[0].state, total))} at risk (estimate, same currency and unit).` : (m.countries.filter(c => c.money).length > 1 ? "Money at risk is shown per country and not added up: the countries use different currencies or units." : "")}
      Money at risk is an estimate until finance validates the amount on each lever.</p>
    ${roEconomics(m, frames)}`, cellEv);

  const classCount = k => m.byClass[k].length;
  const p2 = page(2, "Where the countries differ", "Same capabilities, same scale. Wide gaps are flagged.",
    single ? `<p class="ro-empty">Add a second country to see the variation.</p>` :
    csMap(m.cmp, true) + `<div class="ro-counts">
      <div class="ro-count"><strong>${m.diffs.length}</strong><span>cells scored differently</span></div>
      <div class="ro-count"><strong>${m.material}</strong><span>material (two levels or more)</span></div>
      ${DIFF_CLASSES.map(k => `<div class="ro-count ask-${k.key}"><strong>${classCount(k.key)}</strong><span>${k.label}</span></div>`).join("")}
      <div class="ro-count"><strong>${classCount("unclassified")}</strong><span>still to classify</span></div></div>` + roBackbone(m) + roFamilies(m), cellEv);

  const splitN = decs.filter(f => decisionView(f).split).length, offN = decs.filter(f => decisionView(f).offPaper).length;
  const p3 = page(3, "Who really decides, and who is accountable", "Where decisions are made in practice, against where the documents say they are made, and who answers for the outcome.",
    (decs.length ? `<div class="ro-counts"><div class="ro-count"><strong>${decs.length}</strong><span>decision findings</span></div>
      <div class="ro-count"><strong>${offN}</strong><span>decided by a different role from the one on paper</span></div>
      <div class="ro-count"><strong>${splitN}</strong><span>the one who decides is not the one accountable</span></div></div>` : "") +
    roPerCountry(m, p => p.decisions, 4, "No decision-rights findings imported. They come from Process Map Studio, where a step is decided by a different role from the one on paper.", roDecisionList) +
    `<p class="ro-foot">Source: Process Map Studio and Org Modeling findings that concern who decides, owns or approves, decisions you added, and any correction you made. ⚑ marks a mismatch. Strongest evidence first.</p>`, findEv(p => p.decisions));

  const roleRows = m.roles.filter(r => r.differs || (r.anchor && r.gapIn.length));
  /* The structure table shares the page, so fewer role rows keep it to one printed page. */
  const roleCap = m.structureAny ? 2 : 5;
  const p4 = page(4, "Which roles exist where, and why", "The anchor roles the model depends on, country by country.",
    (roleRows.length ? csRoleTable(frames, roleRows.slice(0, roleCap)) + (roleRows.length > roleCap ? `<p class="ro-more">and ${roleRows.length - roleCap} more roles that differ or are missing, on the Compare tab</p>` : "") : `<p class="ro-empty">${m.roles.length ? "Every listed role has the same status in every country." : "No roles are listed yet."}</p>`) +
    (m.roleGaps.length ? `<p class="ro-call">⚑ ${m.roleGaps.length} anchor role${m.roleGaps.length > 1 ? "s are" : " is"} absent or thin somewhere: ${esc(m.roleGaps.slice(0, 3).map(r => r.title + " (" + r.gapIn.join(", ") + ")").join("; "))}${m.roleGaps.length > 3 ? "; and " + (m.roleGaps.length - 3) + " more" : ""}</p>` : "") +
    roStructure(m) +
    `<h3 class="ro-sub">Why the roles are there</h3>` +
    roPerCountry(m, p => p.people.filter(f => f.kind !== "role_family" && !(f.kind === "structural_baseline" && /^baseline\./.test(f.ref || "") && !f.reason_class)), m.structureAny ? 1 : 2, "No role findings imported. They come from Org Modeling and the Workbench."),
    findEv(p => p.people));

  const p5 = page(5, "How work really runs", "Steps, handoffs and who owns each process; where practice departs from the documents; who owns and updates the SOPs.",
    roProcesses(m) +
    roPerCountry(m, p => p.work.filter(f => f.kind !== "step" && f.kind !== "sop" && f.kind !== "process_summary"), 2, "No process findings imported. They come from Process Map Studio.") +
    roSops(m) +
    `<p class="ro-foot">Each line keeps the ID and grade it was given in the app that found it. Confirmed means verified at source; Indicated means supported but not verified; Hypothesis means still to test.</p>`, findEv(p => p.work));

  const askCol = k => {
    const meta = diffClassMeta(k), list = m.byClass[k];
    return `<div class="ro-ask ask-${k}"><h4>${esc(meta.ask)}</h4><p class="ro-askwhy">${esc(meta.label)}: ${esc(meta.means)}</p>
      ${list.length ? `<ul>${list.slice(0, 4).map(d => `<li><span class="ref-chip">${esc(d.ref)}</span> <strong>${esc(d.cluster)}</strong> · ${esc(d.lens)} <span class="ro-detail">${esc(d.high.join(", "))} L${d.hi} · ${esc(d.low.join(", "))} L${d.lo}${d.note ? " — " + esc(d.note) : ""}</span></li>`).join("")}</ul>${list.length > 4 ? `<p class="ro-more">and ${list.length - 4} more</p>` : ""}`
        : `<p class="ro-empty">Nothing classed here yet.</p>`}</div>`;
  };
  const quick = m.countries.filter(c => c.quickWins.length).map(c => `<li><strong>${esc(c.label)}</strong>: ${c.quickWins.slice(0, 4).map(q => `<span class="ref-chip">${esc(q.ref)}</span> ${esc(q.action || q.cluster + " · " + q.lens)}${q.owner ? " (" + esc(q.owner) + ")" : ""}`).join("; ")}${c.quickWins.length > 4 ? "; and " + (c.quickWins.length - 4) + " more" : ""}</li>`).join("");
  const pilots = m.countries.filter(c => c.pilots.length).map(c => `<li><strong>${esc(c.label)}</strong>: ${c.pilots.map(p => `<span class="ref-chip">${esc(p.ref)}</span> ${esc(p.name || "pilot not named")}${p.kpi ? " (" + esc(p.kpi) + ")" : ""}`).join("; ")}</li>`).join("");
  const p6 = page(6, "What we ask you to decide", "Every difference lands in one of three places.",
    `<div class="ro-asks">${["inherited", "chosen", "required"].map(askCol).join("")}</div>
    ${unclassedMaterial ? `<p class="ro-call">⚑ ${unclassedMaterial} material difference${unclassedMaterial > 1 ? "s are" : " is"} still to classify and ${unclassedMaterial > 1 ? "are" : "is"} not part of this ask.</p>` : ""}
    ${m.byClass.unclassified.length - unclassedMaterial ? `<p class="ro-foot">${m.byClass.unclassified.length - unclassedMaterial} smaller difference${m.byClass.unclassified.length - unclassedMaterial > 1 ? "s" : ""} (one level apart) ${m.byClass.unclassified.length - unclassedMaterial > 1 ? "are" : "is"} not classed and not part of this ask.</p>` : ""}
    ${quick || pilots ? `<div class="ro-two">${quick ? `<div><h3 class="ro-sub">Act now: quick-win candidates</h3><ul class="ro-pilots">${quick}</ul></div>` : ""}
    ${pilots ? `<div><h3 class="ro-sub">Where we would pilot the design</h3><ul class="ro-pilots">${pilots}</ul></div>` : ""}</div>` : ""}
    <div class="ro-own"><label for="ro-asks">The ask <span class="no-print">— what you need EXCO to agree to move to design</span></label>
      <textarea id="ro-asks" class="no-print" placeholder="For example: Agree to harmonise the three inherited differences; confirm the two chosen ones stay local for now; approve the export cargo pilot in Thailand.">${esc(cmp.asks || "")}</textarea>
      <p class="ro-quote">${(cmp.asks || "").trim() ? esc(cmp.asks) : "<em>Not written yet.</em>"}</p></div>
    ${roBrief(m, cmp)}`);

  return `<div class="ro-bar no-print">
      <div><strong>Six pages for EXCO.</strong> Everything is counted or quoted from the workspaces; the only words you write are the verdict and the ask.</div>
      <button class="btn-navy" id="ro-print">Print or save as PDF</button></div>
    ${gaps.length ? `<div class="cs-warn no-print"><strong>Before you present:</strong><ul>${gaps.map(g => `<li>${esc(g)}</li>`).join("")}</ul></div>` : `<div class="cs-ok no-print">✓ Every country is fully scored, every material difference is classed, and findings are in for each country.</div>`}
    <div class="ro-doc"><div class="ro-title"><h1>${esc(state.orgName)}: current state across ${frames.length} countr${frames.length === 1 ? "y" : "ies"}</h1>
      <p>${esc(frames.map(f => f.label).join(" · "))} · ${new Date().toLocaleDateString()}</p></div>
    ${p1}${p2}${p3}${p4}${p5}${p6}</div>`;
}

/* ---------- The view ---------- */
function viewCurrent() {
  const ctx = currentFrames();
  const body = currentTab === "findings" ? csFindings() : currentTab === "readout" ? csReadout(ctx) : csCompare(ctx);
  return `<div class="view-note no-print"><strong>Current state, before any design.</strong> What roles exist, who really decides, how work really runs, and how that differs from one country to the next. Compare the countries, bring in what the other apps found, then take six pages to EXCO.</div>
    <div class="cs-tabs no-print" role="tablist">${CS_TABS.map((t, i) => `<button class="cs-tab ${currentTab === t.key ? "active" : ""}" data-cs-tab="${t.key}" role="tab" aria-selected="${currentTab === t.key}"><b>${i + 1}</b> ${t.label}</button>`).join("")}</div>
    <div class="cs-body">${body}</div>
    <input type="file" id="file-return" accept="application/json,.json" multiple hidden>`;
}

function importReturnFiles(fileList) {
  const files = Array.from(fileList || []);
  let done = 0, added = 0; const problems = [];
  const finish = () => {
    if (++done < files.length) return;
    renderAll();
    toast(problems.length ? "Not imported: " + problems[0] : added + " finding" + (added === 1 ? "" : "s") + " imported. No score was changed.");
  };
  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const ret = normaliseReturn(JSON.parse(reader.result));
        const errs = validateReturn(ret);
        if (errs.length) throw new Error(errs[0]);
        /* The same file imported twice replaces the first copy. */
        state.returns = (state.returns || []).filter(r => !(r.source_app === ret.source_app && r.generated_at && r.generated_at === ret.generated_at));
        state.returns.push(ret); added += ret.findings.length;
        state.changeLog.push({ at: nowIso(), cluster: "Findings", lens: "—", from: 0, to: 0, rationale: "Imported " + ret.findings.length + " finding(s) from " + sourceAppName(ret.source_app) + ". No score changed.", by: state.actor || "You" });
      } catch (e) { problems.push(file.name + " — " + (e instanceof SyntaxError ? "it is not a JSON file." : e.message)); }
      finish();
    };
    reader.onerror = () => { problems.push(file.name + " could not be read."); finish(); };
    reader.readAsText(file);
  });
}

/* The demo, as three countries. Fictional throughout. */
function loadDemoCountries() {
  try {
    state.country = DEMO_HOME_COUNTRY;
    if (!state.frameId) state.frameId = wsNewFrameId();
    /* Keep whatever has been added to, or left out of, the comparison by hand. */
    state.comparison = Object.assign(demoComparison(), { with: state.comparison.with || [], skip: state.comparison.skip || [] });
    state.returns = demoReturns(DEMO_HOME_COUNTRY);
    if (!econEntered(state.economics)) state.economics = demoEconomics(DEMO_HOME_COUNTRY);
    if (!(state.sops || []).length) state.sops = demoSops(DEMO_HOME_COUNTRY);
    if (!Object.keys(state.processFacts || {}).length) state.processFacts = demoProcessFacts(DEMO_HOME_COUNTRY);
    if (!Object.keys(state.dataFacts || {}).length) state.dataFacts = demoDataFacts(DEMO_HOME_COUNTRY);
    if (!(state.typedDecisions || []).length) state.typedDecisions = demoDecisions(DEMO_HOME_COUNTRY);
    if (!(state.roleFamilies || []).length) state.roleFamilies = demoFamilies(DEMO_HOME_COUNTRY);
    DEMO_COUNTRIES.forEach(spec => {
      const st = migrateState(buildDemoCountry(state, spec));
      st.workspaceId = wsNewId();
      wsPark(st); wsRegister(st);
    });
    renderAll();   // saves, and marks the workspace on screen as the active one again
    toast("Belmar and Caldera added. All three countries are fictional.");
  } catch (e) { toast(e.message); }
}

function bindCurrentEvents() {
  document.querySelectorAll("[data-cs-tab]").forEach(b => b.addEventListener("click", () => { currentTab = b.dataset.csTab; renderView(); }));
  const add = $("cs-add");
  if (add) add.addEventListener("click", openWorkspaceManager);
  const demo = $("cs-demo");
  if (demo) demo.addEventListener("click", loadDemoCountries);
  document.querySelectorAll("[data-cs-with]").forEach(cb => cb.addEventListener("change", () => {
    const id = cb.dataset.csWith, c = state.comparison;
    c.with = c.with.filter(x => x !== id); c.skip = c.skip.filter(x => x !== id);
    (cb.checked ? c.with : c.skip).push(id);
    renderAll();
  }));
  document.querySelectorAll("[data-cs-class]").forEach(sel => sel.addEventListener("change", () => {
    const k = sel.dataset.csClass, c = state.comparison.classes;
    c[k] = Object.assign({ note: "" }, c[k], { cls: sel.value });
    renderAll();
  }));
  document.querySelectorAll("[data-cs-note]").forEach(inp => inp.addEventListener("change", () => {
    const k = inp.dataset.csNote, c = state.comparison.classes;
    c[k] = Object.assign({ cls: "" }, c[k], { note: inp.value.trim() });
    saveState();
  }));
  const imp = $("cs-import"), file = $("file-return");
  if (imp && file) {
    imp.addEventListener("click", () => file.click());
    file.addEventListener("change", e => { importReturnFiles(e.target.files); e.target.value = ""; });
  }
  document.querySelectorAll("[data-cs-drop]").forEach(b => b.addEventListener("click", () => {
    const r = (state.returns || []).find(x => x.id === b.dataset.csDrop);
    if (!r || !confirm("Remove the " + r.findings.length + " finding(s) from " + sourceAppName(r.source_app) + "?\n\nEvidence already cited on a cell stays on that cell.")) return;
    state.returns = state.returns.filter(x => x.id !== r.id);
    renderAll();
  }));
  document.querySelectorAll("[data-cs-cite]").forEach(b => b.addEventListener("click", () => {
    const [rid, i, ref] = b.dataset.csCite.split("|");
    const ret = (state.returns || []).find(x => x.id === rid);
    const f = ret && ret.findings[+i];
    const at = f && findingCells(state, f).find(c => c.ref === ref);
    if (!at) return;
    const cl = state.clusters.find(c => c.id === at.clusterId), cell = cl.cells[at.lensKey];
    /* Citing adds evidence. The level and the grade stay the assessor's. */
    cell.evidence.push({ label: sourceAppName(ret.source_app) + ": " + f.title, note: [f.detail, f.figure, f.grade ? "Graded " + gradeMeta(f.grade).label + " at source" : ""].filter(Boolean).join(" · "), ref: f.ref || "" });
    cell.last_updated = nowIso();
    f.cited = Object.assign({}, f.cited, { [ref]: true });
    state.changeLog.push({ at: nowIso(), cluster: cl.name, lens: at.lensKey, from: cell.level, to: cell.level, rationale: "Evidence cited from " + sourceAppName(ret.source_app) + (f.ref ? " (" + f.ref + ")" : "") + ": " + f.title, by: state.actor || "You" });
    renderAll();
    toast("Cited on " + ref + ". The score is unchanged; open the cell to re-score if it warrants.");
  }));
  /* The design brief (page 6), kept with the comparison so every unit sees it. */
  document.querySelectorAll("[data-brief]").forEach(inp => inp.addEventListener("change", () => {
    const [c, k] = inp.dataset.brief.split("|");
    const b = ensureBrief(state.comparison);
    const x = b.choices[c] = Object.assign({}, b.choices[c] || {});
    if (k === "note") { const v = inp.value.trim().slice(0, 160); if (v) x.note = v; else delete x.note; }
    else {
      const v = econNum(inp.value);
      if (inp.value.trim() && (v === null || v > 100)) { renderView(); reopenBrief(); toast("Enter a number from 0 to 100."); return; }
      if (v === null) delete x[k]; else x[k] = v;
    }
    if (!Object.keys(x).length) delete b.choices[c];
    renderAll(); reopenBrief();
  }));
  const brP = $("br-practice");
  if (brP) brP.addEventListener("change", () => { ensureBrief(state.comparison).practice = brP.value.slice(0, 600); renderAll(); reopenBrief(); });
  /* Data and systems facts. */
  document.querySelectorAll("[data-df]").forEach(inp => inp.addEventListener("change", () => {
    const k = inp.dataset.df;
    if (k === "eawb_pct") {
      const v = econNum(inp.value);
      if (inp.value.trim() && (v === null || v > 100)) { toast("Enter a share from 0 to 100."); renderView(); return; }
      if (v === null) delete state.dataFacts[k]; else state.dataFacts[k] = v;
    } else { const v = inp.value.trim().slice(0, k === "note" ? 300 : 80); if (v) state.dataFacts[k] = v; else delete state.dataFacts[k]; }
    state.changeLog.push({ at: nowIso(), cluster: "Data and systems", lens: "—", from: 0, to: 0, rationale: k.replace(/_/g, " ") + " set", by: state.actor || "You" });
    saveState(); if (k !== "note") renderView();
  }));
  /* Decisions typed by the owner. */
  const decAdd = $("dec-add");
  if (decAdd) decAdd.addEventListener("click", () => { state.typedDecisions.push(cleanDecision({ title: "New decision" })); saveState(); renderView(); });
  document.querySelectorAll("[data-dec]").forEach(inp => inp.addEventListener("change", () => {
    const [id, k] = inp.dataset.dec.split("|");
    const x = state.typedDecisions.find(o => o.id === id); if (!x) return;
    if (k === "contested") x.contested = inp.checked;
    else if (k === "days") { const v = econNum(inp.value); if (inp.value.trim() && v === null) { toast("Enter a number of days."); renderView(); return; } x.days = v; }
    else if (k === "title" && !inp.value.trim()) { toast("A decision needs a name. Use ✕ to remove it."); renderView(); return; }
    else x[k] = inp.value.trim().slice(0, k === "title" ? 200 : 80);
    state.changeLog.push({ at: nowIso(), cluster: "Decisions", lens: "—", from: 0, to: 0, rationale: "Typed decision edited: " + x.title, by: state.actor || "You" });
    saveState(); renderView();
  }));
  document.querySelectorAll("[data-dec-del]").forEach(b => b.addEventListener("click", () => {
    const x = state.typedDecisions.find(o => o.id === b.dataset.decDel); if (!x || !confirm("Remove “" + x.title + "”?")) return;
    state.typedDecisions = state.typedDecisions.filter(o => o !== x);
    state.changeLog.push({ at: nowIso(), cluster: "Decisions", lens: "—", from: 0, to: 0, rationale: "Removed typed decision: " + x.title, by: state.actor || "You" });
    saveState(); renderView();
  }));
  /* Role families: typed, or Org Modeling's corrected. */
  const famAdd = $("fam-add");
  if (famAdd) famAdd.addEventListener("click", () => { state.roleFamilies.push(cleanFamily({ name: "New family" })); saveState(); renderView(); });
  document.querySelectorAll("[data-fam]").forEach(inp => inp.addEventListener("change", () => {
    const [id, k] = inp.dataset.fam.split("|");
    const x = state.roleFamilies.find(o => o.id === id); if (!x) return;
    if (k === "headcount") { const v = econNum(inp.value); if (inp.value.trim() && v === null) { toast("Enter a head-count of zero or more."); renderView(); return; } x.headcount = v; }
    else if (k === "name" && !inp.value.trim()) { toast("A family needs a name. Use ✕ to remove it."); renderView(); return; }
    else x[k] = inp.value.trim().slice(0, k === "reason" ? 300 : 100);
    saveState(); renderView();
  }));
  document.querySelectorAll("[data-fam-del]").forEach(b => b.addEventListener("click", () => {
    const x = state.roleFamilies.find(o => o.id === b.dataset.famDel); if (!x || !confirm("Remove the family “" + x.name + "” from this unit?")) return;
    state.roleFamilies = state.roleFamilies.filter(o => o !== x); saveState(); renderView();
  }));
  document.querySelectorAll("[data-fam-imp]").forEach(inp => inp.addEventListener("change", () => {
    const [rid, i, k] = inp.dataset.famImp.split("|");
    const ret = (state.returns || []).find(x => x.id === rid);
    const f = ret && ret.findings[+i]; if (!f) return;
    const o = Object.assign({}, f.owner_edit || {});
    if (k === "headcount") {
      const v = econNum(inp.value);
      if (inp.value.trim() && v === null) { toast("Enter a head-count of zero or more."); renderView(); return; }
      if (v === null || (f.metrics && f.metrics.headcount === v)) delete o.headcount; else o.headcount = v;
    } else {
      const v = inp.value.trim().slice(0, 300), orig = k === "reason" ? (f.detail || "") : (f.reason_class || "");
      if (v === orig) delete o[k]; else o[k] = v;
    }
    if (Object.keys(o).length) f.owner_edit = o; else delete f.owner_edit;
    state.changeLog.push({ at: nowIso(), cluster: "Role families", lens: "—", from: 0, to: 0, rationale: "Corrected " + (f.ref || "a role family") + ": " + k.replace(/_/g, " "), by: state.actor || "You" });
    saveState(); renderView();
  }));
  /* Value streams: typed figures win; empty brings the app's back. */
  document.querySelectorAll("[data-pf]").forEach(inp => inp.addEventListener("change", () => {
    const [ref, k] = inp.dataset.pf.split("|");
    const v = econNum(inp.value);
    if (inp.value.trim() && v === null) { toast("Enter a number of zero or more."); renderView(); return; }
    const mk = k === "work_h" ? "work_min" : k === "wait_h" ? "wait_min" : k;
    const pf = state.processFacts[ref] = Object.assign({}, state.processFacts[ref] || {});
    if (v === null) delete pf[mk]; else pf[mk] = (k === "work_h" || k === "wait_h") ? Math.round(v * 60) : v;
    if (!Object.keys(pf).length) delete state.processFacts[ref];
    state.changeLog.push({ at: nowIso(), cluster: ref, lens: "—", from: 0, to: 0, rationale: (v === null ? "Typed figure cleared: " : "Typed figure: ") + mk.replace(/_/g, " ") + (v === null ? "" : " " + v), by: state.actor || "You" });
    saveState(); renderView();
  }));
  document.querySelectorAll("[data-pf-owner]").forEach(inp => inp.addEventListener("change", () => { setProcessOwner(inp.dataset.pfOwner, inp.value); saveState(); renderView(); }));
  /* Structure figures: typed wins; empty brings Org Modeling's back. */
  document.querySelectorAll("[data-st]").forEach(inp => inp.addEventListener("change", () => {
    const k = inp.dataset.st, v = econNum(inp.value);
    if (inp.value.trim() && v === null) { toast("Enter a number of zero or more."); inp.value = typeof state.structureOverride[k] === "number" ? state.structureOverride[k] : ""; return; }
    if (v === null) delete state.structureOverride[k]; else state.structureOverride[k] = v;
    state.changeLog.push({ at: nowIso(), cluster: "Structure", lens: "—", from: 0, to: 0, rationale: (v === null ? "Typed figure cleared for " : "Typed figure for ") + k.replace(/_/g, " ") + (v === null ? "" : ": " + v), by: state.actor || "You" });
    saveState(); renderView();
  }));
  const stNote = $("st-note");
  if (stNote) stNote.addEventListener("change", () => { const v = stNote.value.trim().slice(0, 300); if (v) state.structureOverride.note = v; else delete state.structureOverride.note; saveState(); });
  /* SOPs typed by the owner. */
  const sopAdd = $("sop-add");
  if (sopAdd) sopAdd.addEventListener("click", () => {
    state.sops.push(cleanSop({ id: "sop_" + Date.now().toString(36), title: "New SOP" }));
    saveState(); renderView();
    const first = document.querySelector('#cs-sops tbody tr:last-child input[data-sop$="|title"]'); if (first) { first.focus(); first.select(); }
  });
  document.querySelectorAll("[data-sop]").forEach(inp => inp.addEventListener("change", () => {
    const [id, k] = inp.dataset.sop.split("|");
    const x = state.sops.find(o => o.id === id); if (!x) return;
    if (k === "controlled") x.controlled = inp.value === "yes" ? true : inp.value === "no" ? false : null;
    else if (k === "title" && !inp.value.trim()) { toast("An SOP needs a title. Use ✕ to remove it."); inp.value = x.title; return; }
    else x[k] = inp.value.trim().slice(0, 120);
    saveState(); renderView();
  }));
  document.querySelectorAll("[data-sop-del]").forEach(b => b.addEventListener("click", () => {
    const x = state.sops.find(o => o.id === b.dataset.sopDel); if (!x) return;
    if (!confirm("Remove “" + x.title + "” from this unit's SOPs?")) return;
    state.sops = state.sops.filter(o => o !== x);
    state.changeLog.push({ at: nowIso(), cluster: "SOPs", lens: "—", from: 0, to: 0, rationale: "Removed SOP: " + x.title, by: state.actor || "You" });
    saveState(); renderView();
  }));
  /* SOPs from Process Map Studio, corrected by the owner. */
  document.querySelectorAll("[data-sop-imp]").forEach(inp => inp.addEventListener("change", () => {
    const [rid, i, k] = inp.dataset.sopImp.split("|");
    const ret = (state.returns || []).find(x => x.id === rid);
    const f = ret && ret.findings[+i]; if (!f) return;
    const o = Object.assign({}, f.owner_edit || {});
    if (k === "controlled_copy") {
      const v = inp.value === "yes" ? true : inp.value === "no" ? false : null;
      const orig = f.controlled_copy === true ? true : f.controlled_copy === false ? false : null;
      if (v === orig || v === null) delete o[k]; else o[k] = v;
    } else {
      const v = inp.value.trim().slice(0, 120), orig = k === "sop_title" ? f.title : (f[k] || "");
      if (v && v !== orig) o[k] = v; else delete o[k];
    }
    if (Object.keys(o).length) f.owner_edit = o; else delete f.owner_edit;
    state.changeLog.push({ at: nowIso(), cluster: "SOPs", lens: "—", from: 0, to: 0, rationale: "Corrected " + (f.ref || "an SOP") + " from " + sourceAppName(ret.source_app) + ": " + k.replace(/_/g, " "), by: state.actor || "You" });
    saveState(); renderView();
  }));
  document.querySelectorAll("[data-cs-dec]").forEach(inp => inp.addEventListener("change", () => {
    const [rid, i, k] = inp.dataset.csDec.split("|");
    const ret = (state.returns || []).find(x => x.id === rid);
    const f = ret && ret.findings[+i];
    if (!f) return;
    const o = Object.assign({}, f.owner_edit || {});
    if (k === "accountable_contested") o[k] = inp.checked;
    else {
      const v = inp.value.trim().slice(0, 80);
      if (v && v !== (f[k] || "")) o[k] = v; else delete o[k];
    }
    if (Object.keys(o).length) f.owner_edit = o; else delete f.owner_edit;
    state.changeLog.push({ at: nowIso(), cluster: "Findings", lens: "—", from: 0, to: 0, rationale: "Decision rights edited on " + (f.ref || "a finding") + ": " + f.title, by: state.actor || "You" });
    saveState();
  }));
  ["verdict", "asks"].forEach(k => {
    const el = $("ro-" + k);
    if (el) el.addEventListener("change", () => { state.comparison[k] = el.value.trim(); renderAll(); });
  });
  const pr = $("ro-print");
  if (pr) pr.addEventListener("click", () => afterPointer(() => window.print()));
}
