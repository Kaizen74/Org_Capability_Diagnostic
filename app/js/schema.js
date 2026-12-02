/* ============================================================
   Capability Compass — Shared Data Contract
   Single source of truth for the shapes that flow between the
   data layer (persistence, presets, LLM responses) and the UI.

   Used in THREE places, which is what keeps the layers aligned:
   1. Runtime: importJson() validates uploaded files.
   2. Runtime: the Signals engine validates every Claude response
      (real or mock) before it touches the UI.
   3. Tests: the Node contract test validates the demo state,
      preset-generated states, and mock briefings against the
      exact same functions.
   Any shape change must keep this file and its callers in sync —
   the contract test fails otherwise.
   ============================================================ */

var COMPASS_SCHEMA_VERSION = 1;
var SIGNAL_DIRECTIONS = ["tailwind", "headwind", "neutral"];
var LEADING_SIGNALS = ["improving", "stable", "declining"];
var DOC_KINDS = ["text", "pdf", "image", "unsupported"];
var DOC_TYPES = ["strategy-deck", "survey-report", "board-paper", "workforce-file", "annual-report", "org-chart", "program-update", "other"];
var EVIDENCE_CLASSES = ["leading", "lagging"];
var ROLE_STATUSES = ["exists", "thin", "absent"];
var ROLE_ROUTES = ["critical", "dual", "specialist", "standard"];
/* v4.4 role rubric: three criteria per axis, each pointing at a distinct
   remedy. The v4.2 keys below are still recognised on import — migrateState
   converts them before validation, so an older export still loads. */
var AXIS_A_KEYS = ["consequence", "scarcity", "trend"];
var TKI_KEYS = ["time", "locked", "relationship"];
var LEGACY_AXIS_A_KEYS = ["impact", "scarcity", "vacancy", "pivotal", "futurefit"];
var LEGACY_TKI_KEYS = ["time", "codifiability", "concentration", "consequence", "relationship"];
var CALIBRATION_ACTIONS = ["add", "merge", "rename", "split", "keep"];
/* Workflow layer (v5): one evidence grammar and one ID scheme shared with
   the three sibling apps. See docs/HANDOFF_FORMAT.md. */
var EVIDENCE_GRADE_KEYS = ["confirmed", "indicated", "hypothesis"];
var UNIT_KINDS = ["capability", "value-stream"];
var PILOT_DECISION_KEYS = ["", "pilot", "later", "out"];
var CRITERION_KINDS = ["measured", "judged"];
var REF_PATTERN = /^[A-Z]{1,4}-?\d{1,4}$/;
var CONFIDENCE_LEVELS = ["high", "medium", "low"];
/* Current state across countries (v6): findings the other three apps send
   back, and why each difference between countries exists. */
var RETURN_FORMAT_NAME = "compass-return";
var DIFF_CLASS_KEYS = ["required", "chosen", "inherited"];
var FINDING_TOPIC_KEYS = ["decision_right", "role_presence", "role_reason", "way_of_working"];
var REASON_CLASS_KEYS = ["required", "chosen", "inherited", "unknown"];

function _isStr(v) { return typeof v === "string"; }
function _isArr(v) { return Array.isArray(v); }
function _isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }

/* Validate one cell. Returns error strings (empty = valid). */
function validateCell(cell, where) {
  var errs = [];
  if (cell && cell.quick !== undefined && (!_isObj(cell.quick) || typeof cell.quick.on !== "boolean")) errs.push(where + ": quick must be { on, action, owner }");
  if (!_isObj(cell)) return [where + ": cell is not an object"];
  if (!(cell.level >= 1 && cell.level <= 4)) errs.push(where + ": level must be 1-4");
  if (!_isStr(cell.status)) errs.push(where + ": status must be a string");
  if (!_isArr(cell.items)) errs.push(where + ": items must be an array");
  if (!_isArr(cell.evidence)) errs.push(where + ": evidence must be an array");
  if (!_isArr(cell.leading)) errs.push(where + ": leading must be an array");
  if (cell.watch !== undefined) {
    if (!_isArr(cell.watch)) errs.push(where + ": watch must be an array");
    else cell.watch.forEach(function (w, i) {
      if (!_isStr(w)) errs.push(where + ".watch[" + i + "]: watch signals must be strings");
    });
  }
  if (cell.grade !== undefined && cell.grade !== null && cell.grade !== "" && EVIDENCE_GRADE_KEYS.indexOf(cell.grade) === -1)
    errs.push(where + ": grade must be one of " + EVIDENCE_GRADE_KEYS.join("/"));
  (cell.evidence || []).forEach(function (ev, i) {
    if (ev && ev.ref !== undefined && ev.ref !== null && !_isStr(ev.ref)) errs.push(where + ".evidence[" + i + "]: ref must be a string");
  });
  (cell.leading || []).forEach(function (li, i) {
    if (!_isStr(li.name)) errs.push(where + ".leading[" + i + "]: name must be a string");
    if (LEADING_SIGNALS.indexOf(li.signal) === -1) errs.push(where + ".leading[" + i + "]: signal must be one of " + LEADING_SIGNALS.join("/"));
  });
  return errs;
}

