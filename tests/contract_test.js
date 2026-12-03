/* ============================================================
   Capability Compass — Contract test (no browser needed)

   Verifies that the data layer and the UI layer stay aligned by
   validating every data producer against the ONE shared schema
   (app/js/schema.js) that the app itself uses at runtime:
     1. the fictional demo dataset,
     2. a blank state generated from every industry preset,
     3. the mock Claude briefing (the shape real API responses
        are normalised into),
     4. the predictive engine's output ranges.

   Run:  node tests/contract_test.js
   ============================================================ */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const schema = require(path.join(__dirname, "..", "app", "js", "schema.js"));

// Load the browser-global scripts (presets, engine, llm) into one sandbox.
const sandbox = { module: undefined, console };
vm.createContext(sandbox);
for (const f of ["presets.js", "engine.js", "handoff.js", "compare.js", "llm.js"]) {
  const code = fs.readFileSync(path.join(__dirname, "..", "app", "js", f), "utf8");
  vm.runInContext(code, sandbox, { filename: f });
}
// schema functions must be visible to llm.js's validateBriefing usage
Object.assign(sandbox, schema);

let failures = 0;
function check(name, errs) {
  if (Array.isArray(errs) ? errs.length : !errs) {
    failures++;
    console.log(`✗ ${name}` + (Array.isArray(errs) ? `\n    ${errs.slice(0, 5).join("\n    ")}` : ""));
  } else if (Array.isArray(errs)) {
    console.log(`✓ ${name}`);
  } else {
    console.log(`✓ ${name}`);
  }
}
function checkOk(name, cond) {
  if (cond) console.log(`✓ ${name}`);
  else { failures++; console.log(`✗ ${name}`); }
}

// ---- 1. Demo dataset conforms to the state contract ----
const demo = vm.runInContext("buildDemoState()", sandbox);
demo.briefings = [];
demo.signal_keywords = [];
check("demo state conforms to shared contract", schema.validateState(demo));

// ---- 2. Every preset produces a valid blank state ----
const presets = vm.runInContext("PRESETS", sandbox);
for (const p of presets) {
  const blank = {
    schema: 1, orgName: "Test Org", actor: "You",
    industry_id: p.industry_id, industry_name: p.display_name,
    lenses: vm.runInContext("JSON.parse(JSON.stringify(DEFAULT_LENSES))", sandbox),
    rubric: {}, patterns: [], versions: [], changeLog: [], briefings: [],
    signal_keywords: p.signal_keywords || [],
    currentVersion: "v0.1",
    clusters: p.clusters.map(c => ({
      id: c.id, no: c.no, name: c.name, desc: c.desc, priority_move: c.priority_move,
      cells: Object.fromEntries(["Structure", "People", "Process", "Culture"].map(k => [k, {
        level: 1, status: "Not yet assessed", rationale: "", intervention: "",
        items: [], evidence: [], leading: [], watch: [], history: [],
        last_updated: new Date().toISOString(), updated_by: "—"
      }]))
    }))
  };
  check(`preset '${p.industry_id}' produces a contract-valid state`, schema.validateState(blank));
}

// ---- 3. Mock briefing (normalised like the app does) passes the briefing contract ----
const rawMock = vm.runInContext("mockBriefing(buildDemoState(), ['cargo tonnage','IATA'])", sandbox);
const normalised = {
  id: "brf_test", generated_at: new Date().toISOString(), model: "mock",
  industry_id: demo.industry_id,
  signals: rawMock.signals.map(s => ({
    headline: s.headline, summary: s.summary, source: s.source,
    direction: s.direction, affected_cluster_ids: s.affected_cluster_ids,
    lens_key: s.lens_key, calibration_note: s.calibration_note, applied: {}
  }))
};
check("mock Claude briefing conforms to briefing contract", schema.validateBriefing(normalised));
checkOk("mock briefing cluster ids all exist in the diagnostic",
  normalised.signals.every(s => s.affected_cluster_ids.every(id => demo.clusters.some(c => c.id === id))));
checkOk("mock briefing lens keys all exist in the diagnostic",
  normalised.signals.every(s => demo.lenses.some(l => l.key === s.lens_key)));

// ---- 4. Applying a signal yields a contract-valid leading indicator ----
const sig = normalised.signals[0];
const targetCluster = demo.clusters.find(c => c.id === sig.affected_cluster_ids[0]);
targetCluster.cells[sig.lens_key].leading.push({ name: sig.headline.slice(0, 80), signal: schema.directionToLeading(sig.direction) });
check("state remains contract-valid after applying a signal", schema.validateState(demo));

// ---- 5. Engine outputs stay in range on the mutated state ----
vm.runInContext("globalThis.__state = " + JSON.stringify(demo), sandbox);
const kpis = vm.runInContext("enterpriseKpis(__state)", sandbox);
checkOk("engine: average maturity within [1,4]", kpis.avg >= 1 && kpis.avg <= 4);
checkOk("engine: velocity within [-1,1]", kpis.velocity >= -1 && kpis.velocity <= 1);
checkOk("engine: evidence coverage within [0,100]", kpis.groundedPct >= 0 && kpis.groundedPct <= 100);
const momenta = demo.clusters.flatMap(cl => demo.lenses.map(l =>
  vm.runInContext(`cellMomentum(__state, __state.clusters.find(c=>c.id==="${cl.id}"), "${l.key}")`, sandbox)));
checkOk("engine: every cell momentum within [-1,1]", momenta.every(m => m >= -1 && m <= 1));

// ---- 6. API key isolation: a state carrying a key must FAIL validation ----
const leaky = JSON.parse(JSON.stringify(demo));
leaky.apiKey = "sk-ant-should-never-be-here";
checkOk("contract rejects any state containing an API key", schema.validateState(leaky).length > 0);

// ---- 7. Scan prompt includes cluster ids and lens keys (prompt/parser alignment) ----
const prompt = vm.runInContext("buildScanPrompt(buildDemoState(), ['IATA'])", sandbox);
checkOk("scan prompt names every cluster id", demo.clusters.every(c => prompt.includes('"' + c.id + '"')));
checkOk("scan prompt names every lens key", demo.lenses.every(l => prompt.includes(l.key)));
checkOk("scan prompt demands JSON-only output", prompt.includes("ONLY a JSON object"));

// ---- 8. extractJson handles fenced and prose-wrapped responses ----
const extractJson = vm.runInContext("extractJson", sandbox);
checkOk("extractJson parses fenced JSON", extractJson('Here you go:\n```json\n{"signals":[]}\n```').signals.length === 0);
checkOk("extractJson parses prose-wrapped JSON", extractJson('Based on my research: {"signals": [{"headline":"x"}]} — done.').signals.length === 1);

// ---- 9. Prediction honesty (rubric v4): unknown is rendered, never guessed ----
const blankNoEvidence = {
  schema: 1, orgName: "Blank", actor: "You", industry_id: "generic", industry_name: "Generic",
  lenses: vm.runInContext("JSON.parse(JSON.stringify(DEFAULT_LENSES))", sandbox),
  rubric: {}, patterns: [], versions: [], changeLog: [], briefings: [], signal_keywords: [],
  currentVersion: "v0.1",
  clusters: [{
    id: "c1", no: 1, name: "Cluster One", desc: "", priority_move: "",
    cells: Object.fromEntries(["Structure", "People", "Process", "Culture"].map(k => [k, {
      level: 2, status: "Early", rationale: "", intervention: "",
      items: [], evidence: [], leading: [], watch: [], history: [],
      last_updated: new Date().toISOString(), updated_by: "—"
    }]))
  }]
};
vm.runInContext("globalThis.__blank = " + JSON.stringify(blankNoEvidence), sandbox);
const tUnknown = vm.runInContext('cellTrajectory(__blank, __blank.clusters[0], "Structure")', sandbox);
checkOk("no evidence → trajectory UNKNOWN (never a guessed 'stable')", tUnknown.known === false && tUnknown.confidence === "None");
checkOk("unknown trajectory renders '?' not an arrow",
  vm.runInContext("trajectoryLabel(" + JSON.stringify(tUnknown) + ").sym", sandbox) === "?");
checkOk("unknown trajectory yields NO projection",
  vm.runInContext('projectedLevel(__blank.clusters[0].cells.Structure, ' + JSON.stringify(tUnknown) + ')', sandbox) === 2);
checkOk("unknown cells classified 'unassessed', not steady",
  vm.runInContext('classifyCell(__blank.clusters[0].cells.Structure, ' + JSON.stringify(tUnknown) + ')', sandbox) === "unassessed");
const blankKpis = vm.runInContext("enterpriseKpis(__blank)", sandbox);
checkOk("enterprise velocity reported as not-known when nothing is assessable",
  blankKpis.velocityKnown === false && blankKpis.unknownPct === 100);

// ---- 10. Confidence + evidence mix rules (mechanical, per rubric) ----
const demo2 = vm.runInContext("buildDemoState()", sandbox);
vm.runInContext("globalThis.__d2 = " + JSON.stringify(demo2), sandbox);
const tHigh = vm.runInContext('cellTrajectory(__d2, __d2.clusters.find(c=>c.id==="gateway"), "Culture")', sandbox);
checkOk("history + ≥2 leading indicators → High confidence", tHigh.confidence === "High");
const tMed = vm.runInContext('cellTrajectory(__d2, __d2.clusters.find(c=>c.id==="food"), "Structure")', sandbox);
checkOk("history only (no leading indicators) → Medium confidence", tMed.confidence === "Medium");
checkOk("evidenceMix: sources + leading indicators → 'both'",
  vm.runInContext('evidenceMix(__d2.clusters.find(c=>c.id==="gateway").cells.Culture)', sandbox) === "both");
checkOk("evidenceMix: sources only → 'lagging' (rear-view photograph)",
  vm.runInContext('evidenceMix(__d2.clusters.find(c=>c.id==="food").cells.Structure)', sandbox) === "lagging");

// ---- 11. Cross-lens interdependency patterns (rubric indicator library) ----
const patterns = vm.runInContext("detectCrossLensPatterns(__d2)", sandbox);
checkOk("detects bench-starves-rollout (People L2 + Process L3, commercial)",
  patterns.some(p => p.key === "bench-starves-rollout" && p.clusterId === "commercial"));
checkOk("detects structure-without-people (Structure L4 + People L2, commercial)",
  patterns.some(p => p.key === "structure-without-people" && p.clusterId === "commercial"));
checkOk("detects adoption red flag (Process up + Culture down, food)",
  patterns.some(p => p.key === "adoption-red-flag" && p.clusterId === "food"));

// ---- 12. Binding constraint targets weak-and-not-moving, not just lowest ----
const bind = vm.runInContext('bindingConstraint(__d2, __d2.clusters.find(c=>c.id==="commercial"), __d2.lenses)', sandbox);
checkOk("commercial binding constraint is People (L2, not improving)", bind.lensKey === "People");

// ---- 13. Watch signals: contract accepts strings, rejects non-strings ----
const withWatch = JSON.parse(JSON.stringify(demo2));
withWatch.briefings = []; withWatch.signal_keywords = [];
checkOk("demo watch signals validate", schema.validateState(withWatch).length === 0);
withWatch.clusters[0].cells.Culture.watch = [{ bad: true }];
checkOk("non-string watch signal rejected by contract", schema.validateState(withWatch).length > 0);

// ---- 14. Document ingestion contracts (PRD F6) ----
const docKindFor = vm.runInContext("docKindFor", sandbox);
checkOk("file-kind routing: text local; pdf/image native; Word/PowerPoint/Excel to local parsers; legacy binary unsupported",
  docKindFor("strategy.txt", "text/plain") === "text" &&
  docKindFor("survey.md", "") === "text" &&
  docKindFor("headcount.csv", "text/csv") === "text" &&
  docKindFor("board-deck.pdf", "application/pdf") === "pdf" &&
  docKindFor("org-chart.png", "image/png") === "image" &&
  docKindFor("plan.docx", "") === "docx" &&
  docKindFor("offsite.pptx", "") === "pptx" &&
  docKindFor("model.xlsx", "") === "xlsx" &&
  docKindFor("model.xls", "") === "xlsx" &&
  docKindFor("legacy.doc", "") === "unsupported" &&
  docKindFor("legacy.ppt", "") === "unsupported");

// ---- 14b. Office XML → text extraction (pure helpers, same file the app loads) ----
const parsers = require(path.join(__dirname, "..", "app", "js", "parsers.js"));
const docxText = parsers.docxXmlToText(
  '<w:document><w:body><w:p><w:r><w:t>Attrition in critical roles: 14%</w:t></w:r></w:p>' +
  '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Pricing architect</w:t></w:r></w:p></w:tc>' +
  '<w:tc><w:p><w:r><w:t>Vacant</w:t></w:r></w:p></w:tc></w:tr></w:tbl>' +
  '<w:p><w:r><w:t>Safety &amp; trust: &#8722;5 vs norm</w:t></w:r></w:p></w:body></w:document>');
checkOk("docx extraction keeps figures, tables, and decodes entities",
  docxText.includes("Attrition in critical roles: 14%") &&
  docxText.includes("Pricing architect") && docxText.includes("Vacant") &&
  docxText.includes("Safety & trust: −5 vs norm"));
const pptxText = parsers.pptxXmlToText(
  '<p:sld><p:txBody><a:p><a:r><a:t>Transform to Win</a:t></a:r><a:r><a:t> 2026</a:t></a:r></a:p>' +
  '<a:p><a:r><a:t>CRM adoption 55% &lt; target</a:t></a:r></a:p></p:txBody></p:sld>');
checkOk("pptx extraction joins runs per paragraph and skips layout XML",
  pptxText === "Transform to Win 2026\nCRM adoption 55% < target");
checkOk("slide ordering is natural (slide2 before slide10)",
  ["ppt/slides/slide10.xml", "ppt/slides/slide2.xml"].sort(parsers.slideOrder)[0] === "ppt/slides/slide2.xml");

const textDoc = {
  id: "doc_1", name: "survey.txt", label: "Engagement Survey 2026", doc_type: "survey-report",
  kind: "text", size: 100, added_at: new Date().toISOString(),
  text: "Safety engagement fell 5 points below the high-performance norm in 2026."
};
check("text document conforms to document contract", schema.validateDocument(textDoc));
checkOk("contract rejects persisted text on a PDF document (binary must stay in memory)",
  schema.validateDocument({ ...textDoc, kind: "pdf", text: "leak" }).length > 0);
checkOk("contract rejects unknown document type",
  schema.validateDocument({ ...textDoc, doc_type: "resume" }).length > 0);

// ---- 15. Evidence analysis: prompt, content blocks, mock, contract ----
const anaPrompt = vm.runInContext("buildAnalysisPrompt(buildDemoState())", sandbox);
checkOk("analysis prompt names every cluster id", demo.clusters.every(c => anaPrompt.includes('"' + c.id + '"')));
checkOk("analysis prompt names every lens key", demo.lenses.every(l => anaPrompt.includes(l.key)));
checkOk("analysis prompt encodes extraction discipline (stated ≠ demonstrated, verbatim, lower level)",
  anaPrompt.includes("Stated is not demonstrated") && anaPrompt.includes("verbatim") && anaPrompt.includes("suggest the lower"));
checkOk("analysis prompt demands JSON-only output", anaPrompt.includes("ONLY a JSON object"));

vm.runInContext("globalThis.__docs = " + JSON.stringify([textDoc]) + "; globalThis.__blobs = { doc_2: { media_type: 'application/pdf', data: 'QUJD' } }", sandbox);
const blocks = vm.runInContext("buildAnalysisContent(buildDemoState(), __docs.concat([{id:'doc_2',name:'deck.pdf',label:'Board deck',doc_type:'board-paper',kind:'pdf',size:9,added_at:''}]), __blobs)", sandbox);
checkOk("text document becomes a labelled text block", blocks.some(b => b.type === "text" && b.text.includes("Engagement Survey 2026") && b.text.includes("5 points below")));
checkOk("PDF document becomes a native base64 document block",
  blocks.some(b => b.type === "document" && b.source && b.source.media_type === "application/pdf" && b.source.data === "QUJD"));

const rawAna = vm.runInContext("mockAnalysis(buildDemoState(), __docs)", sandbox);
const normAna = {
  id: "ana_test", generated_at: new Date().toISOString(), model: "mock",
  doc_ids: ["doc_1"], doc_labels: ["Engagement Survey 2026"],
  findings: rawAna.findings.map(f => ({ ...f, applied: false }))
};
check("mock evidence analysis conforms to analysis contract", schema.validateAnalysis(normAna));
checkOk("mock findings map to real clusters and lenses",
  normAna.findings.every(f => demo.clusters.some(c => c.id === f.cluster_id) && demo.lenses.some(l => l.key === f.lens_key)));
checkOk("mock quotes the uploaded document's own text (proof of ingestion)",
  normAna.findings.some(f => f.quote.includes("Safety engagement fell 5 points")));
checkOk("leading findings carry a direction; suggested levels are conservative or null",
  normAna.findings.every(f => (f.classification !== "leading" || f.direction === null || ["improving", "stable", "declining"].includes(f.direction))
    && (f.suggested_level === null || (f.suggested_level >= 1 && f.suggested_level <= 4))));