/* Validate a full application state (import / persistence shape). */
function validateState(s) {
  var errs = [];
  if (!_isObj(s)) return ["state is not an object"];
  if (s.schema !== COMPASS_SCHEMA_VERSION) errs.push("schema: expected " + COMPASS_SCHEMA_VERSION);
  if (!_isStr(s.orgName)) errs.push("orgName must be a string");
  if (!_isArr(s.lenses) || !s.lenses.length) errs.push("lenses must be a non-empty array");
  (s.lenses || []).forEach(function (l, i) {
    if (!_isStr(l.key) || !_isStr(l.name)) errs.push("lenses[" + i + "]: key and name required");
  });
  if (!_isArr(s.clusters) || !s.clusters.length) errs.push("clusters must be a non-empty array");
  (s.clusters || []).forEach(function (c, i) {
    if (!_isStr(c.id)) errs.push("clusters[" + i + "]: id required");
    if (!_isStr(c.name)) errs.push("clusters[" + i + "]: name required");
    if (c.scope !== undefined && ["scored", "enabler", "context"].indexOf(c.scope) === -1) errs.push("clusters[" + i + "]: scope must be scored, enabler or context");
    if (c.scope === "context" && !(_isStr(c.scope_reason) && c.scope_reason.trim())) errs.push("clusters[" + i + "]: a context-only cluster needs a reason");
    if (c.roles !== undefined) {
      if (!_isArr(c.roles)) errs.push("clusters[" + i + "].roles must be an array");
      else c.roles.forEach(function (r, ri) {
        errs = errs.concat(validateRole(r, "clusters[" + i + "].roles[" + ri + "]"));
      });
    }
    if (!_isObj(c.cells)) { errs.push("clusters[" + i + "]: cells required"); return; }
    (s.lenses || []).forEach(function (l) {
      if (c.cells[l.key]) errs = errs.concat(validateCell(c.cells[l.key], "clusters[" + i + "].cells." + l.key));
    });
  });
  if (s.valueChain !== undefined && s.valueChain !== null) {
    errs = errs.concat(validateValueChain(s.valueChain));
    (s.valueChain.levers || []).forEach(function (l, i) {
      if (l.cluster_id && !(s.clusters || []).some(function (c) { return c.id === l.cluster_id; }))
        errs.push("valueChain.levers[" + i + "]: cluster_id does not match any cluster");
    });
  }
  if (!_isArr(s.patterns)) errs.push("patterns must be an array");
  if (!_isArr(s.versions)) errs.push("versions must be an array");
  if (s.briefings !== undefined && !_isArr(s.briefings)) errs.push("briefings must be an array");
  (s.briefings || []).forEach(function (b, i) {
    errs = errs.concat(validateBriefing(b).map(function (e) { return "briefings[" + i + "]: " + e; }));
  });
  if (s.documents !== undefined && !_isArr(s.documents)) errs.push("documents must be an array");
  (s.documents || []).forEach(function (d, i) {
    errs = errs.concat(validateDocument(d).map(function (e) { return "documents[" + i + "]: " + e; }));
  });
  if (s.analyses !== undefined && !_isArr(s.analyses)) errs.push("analyses must be an array");
  (s.analyses || []).forEach(function (a, i) {
    errs = errs.concat(validateAnalysis(a).map(function (e) { return "analyses[" + i + "]: " + e; }));
  });
  if (s.calibrations !== undefined && !_isArr(s.calibrations)) errs.push("calibrations must be an array");
  (s.calibrations || []).forEach(function (c, i) {
    errs = errs.concat(validateCalibration(c).map(function (e) { return "calibrations[" + i + "]: " + e; }));
  });
  if (s.unit !== undefined && UNIT_KINDS.indexOf(s.unit) === -1) errs.push("unit must be one of " + UNIT_KINDS.join("/"));
  if (s.charter !== undefined && s.charter !== null) errs = errs.concat(validateCharter(s.charter));
  if (s.pilots !== undefined && s.pilots !== null) {
    if (!_isObj(s.pilots)) errs.push("pilots must be an object keyed by cluster id");
    else Object.keys(s.pilots).forEach(function (cid) {
      var p = s.pilots[cid];
      if (!(s.clusters || []).some(function (c) { return c.id === cid; })) errs.push("pilots." + cid + ": no such cluster");
      if (!_isObj(p)) { errs.push("pilots." + cid + ": must be an object"); return; }
      if (PILOT_DECISION_KEYS.indexOf(p.decision || "") === -1) errs.push("pilots." + cid + ": decision must be pilot, later, out or empty");
    });
  }
  if (s.country !== undefined && !_isStr(s.country)) errs.push("country must be a string");
  if (s.frameId !== undefined && !_isStr(s.frameId)) errs.push("frameId must be a string");
  if (s.unitTier !== undefined && ["mapped", "scored"].indexOf(s.unitTier) === -1) errs.push("unitTier must be mapped or scored");
  if (s.frameHomeId !== undefined && !_isStr(s.frameHomeId)) errs.push("frameHomeId must be a string");
  if (s.pilotRefs !== undefined && s.pilotRefs !== null) {
    if (!_isObj(s.pilotRefs)) errs.push("pilotRefs must be an object keyed by cluster id");
    else Object.keys(s.pilotRefs).forEach(function (cid) {
      var pr = s.pilotRefs[cid];
      if (!_isObj(pr) || !_isStr(pr.ref) || !/^VS-\d{1,4}$/.test(pr.ref)) errs.push("pilotRefs." + cid + ": ref must be a VS-nn ID");
    });
  }
  if (s.economics !== undefined && s.economics !== null) errs = errs.concat(validateEconomics(s.economics));
  if (s.sops !== undefined) {
    if (!_isArr(s.sops)) errs.push("sops must be an array");
    else s.sops.forEach(function (x, i) {
      if (!_isObj(x)) { errs.push("sops[" + i + "] must be an object"); return; }
      if (!_isStr(x.title) || !x.title.trim()) errs.push("sops[" + i + "]: title required");
      ["governs", "owner_role", "updated_by", "version_date", "last_reviewed", "review_due", "note"].forEach(function (k) {
        if (x[k] !== undefined && !_isStr(x[k])) errs.push("sops[" + i + "]." + k + " must be a string");
      });
      if (x.controlled !== undefined && x.controlled !== null && typeof x.controlled !== "boolean") errs.push("sops[" + i + "].controlled must be true, false or empty");
    });
  }
  if (s.vsStages !== undefined && s.vsStages !== null) {
    if (!_isObj(s.vsStages)) errs.push("vsStages must be an object keyed by value stream ID");
    else Object.keys(s.vsStages).forEach(function (vs) {
      var v = s.vsStages[vs];
      if (!/^VS-\d{1,4}$/.test(vs)) errs.push("vsStages." + vs + ": key must be a VS-nn ID");
      if (!_isObj(v)) { errs.push("vsStages." + vs + " must be an object"); return; }
      errs = errs.concat(validateStageList(v.list, "vsStages." + vs + ".list"));
      var top = (_isArr(v.list) ? v.list : []).reduce(function (a, x) { var n = x && /^ST-(\d+)$/.exec(x.ref || ""); return n ? Math.max(a, +n[1]) : a; }, 0);
      if (typeof v.seq !== "number" || v.seq < top) errs.push("vsStages." + vs + ".seq must be at least the highest stage number, so a ref is never reused");
    });
  }
  if (s.dataFacts !== undefined && s.dataFacts !== null) {
    if (!_isObj(s.dataFacts)) errs.push("dataFacts must be an object");
    else {
      if (s.dataFacts.cargo_system !== undefined && !_isStr(s.dataFacts.cargo_system)) errs.push("dataFacts.cargo_system must be a string");
      if (s.dataFacts.eawb_pct !== undefined && (typeof s.dataFacts.eawb_pct !== "number" || s.dataFacts.eawb_pct < 0 || s.dataFacts.eawb_pct > 100)) errs.push("dataFacts.eawb_pct must be a number from 0 to 100");
      if (s.dataFacts.one_record !== undefined && ["none", "pilot", "live"].indexOf(s.dataFacts.one_record) === -1) errs.push("dataFacts.one_record must be none, pilot or live");
      if (s.dataFacts.note !== undefined && !_isStr(s.dataFacts.note)) errs.push("dataFacts.note must be a string");
    }
  }
  if (s.typedDecisions !== undefined) {
    if (!_isArr(s.typedDecisions)) errs.push("typedDecisions must be an array");
    else s.typedDecisions.forEach(function (x, i) {
      if (!_isObj(x) || !_isStr(x.title) || !x.title.trim()) { errs.push("typedDecisions[" + i + "]: title required"); return; }
      ["on_paper", "decided_by", "accountable", "note"].forEach(function (k) { if (x[k] !== undefined && !_isStr(x[k])) errs.push("typedDecisions[" + i + "]." + k + " must be a string"); });
      if (x.days !== undefined && x.days !== null && (typeof x.days !== "number" || x.days < 0)) errs.push("typedDecisions[" + i + "].days must be a number of zero or more");
      if (x.grade !== undefined && x.grade !== "" && EVIDENCE_GRADE_KEYS.indexOf(x.grade) === -1) errs.push("typedDecisions[" + i + "].grade must be empty or a grade");
    });
  }
  if (s.roleFamilies !== undefined) {
    if (!_isArr(s.roleFamilies)) errs.push("roleFamilies must be an array");
    else s.roleFamilies.forEach(function (x, i) {
      if (!_isObj(x) || !_isStr(x.name) || !x.name.trim()) { errs.push("roleFamilies[" + i + "]: name required"); return; }
      if (x.ref !== undefined && x.ref !== "" && !/^RF-\d{1,4}$/.test(x.ref)) errs.push("roleFamilies[" + i + "].ref must be RF-nn or empty");
      if (x.headcount !== undefined && x.headcount !== null && (typeof x.headcount !== "number" || x.headcount < 0)) errs.push("roleFamilies[" + i + "].headcount must be a number of zero or more, or empty");
      if (x.reason_class !== undefined && x.reason_class !== "" && REASON_CLASS_KEYS.indexOf(x.reason_class) === -1) errs.push("roleFamilies[" + i + "].reason_class must be empty or a reason class");
    });
  }
  if (s.processFacts !== undefined && s.processFacts !== null) {
    if (!_isObj(s.processFacts)) errs.push("processFacts must be an object keyed by value stream ID");
    else Object.keys(s.processFacts).forEach(function (ref) {
      var x = s.processFacts[ref];
      if (!/^VS-\d{1,4}$/.test(ref)) errs.push("processFacts." + ref + ": key must be a VS-nn ID");
      if (!_isObj(x)) { errs.push("processFacts." + ref + " must be an object"); return; }
      Object.keys(x).forEach(function (k) {
        var v = x[k];
        if (k === "process_owner" || k === "note" ? !_isStr(v) : (typeof v !== "number" || !isFinite(v) || v < 0)) errs.push("processFacts." + ref + "." + k + " has the wrong type");
      });
    });
  }
  if (s.structureOverride !== undefined && s.structureOverride !== null) {
    if (!_isObj(s.structureOverride)) errs.push("structureOverride must be an object");
    else Object.keys(s.structureOverride).forEach(function (k) {
      var v = s.structureOverride[k];
      if (k === "note" ? !_isStr(v) : (typeof v !== "number" || !isFinite(v) || v < 0)) errs.push("structureOverride." + k + " has the wrong type");
    });
  }
  if (s.comparison !== undefined && s.comparison !== null) errs = errs.concat(validateComparison(s.comparison));
  if (s.returns !== undefined && !_isArr(s.returns)) errs.push("returns must be an array");
  (_isArr(s.returns) ? s.returns : []).forEach(function (r, i) {
    errs = errs.concat(validateReturn(r).map(function (e) { return "returns[" + i + "]: " + e; }));
  });
  /* A stable ID that two things share is not an ID. */
  var seenRefs = {};
  var checkRef = function (o, where, sharedOk) {
    if (!o || o.ref === undefined || o.ref === null) return;
    if (!_isStr(o.ref) || !REF_PATTERN.test(o.ref)) { errs.push(where + ": ref '" + o.ref + "' is not a valid ID"); return; }
    if (seenRefs[o.ref] && !sharedOk) errs.push(where + ": ref " + o.ref + " is used twice");
    seenRefs[o.ref] = true;
  };
  (s.clusters || []).forEach(function (c, i) {
    checkRef(c, "clusters[" + i + "]");
    (_isArr(c.roles) ? c.roles : []).forEach(function (r, ri) { checkRef(r, "clusters[" + i + "].roles[" + ri + "]"); });
  });
  ((s.valueChain || {}).levers || []).forEach(function (l, i) { checkRef(l, "valueChain.levers[" + i + "]"); });
  (s.briefings || []).forEach(function (b, bi) {
    (b.signals || []).forEach(function (sig, si) {
      checkRef(sig, "briefings[" + bi + "].signals[" + si + "]");
      if (sig.grade !== undefined && sig.grade !== null && sig.grade !== "" && EVIDENCE_GRADE_KEYS.indexOf(sig.grade) === -1)
        errs.push("briefings[" + bi + "].signals[" + si + "]: grade must be one of " + EVIDENCE_GRADE_KEYS.join("/"));
    });
  });
  // The API key must NEVER live inside exported/persisted state.
  if (s.apiKey || s.api_key || (s.settings && s.settings.apiKey)) errs.push("state must not contain an API key");
  return errs;
}

/* Validate an external-signals briefing (Claude response contract). */
function validateBriefing(b) {
  var errs = [];
  if (!_isObj(b)) return ["briefing is not an object"];
  if (!_isStr(b.generated_at)) errs.push("generated_at must be a string");
  if (!_isStr(b.model)) errs.push("model must be a string");
  if (!_isArr(b.signals) || !b.signals.length) errs.push("signals must be a non-empty array");
  (b.signals || []).forEach(function (sig, i) {
    var w = "signals[" + i + "]";
    if (!_isStr(sig.headline) || !sig.headline.trim()) errs.push(w + ": headline required");
    if (!_isStr(sig.summary)) errs.push(w + ": summary required");
    if (SIGNAL_DIRECTIONS.indexOf(sig.direction) === -1) errs.push(w + ": direction must be one of " + SIGNAL_DIRECTIONS.join("/"));
    if (!_isArr(sig.affected_cluster_ids)) errs.push(w + ": affected_cluster_ids must be an array");
    if (sig.lens_key !== undefined && sig.lens_key !== null && !_isStr(sig.lens_key)) errs.push(w + ": lens_key must be a string when present");
  });
  return errs;
}

function _score1to5(v) { return typeof v === "number" && v >= 1 && v <= 5; }

/* Validate one anchor role (two-axis rubric: criticality × tacit knowledge). */
function validateRole(r, where) {
  var errs = [];
  if (!_isObj(r)) return [where + ": role is not an object"];
  if (!_isStr(r.id)) errs.push(where + ": id required");
  if (!_isStr(r.title) || !r.title.trim()) errs.push(where + ": title required");
  if (ROLE_STATUSES.indexOf(r.status) === -1) errs.push(where + ": status must be one of " + ROLE_STATUSES.join("/"));
  if (!_isObj(r.axisA)) errs.push(where + ": axisA required");
  else AXIS_A_KEYS.forEach(function (k) {
    if (!_score1to5(r.axisA[k])) errs.push(where + ".axisA." + k + " must be a number 1-5");
  });
  if (!_isObj(r.tki)) errs.push(where + ": tki required");
  else TKI_KEYS.forEach(function (k) {
    if (!_score1to5(r.tki[k])) errs.push(where + ".tki." + k + " must be a number 1-5");
  });
  /* A role copied into another country's workspace is "to confirm" until
     someone there says whether it exists. */
  if (r.unconfirmed !== undefined && typeof r.unconfirmed !== "boolean") errs.push(where + ": unconfirmed must be true or false");
  return errs;
}