checkOk("contract rejects a finding with an invalid classification",
  schema.validateAnalysis({ ...normAna, findings: [{ ...normAna.findings[0], classification: "vibes" }] }).length > 0);

// ---- 16. Applying a finding keeps the state contract-valid ----
const demoForApply = JSON.parse(JSON.stringify(demo));
const fApply = normAna.findings[0];
const clApply = demoForApply.clusters.find(c => c.id === fApply.cluster_id);
const cellApply = clApply.cells[fApply.lens_key];
cellApply.evidence.push({ label: "Engagement Survey 2026", note: fApply.quote });
if (fApply.classification === "leading" && fApply.direction) cellApply.leading.push({ name: fApply.quote.slice(0, 80), signal: fApply.direction });
if (fApply.watch) cellApply.watch.push(fApply.watch);
demoForApply.documents = [textDoc];
demoForApply.analyses = [normAna];
check("state with documents + analyses + applied finding stays contract-valid", schema.validateState(demoForApply));

// ---- 17. Two-axis role rubric: index, TKI, routing thresholds ----
const demoRoles = vm.runInContext("buildDemoState()", sandbox);
vm.runInContext("globalThis.__dr = " + JSON.stringify(demoRoles), sandbox);
const idxOf = (cid, title) => vm.runInContext(
  `criticalityIndex(__dr.clusters.find(c=>c.id==="${cid}").roles.find(r=>r.title.indexOf(${JSON.stringify(title)})===0))`, sandbox);
const tkiOf = (cid, title) => vm.runInContext(
  `tkiScore(__dr.clusters.find(c=>c.id==="${cid}").roles.find(r=>r.title.indexOf(${JSON.stringify(title)})===0))`, sandbox);
const routeOf = (cid, title) => vm.runInContext(
  `routeRole(__dr.clusters.find(c=>c.id==="${cid}").roles.find(r=>r.title.indexOf(${JSON.stringify(title)})===0))`, sandbox);

// Weighted index: 45/35/20 on 1-5 inputs must stay inside 1-5.
const allIdx = vm.runInContext("__dr.clusters.flatMap(c=>(c.roles||[]).map(r=>criticalityIndex(r)))", sandbox);
const allTki = vm.runInContext("__dr.clusters.flatMap(c=>(c.roles||[]).map(r=>tkiScore(r)))", sandbox);
checkOk("criticality index stays within [1,5]", allIdx.every(v => v >= 1 && v <= 5));
checkOk("tacit-knowledge score stays within [1,5]", allTki.every(v => v >= 1 && v <= 5));
checkOk("Axis A weights sum to 1.0", Math.abs(vm.runInContext("AXIS_A_WEIGHTS.reduce((a,w)=>a+w.wt,0)", sandbox) - 1) < 1e-9);

// ---- 17b. v4.4 simplification: six criteria, six distinct remedies ----
const axA = vm.runInContext("AXIS_A_WEIGHTS", sandbox);
const axB = vm.runInContext("TKI_FACTORS", sandbox);
checkOk("each axis carries exactly three criteria (ten reduced to six)",
  axA.length === 3 && axB.length === 3);
checkOk("no criterion is weighted below the level that could change a routing decision",
  axA.every(w => w.wt >= 0.20));
checkOk("the three consequence-measuring criteria collapsed into one",
  axA.map(w => w.key).join(",") === "consequence,scarcity,trend");
checkOk("the cross-axis duplicate (consequence on the tacit axis) is gone",
  axB.map(f => f.key).join(",") === "time,locked,relationship");
checkOk("the backwards 'codifiability' label is replaced by an unambiguous one",
  axB.some(f => f.key === "locked" && /heads/i.test(f.label)) &&
  !axB.some(f => f.key === "codifiability"));
checkOk("every criterion carries a question, a definition, a boundary and a remedy",
  [...axA, ...axB].every(c => c.q && c.what && c.not && c.fix && c.short));
checkOk("every criterion carries written 1/3/5 anchors so two raters converge",
  [...axA, ...axB].every(c => c.anchors && [1, 3, 5].every(n => typeof c.anchors[n] === "string" && c.anchors[n].length > 20)));
checkOk("each criterion points at a DIFFERENT remedy (the test for keeping it)",
  new Set([...axA, ...axB].map(c => c.fix)).size === 6);
checkOk("every boundary line names what the criterion is NOT (anti-double-counting)",
  [...axA, ...axB].every(c => /^Not /.test(c.not)));

// Legacy v4.2 scores must convert deterministically, not default to 3s.
const legacyRole = {
  id: "r-legacy", title: "Legacy scored role", status: "exists",
  axisA: { impact: 5, scarcity: 5, vacancy: 4, pivotal: 5, futurefit: 4 },
  tki: { time: 3, codifiability: 2, concentration: 3, consequence: 4, relationship: 2 }
};
const converted = vm.runInContext("migrateRoleScores(" + JSON.stringify(legacyRole) + ")", sandbox);
checkOk("legacy consequence-family criteria fold into one weighted score",
  Math.abs(converted.axisA.consequence - 4.5) < 1e-9 && converted.axisA.scarcity === 5 && converted.axisA.trend === 4);
checkOk("legacy codifiability + concentration merge into 'locked in heads'",
  converted.tki.locked === 2.5 && converted.tki.time === 3 && converted.tki.relationship === 2);
checkOk("legacy keys are removed, not left alongside the new ones",
  converted.axisA.impact === undefined && converted.tki.codifiability === undefined);
check("a converted legacy role passes the current contract", schema.validateRole(converted, "legacy"));
checkOk("migration is idempotent — running it twice does not shift the scores",
  JSON.stringify(vm.runInContext("migrateRoleScores(" + JSON.stringify(converted) + ")", sandbox)) === JSON.stringify(converted));
checkOk("ROUTING IS PRESERVED across the migration (no role silently re-routes)",
  vm.runInContext("routeRole(" + JSON.stringify(converted) + ")", sandbox) === "critical");
checkOk("contract rejects the retired v4.2 keys once migration has run",
  schema.validateRole(Object.assign({}, converted, { axisA: legacyRole.axisA }), "old").length > 0);

// High leverage + low tacit → Critical (succession bench fix)
checkOk("high-leverage, low-tacit role routes to Critical",
  routeOf("commercial", "Head of Pricing") === "critical" && idxOf("commercial", "Head of Pricing") >= 4.5);
// High leverage + high tacit → Dual-critical (both fixes)
checkOk("high-leverage, high-tacit role routes to Dual-critical",
  routeOf("gateway", "Cargo & Pharma") === "dual" && tkiOf("gateway", "Cargo & Pharma") >= 4);
// Low leverage + high tacit → Specialist (knowledge transfer, NOT succession list)
checkOk("low-leverage, high-tacit role routes to Specialist / key-person",
  routeOf("gateway", "Load Control") === "specialist" && idxOf("gateway", "Load Control") < 3.5 && tkiOf("gateway", "Load Control") >= 4);
checkOk("core-system super-user is a Specialist, not Standard — the quiet-expert case a scarcity-only view misses",
  routeOf("tdx", "Core-system super-user") === "specialist");
checkOk("routing thresholds are explicit and equal on both axes",
  vm.runInContext("HIGH_LEVERAGE === 3.5 && HIGH_TACIT === 3.5", sandbox));

// ---- 18. Registers separate the two risks ----
const critReg = vm.runInContext("criticalRoleRegister(__dr).map(r=>r.role.title)", sandbox);
const keyReg = vm.runInContext("keyPersonRegister(__dr).map(r=>r.role.title)", sandbox);
checkOk("critical-role register leads with absent anchor seats",
  vm.runInContext("criticalRoleRegister(__dr)[0].role.status", sandbox) === "absent");
checkOk("key-person register holds the high-tacit roles", keyReg.some(t => t.indexOf("Load Control") === 0));
checkOk("the two registers are genuinely different lists (different risks, different fixes)",
  keyReg.some(t => critReg.indexOf(t) === -1) && critReg.some(t => keyReg.indexOf(t) === -1));
checkOk("key-person register is ordered by tacit intensity",
  (() => { const t = vm.runInContext("keyPersonRegister(__dr).map(r=>r.tki)", sandbox); return t.every((v, i) => i === 0 || t[i - 1] >= v); })());

// ---- 19. Anchor-seat coverage feeds structural findings ----
const cov = vm.runInContext('roleCoverage(__dr.clusters.find(c=>c.id==="commercial"))', sandbox);
checkOk("anchor-seat coverage counts only critical/dual roles", cov.anchors > 0 && cov.anchors <= cov.total);
checkOk("commercial cluster reports absent anchor seats", cov.gaps.length >= 2 && cov.pct < 50);
const rolePatterns = vm.runInContext("detectCrossLensPatterns(__dr).filter(p=>p.key==='anchor-seat-gap')", sandbox);
checkOk("absent anchor seat surfaces as a structural pattern", rolePatterns.some(p => p.clusterId === "commercial"));
checkOk("anchor-seat pattern names the missing role and its consequence",
  rolePatterns.some(p => p.body.indexOf("Head of Pricing") !== -1 && p.body.indexOf("Structure cannot score above L2") !== -1));

// ---- 20. Value chain: follow the money ----
check("demo state with value chain + roles conforms to contract", schema.validateState(
  Object.assign({}, demoRoles, { briefings: [], signal_keywords: [], documents: [], analyses: [] })));
checkOk("cluster economic weight sums its mapped levers",
  vm.runInContext('clusterEconomicWeight(__dr, "gateway")', sandbox) === 21); // lv4 14 + lv6 7
checkOk("value chain is detected as configured", vm.runInContext("hasValueChain(__dr)", sandbox) === true);
const exposure = vm.runInContext('clusterValueExposure(__dr, __dr.clusters.find(c=>c.id==="commercial"), __dr.lenses)', sandbox);
checkOk("value exposure = economic weight × capability gap", Math.abs(exposure.exposure - exposure.weight * exposure.gap) < 1e-9);
checkOk("a strong cluster carries less exposure than an equally-weighted weak one",
  vm.runInContext('clusterValueExposure(__dr, __dr.clusters.find(c=>c.id==="food"), __dr.lenses).gap < clusterValueExposure(__dr, __dr.clusters.find(c=>c.id==="commercial"), __dr.lenses).gap', sandbox));
const boardValue = vm.runInContext('orderClustersForBoard(__dr, "auto")', sandbox);
checkOk("board auto-ranks by value exposure once levers are mapped", boardValue.basis === "value");
checkOk("value ordering leads with the highest money-at-risk cluster",
  boardValue.clusters[0].id === vm.runInContext(
    '__dr.clusters.map(c=>({id:c.id,e:clusterValueExposure(__dr,c,__dr.lenses).exposure})).sort((a,b)=>b.e-a.e)[0].id', sandbox));
const noVc = JSON.parse(JSON.stringify(demoRoles)); noVc.valueChain = { currency: "$", stages: [], levers: [] };
vm.runInContext("globalThis.__novc = " + JSON.stringify(noVc), sandbox);
checkOk("board falls back to weakest-first when no value chain is mapped",
  vm.runInContext('orderClustersForBoard(__novc, "auto").basis', sandbox) === "weakest");
checkOk("contract rejects a lever pointing at a non-existent cluster",
  schema.validateState(Object.assign({}, noVc, {
    briefings: [], signal_keywords: [], documents: [], analyses: [],
    valueChain: { currency: "$", stages: [], levers: [{ id: "x", name: "n", share_pct: 5, cluster_id: "not-a-cluster" }] }
  })).length > 0);
checkOk("contract rejects an out-of-range share_pct",
  schema.validateValueChain({ currency: "$", stages: [], levers: [{ id: "x", name: "n", share_pct: 140 }] }).length > 0);
checkOk("contract rejects an out-of-range role score",
  schema.validateRole({ id: "r", title: "T", status: "exists",
    axisA: { consequence: 9, scarcity: 3, trend: 3 },
    tki: { time: 3, locked: 3, relationship: 3 } }, "r").length > 0);
checkOk("contract rejects an unknown role status",
  schema.validateRole({ id: "r", title: "T", status: "maybe",
    axisA: { consequence: 3, scarcity: 3, trend: 3 },
    tki: { time: 3, locked: 3, relationship: 3 } }, "r").length > 0);

// ---- 21. Harvest discipline in the external-signal prompt ----
const scanPrompt = vm.runInContext("buildScanPrompt(buildDemoState(), ['cargo tonnage'])", sandbox);
checkOk("scan prompt requires query triangulation with stop conditions",
  scanPrompt.includes("triangulation") && scanPrompt.includes("practitioner's words") && scanPrompt.includes("six queries have run"));
checkOk("scan prompt requires 1-5 source-quality scoring", scanPrompt.includes("Source quality") && scanPrompt.includes("SEO-farm"));
checkOk("scan prompt forbids averaging conflicting figures", scanPrompt.includes("Never average figures"));
checkOk("scan prompt carries the anti-fabrication rule", scanPrompt.includes("Anti-fabrication") && scanPrompt.includes("traceable"));
checkOk("mock briefing carries a source-quality score per signal",
  vm.runInContext("mockBriefing(buildDemoState(), []).signals.every(s => s.source_quality >= 1 && s.source_quality <= 5)", sandbox));

// ---- 22. Evidence analysis extracts roles, not just cell findings ----
const anaPrompt2 = vm.runInContext("buildAnalysisPrompt(buildDemoState())", sandbox);
checkOk("analysis prompt asks for anchor-role presence/absence", anaPrompt2.includes("ANCHOR ROLES") && anaPrompt2.includes("absent"));
checkOk("analysis prompt separates market scarcity from tacit-knowledge intensity",
  anaPrompt2.includes("market scarcity") && anaPrompt2.includes("tacit-knowledge intensity") && anaPrompt2.includes("Score them independently"));
const mockAna2 = vm.runInContext("mockAnalysis(buildDemoState(), [])", sandbox);
checkOk("mock analysis returns role findings", Array.isArray(mockAna2.roles) && mockAna2.roles.length >= 2);
const normRoles = {
  id: "ana_r", generated_at: new Date().toISOString(), model: "mock", doc_ids: [], doc_labels: [],
  findings: mockAna2.findings.map(f => ({ ...f, applied: false })),
  roles: mockAna2.roles.map(r => ({
    cluster_id: r.cluster_id, title: r.title, status: r.status,
    axisA: r.criticality, tki: r.tacit, note: r.note, applied: false
  }))
};
check("analysis with roles conforms to the analysis contract", schema.validateAnalysis(normRoles));
checkOk("contract rejects a role finding with an out-of-range score",
  schema.validateAnalysis({ ...normRoles, roles: [{ ...normRoles.roles[0], axisA: { ...normRoles.roles[0].axisA, consequence: 11 } }] }).length > 0);
checkOk("analysis prompt teaches the six criteria and forbids one reason raising two scores",
  anaPrompt2.includes("Do NOT let one reason raise two scores") &&
  ["criticality.consequence", "criticality.scarcity", "criticality.trend",
    "tacit.time", "tacit.locked", "tacit.relationship"].every(k => anaPrompt2.includes(k)));
checkOk("analysis prompt gives the model the same 1/3/5 anchors the user sees",
  anaPrompt2.includes("1 = absorbed within a week") && anaPrompt2.includes("5 = years"));

// ---- 23. Upload templates are real, parseable artefacts ----
const appSrc = fs.readFileSync(path.join(__dirname, "..", "app", "js", "app.js"), "utf8");
["role-inventory-template.csv", "value-chain-template.csv", "evidence-checklist.md"].forEach(f => {
  checkOk(`template '${f}' is defined in the app`, appSrc.indexOf(f) !== -1);
});
checkOk("role-inventory template header matches the CSV importer's required columns",
  ["cluster_id", "role_title", "status", "consequence", "tki_time", "tki_locked"].every(c => appSrc.indexOf(c) !== -1));
checkOk("the CSV importer still accepts a v4.2 spreadsheet and migrates it",
  appSrc.indexOf('col("consequence") !== -1 || col("impact") === -1') !== -1 &&
  appSrc.indexOf("migrateRoleScores({") !== -1);

// ---- 24. Value chain CALIBRATES the cluster set (not just context) ----
checkOk("value-chain coverage reports mapped vs unmapped economic weight",
  (() => { const c = vm.runInContext("valueChainCoverage(__dr)", sandbox); return c.total === 100 && c.mapped === 100 && c.pct === 100 && c.weighted === 7; })());
const matTdx = vm.runInContext('clusterMateriality(__dr, __dr.clusters.find(c=>c.id==="tdx"))', sandbox);
checkOk("cluster materiality gives weight, share of mapped money, and rank",
  matTdx.weight === 30 && matTdx.share === 30 && matTdx.rank === 1 && matTdx.of === 6);
checkOk("a fully-mapped, fully-weighted value chain reports the cluster set as aligned",
  vm.runInContext("calibrationSummary(__dr).fit", sandbox) === "aligned");

// Orphan a lever: 30% of the P&L now has no capability owner.
const orphaned = JSON.parse(JSON.stringify(demoRoles));
orphaned.valueChain.levers.find(l => l.id === "lv2").cluster_id = "";
vm.runInContext("globalThis.__orph = " + JSON.stringify(orphaned), sandbox);
const orphFinds = vm.runInContext("calibrateClusters(__orph)", sandbox);
checkOk("money with no cluster is flagged as a material accountability gap",
  orphFinds.some(f => f.key === "orphan-lever" && f.severity === "high" && f.leverId === "lv2" && f.body.includes("30%")));