/* Validate the value-chain / follow-the-money layer. */
function validateValueChain(vc) {
  var errs = [];
  if (!_isObj(vc)) return ["valueChain is not an object"];
  if (!_isStr(vc.currency)) errs.push("valueChain.currency must be a string");
  if (!_isArr(vc.stages)) errs.push("valueChain.stages must be an array");
  (vc.stages || []).forEach(function (s, i) {
    if (!_isStr(s.label)) errs.push("valueChain.stages[" + i + "].label must be a string");
  });
  if (!_isArr(vc.levers)) errs.push("valueChain.levers must be an array");
  (vc.levers || []).forEach(function (l, i) {
    var w = "valueChain.levers[" + i + "]";
    if (!_isStr(l.id)) errs.push(w + ": id required");
    if (!_isStr(l.name) || !l.name.trim()) errs.push(w + ": name required");
    if (typeof l.share_pct !== "number" || l.share_pct < 0 || l.share_pct > 100)
      errs.push(w + ": share_pct must be a number 0-100");
    if (l.cluster_id !== null && l.cluster_id !== undefined && !_isStr(l.cluster_id))
      errs.push(w + ": cluster_id must be null or a string");
    if (l.value_at_stake !== undefined && l.value_at_stake !== null &&
        (typeof l.value_at_stake !== "number" || !(l.value_at_stake >= 0)))
      errs.push(w + ": value_at_stake must be a number of 0 or more");
    if (l.validated !== undefined && typeof l.validated !== "boolean")
      errs.push(w + ": validated must be true or false");
  });
  return errs;
}

/* Validate an ingested document's metadata (content itself may be
   in-memory only — PDFs/images are never persisted to storage). */
function validateDocument(d) {
  var errs = [];
  if (!_isObj(d)) return ["document is not an object"];
  if (!_isStr(d.id)) errs.push("id required");
  if (!_isStr(d.name)) errs.push("name required");
  if (!_isStr(d.label)) errs.push("label must be a string");
  if (DOC_KINDS.indexOf(d.kind) === -1) errs.push("kind must be one of " + DOC_KINDS.join("/"));
  if (DOC_TYPES.indexOf(d.doc_type) === -1) errs.push("doc_type must be one of " + DOC_TYPES.join("/"));
  if (d.text !== undefined && d.text !== null && !_isStr(d.text)) errs.push("text must be a string when present");
  if (d.kind !== "text" && d.text) errs.push("only text documents may persist extracted text");
  return errs;
}

/* Validate an evidence-analysis result (Claude extraction contract). */
function validateAnalysis(a) {
  var errs = [];
  if (!_isObj(a)) return ["analysis is not an object"];
  if (!_isStr(a.generated_at)) errs.push("generated_at must be a string");
  if (!_isStr(a.model)) errs.push("model must be a string");
  if (!_isArr(a.doc_ids)) errs.push("doc_ids must be an array");
  if (!_isArr(a.findings) || !a.findings.length) errs.push("findings must be a non-empty array");
  (a.findings || []).forEach(function (f, i) {
    var w = "findings[" + i + "]";
    if (!_isStr(f.cluster_id)) errs.push(w + ": cluster_id required");
    if (!_isStr(f.lens_key)) errs.push(w + ": lens_key required");
    if (!_isStr(f.quote) || !f.quote.trim()) errs.push(w + ": quote (verbatim evidence) required");
    if (EVIDENCE_CLASSES.indexOf(f.classification) === -1) errs.push(w + ": classification must be leading|lagging");
    if (f.direction !== null && f.direction !== undefined && LEADING_SIGNALS.indexOf(f.direction) === -1)
      errs.push(w + ": direction must be null or one of " + LEADING_SIGNALS.join("/"));
    if (f.suggested_level !== null && f.suggested_level !== undefined && !(f.suggested_level >= 1 && f.suggested_level <= 4))
      errs.push(w + ": suggested_level must be null or 1-4");
    if (f.watch !== null && f.watch !== undefined && !_isStr(f.watch)) errs.push(w + ": watch must be null or a string");
  });
  if (a.roles !== undefined) {
    if (!_isArr(a.roles)) errs.push("roles must be an array");
    else a.roles.forEach(function (r, i) {
      var w = "roles[" + i + "]";
      if (!_isStr(r.cluster_id)) errs.push(w + ": cluster_id required");
      if (!_isStr(r.title) || !r.title.trim()) errs.push(w + ": title required");
      if (ROLE_STATUSES.indexOf(r.status) === -1) errs.push(w + ": status must be one of " + ROLE_STATUSES.join("/"));
      if (!_isObj(r.axisA)) errs.push(w + ": axisA required");
      else AXIS_A_KEYS.forEach(function (k) { if (!_score1to5(r.axisA[k])) errs.push(w + ".axisA." + k + " must be 1-5"); });
      if (!_isObj(r.tki)) errs.push(w + ": tki required");
      else TKI_KEYS.forEach(function (k) { if (!_score1to5(r.tki[k])) errs.push(w + ".tki." + k + " must be 1-5"); });
    });
  }
  return errs;
}

/* Validate a cluster-calibration proposal set (Claude response contract).
   Structural changes to the cluster set are the most consequential thing
   the model can suggest, so the contract is strict: every proposal must
   name an action, a rationale, and — except for "add" — an existing
   cluster it acts on. Nothing here is ever auto-applied. */
function validateCalibration(c) {
  var errs = [];
  if (!_isObj(c)) return ["calibration is not an object"];
  if (!_isStr(c.generated_at)) errs.push("generated_at must be a string");
  if (!_isStr(c.model)) errs.push("model must be a string");
  if (!_isArr(c.proposals) || !c.proposals.length) errs.push("proposals must be a non-empty array");
  (c.proposals || []).forEach(function (p, i) {
    var w = "proposals[" + i + "]";
    if (CALIBRATION_ACTIONS.indexOf(p.action) === -1) errs.push(w + ": action must be one of " + CALIBRATION_ACTIONS.join("/"));
    if (!_isStr(p.rationale) || !p.rationale.trim()) errs.push(w + ": rationale required");
    if (p.action !== "add" && (!_isStr(p.cluster_id) || !p.cluster_id.trim()))
      errs.push(w + ": cluster_id required for action '" + p.action + "'");
    if (p.action === "add" && (!_isStr(p.name) || !p.name.trim()))
      errs.push(w + ": name required when adding a cluster");
    if (p.action === "merge" && (!_isStr(p.merge_into_id) || !p.merge_into_id.trim()))
      errs.push(w + ": merge_into_id required when merging");
    if (p.action === "split" && (!_isStr(p.name) || !p.name.trim()))
      errs.push(w + ": name required for the cluster being split out");
    if (!_isArr(p.lever_ids)) errs.push(w + ": lever_ids must be an array");
    if (CONFIDENCE_LEVELS.indexOf(p.confidence) === -1)
      errs.push(w + ": confidence must be one of " + CONFIDENCE_LEVELS.join("/"));
  });
  return errs;
}