checkOk("the orphan finding names the capability the missing cluster would own",
  orphFinds.some(f => f.key === "orphan-lever" && f.body.includes("AI workforce optimisation")));
checkOk("a cluster left carrying no money is flagged for merge/remove",
  orphFinds.some(f => f.key === "unweighted-cluster" && f.clusterId === "tdx"));
checkOk("partial coverage of the money map is stated before the ranking is trusted",
  orphFinds.some(f => f.key === "coverage-gap" && f.title.includes("70%")));
checkOk("an unowned material lever makes the cluster set 'misaligned'",
  vm.runInContext("calibrationSummary(__orph).fit", sandbox) === "misaligned");
checkOk("calibration findings are ordered most-material first",
  orphFinds[0].severity === "high");

// Overload a cluster: one row now answers for two big, distinct levers.
const overloaded = JSON.parse(JSON.stringify(demoRoles));
overloaded.valueChain.levers.find(l => l.id === "lv1").cluster_id = "tdx"; // 22 + 30 = 52%
vm.runInContext("globalThis.__over = " + JSON.stringify(overloaded), sandbox);
checkOk("one cluster carrying two big distinct levers is flagged as a split candidate",
  vm.runInContext("calibrateClusters(__over)", sandbox)
    .some(f => f.key === "overloaded-cluster" && f.clusterId === "tdx" && f.title.includes("52%")));

// Levers below the noise floor must not generate findings.
const tiny = JSON.parse(JSON.stringify(demoRoles));
tiny.valueChain.levers = [{ id: "lvx", name: "Rounding", share_pct: 2, capability: "", cluster_id: "" }];
vm.runInContext("globalThis.__tiny = " + JSON.stringify(tiny), sandbox);
checkOk("a lever below the materiality floor is not turned into a finding",
  vm.runInContext("calibrateClusters(__tiny).filter(f=>f.key==='orphan-lever'||f.key==='lever-no-capability').length", sandbox) === 0);

// ---- 25. Industry presets seed the money map's STRUCTURE, never its numbers ----
for (const p of presets) {
  const ids = p.clusters.map(c => c.id);
  checkOk(`preset '${p.industry_id}' ships starter P&L levers pointing at real clusters`,
    Array.isArray(p.value_levers) && p.value_levers.length >= 5 &&
    p.value_levers.every(l => ids.indexOf(l.cluster_id) !== -1 && l.name && l.capability));
}
checkOk("PROVENANCE: no preset invents an economic weight — every starter lever is 0%",
  presets.every(p => (p.value_levers || []).every(l => l.share_pct === 0 && l.seeded === true)));
const seededState = {
  schema: 1, orgName: "Seeded", actor: "You",
  industry_id: presets[0].industry_id, industry_name: presets[0].display_name,
  lenses: vm.runInContext("JSON.parse(JSON.stringify(DEFAULT_LENSES))", sandbox),
  rubric: {}, patterns: [], versions: [], changeLog: [], briefings: [], signal_keywords: [],
  documents: [], analyses: [], calibrations: [], currentVersion: "v0.1",
  valueChain: { currency: "$", revenue: "", as_of: "", stages: [], levers: JSON.parse(JSON.stringify(presets[0].value_levers)) },
  clusters: presets[0].clusters.map(c => ({
    id: c.id, no: c.no, name: c.name, desc: c.desc, priority_move: c.priority_move, roles: [],
    cells: Object.fromEntries(["Structure", "People", "Process", "Culture"].map(k => [k, {
      level: 1, status: "Not yet assessed", rationale: "", intervention: "",
      items: [], evidence: [], leading: [], watch: [], history: [],
      last_updated: new Date().toISOString(), updated_by: "—"
    }]))
  }))
};
check("a preset-seeded state (starter levers, no weights) is contract-valid", schema.validateState(seededState));
vm.runInContext("globalThis.__seed = " + JSON.stringify(seededState), sandbox);
checkOk("HONESTY: seeded-but-unweighted levers do NOT switch the board to value ordering",
  vm.runInContext('hasValueChain(__seed) === false && orderClustersForBoard(__seed, "auto").basis', sandbox) === "weakest");
checkOk("the calibration verdict says weights are missing rather than claiming alignment",
  vm.runInContext("calibrationSummary(__seed).fit", sandbox) === "unweighted");

// ---- 26. Claude cluster-tuning contract (proposals only, never auto-applied) ----
const calPrompt = vm.runInContext("buildCalibrationPrompt(__dr)", sandbox);
checkOk("calibration prompt names every cluster id", demo.clusters.every(c => calPrompt.includes('cluster_id: "' + c.id + '"')));
checkOk("calibration prompt names every lever id and its weight",
  demoRoles.valueChain.levers.every(l => calPrompt.includes('lever_id: "' + l.id + '"')));
checkOk("calibration prompt carries the harvest discipline (triangulation, source quality, anti-fabrication)",
  calPrompt.includes("triangulation") && calPrompt.includes("Source quality") && calPrompt.includes("Anti-fabrication"));
checkOk("calibration prompt states the tests a cluster set must pass",
  calPrompt.includes("Every material P&L lever has exactly one cluster accountable"));
checkOk("calibration prompt forbids change for its own sake",
  calPrompt.includes("Do not propose change for its own sake") && calPrompt.includes('return action "keep"'));
checkOk("calibration prompt demands JSON-only output", calPrompt.includes("ONLY a JSON object"));

const rawCal = vm.runInContext("mockClusterCalibration(__orph)", sandbox);
const normCal = {
  id: "cal_test", generated_at: new Date().toISOString(), model: "mock",
  proposals: rawCal.proposals.map(p => ({ ...p, applied: false, dismissed: false }))
};
check("mock cluster calibration conforms to the calibration contract", schema.validateCalibration(normCal));
checkOk("calibration proposes a cluster for the unowned lever",
  normCal.proposals.some(p => p.action === "add" && p.lever_ids.includes("lv2")));
checkOk("calibration proposes merging the cluster left carrying no money",
  normCal.proposals.some(p => p.action === "merge" && p.cluster_id === "tdx" && p.merge_into_id));
checkOk("calibration also returns a 'keep' — a calibration that changes everything is a rewrite",
  normCal.proposals.some(p => p.action === "keep"));
checkOk("every proposal carries a rationale and a confidence level",
  normCal.proposals.every(p => p.rationale && ["high", "medium", "low"].includes(p.confidence)));
checkOk("no proposal arrives pre-applied — structural change always needs a click",
  normCal.proposals.every(p => p.applied === false && p.dismissed === false));
checkOk("contract rejects an unknown calibration action",
  schema.validateCalibration({ ...normCal, proposals: [{ ...normCal.proposals[0], action: "obliterate" }] }).length > 0);
checkOk("contract rejects a merge with no target cluster",
  schema.validateCalibration({ ...normCal, proposals: [{ ...normCal.proposals[0], action: "merge", cluster_id: "tdx", merge_into_id: null }] }).length > 0);
checkOk("contract rejects an add with no cluster name",
  schema.validateCalibration({ ...normCal, proposals: [{ ...normCal.proposals[0], action: "add", name: "" }] }).length > 0);
checkOk("contract rejects a proposal with no rationale",
  schema.validateCalibration({ ...normCal, proposals: [{ ...normCal.proposals[0], rationale: "" }] }).length > 0);
const withCal = Object.assign({}, demoRoles, {
  briefings: [], signal_keywords: [], documents: [], analyses: [], calibrations: [normCal]
});
check("state carrying a calibration record stays contract-valid", schema.validateState(withCal));

// ---- 27. The money map reaches the research and extraction prompts ----
const scanWithMoney = vm.runInContext("buildScanPrompt(__dr, ['cargo tonnage'])", sandbox);
checkOk("scan prompt tells the researcher where the money is",
  scanWithMoney.includes("WHERE THE MONEY IS") && scanWithMoney.includes("Staff-cost productivity — 30%"));
checkOk("scan prompt annotates each cluster with its economic weight",
  scanWithMoney.includes('"tdx"') && scanWithMoney.includes("economic weight: 30%"));
checkOk("scan prompt names an unowned lever as an accountability gap",
  vm.runInContext("buildScanPrompt(__orph, [])", sandbox).includes("NO CLUSTER — accountability gap"));
checkOk("analysis prompt weights extraction by the money map",
  vm.runInContext("buildAnalysisPrompt(__dr)", sandbox).includes("WHERE THE MONEY IS"));
checkOk("HONESTY: prompts omit the money map entirely when no weights exist",
  !vm.runInContext("buildScanPrompt(__seed, [])", sandbox).includes("WHERE THE MONEY IS") &&
  !vm.runInContext("buildAnalysisPrompt(__seed)", sandbox).includes("WHERE THE MONEY IS"));

// ---- 28. Method blueprint: descriptive of real code, honest about limits ----
const bpSrc = fs.readFileSync(path.join(__dirname, "..", "app", "js", "blueprint.js"), "utf8");
const bpSandbox = { module: undefined, console };
vm.createContext(bpSandbox);
for (const f of ["presets.js", "engine.js", "handoff.js", "llm.js", "blueprint.js"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "app", "js", f), "utf8"), bpSandbox, { filename: f });
}
Object.assign(bpSandbox, schema);
vm.runInContext("globalThis.state = " + JSON.stringify(demoRoles), bpSandbox);

const bpStats = vm.runInContext("bpStats(state)", bpSandbox);
checkOk("blueprint counters read the live diagnostic, not hard-coded numbers",
  bpStats.clusters === demoRoles.clusters.length &&
  bpStats.cells === demoRoles.clusters.length * demoRoles.lenses.length &&
  bpStats.levers === demoRoles.valueChain.levers.length &&
  bpStats.roles === demoRoles.clusters.reduce((a, c) => a + (c.roles || []).length, 0));
const bpHtml = vm.runInContext("viewBlueprint()", bpSandbox);
checkOk("blueprint renders one SVG workflow diagram", (bpHtml.match(/<svg/g) || []).length === 1);
checkOk("blueprint diagram carries an accessible description for screen readers",
  bpHtml.includes('role="img"') && bpHtml.includes("aria-label=") && bpHtml.includes("momentum baseline"));
checkOk("blueprint names all five workflow bands in order",
  ["INPUTS", "GROUND IT", "SCORE", "ENGINE", "READS"].every(b => bpHtml.includes(b)) &&
  bpHtml.indexOf("INPUTS") < bpHtml.indexOf("GROUND IT") &&
  bpHtml.indexOf("GROUND IT") < bpHtml.indexOf("SCORE") &&
  bpHtml.indexOf("SCORE") < bpHtml.indexOf("ENGINE") &&
  bpHtml.indexOf("ENGINE") < bpHtml.indexOf("READS"));
checkOk("blueprint draws both feedback loops (calibration + momentum baseline)",
  bpHtml.includes("calibration re-shapes the cluster rows") &&
  bpHtml.includes("saved version becomes the momentum baseline"));

const strengths = vm.runInContext("BP_STRENGTHS", bpSandbox);
const watchouts = vm.runInContext("BP_WATCHOUTS", bpSandbox);
checkOk("assessment covers both sides substantively (≥8 strengths and ≥8 watch-outs)",
  strengths.length >= 8 && watchouts.length >= 8);
checkOk("HONESTY: every watch-out states a concrete mitigation, not just a caveat",
  watchouts.every(w => /Mitigation:/.test(w.body)));
const bpDiagramHtml = bpHtml.slice(0, bpHtml.indexOf("bp-assess"));
const bpStages = vm.runInContext("BP_STAGES", bpSandbox);
checkOk("every assessment point is anchored to a declared workflow stage",
  [...strengths, ...watchouts].every(i => bpStages.indexOf(i.at) !== -1));
// Both directions: every badge in the assessment appears on the diagram, and
// every badge on the diagram is explained in the assessment. This is what stops
// the picture and the prose drifting apart as either one is edited.
const drawnBadges = (bpDiagramHtml.match(/class="bp-badge bp-badge-\w+">\s*<circle[^>]*><\/circle>\s*<text[^>]*>([^<]+)<\/text>/g) || [])
  .map(m => m.replace(/[\s\S]*<text[^>]*>([^<]+)<\/text>/, "$1"));
const claimed = [...strengths, ...watchouts].map(i => String(i.n));
checkOk("every assessment badge is drawn on the diagram",
  claimed.every(n => drawnBadges.indexOf(n) !== -1));
checkOk("every badge drawn on the diagram is explained in the assessment",
  drawnBadges.length > 0 && drawnBadges.every(n => claimed.indexOf(n) !== -1));
checkOk("the single-rater limit is named as the largest methodological weakness",
  watchouts[0].n === "A" && /single-rater|Single-rater/i.test(watchouts[0].title));
checkOk("the verdict states what the method is and is not (judgement, not measurement)",
  bpHtml.includes("single expert's structured judgement") && bpHtml.includes("not a measurement instrument"));
checkOk("blueprint claims match the engine's actual constants (no drift in the description)",
  bpSrc.includes("50% Δlevel") && bpSrc.includes("±0.25") &&
  vm.runInContext("HIGH_LEVERAGE", bpSandbox) === 3.5 &&
  bpSrc.includes("3.5 threshold"));

// ---- 29. Population guidance for the two judgement-heavy sections ----
["HOWTO_VALUE_CHAIN", "HOWTO_ROLES"].forEach(k => {
  checkOk(`${k} guidance is defined in the app`, appSrc.indexOf("const " + k) !== -1);
});
const howVc = appSrc.slice(appSrc.indexOf("const HOWTO_VALUE_CHAIN"), appSrc.indexOf("const HOWTO_ROLES"));
const howRl = appSrc.slice(appSrc.indexOf("const HOWTO_ROLES"), appSrc.indexOf("/* ---------- View: Value Chain"));
checkOk("value-chain guidance gives ordered steps, a worked line, and the mistake to avoid",
  (howVc.match(/<li>/g) || []).length >= 5 && howVc.includes("howto-eg") && howVc.includes("mistake to avoid"));
checkOk("value-chain guidance warns against false precision in the weights",
  howVc.includes("false precision") && howVc.includes("30% from 5%"));
checkOk("roles guidance gives ordered steps, scale anchors, and the mistake to avoid",
  (howRl.match(/<li>/g) || []).length >= 5 && howRl.includes("howto-eg") && howRl.includes("mistake to avoid"));
checkOk("roles guidance anchors the 1–5 scales so two raters would agree",
  howRl.includes("Score against anchors, not feelings") && howRl.includes("replaceable within a month"));
checkOk("roles guidance names the three criteria on each axis and their weights",
  ["Consequence", "Scarcity", "Trend", "Time to competence", "Locked in heads", "Relationship capital"]
    .every(t => howRl.includes(t)) && howRl.includes("(45%)") && howRl.includes("(35%)") && howRl.includes("(20%)"));
checkOk("roles guidance points at the in-place scoring guide rather than a manual",
  howRl.includes("column heading") && howRl.includes("Scoring guide"));
checkOk("roles guidance warns against collapsing the two axes into seniority",
  howRl.includes("scoring seniority") && howRl.includes("knowledge-drain"));
checkOk("guidance points users at the bulk-entry paths that already exist",
  howRl.includes("Role inventory") && howRl.includes("CSV"));
checkOk("guidance is rendered in both views, collapsed by default",
  appSrc.includes("${HOWTO_VALUE_CHAIN}") && appSrc.includes("${HOWTO_ROLES}") &&
  !howVc.includes("<details class=\"howto\" open") && !howRl.includes("<details class=\"howto\" open"));

// =====================================================================
// v5 WORKFLOW LAYER — the Compass as the first of four apps
// =====================================================================
const run = code => vm.runInContext(code, sandbox);
const wfDemo = () => { const d = run("ensureRefs(buildDemoState())"); return Object.assign(d, { briefings: [], signal_keywords: [], documents: [], analyses: [], calibrations: [] }); };
const put = (name, obj) => run("globalThis." + name + " = " + JSON.stringify(obj));

// ---- 30. Stable IDs ----
const wd = wfDemo(); put("__wd", wd);
const allRefs = [...wd.clusters.map(c => c.ref), ...wd.clusters.flatMap(c => c.roles.map(r => r.ref)), ...wd.valueChain.levers.map(l => l.ref)];
checkOk("every cluster, role and lever carries a stable ID", allRefs.every(r => /^[A-Z]+-\d+$/.test(r)));
checkOk("no two things share an ID", new Set(allRefs).size === allRefs.length);
checkOk("IDs say what a thing is (CAP cluster, RL role, LV lever)",
  wd.clusters[0].ref === "CAP-01" && wd.clusters[0].roles[0].ref === "RL-001" && wd.valueChain.levers[0].ref === "LV-01");
checkOk("assigning IDs twice changes nothing", JSON.stringify(run("ensureRefs(__wd)")) === JSON.stringify(wd));
const afterDelete = run(`(function(){ const s = JSON.parse(JSON.stringify(__wd)); s.clusters.pop();
  s.clusters.push({ id: "new", no: 9, name: "New", cells: {}, roles: [] }); ensureRefs(s); return s.clusters[s.clusters.length-1].ref; })()`);