/* Validate the Stage 0 engagement charter. */
function validateCharter(ch) {
  var errs = [];
  if (!_isObj(ch)) return ["charter is not an object"];
  if (!_isObj(ch.thesis)) errs.push("charter.thesis must be an object");
  ["principles", "refModel", "criteria", "gate", "rules", "decisions"].forEach(function (k) {
    if (!_isArr(ch[k])) errs.push("charter." + k + " must be an array");
  });
  (_isArr(ch.criteria) ? ch.criteria : []).forEach(function (c, i) {
    var w = "charter.criteria[" + i + "]";
    if (!_isStr(c.name)) errs.push(w + ": name must be a string");
    if (CRITERION_KINDS.indexOf(c.kind) === -1) errs.push(w + ": kind must be measured or judged");
    if (typeof c.weight !== "number" || c.weight < 0 || c.weight > 100) errs.push(w + ": weight must be a number 0-100");
  });
  (_isArr(ch.decisions) ? ch.decisions : []).forEach(function (d, i) {
    if (!_isStr(d.decision)) errs.push("charter.decisions[" + i + "]: decision must be a string");
  });
  if (ch.lockedAt !== undefined && ch.lockedAt !== null && !_isStr(ch.lockedAt)) errs.push("charter.lockedAt must be null or a date string");
  return errs;
}

/* Validate a hand-off packet — the file the other three apps receive.
   Two promises are enforced here because they are the ones that matter
   once a file leaves this machine: it never carries an API key, and it
   never carries the text of an uploaded document. */
function validateHandoffPacket(p) {
  var errs = [];
  if (!_isObj(p)) return ["packet is not an object"];
  if (p.format !== "compass-handoff") errs.push("format must be compass-handoff");
  if (!_isStr(p.format_version)) errs.push("format_version must be a string");
  if (!_isStr(p.generated_at)) errs.push("generated_at must be a string");
  if (!_isObj(p.engagement) || !_isStr(p.engagement.key) || !p.engagement.key) errs.push("engagement.key required");
  if (!_isObj(p.vocabulary) || !_isArr(p.vocabulary.evidence_grades) || !_isArr(p.vocabulary.id_prefixes)) errs.push("vocabulary must list evidence_grades and id_prefixes");
  if (!_isObj(p.charter)) errs.push("charter required");
  ["clusters", "levers", "roles", "signals", "pilots", "exclusions"].forEach(function (k) {
    if (!_isArr(p[k])) errs.push(k + " must be an array");
  });
  var refs = {};
  (_isArr(p.clusters) ? p.clusters : []).forEach(function (c, i) {
    if (!_isStr(c.ref) || !REF_PATTERN.test(c.ref)) errs.push("clusters[" + i + "]: ref required");
    refs[c.ref] = true;
    (c.cells || []).forEach(function (x, xi) {
      var w = "clusters[" + i + "].cells[" + xi + "]";
      if (!_isStr(x.ref) || x.ref.indexOf(c.ref + ".") !== 0) errs.push(w + ": ref must be <cluster ref>.<lens>");
      if (!(x.level >= 1 && x.level <= 4)) errs.push(w + ": level must be 1-4");
      if (x.grade !== null && EVIDENCE_GRADE_KEYS.indexOf(x.grade) === -1) errs.push(w + ": grade must be null or a known grade");
    });
  });
  ["levers", "roles"].forEach(function (k) {
    (_isArr(p[k]) ? p[k] : []).forEach(function (o, i) {
      if (!_isStr(o.ref) || !REF_PATTERN.test(o.ref)) errs.push(k + "[" + i + "]: ref required");
      if (o.cluster_ref !== null && o.cluster_ref !== undefined && !refs[o.cluster_ref]) errs.push(k + "[" + i + "]: cluster_ref " + o.cluster_ref + " is not in this packet");
    });
  });
  (_isArr(p.pilots) ? p.pilots : []).forEach(function (o, i) {
    if (!_isStr(o.ref) || !REF_PATTERN.test(o.ref)) errs.push("pilots[" + i + "]: ref required");
    if (o.stages !== undefined) errs = errs.concat(validateStageList(o.stages, "pilots[" + i + "].stages"));
    if (!refs[o.cluster_ref]) errs.push("pilots[" + i + "]: cluster_ref is not in this packet");
  });
  if (!_isObj(p.for_apps) || !_isObj(p.for_apps.org_modeling) || !_isObj(p.for_apps.process_map_studio) || !_isObj(p.for_apps.workbench))
    errs.push("for_apps must carry a block for each of the three receiving apps");
  var raw = JSON.stringify(p);
  if (/"apiKey"|"api_key"|sk-ant-/.test(raw)) errs.push("packet must not contain an API key");
  if (/"text"\s*:/.test(raw)) errs.push("packet must not contain uploaded document text");
  return errs;
}