checkOk("an ID is never reused after its owner is removed", afterDelete === "CAP-07");
checkOk("a copied row gets its own ID instead of sharing one",
  run(`(function(){ const s = JSON.parse(JSON.stringify(__wd)); s.valueChain.levers[1].ref = s.valueChain.levers[0].ref; ensureRefs(s);
    return new Set(s.valueChain.levers.map(l=>l.ref)).size === s.valueChain.levers.length; })()`));
checkOk("a value-stream workspace numbers its rows VS-01, VS-02…",
  run(`(function(){ const s = JSON.parse(JSON.stringify(__wd)); s.unit = "value-stream"; s.idSeq = {}; s.clusters.forEach(c=>delete c.ref); ensureRefs(s); return s.clusters[1].ref; })()`) === "VS-02");
check("demo state with the workflow layer conforms to the contract", schema.validateState(wd));
const dup = JSON.parse(JSON.stringify(wd)); dup.clusters[1].ref = dup.clusters[0].ref;
checkOk("contract rejects two things sharing an ID", schema.validateState(dup).some(e => e.includes("used twice")));
checkOk("the ID vocabulary reserves the prefixes the other apps own",
  run("ID_PREFIXES").some(p => p.prefix === "X" && p.owner === "Process Map Studio") &&
  run("ID_PREFIXES").some(p => p.prefix === "H" && p.owner === "Org Modeling"));

// ---- 31. Evidence grammar: a judgement, not a formula ----
const grades = run("EVIDENCE_GRADES");
checkOk("three grades, in one order, with the playbook's signal labels",
  grades.map(g => g.label).join() === "Confirmed,Indicated,Hypothesis" && grades.map(g => g.signal).join() === "Metric,Trace,Claim");
checkOk("each grade is translated into the other apps' own terms",
  grades.every(g => g.orgModeling && g.processMap && g.means));
const ungraded = JSON.parse(JSON.stringify(wd));
const cellX = ungraded.clusters[0].cells.Structure;
cellX.grade = ""; cellX.evidence = [{ label: "A", note: "" }, { label: "B", note: "" }, { label: "C", note: "" }];
put("__ug", ungraded);
checkOk("OWNER DECISION: the grade is never derived from a source count",
  run("buildHandoffPacket(__ug)").clusters[0].cells.find(c => c.lens === "Structure").grade === null);
checkOk("contract rejects an unknown grade",
  schema.validateCell(Object.assign({}, cellX, { grade: "certain" }), "c").length > 0);

// ---- 32. Stage 0 charter ----
const blankCharter = run("defaultCharter()");
check("the default charter conforms to the contract", schema.validateCharter(blankCharter));
checkOk("default design criteria total exactly 100", run("criteriaWeightTotal(defaultCharter())") === 100);
checkOk("default criteria use the metric names Org Modeling scores",
  blankCharter.criteria.filter(c => c.kind === "measured").every(c => ["layers", "total_cost", "people_affected_pct", "spans_within_benchmark"].includes(c.metric)));
checkOk("the reference model ships eight components, each with an observable test",
  blankCharter.refModel.length === 8 && blankCharter.refModel.every(c => c.name && c.test));