/* Validate a findings file sent back by one of the other three apps, as
   this app stores it. See docs/HANDOFF_FORMAT.md. */
function validateReturn(r) {
  var errs = [];
  if (!_isObj(r)) return ["return file is not an object"];
  if (r.format !== RETURN_FORMAT_NAME) errs.push("format must be " + RETURN_FORMAT_NAME);
  if (!_isStr(r.format_version)) errs.push("format_version must be a string");
  if (!_isStr(r.source_app)) errs.push("source_app must be a string");
  if (!_isStr(r.engagement_key)) errs.push("engagement_key must be a string");
  if (r.country !== undefined && !_isStr(r.country)) errs.push("country must be a string");
  if (!_isArr(r.findings) || !r.findings.length) { errs.push("findings must be a non-empty array"); return errs; }
  r.findings.forEach(function (f, i) {
    var w = "findings[" + i + "]";
    if (!_isObj(f)) { errs.push(w + ": must be an object"); return; }
    if (!_isStr(f.title) || !f.title.trim()) errs.push(w + ": title required");
    ["ref", "kind", "detail", "figure", "source_note"].forEach(function (k) {
      if (f[k] !== undefined && !_isStr(f[k])) errs.push(w + "." + k + " must be a string");
    });
    if (f.grade !== undefined && f.grade !== "" && EVIDENCE_GRADE_KEYS.indexOf(f.grade) === -1)
      errs.push(w + ": grade must be empty or one of " + EVIDENCE_GRADE_KEYS.join("/"));
    if (f.relates_to !== undefined && (!_isArr(f.relates_to) || f.relates_to.some(function (x) { return !_isStr(x); })))
      errs.push(w + ": relates_to must be a list of IDs");
    if (f.topic !== undefined && f.topic !== "" && FINDING_TOPIC_KEYS.indexOf(f.topic) === -1)
      errs.push(w + ": topic must be empty or one of " + FINDING_TOPIC_KEYS.join("/"));
    if (f.reason_class !== undefined && f.reason_class !== "" && REASON_CLASS_KEYS.indexOf(f.reason_class) === -1)
      errs.push(w + ": reason_class must be empty or one of " + REASON_CLASS_KEYS.join("/"));
    if (f.compared_with !== undefined && !_isStr(f.compared_with)) errs.push(w + ": compared_with must be a string");
    ["on_paper", "decided_by", "accountable"].forEach(function (k) {
      if (f[k] !== undefined && !_isStr(f[k])) errs.push(w + "." + k + " must be a string");
    });
    if (f.accountable_contested !== undefined && typeof f.accountable_contested !== "boolean") errs.push(w + ".accountable_contested must be true or false");
    ["owner_role", "updated_by", "version_date", "last_reviewed", "review_due"].forEach(function (k) {
      if (f[k] !== undefined && !_isStr(f[k])) errs.push(w + "." + k + " must be a string");
    });
    if (f.controlled_copy !== undefined && typeof f.controlled_copy !== "boolean") errs.push(w + ".controlled_copy must be true or false");
    if (f.process_owner !== undefined && !_isStr(f.process_owner)) errs.push(w + ".process_owner must be a string");
    ["steps_governed", "steps_departing"].forEach(function (k) {
      if (f[k] !== undefined && (typeof f[k] !== "number" || !isFinite(f[k]) || f[k] < 0)) errs.push(w + "." + k + " must be a number of zero or more");
    });
    if (f.metrics !== undefined) {
      if (!_isObj(f.metrics)) errs.push(w + ".metrics must be an object");
      else Object.keys(f.metrics).forEach(function (k) {
        if (typeof f.metrics[k] !== "number" || !isFinite(f.metrics[k]) || f.metrics[k] < 0) errs.push(w + ".metrics." + k + " must be a number of zero or more");
      });
    }
    if (f.owner_edit !== undefined) {
      if (!_isObj(f.owner_edit)) errs.push(w + ".owner_edit must be an object");
      else Object.keys(f.owner_edit).forEach(function (k) {
        var v = f.owner_edit[k];
        var ok = (k === "accountable_contested" || k === "controlled_copy") ? typeof v === "boolean"
          : k === "headcount" ? (typeof v === "number" && isFinite(v) && v >= 0) : _isStr(v);
        if (!ok) errs.push(w + ".owner_edit." + k + " has the wrong type");
      });
    }
  });
  if (/"apiKey"|"api_key"|sk-ant-/.test(JSON.stringify(r))) errs.push("return file must not contain an API key");
  return errs;
}

/* Stages of a value stream (CC1, 2026-12-02): 0 to 7, each ST-n with a name. */
function validateStageList(list, where) {
  var errs = [];
  if (!_isArr(list)) return [where + " must be a list"];
  if (list.length > 7) errs.push(where + ": at most 7 stages");
  var seen = {};
  list.forEach(function (x, j) {
    var w = where + "[" + j + "]";
    if (!_isObj(x)) { errs.push(w + " must be an object"); return; }
    if (!_isStr(x.ref) || !/^ST-\d{1,3}$/.test(x.ref)) errs.push(w + ".ref must be ST-n");
    else if (seen[x.ref]) errs.push(w + ".ref " + x.ref + " is used twice"); else seen[x.ref] = true;
    if (!_isStr(x.name) || !x.name.trim()) errs.push(w + ".name required");
    if (x.order !== undefined && (typeof x.order !== "number" || x.order < 1)) errs.push(w + ".order must be 1 or more");
    ["starts_when", "ends_when"].forEach(function (k) { if (x[k] !== undefined && !_isStr(x[k])) errs.push(w + "." + k + " must be a string"); });
  });
  return errs;
}

/* Unit economics (2026-11-25): amounts, head-count and volume are numbers
   of zero or more, or null when not entered. */
function validateEconomics(e) {
  var errs = [];
  if (!_isObj(e)) return ["economics must be an object"];
  ["revenue", "manpower_cost", "non_manpower_cost", "headcount", "volume"].forEach(function (k) {
    var v = e[k];
    if (v !== null && v !== undefined && (typeof v !== "number" || !isFinite(v) || v < 0)) errs.push("economics." + k + " must be a number of zero or more, or empty");
  });
  ["period", "volume_label", "note"].forEach(function (k) { if (e[k] !== undefined && !_isStr(e[k])) errs.push("economics." + k + " must be a string"); });
  if (e.validated !== undefined && typeof e.validated !== "boolean") errs.push("economics.validated must be true or false");
  if (e.from !== undefined && !_isObj(e.from)) errs.push("economics.from must be an object");
  return errs;
}

/* Validate the cross-country comparison settings kept in a workspace. */
function validateComparison(c) {
  var errs = [];
  if (!_isObj(c)) return ["comparison is not an object"];
  if (!_isArr(c.with) || c.with.some(function (x) { return !_isStr(x); })) errs.push("comparison.with must be a list of workspace ids");
  if (c.skip !== undefined && (!_isArr(c.skip) || c.skip.some(function (x) { return !_isStr(x); }))) errs.push("comparison.skip must be a list of workspace ids");
  if (!_isObj(c.classes)) errs.push("comparison.classes must be an object");
  else Object.keys(c.classes).forEach(function (k) {
    var v = c.classes[k];
    if (!_isObj(v)) { errs.push("comparison.classes." + k + ": must be an object"); return; }
    if (v.cls !== undefined && v.cls !== "" && DIFF_CLASS_KEYS.indexOf(v.cls) === -1)
      errs.push("comparison.classes." + k + ": cls must be empty or one of " + DIFF_CLASS_KEYS.join("/"));
    if (v.note !== undefined && !_isStr(v.note)) errs.push("comparison.classes." + k + ": note must be a string");
  });
  ["verdict", "asks"].forEach(function (k) { if (c[k] !== undefined && !_isStr(c[k])) errs.push("comparison." + k + " must be a string"); });
  if (c.brief !== undefined) {
    if (!_isObj(c.brief)) errs.push("comparison.brief must be an object");
    else {
      if (c.brief.practice !== undefined && !_isStr(c.brief.practice)) errs.push("comparison.brief.practice must be a string");
      Object.keys(c.brief.choices || {}).forEach(function (k) {
        var x = c.brief.choices[k];
        if (["1", "2", "3", "4"].indexOf(String(k)) === -1 || !_isObj(x)) { errs.push("comparison.brief.choices." + k + " is not a design choice"); return; }
        ["today", "norm", "ambition"].forEach(function (f) { if (x[f] !== undefined && (typeof x[f] !== "number" || x[f] < 0 || x[f] > 100)) errs.push("comparison.brief.choices." + k + "." + f + " must be 0 to 100"); });
      });
    }
  }
  return errs;
}

/* Map a signal direction to a leading-indicator signal. */
function directionToLeading(direction) {
  if (direction === "tailwind") return "improving";
  if (direction === "headwind") return "declining";
  return "stable";
}

/* Node (contract test) export; harmless no-op in the browser. */
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    COMPASS_SCHEMA_VERSION: COMPASS_SCHEMA_VERSION,
    validateEconomics: validateEconomics,
    validateStageList: validateStageList,
    SIGNAL_DIRECTIONS: SIGNAL_DIRECTIONS,
    LEADING_SIGNALS: LEADING_SIGNALS,
    DOC_KINDS: DOC_KINDS,
    DOC_TYPES: DOC_TYPES,
    EVIDENCE_CLASSES: EVIDENCE_CLASSES,
    ROLE_STATUSES: ROLE_STATUSES,
    ROLE_ROUTES: ROLE_ROUTES,
    AXIS_A_KEYS: AXIS_A_KEYS,
    TKI_KEYS: TKI_KEYS,
    LEGACY_AXIS_A_KEYS: LEGACY_AXIS_A_KEYS,
    LEGACY_TKI_KEYS: LEGACY_TKI_KEYS,
    CALIBRATION_ACTIONS: CALIBRATION_ACTIONS,
    CONFIDENCE_LEVELS: CONFIDENCE_LEVELS,
    validateCalibration: validateCalibration,
    EVIDENCE_GRADE_KEYS: EVIDENCE_GRADE_KEYS,
    UNIT_KINDS: UNIT_KINDS,
    validateCharter: validateCharter,
    DIFF_CLASS_KEYS: DIFF_CLASS_KEYS,
    FINDING_TOPIC_KEYS: FINDING_TOPIC_KEYS,
    REASON_CLASS_KEYS: REASON_CLASS_KEYS,
    validateReturn: validateReturn,
    validateComparison: validateComparison,
    validateHandoffPacket: validateHandoffPacket,
    validateRole: validateRole,
    validateValueChain: validateValueChain,
    validateCell: validateCell,
    validateState: validateState,
    validateBriefing: validateBriefing,
    validateDocument: validateDocument,
    validateAnalysis: validateAnalysis,
    directionToLeading: directionToLeading
  };
}