checkOk("the default evidence rules reflect the owner's decisions (one rater; grade is a judgement)",
  blankCharter.rules.some(r => /One assessor scores each cell/.test(r.text)) &&
  blankCharter.rules.some(r => /assessor's judgement/.test(r.text)) &&
  !blankCharter.rules.some(r => /2 raters|two raters/i.test(r.text)));
const s0demo = run("stage0Readiness(__wd)");
checkOk("the demo charter is complete and locked", s0demo.complete && s0demo.locked);
const blankWs = Object.assign({}, seededState, { charter: blankCharter, pilots: {}, unit: "capability" });
put("__bw", blankWs); run("ensureRefs(__bw)");
const s0blank = run("stage0Readiness(__bw)");
checkOk("a new charter reports what is still open rather than passing",
  !s0blank.complete && s0blank.open >= 3 && s0blank.checks.find(c => c.key === "thesis").ok === false);
checkOk("defaults that are already complete are recognised (reference model, criteria, gate)",
  ["refmodel", "criteria", "gate"].every(k => s0blank.checks.find(c => c.key === k).ok));
checkOk("criteria that do not total 100 fail the gate",
  run(`(function(){ const s = JSON.parse(JSON.stringify(__wd)); s.charter.criteria[0].weight = 40; return stage0Readiness(s).checks.find(c=>c.key==="criteria").ok; })()`) === false);
checkOk("contract rejects a criterion that is neither measured nor judged",
  schema.validateCharter(Object.assign({}, blankCharter, { criteria: [{ name: "x", kind: "guessed", weight: 10 }] })).length > 0);

// ---- 33. Money at risk in currency ----
const moneyTdx = run('clusterMoney(__wd, __wd.clusters.find(c=>c.id==="tdx"))');
checkOk("money at risk = estimated amount at stake × capability gap",
  moneyTdx.hasValue && moneyTdx.stake === 160 && Math.abs(moneyTdx.atRisk - moneyTdx.stake * moneyTdx.gap) < 1e-9);
checkOk("figures stay flagged as estimates until every lever is validated", moneyTdx.validated === false);
checkOk("with no figure entered, no money is reported", run('clusterMoney(__bw, __bw.clusters[0])').hasValue === false);
checkOk("contract rejects a negative amount at stake",
  schema.validateValueChain({ currency: "$", stages: [], levers: [{ id: "x", name: "n", share_pct: 5, value_at_stake: -4 }] }).length > 0);

// ---- 34. Stage 1 readiness and the pilot shortlist ----
const s1demo = run("stage1Readiness(__wd)");
checkOk("the demo passes every must-have check", s1demo.ready && s1demo.mustOpen === 0);
checkOk("readiness separates must-haves from good practice",
  s1demo.checks.some(c => c.level === "must") && s1demo.checks.some(c => c.level === "should"));
checkOk("every check says where to go to fix it", s1demo.checks.every(c => c.view && c.label && c.detail));
const s1blank = run("stage1Readiness(__bw)");
checkOk("an unscored diagnostic is not ready, and says why",
  !s1blank.ready && ["scored", "baseline", "decisions", "pilot"].every(k => s1blank.checks.find(c => c.key === k).ok === false));
checkOk("NOTHING SILENTLY DROPPED: an exclusion with no reason fails the gate",
  run(`(function(){ const s = JSON.parse(JSON.stringify(__wd)); s.pilots.enabling.reason = ""; return stage1Readiness(s).checks.find(c=>c.key==="decisions").ok; })()`) === false);
checkOk("a pilot without a process KPI fails the gate",
  run(`(function(){ const s = JSON.parse(JSON.stringify(__wd)); s.pilots.tdx.kpi = ""; return stage1Readiness(s).checks.find(c=>c.key==="pilot").ok; })()`) === false);
const cands = run("pilotCandidates(__wd)");
checkOk("pilot candidates list every cluster with money, weak cells and seat gaps",
  cands.length === wd.clusters.length && cands.every(c => typeof c.weak === "number" && typeof c.seatGaps === "number"));
checkOk("candidates follow the same order as the Priority Board",
  cands[0].cluster.id === run('orderClustersForBoard(__wd, "auto").clusters[0].id'));
checkOk("contract rejects a pilot decision for a cluster that does not exist",
  schema.validateState(Object.assign({}, wd, { pilots: { ghost: { decision: "pilot" } } })).length > 0);

// ---- 35. The hand-off packet ----
const withDocs = JSON.parse(JSON.stringify(wd));
withDocs.documents = [{ id: "d1", name: "s.txt", label: "Survey", doc_type: "survey-report", kind: "text", text: "CONFIDENTIAL VERBATIM COMMENT" }];
put("__pd", withDocs);
const packet = run("buildHandoffPacket(__pd)");
check("the hand-off packet conforms to its contract", schema.validateHandoffPacket(packet));
checkOk("packet names its format and version", packet.format === "compass-handoff" && packet.format_version === "1.0");
checkOk("packet carries every cluster and every cell with a derived cell ID",
  packet.clusters.length === wd.clusters.length && packet.clusters[0].cells.length === 4 &&
  packet.clusters[0].cells[0].ref === "CAP-01.Structure");
checkOk("PRIVACY: uploaded document text never enters the packet",
  !JSON.stringify(packet).includes("CONFIDENTIAL VERBATIM COMMENT"));
checkOk("PRIVACY: contract rejects a packet carrying an API key",
  schema.validateHandoffPacket(Object.assign({}, packet, { apiKey: "sk-ant-x" })).length > 0);
checkOk("packet carries pilots with their KPI and exclusions with their reasons",
  packet.pilots.length === 2 && packet.pilots.every(p => p.process_kpi && /^VS-\d+$/.test(p.ref)) &&
  packet.exclusions.length === 4 && packet.exclusions.every(x => x.reason));
checkOk("packet states money at risk as an unvalidated estimate",
  packet.clusters.some(c => c.money_at_risk > 0 && c.value_validated === false));
const omc = packet.for_apps.org_modeling.design_criteria;
checkOk("ORG MODELING: criteria arrive in the shape its Compare options accepts",
  omc.length === 6 && omc.every(c => c.id && c.name && ["measured", "judged"].includes(c.kind) && typeof c.weight === "number") &&
  omc.filter(c => c.kind === "measured").every(c => c.metric && c.better) &&
  omc.reduce((a, c) => a + c.weight, 0) === 100);
checkOk("ORG MODELING: strategy text carries the thesis, principles and ranked priorities",
  /Who we serve:/.test(packet.for_apps.org_modeling.strategy_text) && /P1 /.test(packet.for_apps.org_modeling.strategy_text) &&
  /CAP-0\d /.test(packet.for_apps.org_modeling.strategy_text));
const pmsEng = packet.for_apps.process_map_studio.engagements;
checkOk("PROCESS MAP STUDIO: one engagement per pilot, with the scope-card KPI and roles in scope",
  pmsEng.length === 2 && pmsEng.every(g => g.process_name && g.process_kpi && g.in_scope_roles.length > 0 && g.name.startsWith("MERIDIAN VS-")));
checkOk("PROCESS MAP STUDIO: weak cells arrive as interview prompts quoting their IDs",
  pmsEng.some(g => g.interview_prompts.some(p => /^CAP-\d+\.\w+ /.test(p))));
checkOk("WORKBENCH: roles for the pilots and every critical seat, each with its ID",
  packet.for_apps.workbench.roles.length > 0 && packet.for_apps.workbench.roles.every(r => /^RL-\d+$/.test(r.ref)));
["org_modeling", "process_map_studio", "workbench"].forEach(app => {
  put("__pk", packet);
  const brief = run(`handoffBrief(__pk, "${app}")`);
  checkOk(`copy-ready brief for ${app} names the engagement and the ID convention`,
    brief.length > 120 && brief.includes("MERIDIAN") && brief.includes("MERIDIAN:<ID>"));
});
checkOk("an unready diagnostic says so inside the packet rather than hiding it",
  run("buildHandoffPacket(__bw)").readiness.ready === false && run("buildHandoffPacket(__bw)").readiness.open.length > 3);

// ---- 36. Stage 5 scoreboard ----
const trend = run("versionTrend(__wd)");
checkOk("the trend has one point per saved version plus now",
  trend.points.length === wd.versions.length + 1 && trend.points[trend.points.length - 1].current === true);
checkOk("every cluster has a level at every point", trend.rows.length === 6 && trend.rows.every(r => r.series.length === trend.points.length));
const fc = run("forecastCheck(__wd)");
checkOk("forecast check judges every cell against the last saved version",
  fc.rows.length === 24 && fc.hits + fc.misses + fc.pending + fc.nocall === 24 && fc.baseline === "v1.0");
checkOk("no forecast check is offered before a version exists", run("forecastCheck(__bw)") === null);
const fcCase = JSON.parse(JSON.stringify(wd));
const pastCell = fcCase.versions[0].snapshot.clusters[0].cells.Culture;      // gateway Culture, L2 then
pastCell.leading = [{ name: "x", signal: "improving" }];
fcCase.clusters[0].cells.Culture.level = 3;
put("__fc", fcCase);
const fcRow = run('forecastCheck(__fc).rows.find(r => r.cluster.id === "gateway" && r.lensKey === "Culture")');
checkOk("an 'improving' call followed by a rise is a hit", fcRow.verdict === "hit" && fcRow.moved === 1);
fcCase.clusters[0].cells.Culture.level = 2; put("__fc", fcCase);
checkOk("an 'improving' call that has not moved yet is pending, not wrong",
  run('forecastCheck(__fc).rows.find(r => r.cluster.id === "gateway" && r.lensKey === "Culture")').verdict === "pending");
fcCase.clusters[0].cells.Culture.level = 1; put("__fc", fcCase);
checkOk("an 'improving' call followed by a fall is a miss",
  run('forecastCheck(__fc).rows.find(r => r.cluster.id === "gateway" && r.lensKey === "Culture")').verdict === "miss");
checkOk("a cell with no call on the day is counted as 'no call', never as a hit",
  run("forecastCheck(__wd)").rows.filter(r => r.verdict === "nocall").every(r => r.call.word === "Unknown"));

// ---- 37. The journey ----
const journey = run("journeyStages(__wd)");
checkOk("the journey shows all six stages in order, Frame to Deliver",
  journey.map(j => j.n).join() === "0,1,2,3,4,5" && journey[0].name === "Frame" && journey[5].name === "Deliver");
checkOk("it says which stages happen here and which in the other apps",
  journey.filter(j => j.here).map(j => j.n).join() === "0,1,5" && /Process Map Studio/.test(journey[2].app) && /Org Modeling/.test(journey[4].app));
checkOk("stage status follows the gates (demo: Frame and Focus done)",
  journey[0].status === "done" && journey[1].status === "done");
checkOk("a new workspace starts with nothing marked done",
  run("journeyStages(__bw)").every(j => j.status !== "done"));

// ============================================================
//  CURRENT STATE ACROSS COUNTRIES
// ============================================================

// ---- 38. Copying a frame to another country ----
const home = wfDemo(); home.country = "Singapore"; home.frameId = "fr_test"; home.returns = [];
home.comparison = run("defaultComparison()"); home.workspaceId = "ws_home";
put("__home", home);
const th = run('ensureRefs(frameCopy(__home, "Thailand", "th"))');
check("a country copy conforms to the shared contract", schema.validateState(th));
checkOk("the copy keeps every ID, so CAP-03 means the same thing in each country",
  th.clusters.map(c => c.ref).join() === home.clusters.map(c => c.ref).join() &&
  th.clusters.flatMap(c => c.roles.map(r => r.ref)).join() === home.clusters.flatMap(c => c.roles.map(r => r.ref)).join() &&
  th.valueChain.levers.map(l => l.ref).join() === home.valueChain.levers.map(l => l.ref).join());
checkOk("the copy keeps the ID counters, so a new item can never reuse a number",
  JSON.stringify(th.idSeq) === JSON.stringify(home.idSeq));
checkOk("every score in the copy is blank: not yet assessed, no evidence, no grade",
  th.clusters.every(c => Object.values(c.cells).every(x => x.status === "Not yet assessed" && x.level === 1 && !x.evidence.length && !x.grade && !x.rationale)));
checkOk("weights, amounts and validation do not travel to another country",
  th.valueChain.levers.every(l => l.share_pct === 0 && l.value_at_stake === undefined && l.validated === false) && th.valueChain.revenue === "");
checkOk("versions, documents, pilots and imported findings do not travel",
  th.versions.length === 0 && th.documents.length === 0 && Object.keys(th.pilots).length === 0 && th.returns.length === 0 && th.changeLog.length === 0);
checkOk("every role in the copy is marked 'to confirm', never assumed to exist",
  th.clusters.flatMap(c => c.roles).length > 0 && th.clusters.flatMap(c => c.roles).every(r => r.unconfirmed === true) &&
  run("unconfirmedRoles")(th) === th.clusters.flatMap(c => c.roles).length);
checkOk("the copy has its own engagement key ending in the country code",
  th.charter.engagementKey !== home.charter.engagementKey && /TH$/.test(th.charter.engagementKey) && th.charter.engagementKey.length <= 10);
checkOk("the copy stays in the same family and is its own workspace",
  th.frameId === "fr_test" && th.country === "Thailand" && th.workspaceId === undefined && /Thailand/.test(th.workspaceName));
checkOk("copying does not change the workspace it was copied from", JSON.stringify(run("__home")) === JSON.stringify(home));
put("__th", th);
checkOk("roles still to confirm are neither counted as filled nor reported as gaps",
  run("roleCoverage(__th.clusters[0])").anchors === 0 && run("roleCoverage(__th.clusters[0])").gaps.length === 0 &&
  run("roleCoverage(__th.clusters[0])").unconfirmed > 0 && run("roleSummary(__th.clusters[0].roles[0])").status.label === "To confirm");
checkOk("the Stage 1 gate says roles are still to confirm",
  /still to confirm/.test(run('stage1Readiness(__th).checks.find(c => c.key === "roles")').detail) &&
  run('stage1Readiness(__th).checks.find(c => c.key === "roles")').ok === false);
checkOk("the hand-off says which role statuses are confirmed",
  run("buildHandoffPacket(__th)").roles.every(r => r.status_confirmed === false) &&
  run("buildHandoffPacket(__home)").roles.every(r => r.status_confirmed === true) &&
  run("buildHandoffPacket(__home)").engagement.country === "Singapore");
check("the hand-off from a country copy still conforms", schema.validateHandoffPacket(run("buildHandoffPacket(__th)")));

// ---- 39. Comparing countries ----
// Thailand scores two clusters; a third is left unscored on purpose.
const th2 = JSON.parse(JSON.stringify(th)); th2.workspaceId = "ws_th";
const score = (cl, lens, level) => Object.assign(cl.cells[lens], { level, status: "Assessed", grade: "indicated", evidence: [{ label: "Site visit" }] });
const homeLv = k => home.clusters[0].cells[k].level;
// Singapore: Structure 4, People 3, Process 4, Culture 2.
score(th2.clusters[0], "Structure", homeLv("Structure"));
score(th2.clusters[0], "Process", homeLv("Process") - 2);
score(th2.clusters[0], "People", homeLv("People") + 1);
score(th2.clusters[0], "Culture", homeLv("Culture"));
th2.clusters[0].roles[0].status = "absent"; delete th2.clusters[0].roles[0].unconfirmed;
put("__th2", th2);
put("__frames", null);
run('__frames = [{ id: "ws_home", label: "Singapore", state: __home }, { id: "ws_th", label: "Thailand", state: __th2 }]');
const cmp = run("compareFrames(__frames)");
checkOk("the comparison has one row per cluster, matched by ID across countries",
  cmp.rows.length === home.clusters.length && cmp.rows.every(r => r.present === 2) && cmp.frames.map(f => f.label).join() === "Singapore,Thailand");
checkOk("a cluster nobody has scored in a country is 'not scored', never read as weak",
  cmp.rows[1].cells.ws_th.avg === null && cmp.rows[1].cells.ws_th.scored === 0 && cmp.rows[1].spread === null && cmp.rows[1].scoredIn === 1);
checkOk("a country's average counts assessed cells only",
  Math.abs(cmp.rows[0].cells.ws_th.avg - ["Structure", "Process", "People", "Culture"].reduce((a, k) => a + th2.clusters[0].cells[k].level, 0) / 4) < 1e-9);
checkOk("the spread is the gap between the strongest and weakest scored country",
  Math.abs(cmp.rows[0].spread - Math.abs(cmp.rows[0].cells.ws_home.avg - cmp.rows[0].cells.ws_th.avg)) < 1e-9);
checkOk("money at risk is withheld for a cluster that is not fully scored",
  cmp.rows[1].cells.ws_th.atRisk === null);
const diffs = run("compareDifferences(compareFrames(__frames))");
checkOk("differences list only cells scored in both countries at different levels",
  diffs.length === 2 && diffs.every(d => d.key.indexOf(home.clusters[0].id + "|") === 0) && diffs.map(d => d.lens).sort().join() === "People,Process");
checkOk("the largest gap comes first and a gap of two levels is marked material",
  diffs[0].lens === "Process" && diffs[0].gap === 2 && diffs[0].material === true && diffs[1].material === false);
checkOk("each difference names who is higher and who is lower, with the cell ID",
  diffs[0].high.length === 1 && diffs[0].low.length === 1 && diffs[0].high[0] !== diffs[0].low[0] && diffs[0].ref === home.clusters[0].ref + ".Process");
const cr = run("compareRoles(__frames)");
const r0 = cr.find(r => r.ref === home.clusters[0].roles[0].ref);
checkOk("roles line up across countries by ID",
  cr.length === home.clusters.flatMap(c => c.roles).length && r0.cells.ws_home === "exists" && r0.cells.ws_th === "absent");
checkOk("a role that exists in one country and not another is flagged, and listed first",
  r0.differs === true && r0.gapIn.join() === "Thailand" && cr[0].differs === true);
checkOk("a role still to confirm is not counted as a difference",
  cr.filter(r => r.cells.ws_th === "unconfirmed").every(r => r.differs === false));
// A cluster renamed in one country, with a different internal id, still lines up by name.
const th3 = JSON.parse(JSON.stringify(th2)); th3.clusters[2].id = "local_id_x";
th3.valueChain.levers.forEach(l => { if (l.cluster_id === home.clusters[2].id) l.cluster_id = "local_id_x"; });
put("__th3", th3);
checkOk("a row with a different internal id still matches by name",
  run('compareFrames([{ id: "a", label: "A", state: __home }, { id: "b", label: "B", state: __th3 }])').rows.length === home.clusters.length);
// A cluster that exists in only one country shows as absent in the other.
const th4 = JSON.parse(JSON.stringify(th2)); th4.clusters.pop(); put("__th4", th4);
const cmp4 = run('compareFrames([{ id: "a", label: "A", state: __home }, { id: "b", label: "B", state: __th4 }])');
checkOk("a cluster missing from one country is shown as missing there, not dropped",
  cmp4.rows.length === home.clusters.length && cmp4.rows[cmp4.rows.length - 1].present === 1 && cmp4.rows[cmp4.rows.length - 1].cells.b === undefined);

// ---- 40. Contract for the comparison settings ----
check("the default comparison settings conform", schema.validateComparison(run("defaultComparison()")));
checkOk("a difference can only be classed Required, Chosen or Inherited",
  schema.validateComparison({ with: [], skip: [], classes: { "a|Process": { cls: "inherited", note: "Acquired 2019" } }, verdict: "", asks: "" }).length === 0 &&
  schema.validateComparison({ with: [], skip: [], classes: { "a|Process": { cls: "bad" } }, verdict: "", asks: "" }).length === 1);
checkOk("the three classes each carry what to do about them",
  run("DIFF_CLASSES").map(c => c.key).join() === schema.DIFF_CLASS_KEYS.join() && run("DIFF_CLASSES").every(c => c.means && c.ask));
checkOk("a role's 'to confirm' flag must be true or false",
  schema.validateRole(Object.assign({}, home.clusters[0].roles[0], { unconfirmed: "yes" }), "r").length === 1);

// ---- 41. Findings files from the other three apps ----
const rawReturn = {
  format: "compass-return", format_version: "1.0", generated_at: "2026-07-02T09:00:00Z",
  source_app: "process-map-studio", engagement_key: home.charter.engagementKey,
  findings: [
    { ref: "X1", kind: "discrepancy", title: "Pricing is decided by finance, not the commercial lead", detail: "Types: Different role.", grade: "confirmed", figure: "6 days", relates_to: ["VS-01", "CAP-04", "CAP-04.Process"], source_note: "2 documents" },
    { ref: "X2", kind: "discrepancy", title: "Bid packs are rebuilt each time", detail: "Types: Rework.", grade: "made-up-grade", figure: "", relates_to: ["CAP-04.Process", "CAP-99.Process"], source_note: "", apiKey: "sk-ant-should-never-survive", text: "x" },
    { ref: "baseline.layers", kind: "structural_baseline", title: "Seven layers in Commercial", detail: "", grade: "confirmed", figure: "7 layers", relates_to: ["CAP-04.Structure"], source_note: "" },
    { ref: "S-01", kind: "step", title: "", detail: "no title, so it is dropped" }
  ]
};
put("__raw", rawReturn);
const ret = run("normaliseReturn(__raw)");
check("an imported findings file conforms to the shared contract", schema.validateReturn(ret));
checkOk("only the agreed fields are kept: nothing extra rides in on a finding",
  ret.findings.length === 3 && !/sk-ant|apiKey|"text"/.test(JSON.stringify(ret)) &&
  Object.keys(ret.findings[0]).sort().join() === "cited,compared_with,detail,figure,grade,kind,reason_class,ref,relates_to,source_note,title,topic");
checkOk("a grade outside the three is dropped, never trusted", ret.findings[1].grade === "" && ret.findings[0].grade === "confirmed");
const bad = code => { try { run(code); return ""; } catch (e) { return e.message; } };
checkOk("a file that is not a findings file is refused in plain words",
  /not a findings file/.test(bad('normaliseReturn({ format: "compass-handoff", findings: [] })')) && /not a findings file/.test(bad("normaliseReturn(null)")));
checkOk("a newer format version is refused rather than half-read",
  /version/.test(bad('normaliseReturn({ format: "compass-return", format_version: "2.0", findings: [{ title: "x" }] })')));
checkOk("an empty findings file is refused", /no findings/.test(bad('normaliseReturn({ format: "compass-return", format_version: "1.0", findings: [] })')));
checkOk("the contract rejects a stored findings file that carries a key",
  schema.validateReturn(Object.assign({}, ret, { note: "sk-ant-abc" })).length === 1);
checkOk("the state contract checks every stored findings file",
  schema.validateState(Object.assign({}, home, { returns: [ret] })).length === 0 &&
  schema.validateState(Object.assign({}, home, { returns: [{ format: "other" }] })).length > 0);
put("__ret", ret);
const fcells = run("findingCells(__home, __ret.findings[0])");
checkOk("a finding points at the cells it relates to, by ID",
  fcells.length === 1 && fcells[0].ref === "CAP-04.Process" && fcells[0].clusterId === "commercial" && fcells[0].lensKey === "Process");
checkOk("an ID that is not in this workspace is ignored, not guessed", run("findingCells(__home, __ret.findings[1])").length === 1);
checkOk("each sending app is named in plain words",
  run('sourceAppName("process-map-studio")') === "Process Map Studio" && run('sourceAppName("org-modeling")') === "Org Modeling" && run('sourceAppName("ai-org-advisory-workbench")') === "Workbench");
checkOk("every kind the three apps send has a plain label and a page",
  ["step", "discrepancy", "intent", "knowledge_risk", "hypothesis_verdict", "work_activity", "structural_baseline", "hypothesis", "option_score", "task_disposition", "role_impact", "capacity"]
    .every(k => run("FINDING_KINDS")[k] && run("FINDING_KINDS")[k].label && run("FINDING_KINDS")[k].page));
checkOk("strongest evidence is listed first",
  run('strongestFirst([{ grade: "hypothesis" }, { grade: "" }, { grade: "confirmed" }, { grade: "indicated" }])').map(f => f.grade).join() === "confirmed,indicated,hypothesis,");

// ---- 41b. Value streams keep their ID ----
const pr = wfDemo(); put("__pr", pr);
const vsRef = pr.pilots.commercial.ref;
checkOk("a pilot dropped and chosen again keeps its ID, name and KPI",
  run(`(function(){ const s = JSON.parse(JSON.stringify(__pr)); ensureRefs(s); const name = s.pilots.commercial.name;
    delete s.pilots.commercial; ensureRefs(s);
    s.pilots.commercial = Object.assign({ reason: "", name: (s.pilotRefs.commercial || {}).name || "", kpi: (s.pilotRefs.commercial || {}).kpi || "" }, { decision: "pilot" });
    ensureRefs(s); return s.pilots.commercial.ref + "|" + (s.pilots.commercial.name === name); })()`) === vsRef + "|true");
checkOk("a new pilot elsewhere never takes a value stream's remembered ID",
  run(`(function(){ const s = JSON.parse(JSON.stringify(__pr)); ensureRefs(s); delete s.pilots.commercial;
    s.pilots.food = { decision: "pilot", name: "", kpi: "", reason: "" }; ensureRefs(s); return s.pilots.food.ref; })()`) === "VS-03");
check("remembered value-stream IDs conform to the contract", schema.validateState(run("ensureRefs(JSON.parse(JSON.stringify(__pr)))")));
checkOk("the contract refuses a remembered value-stream ID that is not VS-nn",
  schema.validateState(Object.assign({}, pr, { pilotRefs: { commercial: { ref: "CAP-01" } } })).length === 1);
checkOk("the shared ID list names the variation and task prefixes of the other apps",
  run("ID_PREFIXES").some(x => x.prefix === "V" && x.owner === "Process Map Studio") && run("ID_PREFIXES").some(x => x.prefix === "T" && x.owner === "Workbench"));
checkOk("a findings file's topic, reason and country are checked against their lists",
  schema.validateReturn(Object.assign({}, ret, { findings: [Object.assign({}, ret.findings[0], { topic: "gossip" })] })).length === 1 &&
  schema.validateReturn(Object.assign({}, ret, { findings: [Object.assign({}, ret.findings[0], { reason_class: "because" })] })).length === 1 &&
  run('normaliseReturn({ format: "compass-return", format_version: "1.0", country: "Belmar", findings: [{ title: "x", topic: "gossip", reason_class: "because", compared_with: "Arden" }] })').findings[0].topic === "" &&
  run('normaliseReturn({ format: "compass-return", format_version: "1.0", country: "Belmar", findings: [{ title: "x", reason_class: "chosen" }] })').country === "Belmar");

// ---- 42. The demo as three countries (fictional) ----
const dHome = wfDemo(); dHome.country = run("DEMO_HOME_COUNTRY"); dHome.frameId = "fr_demo"; dHome.workspaceId = "ws_a";
dHome.comparison = run("demoComparison()"); dHome.returns = run("demoReturns(DEMO_HOME_COUNTRY)");
put("__dh", dHome);
check("the demo home country conforms with its findings and comparison", schema.validateState(dHome));
const dOthers = run("DEMO_COUNTRIES.map(spec => ensureRefs(buildDemoCountry(__dh, spec)))");
dOthers.forEach(d => check("demo country " + d.country + " conforms to the shared contract", schema.validateState(d)));
checkOk("the demo countries are fictional names with their own engagement keys",
  dOthers.map(d => d.country).join() === "Belmar,Caldera" && dOthers.map(d => d.charter.engagementKey).join() === "MERIDIANBE,MERIDIANCA");
checkOk("every demo findings file carries the key of the country it describes",
  dOthers.every(d => d.returns.length > 0 && d.returns.every(r => r.engagement_key === d.charter.engagementKey)) && dHome.returns.every(r => r.engagement_key === "MERIDIAN"));
checkOk("the demo is recognised as the demo, and a real workspace is not",
  run("isDemoState(__dh)") === true && run("isDemoState(__bw)") === false);
dOthers.forEach((d, i) => { d.workspaceId = "ws_" + "bc"[i]; });
put("__d1", dOthers[0]); put("__d2", dOthers[1]);
run('__frames = [{ id: "ws_a", label: "Arden", state: __dh }, { id: "ws_b", label: "Belmar", state: __d1 }, { id: "ws_c", label: "Caldera", state: __d2 }]');
const fnd = run("compareFindings(__frames)");
checkOk("findings are sorted into who decides, how work runs, and roles, per country",
  fnd.any && fnd.per.length === 3 && fnd.per.every(p => p.decisions.length + p.work.length + p.people.length === p.total) &&
  fnd.per[1].decisions.length === 3 && fnd.per[1].decisions.every(f => /Different role/.test(f.detail)));
checkOk("structure and role findings go to the roles page, not the process page",
  fnd.per[0].people.every(f => ["structural_baseline", "work_activity", "role_impact", "knowledge_risk", "role_reason"].indexOf(f.kind) !== -1) && fnd.per[0].people.length === 4);
checkOk("a finding's stated topic decides its page, ahead of its kind",
  fnd.per[2].work.some(f => f.kind === "variation" && f.topic === "way_of_working") &&
  fnd.per[1].decisions.some(f => f.kind === "variation" && f.topic === "decision_right") &&
  fnd.per[2].people.some(f => f.kind === "structural_baseline" && f.topic === "role_presence"));
checkOk("why a finding is so, and against which country, is kept from the file",
  fnd.per[1].people.find(f => f.ref === "RL-004").reason_class === "inherited" &&
  fnd.per[1].people.find(f => f.ref === "RL-004").compared_with === "Arden" &&
  dOthers[1].returns.every(r => r.country === "Caldera"));

// ---- 43. The EXCO readout model ----
const ro = run("readoutModel(__dh, __frames)");
checkOk("the readout covers every country in the comparison", ro.countries.map(c => c.label).join() === "Arden,Belmar,Caldera");
checkOk("a partly scored country is named as such, and its unscored cells are left out",
  ro.partScored.length === 1 && /Caldera \(83% of cells\)/.test(ro.partScored[0]) && ro.unscored.length === 0 &&
  ro.countries[2].assessed === 20 && ro.countries[2].cells === 24);
checkOk("each country's average counts assessed cells only",
  Math.abs(ro.countries[2].avg - dOthers[1].clusters.flatMap(c => Object.values(c.cells)).filter(x => x.status !== "Not yet assessed").reduce((a, x) => a + x.level, 0) / 20) < 1e-9);
checkOk("money is added across countries only when currency and unit match",
  ro.moneyComparable === true && ro.countries.every(c => c.money && c.money.atRisk > 0));
const dEuro = JSON.parse(JSON.stringify(dOthers[0])); dEuro.valueChain.currency = "€"; put("__d1e", dEuro);
checkOk("with two currencies no total is offered",
  run('readoutModel(__dh, [{ id: "ws_a", label: "Arden", state: __dh }, { id: "ws_b", label: "Belmar", state: __d1e }])').moneyComparable === false);
checkOk("money is not counted for a cluster that is not fully scored",
  Math.abs(ro.countries[2].money.stake - dOthers[1].valueChain.levers.filter(l => l.cluster_id !== "enabling").reduce((a, l) => a + l.value_at_stake, 0)) < 1e-9);
checkOk("every difference lands in exactly one place: required, chosen, inherited or still to classify",
  ro.byClass.required.length + ro.byClass.chosen.length + ro.byClass.inherited.length + ro.byClass.unclassified.length === ro.diffs.length &&
  ro.byClass.inherited.length === 2 && ro.byClass.chosen.length === 1 && ro.byClass.required.length === 1);
checkOk("the reason given for a difference travels with it", /pre-merger/.test(ro.byClass.inherited.find(d => d.lens === "Process").note));
checkOk("material differences are counted", ro.material === 3 && ro.diffs.filter(d => d.material).every(d => d.gap >= 2));
checkOk("anchor roles missing somewhere are listed with where",
  ro.roleGaps.length > 0 && ro.roleGaps.every(r => r.anchor && r.gapIn.length > 0));
checkOk("pilots are reported per country", ro.countries[0].pilots.length === 2 && ro.countries[1].pilots.length === 1 && ro.countries[2].pilots.length === 0);
checkOk("the same value stream keeps the same ID in every country",
  ro.countries[1].pilots[0].ref === dHome.pilots.commercial.ref && ro.countries[1].pilots[0].ref === "VS-01" &&
  ro.countries[1].pilots[0].name === dHome.pilots.commercial.name);
checkOk("each country's hand-off names the shared value stream by that ID",
  run("buildHandoffPacket(__d1)").pilots.map(p => p.ref).join() === "VS-01" && run("buildHandoffPacket(__d1)").engagement.country === "Belmar");
checkOk("a readout of one country still works and compares nothing",
  run('readoutModel(__dh, [{ id: "ws_a", label: "Arden", state: __dh }])').diffs.length === 0);
checkOk("the journey points returned findings at the next step",
  /finding\(s\) back/.test(run("journeyStages(__dh)")[3].detail) && run("journeyStages(__dh)")[3].view === "current");

// ---- 44. The country samples the other two apps are built against ----
const sdir = path.join(__dirname, "..", "docs", "samples", "countries");
const readJson = f => JSON.parse(fs.readFileSync(path.join(sdir, f), "utf8"));
["arden", "belmar", "caldera"].forEach(c => check("sample packet for " + c + " passes the hand-off contract", schema.validateHandoffPacket(readJson(c + "_compass_handoff.json"))));
const pk = ["arden", "belmar", "caldera"].map(c => readJson(c + "_compass_handoff.json"));
checkOk("sample packets: one per country, each with its country and own key, the same cluster and role IDs",
  pk.map(p => p.engagement.country).join() === "Arden,Belmar,Caldera" && new Set(pk.map(p => p.engagement.key)).size === 3 &&
  pk.every(p => p.clusters.map(c => c.ref).join() === pk[0].clusters.map(c => c.ref).join() && p.roles.map(r => r.ref).join() === pk[0].roles.map(r => r.ref).join()));
checkOk("sample packets: the shared pilot is VS-01 in both countries that run it",
  pk[0].pilots.some(p => p.ref === "VS-01") && pk[1].pilots.map(p => p.ref).join() === "VS-01" &&
  pk[0].pilots.find(p => p.ref === "VS-01").name === pk[1].pilots[0].name);
checkOk("sample packets: roles still to confirm are marked as such", pk[2].roles.filter(r => r.status_confirmed === false).length === 2 && pk[0].roles.every(r => r.status_confirmed));
const csvRows = fs.readFileSync(path.join(sdir, "meridian_org_by_country.csv"), "utf8").trim().split("\n");
const csvHead = csvRows[0].split(",");
const holdersIn = (country, title) => csvRows.slice(1).filter(l => l.indexOf("," + title + ",") !== -1 && l.indexOf("," + country + ",") !== -1).length;
checkOk("sample org file: Org Modeling's required columns plus Country, for all three countries",
  ["Name", "Job Title", "Grade", "Level", "Line Manager", "Country", "Employee ID", "Line Manager ID"].every(h => csvHead.indexOf(h) !== -1) &&
  ["Arden", "Belmar", "Caldera"].every(c => csvRows.some(l => l.indexOf("," + c + ",") !== -1)));
checkOk("sample org file: an absent role has no holder in that country, and a role that exists has one",
  pk.every(p => p.roles.filter(r => r.status_confirmed && r.title.indexOf(",") === -1).every(r => (holdersIn(p.engagement.country, r.title) === 0) === (r.status === "absent"))));
const omS = readJson("belmar_return_org_modeling.json"), pmsS = readJson("belmar_return_process_map_studio.json");
put("__omS", omS); put("__pmsS", pmsS);
check("sample Org Modeling return imports cleanly", schema.validateReturn(run("normaliseReturn(__omS)")));
check("sample Process Map Studio return imports cleanly", schema.validateReturn(run("normaliseReturn(__pmsS)")));
checkOk("sample returns: both are for Belmar, by key and by country", [omS, pmsS].every(f => f.engagement_key === pk[1].engagement.key && f.country === "Belmar"));
run(`globalThis.__sw = JSON.parse(JSON.stringify(__d1)); __sw.returns = [normaliseReturn(__omS), normaliseReturn(__pmsS)];`);
const sf = run('compareFindings([{ id: "b", label: "Belmar", state: __sw }]).per[0]');
checkOk("sample returns land on the right readout pages: who decides, roles, how work runs",
  sf.decisions.map(f => f.ref).sort().join() === "V1,X1,X3" && sf.people.some(f => f.ref === "RL-011" && f.reason_class === "chosen") &&
  sf.people.some(f => f.ref === "baseline.layers") && sf.work.some(f => f.ref === "X2"));
checkOk("sample returns: every cell they point at exists in the Belmar workspace",
  [omS, pmsS].every(f => f.findings.every(x => (x.relates_to || []).filter(r => /\./.test(r)).every(r => run("findingCells(__sw, " + JSON.stringify({ relates_to: [r] }) + ")").length === 1))));

// ---- 45. Not scored is not Level 1 (owner review, 2026-11-21) ----
const ns = wfDemo();
ns.clusters[0].cells.Culture.status = "Not yet assessed";        // gateway Culture was L2, weak
ns.clusters[1].cells = JSON.parse(JSON.stringify(ns.clusters[1].cells));
Object.values(ns.clusters[1].cells).forEach(c => { c.status = "Not yet assessed"; });  // food: nothing scored
put("__ns", ns);
const nk = run("enterpriseKpis(__ns)");
checkOk("unscored cells are left out of the averages and the weak count",
  nk.total === 24 && nk.scored === 19 && nk.unscored === 5 && nk.weak === run("enterpriseKpis(__wd)").weak - 2);
checkOk("a cluster with nothing scored has no average, no gap and no money at risk",
  run("clusterAvg(__ns.clusters[1], __ns.lenses)") === null && run("clusterValueExposure(__ns, __ns.clusters[1], __ns.lenses)").gap === 0 &&
  run("clusterMoney(__ns, __ns.clusters[1], __ns.lenses)").hasValue === false);
checkOk("an unscored cell has no direction, whatever its leading indicators say",
  run("cellTrajectory(__ns, __ns.clusters[0], 'Culture')").known === false);
checkOk("an unscored cluster sorts after every scored one on the board",
  run("orderClustersForBoard(__ns, 'weakest').clusters.slice(-1)[0].id") === "food");
checkOk("the hand-off file says which cells are scored, without changing its shape",
  run("buildHandoffPacket(__ns)").clusters[1].avg_level === null && run("buildHandoffPacket(__ns)").clusters[1].cells.every(c => c.scored === false && c.level_label === "Not scored") &&
  schema.validateHandoffPacket(run("buildHandoffPacket(__ns)")).length === 0);
checkOk("the Stage 1 gate still requires every in-scope cell scored", run('stage1Readiness(__ns).checks.find(c => c.key === "scored")').ok === false);
// Versions with no scores record nothing
const ev = wfDemo(); const emptySnap = JSON.parse(JSON.stringify(ev.clusters));
emptySnap.forEach(c => Object.values(c.cells).forEach(x => { x.status = "Not yet assessed"; x.level = 1; }));
ev.versions.push({ version: "v2.0", label: "empty", savedAt: "2026-11-20T00:00:00Z", snapshot: { clusters: emptySnap, patterns: [] } });
put("__ev", ev);
checkOk("an empty version is not a baseline: trends and calls still read the last version with scores",
  run("latestVersion(__ev)").version === "v1.0" && run("versionTrend(__ev)").points.length === 2 && run("forecastCheck(__ev)").baseline === "v1.0" &&
  JSON.stringify(run("enterpriseKpis(__ev)").velocity) === JSON.stringify(run("enterpriseKpis(__wd)").velocity));
const onlyEmpty = wfDemo(); onlyEmpty.versions = [{ version: "v1.0", label: "empty", savedAt: "2026-11-20T00:00:00Z", snapshot: { clusters: emptySnap, patterns: [] } }];
put("__oe", onlyEmpty);
checkOk("with only empty versions there is no baseline, no false 'Improving', and the gate says so",
  run("latestVersion(__oe)") === null && run("enterpriseKpis(__oe)").alerts.breakout.length === run("enterpriseKpis(Object.assign({}, __oe, { versions: [] }))").alerts.breakout.length &&
  run("forecastCheck(__oe)") === null && run('stage1Readiness(__oe).checks.find(c => c.key === "baseline")').ok === false);

// ---- 46. Cluster scope: Scored, Enabler, Context only ----
const sc = wfDemo(); sc.valueChain.levers = sc.valueChain.levers.filter(l => l.cluster_id !== "leadership" && l.cluster_id !== "enabling");
put("__sc0", sc);
checkOk("without a scope, a cluster with no lever is flagged by calibration",
  run("calibrateClusters(__sc0)").some(f => f.key === "unweighted-cluster" && f.clusterId === "leadership"));
sc.clusters.find(c => c.id === "leadership").scope = "enabler";
const ctxCl = sc.clusters.find(c => c.id === "enabling"); ctxCl.scope = "context"; ctxCl.scope_reason = "Support functions are context only in Phase 1";
Object.values(ctxCl.cells).forEach(c => { c.status = "Not yet assessed"; });
sc.pilots.enabling = { decision: "out", reason: "Context only: Support functions are context only in Phase 1", name: "", kpi: "", fromScope: true };
put("__sc", sc);
checkOk("an enabler or context-only cluster is not flagged for carrying no money", !run("calibrateClusters(__sc)").some(f => f.key === "unweighted-cluster"));
checkOk("context-only cells are left out of every total and of the Stage 1 'every cell scored' check",
  run("enterpriseKpis(__sc)").total === 20 && run('stage1Readiness(__sc).checks.find(c => c.key === "scored")').ok === true &&
  run('stage1Readiness(__sc).checks.find(c => c.key === "decisions")').ok === true);
checkOk("the hand-off says each cluster's scope and still validates",
  run("buildHandoffPacket(__sc)").clusters.find(c => c.name === ctxCl.name).scope === "context" &&
  run("buildHandoffPacket(__sc)").exclusions.some(e => /Context only/.test(e.reason)) && schema.validateHandoffPacket(run("buildHandoffPacket(__sc)")).length === 0);
check("a workspace with scoped clusters conforms to the contract", schema.validateState(sc));
checkOk("a context-only cluster without a reason is refused",
  schema.validateState(Object.assign({}, sc, { clusters: sc.clusters.map(c => c.id === "enabling" ? Object.assign({}, c, { scope_reason: "" }) : c) })).length === 1);

// ---- 47. Units to compare: words, tiers, frame changes ----
checkOk("the unit word changes the words, and 'Country' keeps today's wording",
  run('unitWords({ comparison: {} })').many === "countries" && run('unitWords({ comparison: { unitWord: "Station" } })').one === "station" &&
  run('unitWords({ comparison: { unitWord: "Business unit" } })').Many === "Business units" && run('unitWords({ comparison: { unitWord: "Nonsense" } })').one === "country");
const fh = wfDemo(); fh.country = "SIN"; fh.workspaceId = "ws_sin"; fh.frameId = "fr_x"; fh.comparison = run("defaultComparison()"); fh.returns = [];
put("__fh", fh);
const fu = run('ensureRefs(frameCopy(__fh, "LHR", "LHR"))');
checkOk("a unit remembers its home and starts as 'scored and mapped'", fu.frameHomeId === "ws_sin" && fu.unitTier === "mapped");
put("__fu0", fu);
checkOk("a fresh unit has nothing to bring in from the frame", run("frameDiff(__fh, __fu0)").length === 0);
// The home changes its frame: a cluster added, one renamed and set to context, a role and a lever added, the charter amended
const fh2 = JSON.parse(JSON.stringify(fh));
fh2.clusters.push({ id: "newcl", ref: "CAP-07", no: 7, name: "Network products", desc: "", priority_move: "", cells: JSON.parse(JSON.stringify(fh.clusters[0].cells)), roles: [] });
fh2.clusters[5].name = "Human Capital (enabler)"; fh2.clusters[4].scope = "context"; fh2.clusters[4].scope_reason = "JV context only";
fh2.clusters[0].roles.push({ id: "r-new", ref: "RL-020", title: "Load planning lead", status: "exists", axisA: { consequence: 4, scarcity: 4, trend: 3 }, tki: { time: 4, locked: 4, relationship: 2 }, note: "" });
fh2.valueChain.levers.push({ id: "lv_new", ref: "LV-08", name: "Energy pass-through", share_pct: 9, capability: "Pricing", cluster_id: "commercial", value_at_stake: 40, validated: true });
fh2.charter.amendments = [{ at: "2026-11-21T00:00:00Z", reason: "Added P7", by: "You" }];
fh2.idSeq = Object.assign({}, fh2.idSeq, { CAP: 7, RL: 20, LV: 8 });
// The unit has scored a cell and set a lever weight; those must survive
const fu2 = JSON.parse(JSON.stringify(fu)); fu2.clusters[0].cells.Process.status = "Running well"; fu2.clusters[0].cells.Process.level = 4; fu2.valueChain.levers[0].share_pct = 33;
put("__fh2", fh2); put("__fu2", fu2);
const fd = run("frameDiff(__fh2, __fu2)");
checkOk("the unit sees each frame change by kind",
  ["cl+newcl", "cl~" + fh.clusters[5].id, "cl~" + fh.clusters[4].id, "rl+gateway|RL-020", "lv+lv_new", "charter"].every(k => fd.some(x => x.key === k)));
const keys = fd.filter(x => x.key !== "cl~" + fh.clusters[5].id).map(x => x.key);   // one rename deliberately left out
put("__fk", keys);
const fa = run("ensureRefs(applyFrameChanges(JSON.parse(JSON.stringify(__fu2)), __fh2, __fk))");
check("a unit with frame changes brought in still conforms to the contract", schema.validateState(fa));
checkOk("additions arrive blank: new cluster unscored, new role 'to confirm', new lever weight 0 with no amount",
  fa.clusters.find(c => c.id === "newcl").ref === "CAP-07" && Object.values(fa.clusters.find(c => c.id === "newcl").cells).every(c => c.status === "Not yet assessed") &&
  fa.clusters[0].roles.find(r => r.ref === "RL-020").unconfirmed === true &&
  fa.valueChain.levers.find(l => l.id === "lv_new").share_pct === 0 && fa.valueChain.levers.find(l => l.id === "lv_new").value_at_stake === undefined);
checkOk("the unit's own scores and weights are untouched, and an unticked change is not applied",
  fa.clusters[0].cells.Process.level === 4 && fa.clusters[0].cells.Process.status === "Running well" && fa.valueChain.levers[0].share_pct === 33 &&
  fa.clusters[5].name === fu.clusters[5].name);
checkOk("a context-only change becomes the unit's Hand-off decision too",
  fa.clusters[4].scope === "context" && fa.pilots[fa.clusters[4].id].decision === "out" && /JV context only/.test(fa.pilots[fa.clusters[4].id].reason));
checkOk("nothing is ever deleted: a cluster no longer in the frame is only flagged",
  (() => { const u = JSON.parse(JSON.stringify(fu)); u.clusters.push({ id: "local", name: "Local only", desc: "", cells: {}, roles: [] }); put("__fu3", u);
    const d = run("frameDiff(__fh, __fu3)"); return d.length === 1 && d[0].info === true && run("applyFrameChanges(JSON.parse(JSON.stringify(__fu3)), __fh, ['cl-local'])").clusters.some(c => c.id === "local"); })());
checkOk("after bringing changes in, the ID counters stay ahead, so no ID is ever reused", fa.idSeq.CAP >= 7 && fa.idSeq.RL >= 20 && fa.idSeq.LV >= 8);
checkOk("a unit's tier is checked by the contract", schema.validateState(Object.assign({}, fu, { unitTier: "maybe" })).length === 1);

// ---- 48. Five EXCO questions: unit economics, structure, decision rights ----
const ex = run("demoEconomics('Arden')");
put("__ex", ex);
const er = run("econRatios(__ex)");
checkOk("ratios are worked out from the parts: total cost, manpower share, per head, per unit of volume",
  er.total_cost === 319 && Math.abs(er.mp_share_cost - 168 / 319) < 1e-9 && Math.abs(er.mp_to_revenue - 168 / 410) < 1e-9 &&
  Math.abs(er.revenue_per_head - 410 / 1240) < 1e-9 && Math.abs(er.volume_per_head - 500) < 1e-9 && Math.abs(er.cost_per_volume - 319 / 620000) < 1e-12);
const erPart = run("econRatios(Object.assign(blankEconomics(), { revenue: 100, manpower_cost: 40 }))");
checkOk("a missing part gives no ratio, never a zero", erPart.total_cost === null && erPart.mp_share_cost === null && erPart.revenue_per_head === null && Math.abs(erPart.mp_to_revenue - 0.4) < 1e-9);
checkOk("a head-count of zero gives no per-head figure rather than infinity", run("econRatios(Object.assign(blankEconomics(), { revenue: 100, headcount: 0 }))").revenue_per_head === null);
const exMessy = run("(() => { const s = { economics: { revenue: '1,200', headcount: -5, volume: 'lots', junk: 1, from: { revenue: 'x', evil: 3 } } }; return ensureEconomics(s); })()");
checkOk("stored economics are cleaned on load: text numbers read, negatives and words dropped, unknown keys gone",
  exMessy.revenue === 1200 && exMessy.headcount === null && exMessy.volume === null && exMessy.junk === undefined && exMessy.from.revenue === "x" && exMessy.from.evil === undefined);
check("economics conform to the contract", schema.validateEconomics(ex));
checkOk("the contract refuses a negative or text amount", schema.validateEconomics(Object.assign({}, ex, { revenue: -1 })).length === 1 && schema.validateEconomics(Object.assign({}, ex, { headcount: "many" })).length === 1);
const exHome = JSON.parse(JSON.stringify(dHome)); exHome.economics = ex; put("__exh", exHome);
const exCopy = run("frameCopy(__exh, 'Dorne', 'DO')");
checkOk("a new unit keeps the period and the volume measure, with every number blank",
  exCopy.economics.period === "FY2025" && exCopy.economics.volume_label === "tonnes handled" && ["revenue", "manpower_cost", "non_manpower_cost", "headcount", "volume"].every(k => exCopy.economics[k] === null) && exCopy.economics.validated === false);
check("every demo unit with economics conforms", [].concat(...[exHome].concat(run("DEMO_COUNTRIES.map(spec => ensureRefs(buildDemoCountry(__exh, spec)))")).map(d => schema.validateState(d))));

const rawEx = { format: "compass-return", format_version: "1.0", source_app: "org-modeling", engagement_key: "K", findings: [
  { ref: "baseline.layers", kind: "structural_baseline", title: "Layers", figure: "5 layers", metrics: { headcount: 900, layers: 5, total_cost: 42000000, sneaky: 3, managers: -2, median_span: "7" } },
  { ref: "X1", kind: "discrepancy", topic: "decision_right", title: "Pricing", on_paper: "Commercial lead", decided_by: "Finance controller", accountable: "Commercial lead", accountable_contested: "yes" }] };
put("__rawEx", rawEx);
const retEx = run("normaliseReturn(__rawEx)");
check("a findings file with numbers and decision rights conforms", schema.validateReturn(retEx));
checkOk("only known structure numbers are kept, and only numbers of zero or more",
  JSON.stringify(retEx.findings[0].metrics) === JSON.stringify({ headcount: 900, layers: 5, median_span: 7, total_cost: 42000000 }));
checkOk("decision fields are kept; 'contested' must be exactly true", retEx.findings[1].decided_by === "Finance controller" && retEx.findings[1].accountable === "Commercial lead" && retEx.findings[1].accountable_contested === undefined);
const st1 = run("unitStructure({ returns: [__rawEx] })");
checkOk("structure is read from the numbers when the file sends them", st1 && st1.metrics.headcount === 900 && st1.metrics.layers === 5 && st1.numeric === true);
const belmar = run("ensureRefs(buildDemoCountry(__exh, DEMO_COUNTRIES[0]))"); put("__bel", belmar);
const st2 = run("unitStructure(__bel)");
checkOk("an older file without numbers is read from its wording", st2 && st2.metrics.headcount === 560 && st2.metrics.layers === 5 && st2.metrics.managers === 61 && st2.metrics.spans_within === 38 && st2.metrics.median_span === 6.5 && st2.metrics.single_report_managers === 9 && st2.numeric === false);
checkOk("no structure findings means no structure, not zeros", run("unitStructure({ returns: [] })") === null);
const exSug = run("econSuggestions(Object.assign({}, __exh, { valueChain: Object.assign({}, __exh.valueChain, { value_unit: 'm' }) }))");
checkOk("Org Modeling's head-count and people cost are offered in the workspace's unit, marked as base salary",
  exSug.headcount.value === 1240 && exSug.manpower_cost.value === 52.8 && /base salary/.test(exSug.manpower_cost.from));
const dv = run("decisionView(__rawEx.findings[1])");
checkOk("who decides vs who is accountable: a split and an off-paper decision are both flagged", dv.split === true && dv.offPaper === true && dv.edited === false);
const dvEdit = run("decisionView(Object.assign({}, __rawEx.findings[1], { owner_edit: { accountable: 'Finance controller' } }))");
checkOk("the owner's correction wins and is marked as entered by the owner", dvEdit.accountable === "Finance controller" && dvEdit.split === false && dvEdit.edited === true);
check("a finding the owner corrected still conforms", schema.validateReturn(Object.assign({}, retEx, { findings: [Object.assign({}, retEx.findings[1], { owner_edit: { accountable: "X", accountable_contested: true } })] })));
checkOk("the contract refuses a malformed correction", schema.validateReturn(Object.assign({}, retEx, { findings: [Object.assign({}, retEx.findings[1], { owner_edit: { accountable: 3 } })] })).length === 1);
const rmEx = run("readoutModel(__exh, [{ id: 'a', label: 'Arden', state: __exh }, { id: 'b', label: 'Belmar', state: __bel }])");
checkOk("the readout carries each unit's economics and structure", rmEx.econAny && rmEx.countries.every(c => c.econ) && rmEx.countries.every(c => c.structure) && rmEx.econSameMoney && rmEx.econLabels.join() === "tonnes handled");
const blankU = run("frameCopy(__exh, 'Dorne', 'DO')"); put("__blankU", blankU);
const rmEx2 = run("readoutModel(__exh, [{ id: 'a', label: 'Arden', state: __exh }, { id: 'd', label: 'Dorne', state: __blankU }])");
checkOk("a unit with no economics is listed as missing, not shown as zero", rmEx2.econMissing.join() === "Dorne" && rmEx2.countries[1].econ === null);

put("__omS48", omS); put("__pmsS48", pmsS);
checkOk("the Org Modeling sample carries its structure as numbers the Compass reads",
  (() => { const st = run("unitStructure({ returns: [normaliseReturn(__omS48)] })"); return st && st.numeric && st.metrics.headcount === 26 && st.metrics.layers === 5 && st.metrics.total_cost === 2263000; })());
checkOk("the Process Map Studio sample says who decides and who is accountable, and flags a contested one",
  (() => { const fs2 = run("normaliseReturn(__pmsS48)").findings; return fs2.filter(f => f.decided_by && f.accountable).length === 2 && fs2.some(f => f.accountable_contested === true); })());

// ---- 49. Sixth question: who owns and updates the SOPs; typed structure ----
const T = "new Date(Date.UTC(2026, 10, 25))";
checkOk("SOP dates are read as YYYY, YYYY-MM or YYYY-MM-DD, anything else is no date",
  run("sopDate('2025') && sopDate('2025-03') && sopDate('2025-03-09') && !sopDate('March 2025') && !sopDate('')") === true);
const f1 = run(`sopFlags({ title: "A", owner_role: "", updated_by: "", version_date: "2019-04", controlled: false, steps_departing: 3 }, ${T})`);
checkOk("an SOP with no owner, nobody to update it, an old version and an uncontrolled copy is flagged for each",
  ["no owner", "nobody named to update it", "not reviewed in 2 years", "uncontrolled copy in use", "3 steps done differently"].every(x => f1.includes(x)));
checkOk("a past review date is overdue; a future one with an owner and updater is in order",
  run(`sopFlags({ owner_role: "X", updated_by: "Y", review_due: "2026-09", controlled: true }, ${T})`).join() === "review overdue" &&
  run(`sopFlags({ owner_role: "X", updated_by: "Y", review_due: "2027-04", controlled: true }, ${T})`).length === 0);
checkOk("with no dates at all, the SOP says so rather than passing", run(`sopFlags({ owner_role: "X", updated_by: "Y", controlled: true }, ${T})`).join() === "no review date");
const sopHome = JSON.parse(JSON.stringify(exHome)); sopHome.sops = run("demoSops('Arden')"); put("__sh", sopHome);
check("a unit's SOP register conforms to the contract", schema.validateState(sopHome));
checkOk("the contract refuses an SOP with no title or a wrong controlled value",
  schema.validateState(Object.assign({}, sopHome, { sops: [{ title: "" }] })).length === 1 && schema.validateState(Object.assign({}, sopHome, { sops: [{ title: "X", controlled: "yes" }] })).length === 1);
checkOk("stored SOPs are cleaned on load: untitled rows and odd values dropped",
  (() => { const st = { sops: [{ title: "Keep", controlled: "maybe", owner_role: "  Role  ", junk: 1 }, { title: "" }, "x"] }; run("void 0"); put("__sx", st); const r = run("ensureSops(__sx)"); return r.length === 1 && r[0].controlled === null && r[0].owner_role === "Role" && r[0].junk === undefined; })());
const sopBel = run("ensureRefs(buildDemoCountry(__sh, DEMO_COUNTRIES[0]))"); put("__sb", sopBel);
const ub = run("unitSops(__sb)");
checkOk("a unit lists its own SOPs and Process Map Studio's together, each saying where it came from",
  ub.length === 2 && ub.some(x => x.source === "manual") && ub.some(x => x.ref === "SOP-01" && x.source === "Process Map Studio" && x.controlled === false && x.steps_departing === 3 && x.governs === "CAP-01"));
const sopRet = sopBel.returns.find(r => r.findings.some(f => f.kind === "sop")); const sopIdx = sopRet.findings.findIndex(f => f.kind === "sop");
sopRet.findings[sopIdx].owner_edit = { owner_role: "Head of hub operations", controlled_copy: true }; put("__sb2", sopBel);
const ub2 = run("unitSops(__sb2)").find(x => x.ref === "SOP-01");
checkOk("the owner's correction of an imported SOP wins, is marked, and keeps the app's value", ub2.owner_role === "Head of hub operations" && ub2.controlled === true && ub2.edited === true && sopRet.findings[sopIdx].owner_role === "Station manager");
check("a corrected SOP finding still conforms", schema.validateState(sopBel));
const sopCopy = run("frameCopy(__sh, 'Dorne', 'DO')");
checkOk("a new unit starts with no SOPs and no typed structure: each unit names its own", sopCopy.sops.length === 0 && Object.keys(sopCopy.structureOverride).length === 0);
const sopFrames = [{ id: "a", label: "Arden", state: sopHome }, { id: "b", label: "Belmar", state: sopBel }, { id: "c", label: "Caldera", state: run("ensureRefs(buildDemoCountry(__sh, DEMO_COUNTRIES[1]))") }];
put("__sf", sopFrames);
const rmS = run("readoutModel(__sh, __sf)");
checkOk("the readout counts each unit's SOPs, owners and those needing attention", rmS.sopAny && rmS.countries[0].sops.n === 2 && rmS.countries[0].sops.owned === 2 && rmS.countries[1].sops.n === 2 && rmS.countries[1].sops.departing === 3);
checkOk("the same SOP owned by different roles in different units is called out",
  rmS.sopOwnerDiffs.length === 1 && rmS.sopOwnerDiffs[0].owners.Belmar === "Head of hub operations" && rmS.sopOwnerDiffs[0].owners.Caldera === "Chief load controller");
const rawSop = { format: "compass-return", format_version: "1.0", source_app: "process-map-studio", engagement_key: "K", findings: [
  { ref: "SOP-02", kind: "sop", title: "Ramp safety", owner_role: "Safety lead", updated_by: "Safety lead", version_date: "2026-01", controlled_copy: true, steps_governed: "7", steps_departing: -1, owner_name: "A Person" }] };
put("__rs", rawSop);
const rsN = run("normaliseReturn(__rs)").findings[0];
checkOk("an SOP finding keeps only its agreed fields: counts as numbers, nothing else rides in",
  rsN.owner_role === "Safety lead" && rsN.controlled_copy === true && rsN.steps_governed === 7 && rsN.steps_departing === undefined && rsN.owner_name === undefined);

// Typed structure figures
const tsH = JSON.parse(JSON.stringify(sopBel)); tsH.structureOverride = { layers: 4, headcount: 600, note: "HR system, Oct 2026" }; put("__ts", tsH);
const tsS = run("unitStructure(__ts)");
checkOk("a typed structure figure wins over Org Modeling's, and both are kept", tsS.metrics.layers === 4 && tsS.imported.layers === 5 && tsS.metrics.median_span === 6.5 && tsS.typed.join() === "headcount,layers");
checkOk("with no org file, typed figures alone fill the table", (() => { put("__ts2", { returns: [], structureOverride: { layers: 6 } }); const r = run("unitStructure(__ts2)"); return r && r.metrics.layers === 6 && r.imported_at === ""; })());
check("typed structure figures conform", schema.validateState(tsH));
checkOk("the contract refuses a negative or text structure figure", schema.validateState(Object.assign({}, tsH, { structureOverride: { layers: -1 } })).length === 1 && schema.validateState(Object.assign({}, tsH, { structureOverride: { layers: "five" } })).length === 1);

// ---- 50. Value streams per unit: process owner, steps and handoffs ----
const pHome = JSON.parse(JSON.stringify(sopHome)); pHome.processFacts = run("demoProcessFacts('Arden')"); put("__ph", pHome);
check("a unit's value-stream figures conform", schema.validateState(pHome));
const pA = run("unitProcesses(__ph)").find(x => x.ref === "VS-01");
checkOk("typed figures and the process owner make a value stream's row", pA && pA.facts.handoffs === 9 && pA.process_owner === "Commercial lead" && pA.owner_from === "typed");
const pBel = run("ensureRefs(buildDemoCountry(__ph, DEMO_COUNTRIES[0]))"); put("__pb", pBel);
const pB = run("unitProcesses(__pb)").find(x => x.ref === "VS-01");
checkOk("Process Map Studio's summary fills the row, owner included, and says where it came from",
  pB && pB.facts.steps === 11 && pB.facts.handoffs === 6 && pB.facts.wait_min === 7200 && pB.process_owner === "Country manager" && pB.owner_from === "Process Map Studio" && pB.name);
const pBt = JSON.parse(JSON.stringify(pBel)); pBt.processFacts = { "VS-01": { handoffs: 4, process_owner: "Head of commercial" } }; put("__pbt", pBt);
const pT = run("unitProcesses(__pbt)").find(x => x.ref === "VS-01");
checkOk("a typed figure or owner wins; the app's stays beside it", pT.facts.handoffs === 4 && pT.imported.handoffs === 6 && pT.facts.steps === 11 && pT.process_owner === "Head of commercial" && pT.imported.process_owner === "Country manager");
checkOk("the contract refuses a value-stream key that is not a VS ID, or a text count",
  schema.validateState(Object.assign({}, pHome, { processFacts: { "CAP-01": { steps: 3 } } })).length === 1 && schema.validateState(Object.assign({}, pHome, { processFacts: { "VS-01": { steps: "many" } } })).length === 1);
checkOk("stored figures are cleaned on load: bad keys and values dropped",
  (() => { put("__pfx", { processFacts: { "VS-02": { steps: "12", handoffs: -1, junk: 3, process_owner: " Ops lead " }, "bad": { steps: 1 } } }); const r = run("ensureProcessFacts(__pfx)"); return Object.keys(r).join() === "VS-02" && r["VS-02"].steps === 12 && r["VS-02"].handoffs === undefined && r["VS-02"].junk === undefined && r["VS-02"].process_owner === "Ops lead"; })());
checkOk("a new unit starts with no value-stream figures and no process owner: each unit names its own", run("frameCopy(__ph, 'Dorne', 'DO')").processFacts && Object.keys(run("frameCopy(__ph, 'Dorne', 'DO')").processFacts).length === 0);
const pkt = run("buildHandoffPacket(__ph)");
check("the hand-off packet with a process owner still conforms", schema.validateHandoffPacket(pkt));
const rawPS = { format: "compass-return", format_version: "1.0", source_app: "process-map-studio", engagement_key: "K", findings: [
  { ref: "VS-01", kind: "process_summary", title: "Bid to contract renewal", relates_to: ["VS-01"], process_owner: "Ops lead", metrics: { steps: 9, handoffs: "4", layers: 3, wait_min: -5 } }] };
put("__rps", rawPS);
const rpsN = run("normaliseReturn(__rps)").findings[0];
checkOk("a process summary keeps only its own numbers and its owner", JSON.stringify(rpsN.metrics) === JSON.stringify({ steps: 9, handoffs: 4 }) && rpsN.process_owner === "Ops lead");
check("a process summary finding conforms", schema.validateReturn(run("normaliseReturn(__rps)")));
const rmP = run("readoutModel(__ph, [{ id: 'a', label: 'Arden', state: __ph }, { id: 'b', label: 'Belmar', state: __pb }])");
checkOk("the readout carries each unit's value streams", rmP.processAny && rmP.countries[0].processes.find(x => x.ref === "VS-01").facts.handoffs === 9 && rmP.countries[1].processes.find(x => x.ref === "VS-01").facts.handoffs === 6);

// ---- 51. Calibrated round: design choices, data backbone, typed decisions, role families ----
checkOk("every readout page names the design choices it serves, all four covered",
  [1, 2, 3, 4, 5, 6].every(n => run("PAGE_CHOICES")[n].length > 0) && [1, 2, 3, 4].every(c => [2, 3, 4, 5].some(n => run("PAGE_CHOICES")[n].includes(c))));
const jHome = JSON.parse(JSON.stringify(pHome));
jHome.dataFacts = run("demoDataFacts('Arden')"); jHome.typedDecisions = run("demoDecisions('Arden')"); jHome.roleFamilies = run("demoFamilies('Arden')");
put("__jh", jHome);
check("a unit with data facts, typed decisions and role families conforms", schema.validateState(jHome));
checkOk("data facts are cleaned on load: e-AWB above 100 and unknown readiness dropped",
  (() => { put("__dfx", { dataFacts: { cargo_system: " X ", eawb_pct: 140, one_record: "soon", junk: 1 } }); const r = run("ensureDataFacts(__dfx)"); return r.cargo_system === "X" && r.eawb_pct === undefined && r.one_record === undefined && r.junk === undefined; })());
checkOk("the contract refuses an e-AWB share above 100 or an unknown readiness",
  schema.validateState(Object.assign({}, jHome, { dataFacts: { eawb_pct: 120 } })).length === 1 && schema.validateState(Object.assign({}, jHome, { dataFacts: { one_record: "soon" } })).length === 1);
const tdf = run("typedDecisionFindings(__jh)");
checkOk("a typed decision sits with the decision findings, marked as entered by the owner, with its days as the figure",
  tdf.length === 1 && run("findingPage(" + JSON.stringify(tdf[0]) + ")") === "decisions" && tdf[0].figure === "21 days to decide" && run("decisionView(" + JSON.stringify(tdf[0]) + ")").edited === true && run("decisionView(" + JSON.stringify(tdf[0]) + ")").offPaper === true);
checkOk("typed decisions reach the readout's decision page", run("compareFindings([{ id: 'a', label: 'Arden', state: __jh }])").per[0].decisions.some(f => f.typed));
checkOk("the contract refuses a typed decision with no title or negative days",
  schema.validateState(Object.assign({}, jHome, { typedDecisions: [{ title: "" }] })).length === 1 && schema.validateState(Object.assign({}, jHome, { typedDecisions: [{ title: "X", days: -2 }] })).length === 1);
const jBel = run("ensureRefs(buildDemoCountry(__jh, DEMO_COUNTRIES[0]))"), jCal = run("ensureRefs(buildDemoCountry(__jh, DEMO_COUNTRIES[1]))");
put("__jb", jBel); put("__jc", jCal);
[jBel, jCal].forEach(d => check("demo unit " + d.country + " with the calibrated round conforms", schema.validateState(d)));
const famCmp = run("familyComparison([{ label: 'Arden', state: __jh }, { label: 'Belmar', state: __jb }, { label: 'Caldera', state: __jc }])");
checkOk("role families are compared by RF ID: common, some, unique",
  famCmp.units.length === 3 && famCmp.common.map(r => r.ref).sort().join() === "RF-01,RF-02,RF-06" && famCmp.unique.map(r => r.ref).join() === "RF-03" && famCmp.some.map(r => r.ref).sort().join() === "RF-04,RF-05" && famCmp.unexplained.length === 0);
const jBel2 = JSON.parse(JSON.stringify(jBel)); const fr = jBel2.returns.find(r => r.findings.some(f => f.kind === "role_family"));
fr.findings.find(f => f.ref === "RF-03").owner_edit = { headcount: 0 }; put("__jb2", jBel2);
const famCmp2 = run("familyComparison([{ label: 'Arden', state: __jh }, { label: 'Belmar', state: __jb2 }, { label: 'Caldera', state: __jc }])");
checkOk("a corrected head-count changes the comparison; the app's figure stays beside it",
  famCmp2.rows.find(r => r.ref === "RF-03").status === "none" && run("unitFamilies(__jb2)").find(x => x.ref === "RF-03").imported_headcount === 2);
const jCopy = run("frameCopy(__jh, 'Dorne', 'DO')");
checkOk("a new unit gets the typed families to confirm (head-count and reason blank), and no data facts or typed decisions",
  jCopy.roleFamilies.length === 6 && jCopy.roleFamilies.every(x => x.headcount === null && !x.reason_class) && Object.keys(jCopy.dataFacts).length === 0 && jCopy.typedDecisions.length === 0);
checkOk("a unit whose families are all still to confirm takes no part in the comparison",
  (() => { put("__jcp", jCopy); return run("familyComparison([{ label: 'Arden', state: __jh }, { label: 'Dorne', state: __jcp }])").units.join() === "Arden"; })());
checkOk("revenue per unit of volume is worked out", Math.abs(run("econRatios(demoEconomics('Arden'))").revenue_per_volume - 410 / 620000) < 1e-12);
const rmJ = run("readoutModel(__jh, [{ id: 'a', label: 'Arden', state: __jh }, { id: 'b', label: 'Belmar', state: __jb }, { id: 'c', label: 'Caldera', state: __jc }])");
checkOk("the readout lines up the value stream most units have mapped, with the data counts and deviation",
  rmJ.sharedVS === "VS-01" && rmJ.countries[1].processes.find(x => x.ref === "VS-01").facts.steps_differing === 3 && rmJ.countries[1].processes.find(x => x.ref === "VS-01").facts.handoffs_manual === 2 && rmJ.countries[0].data.one_record === "pilot");
checkOk("supervisory roles with no reports are kept, so broken reporting lines can be flagged", rmJ.countries[2].structure.metrics.supervisors_no_reports === 9);
checkOk("each unit's scored cells are counted by grade for the evidence line", rmJ.countries[1].cellGrades.indicated > 0);
const rawRF = { format: "compass-return", format_version: "1.0", source_app: "org-modeling", engagement_key: "K", findings: [
  { ref: "RF-09", kind: "role_family", title: "Quality", metrics: { headcount: "3", job_titles: 2, layers: 4 }, reason_class: "required" }] };
put("__rrf", rawRF);
const rrfN = run("normaliseReturn(__rrf)").findings[0];
checkOk("a role family finding keeps only its head-count and job titles", JSON.stringify(rrfN.metrics) === JSON.stringify({ headcount: 3, job_titles: 2 }) && rrfN.reason_class === "required");

check("a corrected role-family head-count conforms (found by the browser check)", schema.validateState(jBel2));
checkOk("a corrected head-count that is not a number is refused", (() => { const b = JSON.parse(JSON.stringify(jBel2)); b.returns.find(r => r.findings.some(f => f.kind === "role_family")).findings.find(f => f.ref === "RF-03").owner_edit = { headcount: "two" }; return schema.validateState(b).length === 1; })());

// ---- 52. Stages of a value stream (CC1) and the design brief ----
const kHome = JSON.parse(JSON.stringify(jHome)); kHome.frameHomeId = ""; kHome.vsStages = {}; put("__kh", kHome);
const kUnitBefore = run("frameCopy(__kh, 'Dorne', 'DO')");   // a unit made before any stage was set
const addRes = run(`(() => { const r = []; ["Accept and secure", "Build and load", "Store"].forEach(n => r.push(addStage(__kh, "VS-02", n))); return r; })()`);
checkOk("three stages are added to VS-02 with refs ST-1 to ST-3", addRes.every(x => x === "") && run("stagesOf(__kh, 'VS-02')").map(x => x.ref + ":" + x.order).join() === "ST-1:1,ST-2:2,ST-3:3");
checkOk("an eighth stage is refused, in plain words",
  run(`(() => { const t = JSON.parse(JSON.stringify(__kh)); ["A", "B", "C", "D"].forEach(n => addStage(t, "VS-02", n)); return [t.vsStages["VS-02"].list.length, addStage(t, "VS-02", "Eighth")]; })()`).join("|") === "7|A value stream has at most 7 stages. Merge two stages before adding another.");
checkOk("a stage needs a name and a value stream", run("addStage(__kh, 'VS-02', '  ')") === "A stage needs a name." && run("addStage(__kh, 'CAP-01', 'X')") === "Choose a value stream first.");
const kRen = run(`(() => { const t = JSON.parse(JSON.stringify(__kh)); t.vsStages["VS-02"].list[0].name = "Accept, check and secure"; removeStage(t, "VS-02", "ST-3"); addStage(t, "VS-02", "Release and extend"); return t; })()`);
checkOk("renaming keeps the ref; a removed ref is never reused", kRen.vsStages["VS-02"].list.map(x => x.ref + " " + x.name).join("|") === "ST-1 Accept, check and secure|ST-2 Build and load|ST-4 Release and extend");
checkOk("moving a stage changes its order, not its ref", run(`(() => { const t = JSON.parse(JSON.stringify(__kh)); moveStage(t, "VS-02", "ST-3", -1); moveStage(t, "VS-02", "ST-3", -1); return stagesOf(t, "VS-02").map(x => x.ref + ":" + x.order).join(); })()`) === "ST-3:1,ST-1:2,ST-2:3");
check("a unit with stages conforms to the contract", schema.validateState(run("__kh")));
checkOk("the contract refuses a reused or duplicated stage ref",
  schema.validateState(Object.assign({}, kHome, { vsStages: { "VS-02": { seq: 1, list: [{ ref: "ST-1", name: "A" }, { ref: "ST-2", name: "B" }] } } })).length === 1 &&
  schema.validateState(Object.assign({}, kHome, { vsStages: { "VS-02": { seq: 2, list: [{ ref: "ST-1", name: "A" }, { ref: "ST-1", name: "B" }] } } })).length === 1);
put("__kub", kUnitBefore);
const kDiff = run("frameDiff(__kh, __kub)").filter(x => /^st/.test(x.key));
checkOk("a unit made before the stages were set sees each as a frame change", kDiff.map(x => x.key).join() === "st+VS-02|ST-1,st+VS-02|ST-2,st+VS-02|ST-3");
put("__kk", kDiff.map(x => x.key));
const kApplied = run("applyFrameChanges(JSON.parse(JSON.stringify(__kub)), __kh, __kk)");
checkOk("after Review frame changes the unit has VS-02's three stages with the same refs, in order", run("stagesOf(" + JSON.stringify(kApplied) + ", 'VS-02')").map(x => x.ref + " " + x.name).join("|") === "ST-1 Accept and secure|ST-2 Build and load|ST-3 Store");
const kHome2 = run(`(() => { const t = JSON.parse(JSON.stringify(__kh)); t.vsStages["VS-02"].list[1].name = "Build, load and check"; moveStage(t, "VS-02", "ST-3", -1); return t; })()`);
put("__kh2", kHome2); put("__ka", kApplied);
const kDiff2 = run("frameDiff(__kh2, __ka)").filter(x => /^st/.test(x.key));
put("__kk2", kDiff2.map(x => x.key));
const kApplied2 = run("applyFrameChanges(JSON.parse(JSON.stringify(__ka)), __kh2, __kk2)");
checkOk("a rename and a move in the home unit come in as frame changes; refs stay the same",
  kDiff2.every(x => x.kind === "Stage renamed or moved") && run("stagesOf(" + JSON.stringify(kApplied2) + ", 'VS-02')").map(x => x.ref + " " + x.name).join("|") === "ST-1 Accept and secure|ST-3 Store|ST-2 Build, load and check");
checkOk("a unit is not the home unit, so its stages are read-only there", run("isHomeUnit(__kh)") === true && run("isHomeUnit(Object.assign({}, __kub, { workspaceId: 'ws_x', frameHomeId: 'ws_home' }))") === false);
const kPkt = run("buildHandoffPacket(__kh)");
const kP = kPkt.pilots.find(p => p.ref === "VS-02");
checkOk("the packet carries pilots[].stages in order, and Process Map Studio's block repeats them",
  kP && kP.stages.map(x => x.ref + ":" + x.order + ":" + x.name).join("|") === "ST-1:1:Accept and secure|ST-2:2:Build and load|ST-3:3:Store" &&
  JSON.stringify(kPkt.for_apps.process_map_studio.engagements.find(g => g.pilot_ref === "VS-02").stages) === JSON.stringify(kP.stages));
check("validateHandoffPacket accepts a packet with stages", schema.validateHandoffPacket(kPkt));
check("a packet without stages still validates", schema.validateHandoffPacket((() => { const p = JSON.parse(JSON.stringify(kPkt)); p.pilots.forEach(x => delete x.stages); return p; })()));
checkOk("validateHandoffPacket refuses an eighth stage or a stage with no name",
  schema.validateStageList([1, 2, 3, 4, 5, 6, 7, 8].map(n => ({ ref: "ST-" + n, name: "S" + n })), "x").length === 1 && schema.validateStageList([{ ref: "ST-1", name: "" }], "x").length === 1);
checkOk("the brief text for Process Map Studio lists the stages", run("handoffBrief(buildHandoffPacket(__kh), 'process_map_studio')").includes("Stages (Setup → Stages and common steps): ST-1 Accept and secure · ST-2 Build and load · ST-3 Store"));
const bSample = readJson("belmar_compass_handoff.json");
checkOk("the fictional samples carry stages (rebuilt by make_country_samples.js)", bSample.pilots.some(p => (p.stages || []).length === 3) && schema.validateHandoffPacket(bSample).length === 0);
// Design brief
const kb = run("ensureBrief({ brief: { choices: { 1: { today: 40, norm: 140, ambition: 85, note: ' x ' }, 7: { today: 1 } }, practice: 'A' } })");
checkOk("the design brief keeps only design choices 1 to 4 and values from 0 to 100", JSON.stringify(kb.choices) === JSON.stringify({ 1: { today: 40, ambition: 85, note: "x" } }) && kb.practice === "A");
check("the demo comparison with its design brief conforms", schema.validateState(Object.assign({}, kHome, { comparison: run("demoComparison()") })));
checkOk("the contract refuses a brief value above 100", schema.validateState(Object.assign({}, kHome, { comparison: Object.assign(run("demoComparison()"), { brief: { choices: { 1: { today: 120 } } } }) })).length === 1);
const kbm = run("briefModel(readoutModel(Object.assign({}, __jh, { comparison: demoComparison() }), [{ id: 'a', label: 'Arden', state: Object.assign({}, __jh, { comparison: demoComparison() }) }, { id: 'b', label: 'Belmar', state: __jb }, { id: 'c', label: 'Caldera', state: __jc }]))");
checkOk("the brief assembles constraints from Required differences, hypotheses from the other apps, and a baseline",
  kbm.constraints.length >= 1 && kbm.hypotheses.length >= 1 && kbm.baseline.some(x => /^Average level: Arden/.test(x)) && kbm.baseline.some(x => /Cost per unit of volume/.test(x)));

// ---- 53. D1 (3 December): fields the Compass does not know are ignored, never an error ----
const rawOM1 = { format: "compass-return", format_version: "1.0", source_app: "org-modeling", engagement_key: "MERIDIANBE", country: "Belmar", findings: [
  { ref: "RF-01", kind: "role_family", topic: "role_presence", title: "Load control", grade: "confirmed", figure: "2 people",
    metrics: { headcount: 2, job_titles: 1, titles: ["Load Control / Weight & Balance Officer"], anchor_refs: ["RL-004"] },
    titles: ["Load Control / Weight & Balance Officer"], anchor_refs: ["RL-004"] }] };
put("__om1", rawOM1);
const om1N = run("normaliseReturn(__om1)");
checkOk("an OM1 role family with titles and anchor_refs imports: both are dropped, head-count kept",
  schema.validateReturn(om1N).length === 0 && om1N.findings[0].titles === undefined && om1N.findings[0].anchor_refs === undefined && JSON.stringify(om1N.findings[0].metrics) === JSON.stringify({ headcount: 2, job_titles: 1 }));
checkOk("every kind named in the shared format has a home in the Compass",
  ["step", "discrepancy", "intent", "knowledge_risk", "hypothesis_verdict", "variation", "sop", "process_summary", "work_activity", "structural_baseline", "hypothesis", "option_score", "role_reason", "role_family", "task_disposition", "role_impact", "capacity"].every(k => run("FINDING_KINDS")[k]));
checkOk("the shared format document lists every kind the Compass knows", (() => { const doc = fs.readFileSync(path.join(__dirname, "..", "docs", "HANDOFF_FORMAT.md"), "utf8"); return Object.keys(run("FINDING_KINDS")).every(k => doc.includes("`" + k + "`")); })());

console.log(failures ? `\n${failures} CONTRACT FAILURE(S)` : "\nAll contract checks passed.");
process.exit(failures ? 1 : 0);
