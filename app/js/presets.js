/* ============================================================
   Capability Compass — Industry Presets (data, not code)
   Each preset: clusters, lenses, rubric text, signal keywords.
   All content is generic / illustrative. Edit freely.
   ============================================================ */

const DEFAULT_LENSES = [
  { key: "Structure", name: "Structure", sub: "Roles, span & layers" },
  { key: "People", name: "People", sub: "Skillsets & behaviours" },
  { key: "Process", name: "Process", sub: "Systems & workflows" },
  { key: "Culture", name: "Culture", sub: "Engagement signals" }
];

const DEFAULT_RUBRIC = {
  Structure: {
    L1: "No owner or role assigned; capability sits nowhere in the org chart.",
    L2: "Role owner named but structure immature; overlap or gaps in reporting lines.",
    L3: "Structure defined; span and layers appropriate; some regional/BU coverage.",
    L4: "Reinforced structure with clear reporting lines and enterprise integration."
  },
  People: {
    L1: "No visible capability in the workforce — zero specialists.",
    L2: "Critical bench gaps; single points of failure; hiring in progress.",
    L3: "Bench building; core capabilities acquired; still under construction.",
    L4: "Deep and distributed bench; successor pipeline in place."
  },
  Process: {
    L1: "No systems or workflows — manual and ad hoc.",
    L2: "Systems in early build; fragmented; no standard workflows.",
    L3: "Systems in rollout; workflows defined; standardisation in flight.",
    L4: "Enterprise systems live and scaling; measurable productivity outcomes."
  },
  Culture: {
    L1: "Signals materially below benchmark; declining across multiple categories.",
    L2: "One or more categories in significant concern versus benchmark.",
    L3: "On par with benchmark; some categories improving; specific gaps remain.",
    L4: "Above benchmark; consistent values alignment; positive momentum."
  }
};

const DEFAULT_PATTERNS = [
  { num: 1, title: "Name your enterprise priority #1", body: "Edit these hero patterns in Settings. The top pattern should name the single cross-cluster issue that most threatens the strategy." },
  { num: 2, title: "Describe the arc of the transformation", body: "What phase is the organisation in — assembling structure, activating systems, or scaling outcomes? Say it in one sentence." },
  { num: 3, title: "State the binding constraint", body: "Capital, talent, trust, or time — name the scarce resource that forces prioritisation across all clusters." }
];

function mkClusters(list) {
  return list.map((c, i) => ({ id: c[0], no: i + 1, name: c[1], desc: c[2], priority_move: c[3] }));
}

/* Starter P&L levers per industry — the typical places money is made
   and consumed, each pointing at the preset cluster that should own it.
   Weights are deliberately ZERO: the app never invents an economic
   figure. The preset supplies the STRUCTURE of the money map ("here is
   what usually matters in your industry"); the user supplies the
   materiality. Until a real weight is entered the Priority Board keeps
   falling back to weakest-first and says so. */
function mkLevers(list) {
  return list.map((l, i) => ({
    id: "lv_seed_" + (i + 1), name: l[0], figure: "", share_pct: 0,
    capability: l[1], pillar: "", cluster_id: l[2], seeded: true
  }));
}

const PRESETS = [
  {
    industry_id: "generic",
    display_name: "Generic Enterprise",
    description: "A neutral starting point for any organisation. Six classic capability clusters.",
    clusters: mkClusters([
      ["core-ops", "Core Operations Excellence", "The engine room — delivery of the core product or service.", "Standardise the operating model + lift productivity of the core."],
      ["growth", "Commercial & Growth", "Sales, marketing, pricing, and customer value creation.", "Fill the commercial bench + activate key-account management."],
      ["digital", "Technology, Data & AI", "Systems, data platforms, and applied AI.", "Drive data standardisation + scale AI into core workflows."],
      ["innovation", "Product & Innovation", "New offerings, R&D, and portfolio renewal.", "Focus the innovation portfolio on 3 bets + kill the long tail."],
      ["leadership", "Enterprise Leadership", "Leadership depth, succession, and organisational agility.", "Close the leadership long-tail + strengthen succession cover."],
      ["enabling", "People & Enabling Functions", "HR, finance, procurement, and shared services.", "Build people analytics + digitise enabling workflows."]
    ]),
    signal_keywords: ["operating model", "productivity", "AI adoption", "engagement", "succession"],
    value_levers: mkLevers([
      ["Revenue growth & pricing", "Commercial operating model, pricing discipline, key-account management", "growth"],
      ["Cost to serve / productivity", "Standardised operating model, process excellence, automation", "core-ops"],
      ["Technology & data spend", "Platform engineering, data standardisation, applied AI", "digital"],
      ["New-product revenue", "Portfolio management, R&D throughput, commercialisation", "innovation"],
      ["Leadership & organisation cost", "Span-and-layer discipline, succession, leadership productivity", "leadership"],
      ["Enabling-function cost base", "Shared services, HR/finance digitisation, procurement", "enabling"]
    ])
  },
  {
    industry_id: "aviation-logistics",
    display_name: "Aviation, Logistics & Transportation",
    description: "Cargo, ground handling, catering, freight, rail, and maritime services.",
    clusters: mkClusters([
      ["gateway", "Gateway / Hub Services", "Cargo, ground handling, and hub-of-the-future innovation.", "Scale hub-of-the-future globally + close the safety-culture gap."],
      ["food", "Food & Catering Solutions", "Aviation catering and adjacent large-scale food manufacturing.", "Digitise the food supply chain + monetise waste intelligence."],
      ["tdx", "Technology, Data & AI", "Operational excellence, technology, and data & AI as one discipline.", "Scale AI workforce optimisation + complete data standardisation."],
      ["commercial", "Commercial Leadership", "Global accounts, pricing, bid management, and customer value.", "Fill the commercial bench + activate global account management."],
      ["leadership", "Enterprise Leadership", "Leadership bench, succession, and organisational effectiveness.", "Scale leadership development + close the bottom-quintile long tail."],
      ["enabling", "Human Capital & Enabling", "Future-ready HR, finance, and support capabilities.", "Build people analytics + embed non-negotiable behaviours."]
    ]),
    signal_keywords: ["cargo tonnage", "on-time performance", "ground handling", "IATA CEIV", "safety incidents"],
    value_levers: mkLevers([
      ["Revenue quality (yield per tonne / turn)", "Pricing & revenue management, bid architecture, global key accounts", "commercial"],
      ["Staff-cost productivity", "AI workforce optimisation, predictive rostering, job redesign", "tdx"],
      ["Food input & materials", "Culinary innovation, food technology, procurement, waste intelligence", "food"],
      ["Assets, hubs & capital", "Hub development & automation engineering, asset management, capital allocation", "gateway"],
      ["Synergy & integration", "M&A integration leadership, PMO & benefits realisation", "leadership"],
      ["Licence to operate", "Safety & HSSE leadership, security, quality and compliance", "gateway"],
      ["Enabling cost base", "People analytics, HRIS, procurement, shared services", "enabling"]
    ])
  },
  {
    industry_id: "financial-services",
    display_name: "Financial Services",
    description: "Banking, insurance, wealth, and capital markets.",
    clusters: mkClusters([
      ["risk", "Enterprise Risk Management", "Credit, market, operational, and regulatory risk.", "Modernise risk analytics + strengthen second-line independence."],
      ["digital-cx", "Digital & Customer Experience", "Omnichannel, mobile, and personalisation.", "Consolidate onto one customer data platform + journey-based teams."],
      ["regulatory", "Regulatory & Compliance", "Prudential, conduct, and financial-crime compliance.", "Automate compliance monitoring + close regulator-flagged gaps."],
      ["data-ai", "Data & AI", "Data platform, model risk, and applied AI.", "Industrialise the model pipeline + govern GenAI use at scale."],
      ["leadership", "Enterprise Leadership", "Leadership depth, succession, and agility.", "Deepen succession cover for material risk-taker roles."],
      ["enabling", "People & Enabling Functions", "HR, finance, and operations enablement.", "Build skills intelligence + automate control-heavy workflows."]
    ]),
    signal_keywords: ["Basel", "AML", "open banking", "CET1", "conduct risk"],
    value_levers: mkLevers([
      ["Net interest & fee income quality", "Pricing, product design, digital distribution, customer analytics", "digital-cx"],
      ["Credit & operational risk losses", "Risk analytics, underwriting discipline, second-line independence", "risk"],
      ["Regulatory & compliance cost", "Automated monitoring, financial-crime operations, conduct governance", "regulatory"],
      ["Technology & data spend", "Core modernisation, data platform, model risk management", "data-ai"],
      ["Staff cost & productivity", "Skills intelligence, workflow automation, span discipline", "enabling"],
      ["Leadership & key-person risk", "Succession for material risk-takers, leadership depth", "leadership"]
    ])
  },
  {
    industry_id: "technology-saas",
    display_name: "Technology / SaaS",
    description: "SaaS, platform, semiconductors, and consumer technology.",
    clusters: mkClusters([
      ["product-eng", "Product & Engineering", "Product management, engineering, design, and data.", "Shift to platform team model + cut cycle time in half."],
      ["gtm", "Go-to-Market", "Sales, marketing, customer success, and RevOps.", "Move from founder-led to structured, metric-driven GTM."],
      ["data-ai", "Data & AI", "Data platform, ML, and applied AI in product.", "Ship model-in-the-loop features across the top 3 workflows."],
      ["customer", "Customer Success & Retention", "Onboarding, adoption, expansion, and renewal.", "Instrument health scores + build an expansion playbook."],
      ["leadership", "Leadership & Scaling", "Leadership depth for the next stage of scale.", "Hire ahead of scale in 2 exec seats + build manager capability."],
      ["enabling", "People & Enabling Functions", "HR, finance, and business operations.", "Build skills-based workforce planning + tighten spend discipline."]
    ]),
    signal_keywords: ["ARR", "NRR", "CAC", "PLG", "developer experience"],
    value_levers: mkLevers([
      ["New ARR / bookings", "Structured GTM, sales productivity, pricing & packaging", "gtm"],
      ["Net revenue retention", "Onboarding, adoption instrumentation, expansion playbook", "customer"],
      ["R&D / engineering cost", "Platform team model, cycle-time discipline, product management", "product-eng"],
      ["AI & infrastructure cost", "Data platform economics, model serving, applied AI in product", "data-ai"],
      ["Leadership cost of scale", "Exec bench ahead of scale, manager capability", "leadership"],
      ["G&A / enabling cost", "Skills-based workforce planning, spend discipline, business operations", "enabling"]
    ])
  },
  {
    industry_id: "healthcare",
    display_name: "Healthcare & Life Sciences",
    description: "Providers, payers, pharma, and medtech.",
    clusters: mkClusters([
      ["clinical", "Clinical / Scientific Excellence", "Quality of care or science at the core of the mission.", "Standardise clinical pathways + close variation in outcomes."],
      ["access", "Patient / Customer Access", "Access, experience, and omnichannel engagement.", "Digitise front-door access + reduce time-to-treatment."],
      ["data-ai", "Data, AI & Digital Health", "Interoperable data, analytics, and applied AI.", "Build the interoperable data layer + scale 2 proven AI use cases."],
      ["regulatory", "Regulatory & Quality", "GxP, safety, accreditation, and compliance.", "Automate quality management + strengthen audit readiness."],
      ["workforce", "Clinical Workforce & Leadership", "Talent supply, retention, and leadership depth.", "Fix the retention hotspots + build clinical leadership pipeline."],
      ["enabling", "Enabling Functions", "HR, finance, supply chain, and shared services.", "Digitise supply chain + build workforce analytics."]
    ]),
    signal_keywords: ["patient outcomes", "value-based care", "FDA", "interoperability", "clinical trials"],
    value_levers: mkLevers([
      ["Reimbursement & payer mix", "Access design, coding & documentation, payer negotiation", "access"],
      ["Cost of clinical variation", "Standardised pathways, outcome measurement, clinical governance", "clinical"],
      ["Workforce cost & agency spend", "Retention, rostering, clinical leadership pipeline", "workforce"],
      ["Digital & data investment", "Interoperable data layer, analytics, applied AI in care", "data-ai"],
      ["Regulatory & quality cost", "Automated quality management, audit readiness, GxP discipline", "regulatory"],
      ["Supply chain & enabling cost", "Digitised supply chain, procurement, shared services", "enabling"]
    ])
  },
  {
    industry_id: "manufacturing",
    display_name: "Manufacturing & Industrials",
    description: "Discrete, process, aerospace, and defence manufacturing.",
    clusters: mkClusters([
      ["operations", "Manufacturing Operations", "Plant performance, lean systems, and asset reliability.", "Deploy the production system to all plants + lift OEE."],
      ["supply", "Supply Chain Resilience", "Planning, sourcing, logistics, and inventory.", "Build n-tier visibility + dual-source critical components."],
      ["digital", "Industry 4.0 / Digital", "IIoT, digital twin, and factory analytics.", "Scale the top 3 proven use cases beyond lighthouse plants."],
      ["commercial", "Commercial & Aftermarket", "Sales, pricing, service, and aftermarket growth.", "Monetise aftermarket services + professionalise pricing."],
      ["safety", "Safety, Quality & Sustainability", "HSE performance, quality systems, and ESG.", "Move safety from compliance to embedded culture."],
      ["people", "Workforce & Leadership", "Frontline skills, technical talent, and leadership.", "Build technical skills academies + succession for plant leaders."]
    ]),
    signal_keywords: ["OEE", "supply chain disruption", "IIoT", "decarbonisation", "safety incidents"],
    value_levers: mkLevers([
      ["Price realisation & aftermarket revenue", "Pricing discipline, service & aftermarket commercialisation", "commercial"],
      ["Plant productivity (OEE)", "Production system deployment, lean, asset reliability", "operations"],
      ["Materials & supply cost", "n-tier visibility, dual sourcing, planning & inventory discipline", "supply"],
      ["Industry 4.0 investment", "IIoT, digital twin, factory analytics at scale", "digital"],
      ["Safety, quality & ESG cost", "Embedded safety culture, quality systems, decarbonisation delivery", "safety"],
      ["Workforce cost & technical skills", "Skills academies, frontline capability, plant-leader succession", "people"]
    ])
  },
  {
    industry_id: "public-sector",
    display_name: "Public Sector & Non-Profit",
    description: "Government agencies, NGOs, education, and defence.",
    clusters: mkClusters([
      ["mission", "Mission Delivery", "The core public service or programme outcomes.", "Focus resources on highest-impact programmes + measure outcomes."],
      ["citizen", "Citizen / Beneficiary Experience", "Service access, digital channels, and trust.", "Digitise top 5 citizen journeys end-to-end."],
      ["digital", "Digital, Data & AI", "Data sharing, platforms, and responsible AI.", "Establish the data-sharing backbone + responsible-AI guardrails."],
      ["policy", "Policy & Regulatory Capability", "Policy design, evaluation, and regulatory delivery.", "Build evaluation muscle + close the policy-to-delivery gap."],
      ["workforce", "Workforce & Leadership", "Public-service talent, skills, and leadership depth.", "Compete for digital talent + build leadership mobility."],
      ["enabling", "Corporate & Enabling", "Finance, procurement, HR, and shared services.", "Modernise procurement + consolidate shared services."]
    ]),
    signal_keywords: ["digital government", "service standard", "budget cycle", "workforce attrition"],
    value_levers: mkLevers([
      ["Programme outcome per dollar", "Outcome measurement, prioritisation, delivery management", "mission"],
      ["Cost to serve the citizen", "End-to-end journey digitisation, channel shift, service design", "citizen"],
      ["Digital & data investment", "Data-sharing backbone, platforms, responsible-AI guardrails", "digital"],
      ["Policy & regulatory delivery cost", "Policy design, evaluation muscle, regulatory operations", "policy"],
      ["Workforce cost & capability", "Digital talent competitiveness, mobility, leadership depth", "workforce"],
      ["Corporate & procurement cost", "Procurement modernisation, shared services consolidation", "enabling"]
    ])
  }
];

/* ============================================================
   Fictional demo dataset — "Meridian Group" (illustrative only).
   A made-up aviation-services conglomerate used to demonstrate
   the full feature set, including momentum and delta analysis.
   ============================================================ */

function demoCell(level, status, rationale, intervention, items, evidence, leading, watch) {
  return {
    level, status, rationale, intervention,
    items: items || [],
    evidence: evidence || [],
    leading: leading || [],
    watch: watch || [],
    history: [],
    last_updated: "2026-07-01T09:00:00Z",
    updated_by: "Demo data"
  };
}

const DEMO_STATE = {
  schema: 1,
  orgName: "Meridian Group (fictional demo)",
  actor: "You",
  industry_id: "aviation-logistics",
  industry_name: "Aviation, Logistics & Transportation",
  lenses: JSON.parse(JSON.stringify(DEFAULT_LENSES)),
  rubric: JSON.parse(JSON.stringify(DEFAULT_RUBRIC)),
  patterns: [
    { num: 1, title: "Safety culture is enterprise priority #1", body: "Safety engagement sits 5 points below the high-performance norm with rising incident severity. Policy and systems launched — but culture, not policy, is the fulcrum." },
    { num: 2, title: "From assembly to activation", body: "No cluster sits at Level 1 any more. The group has moved from building structures and hiring leaders to scaling live systems. The agenda is now execution velocity." },
    { num: 3, title: "Capital scarcity is the binding constraint", body: "Many opportunities, finite capital. Disciplined allocation (strategic fit → returns → affordability → risk) forces sharp prioritisation across all six clusters." }
  ],
  clusters: [
    {
      id: "gateway", no: 1, name: "Gateway / Hub Services",
      desc: "Cargo, ground handling, and hub-of-the-future innovation.",
      priority_move: "Scale hub-of-the-future globally + close the safety-culture gap urgently.",
      cells: {
        Structure: demoCell(4, "Reinforced structure", "Deputy CEO appointed; three regional CEOs plus a global commercial architecture in place.", "Sustain and extend the structure to hub-of-the-future scale.", ["Deputy CEO role created", "3 regional CEOs appointed", "Global commercial architecture live"], [{ label: "Org announcement Q1", note: "Leadership structure confirmed" }], [{ name: "Regional handover completion", signal: "improving" }]),
        People: demoCell(3, "Progressing bench", "94% contract renewal; two flagship-airline wins; specialist forwarder muscle still building.", "Acquire specialist forwarder and product-management talent.", ["94% renewal rate", "2 flagship wins", "Forwarder capability in build"], [{ label: "Workforce file Q2", note: "Bench-depth analysis" }], [{ name: "Specialist hiring funnel", signal: "improving" }]),
        Process: demoCell(4, "Live and scaling", "Computer-vision cargo readback at 96% accuracy; ops-assist tooling delivering +10–15% productivity across live stations.", "Scale the digital hub playbook to all regions.", ["CV readback 96% accuracy", "+10–15% productivity", "6 systems live"], [{ label: "Ops dashboard Q2", note: "Productivity metrics" }], [{ name: "Station rollout rate", signal: "improving" }]),
        Culture: demoCell(2, "Safety concern", "Safety engagement 5 points below the high-performance norm; serious-incident count rising; regional trust gap persists in the Americas.", "Move safety from policy to embedded culture.", ["Safety −5 vs norm", "Incident severity rising", "Americas trust gap"], [{ label: "Engagement survey 2026", note: "Safety category detail" }], [{ name: "Near-miss reporting rate", signal: "improving" }, { name: "Americas engagement pulse", signal: "declining" }], ["Near-miss reporting rate falls for 2 consecutive months → flip trajectory down and escalate", "Americas pulse below 80 at next quarterly check → re-score Culture"])
      }
    },
    {
      id: "food", no: 2, name: "Food & Catering Solutions",
      desc: "Aviation catering and adjacent large-scale food manufacturing.",
      priority_move: "Monetise waste-intelligence platform + arrest the cultural decline.",
      cells: {
        Structure: demoCell(4, "Strong structure", "New divisional CEO transition confirmed; mature three-tier model operating across six geographies.", "Sustain.", ["CEO transition confirmed", "3-tier model, 6 geographies"], [{ label: "Org announcement Q2", note: "" }], []),
        People: demoCell(4, "Deep bench", "Two major account wins; deep culinary and food-tech talent distributed globally.", "Sustain and rotate top talent across regions.", ["2 major wins", "Distributed culinary bench"], [{ label: "Talent review Q2", note: "" }], []),
        Process: demoCell(4, "AI-enabled supply chain", "AI-powered supply-chain control tower live; flagship facility at 32K meals/day; waste-to-value pilot operational.", "Monetise waste intelligence at network scale.", ["Control tower live", "32K meals/day", "Waste-to-value pilot"], [{ label: "Ops review Q2", note: "" }], [{ name: "Waste-to-value revenue", signal: "improving" }]),
        Culture: demoCell(2, "Declining signals", "Engagement −2, integrity −4, excellence −4 versus prior year; high pride in innovation but mixed frontline signals.", "Diagnose the root cause and reset.", ["Engagement −2", "Integrity −4", "Excellence −4"], [{ label: "Engagement survey 2026", note: "Divisional cut" }], [{ name: "Frontline pulse trend", signal: "declining" }])
      }
    },
    {
      id: "tdx", no: 3, name: "Technology, Data & AI",
      desc: "Operational excellence, technology, and data & AI as one discipline.",
      priority_move: "Scale the digital core + drive data standardisation + AI CoE globally.",
      cells: {
        Structure: demoCell(4, "Unified discipline", "Chief Digital Officer in place; tech, data and operational excellence consolidated as one discipline; AI CoE framework live.", "Sustain and scale the AI Centre of Excellence.", ["CDO appointed", "One unified discipline", "AI CoE live"], [{ label: "Operating model paper", note: "" }], []),
        People: demoCell(3, "Building bench", "Key AI capabilities acquired via build/borrow/buy; engineering bench under construction.", "Continue aggressive acquisition and global upskilling.", ["Build/borrow/buy running", "Engineering bench in build"], [{ label: "Workforce file Q2", note: "" }], [{ name: "AI-skilled headcount", signal: "improving" }]),
        Process: demoCell(3, "In build & scaling", "Core data programme started; ERP, CRM and planning systems commenced; managed-services deal approved.", "Complete data standardisation as priority #1.", ["Data programme started", "ERP/CRM commenced"], [{ label: "Programme board pack", note: "" }], [{ name: "Data-standardisation milestones", signal: "improving" }]),
        Culture: demoCell(3, "Mindset shifting", "AI upskilling curriculum live; growth-mindset campaign running; innovation permission still uneven.", "Unblock innovation permission at pace.", ["AI upskilling live", "Growth-mindset campaign"], [{ label: "Engagement survey 2026", note: "Growth category" }], [{ name: "Idea-to-pilot cycle time", signal: "stable" }])
      }
    },
    {
      id: "commercial", no: 4, name: "Commercial Leadership",
      desc: "Global accounts, pricing, bid management, and customer value.",
      priority_move: "Fill the commercial bench + activate global accounts + per-country growth plans.",
      cells: {
        Structure: demoCell(4, "Architecture defined", "Chief Commercial Officer in place with a full six-part commercial architecture designed.", "Complete staffing at pace.", ["CCO appointed", "6-part architecture designed"], [{ label: "Org announcement Q1", note: "" }], []),
        People: demoCell(2, "Bench gaps", "Structure defined but pricing, revenue management, and bid-solution architect roles not yet visibly staffed.", "Acquire pricing, RevOps, and bid architects urgently.", ["Pricing roles unfilled", "RevOps gap", "Bid architects missing"], [{ label: "Workforce file Q2", note: "Open-roles report" }], [{ name: "Offer-acceptance rate", signal: "stable" }], ["Fewer than 3 specialist offers accepted by end of quarter → bench gap persists, hold L2 and flag to board"]),
        Process: demoCell(3, "In rollout", "CRM programme commenced; contract-lifecycle system underway; multi-year EBITDA uplift targeted.", "Complete the CRM + CPQ + CLM stack.", ["CRM commenced", "CLM underway"], [{ label: "Programme board pack", note: "" }], [{ name: "CRM adoption rate", signal: "improving" }], ["CRM adoption below 60% at 90 days post-launch → flip trajectory down (adoption gap predicts stall)"]),
        Culture: demoCell(3, "Shift underway", "Brand architecture rolling out; commercial mindset shift underway; regional trust variance remains.", "Anchor the commercial narrative + rebuild regional trust.", ["Brand rollout live", "Regional trust variance"], [{ label: "Engagement survey 2026", note: "Regional cut" }], [{ name: "Cross-sell pipeline", signal: "improving" }])
      }
    },
    {
      id: "leadership", no: 5, name: "Enterprise Leadership",
      desc: "Leadership bench, succession, and organisational effectiveness.",
      priority_move: "Scale leadership development globally + close the bottom-quintile long tail.",
      cells: {
        Structure: demoCell(4, "Functionalised", "Global corporate functions functionalised; enterprise leadership seats filled.", "Sustain + build OD/change specialist capability.", ["Functions functionalised", "Leadership seats filled"], [{ label: "Operating model paper", note: "" }], []),
        People: demoCell(4, "Exceptional bench", "90%+ of top-two leadership tiers have internal successors ready within 0–3 years; top-talent density within norm.", "Sustain + close the 20% leadership long tail.", ["90%+ succession cover", "Top-talent density in norm"], [{ label: "Talent review Q2", note: "Succession data" }], [{ name: "Successor readiness drift", signal: "stable" }]),
        Process: demoCell(3, "Frameworks live", "Group balanced scorecard live for the top 450 leaders; global governance matrix operating.", "Establish an enterprise PMO + capital-allocation discipline.", ["Scorecard live for top 450", "Governance matrix live"], [{ label: "Programme board pack", note: "" }], []),
        Culture: demoCell(3, "Improving", "Leadership category +1 versus prior year; a 20% long tail of leaders scores at or below threshold; behaviour standards codified.", "Close the bottom quintile + embed non-negotiable behaviours.", ["Leadership +1 YoY", "20% long tail"], [{ label: "Engagement survey 2026", note: "Leadership category" }], [{ name: "Long-tail coaching completion", signal: "improving" }])
      }
    },
    {
      id: "enabling", no: 6, name: "Human Capital & Enabling",
      desc: "Future-ready HR, finance, and support capabilities.",
      priority_move: "Build people analytics + activate the engagement framework at scale.",
      cells: {
        Structure: demoCell(4, "Functionalised", "CHRO in place; fully functionalised human-capital organisation.", "Add a people-analytics function.", ["CHRO in place", "HC functionalised"], [{ label: "Org announcement Q1", note: "" }], []),
        People: demoCell(3, "Specialist gaps", "Key HC capabilities acquired via build/borrow/buy; people-analytics function still not visible.", "Build people analytics + specialist talent-acquisition capability.", ["Build/borrow/buy running", "People-analytics gap"], [{ label: "Workforce file Q2", note: "" }], [{ name: "Analytics hiring funnel", signal: "improving" }]),
        Process: demoCell(3, "Progressive rollout", "HRIS rollout in progress across regions; global data alignment for performance, goals, and learning underway.", "Complete HRIS + build the data foundation for people analytics.", ["HRIS rollout in progress", "Global data alignment underway"], [{ label: "Programme board pack", note: "" }], [{ name: "HRIS milestone velocity", signal: "stable" }]),
        Culture: demoCell(3, "Values embedded", "People values embedded; global town halls running; engagement framework live.", "Activate the engagement framework at scale + own the remedy first.", ["Values embedded", "Town halls running"], [{ label: "Engagement survey 2026", note: "" }], [])
      }
    }
  ],
  versions: [],
  changeLog: [],
  currentVersion: "v1.1 (working)"
};

/* ---- Demo roles (fictional) --------------------------------------
   Shape follows the v4.4 two-axis rubric — three criteria each:
   axisA = [consequence, scarcity, trend] drives the Criticality Index,
   tki = [time, locked-in-heads, relationships] drives Tacit-Knowledge
   Intensity, and the pair routes the role to
   Critical / Dual-critical / Specialist / Standard.                   */
function demoRole(id, title, status, a, t, note) {
  return {
    id: id, title: title, status: status,
    axisA: { consequence: a[0], scarcity: a[1], trend: a[2] },
    tki: { time: t[0], locked: t[1], relationship: t[2] },
    note: note || ""
  };
}

const DEMO_ROLES = {
  gateway: [
    demoRole("r-gw1", "Regional VP Cargo", "exists", [4.5, 4, 4], [4, 3.5, 5], "Owns regional cargo P&L and trade-lane strategy."),
    demoRole("r-gw2", "Cargo & Pharma Manager (cold-chain certified)", "exists", [4.5, 5, 4], [5, 4.5, 4], "Certification is a contract gatekeeper for the highest-margin lane."),
    demoRole("r-gw3", "Load Control / Weight & Balance Officer", "exists", [3.5, 3, 1], [5, 4, 3], "Safety-critical loading judgement; years to master."),
    demoRole("r-gw4", "Hub Duty Controller (disruption)", "thin", [3.5, 3, 2], [5, 4.5, 4], "Real-time judgement across the whole operation; pattern recognition built over years.")
  ],
  food: [
    demoRole("r-fd1", "Executive Chef — Culinary Design", "exists", [3, 4, 3], [5, 4.5, 5], "Customer-specific palate calibration; brand-defining and hard to codify."),
    demoRole("r-fd2", "Food Safety & Quality Lead", "exists", [4, 3, 2], [4, 3, 3], "Licence-to-operate role across all facilities.")
  ],
  tdx: [
    demoRole("r-tx1", "Head, Analytics & AI", "thin", [4.5, 5, 5], [3, 2.5, 2], "Enabler of the workforce-optimisation programme — the largest in-year margin lever."),
    demoRole("r-tx2", "Head, Data Engineering & Platform", "thin", [4.5, 5, 5], [3, 2.5, 2], "The data spine every commercial and ops decision rides on."),
    demoRole("r-tx3", "Core-system super-user", "exists", [3, 2, 1], [4, 5, 3], "Undocumented workarounds live in a few heads; continuity risk."),
    demoRole("r-tx4", "People Analytics & Workforce Planning Lead", "absent", [3.5, 4, 5], [3, 2.5, 2], "Engine for the staff-cost lever and peak-coverage productivity.")
  ],
  commercial: [
    demoRole("r-cm1", "Head of Pricing / Revenue Management", "absent", [4.5, 5, 4], [3, 2.5, 2], "The scarce technical keystone; without it pricing fragments across sales, finance and ops."),
    demoRole("r-cm2", "Global Head, Commercial Excellence", "absent", [4.5, 4, 4], [3, 3, 3], "No enterprise owner of win-rate, renewal and pricing discipline."),
    demoRole("r-cm3", "Bid & Solutions Architect", "absent", [3.5, 5, 4], [4, 3, 3], "Live bid economics — hard-to-fake technical depth."),
    demoRole("r-cm4", "VP Global Account Management", "exists", [4, 4, 4], [4, 3, 5], "Converts network breadth into wallet share; renewal cliffs are the real margin.")
  ],
  leadership: [
    demoRole("r-ld1", "Regional Managing Director", "exists", [4.5, 4, 3], [4, 3, 5], "Owns regional P&L, service reliability and renewals."),
    demoRole("r-ld2", "Station Head / General Manager", "exists", [3.5, 3, 2], [4, 3.5, 5], "Airport-authority and union relationships built over years."),
    demoRole("r-ld3", "M&A / Integration Lead", "absent", [4, 4, 3], [3, 3.5, 3], "Value leaks fastest at integration; protects deal synergies.")
  ],
  enabling: [
    demoRole("r-en1", "Organisation Design & Change Lead", "absent", [3.5, 3, 4], [3, 3, 4], "The adoption layer that makes major programmes land at the frontline."),
    demoRole("r-en2", "Head of Talent Acquisition — specialist hiring", "thin", [3, 3, 3], [3, 2, 3], "Feeds every acquire-first gap on the register.")
  ]
};

/* ---- Demo value chain (fictional) — follow the money -------------- */
const DEMO_VALUE_CHAIN = {
  currency: "$",
  revenue: "6.35B",
  as_of: "FY2026",
  stages: [
    { key: "demand", label: "Demand owner", note: "Airlines · Forwarders · E-commerce · Government" },
    { key: "platform", label: "Platform", note: "Gateway + Food Solutions · 225+ stations · 27 countries" },
    { key: "billing", label: "Billing unit", note: "Per tonne · per turn · per meal · per contract" },
    { key: "cost", label: "Cost consumption", note: "People 54% · Assets · Materials · Capital" },
    { key: "value", label: "Value created", note: "Operating profit → PATMI → ROE" }
  ],
  levers: [
    { id: "lv1", name: "Revenue quality", figure: "$6,345M · +9%", share_pct: 22, capability: "Commercial operating model, pricing & revenue management, bid architecture, global key accounts", pillar: "Revenue > $8B by FY29", cluster_id: "commercial" },
    { id: "lv2", name: "Staff-cost productivity", figure: "$3,425M · ~54% of revenue", share_pct: 30, capability: "AI workforce optimisation, predictive rostering, job redesign, workforce analytics", pillar: "20%+ EBITDA", cluster_id: "tdx" },
    { id: "lv3", name: "Food input & materials", figure: "$574M", share_pct: 10, capability: "Culinary innovation, food technology, procurement, waste intelligence", pillar: "Regional food leader", cluster_id: "food" },
    { id: "lv4", name: "Assets & capital", figure: "$603M · capex ~5%", share_pct: 14, capability: "Hub development & automation engineering, asset management, capital-allocation governance", pillar: "ROE 15%+", cluster_id: "gateway" },
    { id: "lv5", name: "Synergy & integration", figure: "$696M subcontracting", share_pct: 12, capability: "M&A integration leadership, PMO & benefits realisation, shared-services automation", pillar: "One-company value capture", cluster_id: "leadership" },
    { id: "lv6", name: "Licence to operate", figure: "Enterprise priority #1", share_pct: 7, capability: "Safety & HSSE leadership, security, quality and compliance", pillar: "Condition of award", cluster_id: "gateway" },
    { id: "lv7", name: "People & enabling cost base", figure: "Corporate functions", share_pct: 5, capability: "People analytics, HRIS, procurement, shared services", pillar: "Enabling efficiency", cluster_id: "enabling" }
  ]
};

/* A prior snapshot so momentum, trajectory, and delta views demo well. */
const DEMO_PRIOR_LEVELS = {
  gateway: { Structure: 3, People: 3, Process: 3, Culture: 2 },
  food: { Structure: 4, People: 4, Process: 3, Culture: 3 },
  tdx: { Structure: 3, People: 2, Process: 2, Culture: 3 },
  commercial: { Structure: 3, People: 2, Process: 2, Culture: 2 },
  leadership: { Structure: 4, People: 4, Process: 3, Culture: 3 },
  enabling: { Structure: 4, People: 3, Process: 2, Culture: 3 }
};

/* ---- Demo workflow layer (fictional) ------------------------------
   Stage 0 charter, evidence grades, estimated amounts at stake and a
   pilot shortlist, so every stage of the journey has something to show.
   All of it is invented for "Meridian Group". */
const DEMO_STAKES = { lv1: 120, lv2: 160, lv3: 50, lv4: 70, lv5: 60, lv6: 35, lv7: 25 };
const DEMO_GRADES = {
  gateway: { Structure: "confirmed", People: "indicated", Process: "confirmed", Culture: "confirmed" },
  food: { Structure: "confirmed", People: "indicated", Process: "confirmed", Culture: "indicated" },
  tdx: { Structure: "confirmed", People: "indicated", Process: "indicated", Culture: "hypothesis" },
  commercial: { Structure: "confirmed", People: "confirmed", Process: "indicated", Culture: "hypothesis" },
  leadership: { Structure: "confirmed", People: "confirmed", Process: "indicated", Culture: "indicated" },
  enabling: { Structure: "confirmed", People: "indicated", Process: "indicated", Culture: "hypothesis" }
};
const DEMO_STAGES = {
  "VS-01": { seq: 3, list: [
    { ref: "ST-1", name: "Request and qualify", starts_when: "The customer asks to renew", ends_when: "The renewal is qualified" },
    { ref: "ST-2", name: "Price and approve", starts_when: "The bid pack is ready", ends_when: "The price is approved" },
    { ref: "ST-3", name: "Offer and sign", starts_when: "The offer is sent", ends_when: "The contract is signed" }] },
  "VS-02": { seq: 3, list: [
    { ref: "ST-1", name: "Forecast demand", starts_when: "", ends_when: "" },
    { ref: "ST-2", name: "Build the roster", starts_when: "", ends_when: "" },
    { ref: "ST-3", name: "Cover the shift", starts_when: "", ends_when: "" }] }
};
const DEMO_PILOTS = {
  commercial: { decision: "pilot", name: "Bid to contract renewal", kpi: "Win rate on renewals; days from bid request to signed contract", reason: "Largest weak-and-owned exposure; three anchor seats absent." },
  tdx: { decision: "pilot", name: "Roster to shift cover", kpi: "Overtime and agency hours per 1,000 handled units", reason: "Carries the largest lever; rollout under way, bench thin." },
  gateway: { decision: "later", reason: "Process already Established; revisit once the safety-culture work reports." },
  food: { decision: "later", reason: "Culture decline needs diagnosis before a process pilot would hold." },
  leadership: { decision: "out", reason: "Strong and steady; no process pilot needed this cycle." },
  enabling: { decision: "out", reason: "Small economic weight; covered by the HRIS programme." }
};
function demoCharter() {
  const ch = defaultCharter();
  ch.engagementKey = "MERIDIAN";
  ch.sponsor = "Group Chief Executive (fictional)";
  ch.scope = "Whole group, six capability clusters";
  ch.thesis = {
    serve: "Airlines, freight forwarders and food-service customers who need reliable turnarounds at scale.",
    outcome: "Aircraft and cargo that leave on time, safely, with nothing left behind.",
    profit: "Paid per unit handled; margin comes from labour productivity and renewal pricing.",
    moat: "Licences, network breadth and judgement built over years in safety-critical work.",
    scale: "Each new station is cheaper to bring up once the operating routines are standard."
  };
  ch.principles = [
    { text: "Decisions are made at the station, by one named role.", refute: "Event records showing a different role deciding in more than one case in five." },
    { text: "Standard work is written once and run everywhere.", refute: "Three or more routes for the same step across shifts." },
    { text: "AI takes the rule-based work; people keep the judgement.", refute: "An automated step that still needs a person to correct it most days." },
    { text: "Capability is built ahead of growth, not after it.", refute: "Anchor seats still absent two cycles after a growth decision." }
  ];
  ch.decisions.forEach((d, i) => {
    d.owner = ["Group Chief Executive", "Divisional CEO", "Pilot steering group", "Pilot steering group", "Group executive committee", "Group executive committee"][i];
  });
  ch.decisions[0].status = "decided"; ch.decisions[0].date = "2026-03-15T09:00:00Z";
  ch.lockedAt = "2026-03-15T09:00:00Z"; ch.lockedBy = "Demo data";
  return ch;
}

function buildDemoState() {
  const s = JSON.parse(JSON.stringify(DEMO_STATE));
  s.valueChain = JSON.parse(JSON.stringify(DEMO_VALUE_CHAIN));
  s.valueChain.value_unit = "m";
  s.valueChain.levers.forEach(l => { l.value_at_stake = DEMO_STAKES[l.id]; l.validated = false; });
  s.unit = "capability";
  s.charter = demoCharter();
  s.pilots = JSON.parse(JSON.stringify(DEMO_PILOTS));
  /* Stages of the two piloted value streams (CC1; fictional). */
  s.vsStages = JSON.parse(JSON.stringify(DEMO_STAGES));
  s.clusters.forEach(cl => Object.keys(cl.cells).forEach(lk => { cl.cells[lk].grade = (DEMO_GRADES[cl.id] || {})[lk] || ""; }));
  s.clusters.forEach(cl => { cl.roles = JSON.parse(JSON.stringify(DEMO_ROLES[cl.id] || [])); });
  // Build the prior version snapshot (v1.0, one quarter earlier)
  const prior = JSON.parse(JSON.stringify(s.clusters));
  prior.forEach(cl => {
    Object.keys(cl.cells).forEach(lk => {
      const pl = (DEMO_PRIOR_LEVELS[cl.id] || {})[lk];
      if (pl) {
        cl.cells[lk].level = pl;
        if (pl < s.clusters.find(c => c.id === cl.id).cells[lk].level) {
          cl.cells[lk].status = "Earlier stage";
          cl.cells[lk].rationale = "Position one quarter earlier, before the current recalibration.";
        }
      }
    });
  });
  s.versions = [{
    version: "v1.0",
    label: "Q1 2026 baseline (demo)",
    savedAt: "2026-04-01T09:00:00Z",
    snapshot: { clusters: prior, patterns: JSON.parse(JSON.stringify(s.patterns)) }
  }];
  return s;
}

/* ============================================================
   Demo countries — FICTIONAL, like everything else in the demo.
   The Meridian demo is "Arden"; these two are built from its frame
   so the country comparison and the EXCO readout can be seen full.
   Lens order in `levels`: Structure, People, Process, Culture.
   A null row is left unscored on purpose, to show how that reads.
   ============================================================ */
const DEMO_HOME_COUNTRY = "Arden";
const DEMO_COUNTRIES = [
  { country: "Belmar", code: "BE", scale: 0.45, pilots: { commercial: "pilot" },
    levels: { gateway: [3, 3, 2, 2], food: [4, 3, 4, 3], tdx: [2, 2, 2, 3], commercial: [3, 3, 3, 3], leadership: [3, 3, 3, 3], enabling: [3, 2, 3, 3] },
    roles: { "r-gw4": "absent", "r-tx1": "absent", "r-tx2": "absent", "r-tx4": "absent", "r-cm1": "exists", "r-cm2": "absent", "r-cm3": "thin", "r-ld3": "absent", "r-en1": "absent", "r-en2": "exists" } },
  { country: "Caldera", code: "CA", scale: 0.3,
    levels: { gateway: [4, 2, 2, 3], food: [3, 3, 3, 3], tdx: [3, 2, 2, 2], commercial: [2, 2, 2, 3], leadership: [4, 3, 3, 3], enabling: null },
    roles: { "r-gw2": "thin", "r-gw4": "exists", "r-tx1": "thin", "r-tx2": "absent", "r-tx4": "absent", "r-cm1": "absent", "r-cm2": "absent", "r-cm3": "absent", "r-cm4": "thin", "r-ld3": "absent" } }
];
const DEMO_LEVEL_WORD = ["", "Not in place", "Early", "Taking hold", "Established"];

function buildDemoCountry(home, spec) {
  const s = frameCopy(home, spec.country, spec.code);
  const lensKeys = s.lenses.map(l => l.key);
  s.clusters.forEach(cl => {
    const lv = spec.levels[cl.id];
    if (lv) lensKeys.forEach((lk, i) => {
      Object.assign(cl.cells[lk], {
        level: lv[i], status: DEMO_LEVEL_WORD[lv[i]], grade: "indicated",
        rationale: "Fictional demo position for " + spec.country + ".",
        evidence: [{ label: spec.country + " country review 2026 (demo)", note: "" }],
        last_updated: "2026-07-01T09:00:00Z", updated_by: "Demo data"
      });
    });
    (cl.roles || []).forEach(r => {
      /* Roles in the unscored cluster stay "to confirm". */
      if (!lv) return;
      r.status = spec.roles[r.id] || "exists"; delete r.unconfirmed;
    });
  });
  const homeLevers = (home.valueChain || {}).levers || [];
  s.valueChain.as_of = "FY2026";
  s.valueChain.levers.forEach(l => {
    const h = homeLevers.find(x => x.id === l.id) || {};
    l.share_pct = h.share_pct || 0;
    if (typeof h.value_at_stake === "number") l.value_at_stake = Math.round(h.value_at_stake * spec.scale);
  });
  /* The same value stream, piloted here too: it keeps the frame's ID. */
  Object.keys(spec.pilots || {}).forEach(cid => {
    const known = (s.pilotRefs || {})[cid] || {};
    s.pilots[cid] = { decision: spec.pilots[cid], reason: "", name: known.name || "", kpi: known.kpi || "" };
  });
  s.returns = demoReturns(spec.country);
  s.economics = demoEconomics(spec.country);
  s.sops = demoSops(spec.country);
  s.processFacts = demoProcessFacts(spec.country);
  s.dataFacts = demoDataFacts(spec.country);
  s.typedDecisions = demoDecisions(spec.country);
  s.roleFamilies = demoFamilies(spec.country);
  return s;
}

/* Findings as the other three apps would send them back (fictional). */
const DEMO_RETURNS = {
  Arden: [
    { source_app: "process-map-studio", findings: [
      { ref: "X1", kind: "discrepancy", grade: "confirmed", figure: "6 days (median delay)", relates_to: ["VS-01", "CAP-04", "CAP-04.Process"],
        topic: "decision_right", on_paper: "Commercial lead", decided_by: "Regional finance controller", accountable: "Commercial lead",
        title: "Renewal pricing is decided by the regional finance controller, not the commercial lead named in the policy",
        detail: "Types: Different role. Impact: adds about six working days to each renewal. Verdict: Risky drift.", source_note: "Rests on 2 documents, 5 interviews." },
      { ref: "X2", kind: "discrepancy", topic: "way_of_working", grade: "indicated", figure: "11 of 14 bids", relates_to: ["VS-01", "CAP-04", "CAP-04.Process"],
        title: "Bid packs are rebuilt for each customer instead of reused",
        detail: "Types: Rework. Impact: slower bids, inconsistent terms. Verdict: Unexplained.", source_note: "Rests on 3 interviews." },
      { ref: "I1", kind: "intent", grade: "indicated", figure: "90 days", relates_to: ["VS-01", "CAP-04"],
        title: "Renewal offers reach the customer 90 days before expiry", detail: "Not met.", source_note: "Quoted from a policy or charter; compared with the published map." },
      { ref: "S-06", kind: "knowledge_risk", grade: "indicated", figure: "", relates_to: ["VS-01", "CAP-04", "CAP-04.People"],
        title: "Knowledge risk at Build the solution design", detail: "Only two people can price a multi-station contract.", source_note: "Recorded at role level for step S-06." },
      { ref: "H1", kind: "hypothesis_verdict", grade: "confirmed", figure: "", relates_to: ["VS-01", "CAP-04"],
        title: "Renewals slip because pricing authority sits outside the commercial team", detail: "Supported. Behind it: X1.", source_note: "The owner's verdict, resting on X1." }
    ] },
    { source_app: "org-modeling", findings: [
      { ref: "baseline.layers", kind: "structural_baseline", topic: "role_presence", grade: "confirmed", figure: "5 layers", relates_to: ["CAP-05.Structure"],
        title: "Layers in the reporting chain (Arden)", detail: "Counted from who reports to whom. The design criterion allows five, so Arden is at the limit.", source_note: "Computed from the uploaded org file (1,240 people in Arden)",
        metrics: { headcount: 1240, managers: 118, manager_ratio_pct: 9.5, layers: 5, median_span: 8, spans_within: 71, spans_below: 39, spans_above: 8, single_report_managers: 12, health_score: 68, total_cost: 52800000 } },
      { ref: "RL-011", kind: "role_reason", topic: "role_reason", reason_class: "inherited", grade: "indicated", figure: "0 people", relates_to: ["RL-011", "CAP-04", "CAP-04.People"],
        title: "Why Head of Pricing / Revenue Management is absent in Arden", detail: "Created for the 2024 tender season and never filled. The seat is on the chart; the work is done by finance.", source_note: "Stated in two interviews; headcount from the uploaded org file." }
    ] },
    { source_app: "ai-org-advisory-workbench", findings: [
      { ref: "RL-013", kind: "role_impact", grade: "indicated", figure: "", relates_to: ["CAP-04.People"],
        title: "Bid & Solutions Architect: what changes", detail: "Assembly of the bid pack can be automated with review; solution judgement stays with the role.", source_note: "From the task analysis." },
      { ref: "RL-014", kind: "capacity", grade: "hypothesis", figure: "0.3 FTE", relates_to: ["CAP-04.People"],
        title: "VP Global Account Management: capacity freed (estimate)", detail: "Reporting tasks reduced; not yet validated with the role holder.", source_note: "An estimate from the task analysis." }
    ] }
  ],
  Belmar: [
    { source_app: "process-map-studio", findings: [
      { ref: "X1", kind: "discrepancy", topic: "decision_right", grade: "confirmed", figure: "3 of 10 turns observed", relates_to: ["CAP-01", "CAP-01.Process"],
        on_paper: "Certified load controller", decided_by: "Shift supervisor", accountable: "Certified load controller",
        title: "Load plans are signed off by the shift supervisor, not the certified load controller",
        detail: "Types: Different role, Skipped check. Impact: safety exposure on wide-body turns. Verdict: Risky drift.", source_note: "Rests on 1 document, 4 interviews, system records of 10 cases." },
      { ref: "X2", kind: "discrepancy", topic: "way_of_working", grade: "indicated", figure: "2 systems", relates_to: ["CAP-01", "CAP-01.Process"],
        title: "Two load-planning systems have run in parallel since the merger",
        detail: "Types: Duplicate work. Impact: double entry on every departure. Verdict: Obsolete rule.", source_note: "Rests on 3 interviews." },
      { ref: "V1", kind: "variation", topic: "decision_right", reason_class: "inherited", compared_with: "Arden", grade: "indicated", figure: "", relates_to: ["VS-01", "CAP-04", "CAP-04.Process"],
        title: "Renewal pricing: approved by the country manager in Belmar, by the regional finance controller in Arden",
        detail: "Types: Different role. Step S-07 (Approve the renewal price). Reason: Belmar kept its pre-merger delegation of authority.", source_note: "Compared between the two published maps of VS-01; each side rests on 3 interviews." },
      { ref: "VS-01", kind: "process_summary", topic: "way_of_working", grade: "confirmed", figure: "11 steps, 6 handoffs", relates_to: ["VS-01", "CAP-04"],
        title: "Bid to contract renewal", detail: "Counted on the published map: 11 steps, 2 decisions, 2 approvals, 6 handoffs between 5 roles, 1 rework loop.",
        process_owner: "Country manager", metrics: { steps: 11, decisions: 2, approvals: 2, handoffs: 6, roles: 5, rework_loops: 1, work_min: 840, wait_min: 7200,
          systems: 3, handoffs_manual: 2, off_system_steps: 1, no_record_steps: 0, steps_differing: 3 },
        source_note: "Counted from the published map of VS-01." },
      { ref: "SOP-01", kind: "sop", topic: "way_of_working", grade: "confirmed", figure: "3 of 9 steps done differently", relates_to: ["CAP-01", "CAP-01.Process"],
        title: "Load planning and sign-off", detail: "The SOP still names the pre-merger roles; the shift supervisor keeps an annotated copy at the desk.",
        owner_role: "Station manager", updated_by: "Shift supervisor", version_date: "2019-04", last_reviewed: "2019-04", controlled_copy: false, steps_governed: 9, steps_departing: 3,
        source_note: "From the source register; step counts from the published map of CAP-01." },
      { ref: "X3", kind: "discrepancy", topic: "decision_right", grade: "indicated", figure: "", relates_to: ["CAP-03", "CAP-03.Process"],
        on_paper: "Regional roster owner", decided_by: "Station manager", accountable: "Regional roster owner", accountable_contested: true,
        title: "Overtime is approved by the station manager without the regional roster owner",
        detail: "Types: Different role. Impact: roster decisions made twice. Verdict: Unexplained.", source_note: "Rests on 2 interviews." }
    ] },
    { source_app: "org-modeling", findings: [
      { ref: "RF-01", kind: "role_family", topic: "role_presence", grade: "confirmed", figure: "3 people", relates_to: [], title: "Load control", metrics: { headcount: 3, job_titles: 2 }, detail: "", source_note: "Grouped from job titles in the uploaded org file (Belmar)." },
      { ref: "RF-02", kind: "role_family", topic: "role_presence", grade: "confirmed", figure: "22 people", relates_to: [], title: "Ramp handling", metrics: { headcount: 22, job_titles: 2 }, detail: "", source_note: "Grouped from job titles in the uploaded org file (Belmar)." },
      { ref: "RF-03", kind: "role_family", topic: "role_presence", grade: "confirmed", figure: "2 people", relates_to: [], title: "Pricing and revenue management", metrics: { headcount: 2, job_titles: 1 }, reason_class: "chosen", compared_with: "Arden", detail: "Created in 2023 when Belmar won its two largest renewals; the other units leave pricing to finance.", source_note: "Grouped from job titles in the uploaded org file (Belmar)." },
      { ref: "RF-04", kind: "role_family", topic: "role_presence", grade: "confirmed", figure: "0 people", relates_to: [], title: "Analytics and AI", metrics: { headcount: 0, job_titles: 1 }, reason_class: "chosen", compared_with: "Arden", detail: "Bought as a service since 2025.", source_note: "Grouped from job titles in the uploaded org file (Belmar)." },
      { ref: "RF-05", kind: "role_family", topic: "role_presence", grade: "confirmed", figure: "0 people", relates_to: [], title: "Disruption control", metrics: { headcount: 0, job_titles: 1 }, reason_class: "inherited", compared_with: "Arden", detail: "Covered by rotating shift supervisors since the merger.", source_note: "Grouped from job titles in the uploaded org file (Belmar)." },
      { ref: "RF-06", kind: "role_family", topic: "role_presence", grade: "confirmed", figure: "2 people", relates_to: [], title: "Account management", metrics: { headcount: 2, job_titles: 1 }, detail: "", source_note: "Grouped from job titles in the uploaded org file (Belmar)." },
      { ref: "baseline.spans", kind: "structural_baseline", topic: "role_presence", grade: "confirmed", figure: "38 of 61 managers", relates_to: ["CAP-03.Structure"],
        title: "Managers within their span benchmark (Belmar)", detail: "19 below, 4 above; 9 managers have one direct report. Median span 6.5.", source_note: "Computed from the uploaded org file (560 people in Belmar)" },
      { ref: "baseline.layers", kind: "structural_baseline", topic: "role_presence", grade: "confirmed", figure: "5 layers", relates_to: ["CAP-03.Structure"],
        title: "Layers in the reporting chain (Belmar)", detail: "Counted from who reports to whom.", source_note: "Computed from the uploaded org file (560 people in Belmar)" },
      { ref: "RL-007", kind: "role_reason", topic: "role_reason", reason_class: "chosen", compared_with: "Arden", grade: "confirmed", figure: "0 people", relates_to: ["RL-007", "CAP-03", "CAP-03.Structure"],
        title: "Why Head, Analytics & AI is absent in Belmar", detail: "Belmar buys analytics as a service rather than staffing a team: a deliberate decision taken in 2025 on cost grounds.", source_note: "Reason stated by the country manager; headcount from the uploaded org file." },
      { ref: "RL-004", kind: "role_reason", topic: "role_reason", reason_class: "inherited", compared_with: "Arden", grade: "indicated", figure: "0 people", relates_to: ["RL-004", "CAP-01", "CAP-01.People"],
        title: "Why Hub Duty Controller (disruption) is absent in Belmar", detail: "Covered by rotating shift supervisors since the merger; nobody holds disruption judgement as their job. Arden has one, on a thin bench.", source_note: "Stated in three interviews; headcount from the uploaded org file." }
    ] }
  ],
  Caldera: [
    { source_app: "process-map-studio", findings: [
      { ref: "X1", kind: "discrepancy", topic: "decision_right", grade: "indicated", figure: "", relates_to: ["CAP-04", "CAP-04.Structure"],
        on_paper: "Commercial lead", decided_by: "Operations director", accountable: "Operations director",
        title: "Commercial terms are approved by the operations director",
        detail: "Types: Different role. Impact: price follows capacity, not customer value. Verdict: Unexplained.", source_note: "Rests on 2 interviews." },
      { ref: "V1", kind: "variation", topic: "way_of_working", reason_class: "required", compared_with: "Arden", grade: "confirmed", figure: "+1 sign-off per turn", relates_to: ["CAP-01", "CAP-01.Process"],
        title: "Load plan sign-off: a nationally certified controller in Caldera, any certified controller in Arden",
        detail: "Types: Extra step. Reason: the national aviation regulation requires it.", source_note: "Compared between the two published maps; the regulation is quoted in Caldera's sources." },
      { ref: "X2", kind: "discrepancy", topic: "way_of_working", grade: "confirmed", figure: "Every turn", relates_to: ["CAP-01", "CAP-01.People"],
        title: "A nationally certified load controller must sign every turn",
        detail: "Types: Extra step. Impact: the bench cannot be shared across borders. Verdict: Effective adaptation.", source_note: "Rests on 1 document (the national regulation), 2 interviews." }
    ] },
    { source_app: "org-modeling", findings: [
      { ref: "RF-01", kind: "role_family", topic: "role_presence", grade: "confirmed", figure: "3 people", relates_to: [], title: "Load control", metrics: { headcount: 3, job_titles: 2 }, detail: "", source_note: "Grouped from job titles in the uploaded org file (Caldera)." },
      { ref: "RF-02", kind: "role_family", topic: "role_presence", grade: "confirmed", figure: "18 people", relates_to: [], title: "Ramp handling", metrics: { headcount: 18, job_titles: 2 }, detail: "", source_note: "Grouped from job titles in the uploaded org file (Caldera)." },
      { ref: "RF-03", kind: "role_family", topic: "role_presence", grade: "confirmed", figure: "0 people", relates_to: [], title: "Pricing and revenue management", metrics: { headcount: 0, job_titles: 1 }, detail: "", source_note: "Grouped from job titles in the uploaded org file (Caldera)." },
      { ref: "RF-04", kind: "role_family", topic: "role_presence", grade: "confirmed", figure: "1 person", relates_to: [], title: "Analytics and AI", metrics: { headcount: 1, job_titles: 1 }, detail: "", source_note: "Grouped from job titles in the uploaded org file (Caldera)." },
      { ref: "RF-05", kind: "role_family", topic: "role_presence", grade: "confirmed", figure: "2 people", relates_to: [], title: "Disruption control", metrics: { headcount: 2, job_titles: 1 }, detail: "", source_note: "Grouped from job titles in the uploaded org file (Caldera)." },
      { ref: "RF-06", kind: "role_family", topic: "role_presence", grade: "confirmed", figure: "1 person", relates_to: [], title: "Account management", metrics: { headcount: 1, job_titles: 1 }, detail: "", source_note: "Grouped from job titles in the uploaded org file (Caldera)." },
      { ref: "baseline.layers", kind: "structural_baseline", topic: "role_presence", reason_class: "inherited", compared_with: "Arden", grade: "confirmed", figure: "6 layers", relates_to: ["CAP-04.Structure"],
        metrics: { headcount: 372, managers: 47, layers: 6, median_span: 5, spans_within: 22, single_report_managers: 11, health_score: 54, supervisors_no_reports: 9 },
        title: "Commercial reports through an operations director in Caldera", detail: "One more layer than Arden and Belmar: the station and Commercial both report to an operations director. Unchanged since the acquisition.", source_note: "Computed from the uploaded org file." }
    ] }
  ]
};
/* SOP registers for the fictional demo: roles only. Belmar's load-planning
   SOP also arrives from Process Map Studio. */
const DEMO_SOPS = {
  Arden: [
    { title: "Renewal pricing and approval", governs: "VS-01", owner_role: "Commercial lead", updated_by: "Commercial excellence manager", version_date: "2025-02", last_reviewed: "2025-02", review_due: "2027-02", controlled: true },
    { title: "Bid pack preparation", governs: "CAP-04", owner_role: "Commercial lead", updated_by: "", version_date: "2021-06", last_reviewed: "", review_due: "", controlled: false }
  ],
  Belmar: [
    { title: "Overtime approval", governs: "CAP-03", owner_role: "Regional roster owner", updated_by: "Regional roster owner", version_date: "2024-09", last_reviewed: "2024-09", review_due: "2026-09", controlled: true }
  ],
  Caldera: [
    { title: "Load planning and sign-off", governs: "CAP-01", owner_role: "Chief load controller", updated_by: "Quality manager", version_date: "2025-10", last_reviewed: "2025-10", review_due: "2027-04", controlled: true }
  ]
};
/* Value-stream figures typed for the fictional demo (Arden reads them off
   Process Map Studio's leadership view; Caldera has not mapped VS-01). */
const DEMO_PROCESS = {
  Arden: { "VS-01": { process_owner: "Commercial lead", steps: 14, decisions: 3, approvals: 3, handoffs: 9, roles: 6, rework_loops: 2, work_min: 1080, wait_min: 12960,
    systems: 4, handoffs_manual: 5, off_system_steps: 2, no_record_steps: 1, steps_differing: 0 } }
};
/* Data-and-systems facts, typed decisions and role families for the
   fictional demo. System names are made up. */
const DEMO_DATA = {
  Arden: { cargo_system: "CargoSuite (fictional)", eawb_pct: 88, one_record: "pilot" },
  Belmar: { cargo_system: "Legacy hub system + CargoSuite", eawb_pct: 61, one_record: "none" },
  Caldera: { cargo_system: "Local cargo system", eawb_pct: 74, one_record: "none" }
};
const DEMO_DECISIONS = {
  Arden: [{ title: "Approve a local deviation from the ground operations manual", on_paper: "Group quality lead", decided_by: "Station manager", accountable: "Group quality lead", days: 21, grade: "indicated" }]
};
const DEMO_FAMILIES = {
  Arden: [{ ref: "RF-01", name: "Load control", headcount: 4 }, { ref: "RF-02", name: "Ramp handling", headcount: 40 }, { ref: "RF-03", name: "Pricing and revenue management", headcount: 0 },
    { ref: "RF-04", name: "Analytics and AI", headcount: 1 }, { ref: "RF-05", name: "Disruption control", headcount: 1 }, { ref: "RF-06", name: "Account management", headcount: 3 }]
};
function demoDataFacts(country) { return Object.assign({}, DEMO_DATA[country] || {}); }
function demoDecisions(country) { return (DEMO_DECISIONS[country] || []).map((x, i) => cleanDecision(Object.assign({ id: "dec_demo_" + country.toLowerCase() + "_" + (i + 1) }, x))); }
function demoFamilies(country) { return (DEMO_FAMILIES[country] || []).map((x, i) => cleanFamily(Object.assign({ id: "rf_demo_" + country.toLowerCase() + "_" + (i + 1) }, x))); }
function demoProcessFacts(country) { return JSON.parse(JSON.stringify(DEMO_PROCESS[country] || {})); }
function demoSops(country) { return (DEMO_SOPS[country] || []).map((x, i) => cleanSop(Object.assign({ id: "sop_demo_" + country.toLowerCase() + "_" + (i + 1) }, x))); }

/* Unit economics for the fictional demo (amounts in $m). */
const DEMO_ECONOMICS = {
  Arden: { revenue: 410, manpower_cost: 168, non_manpower_cost: 151, headcount: 1240, volume: 620000 },
  Belmar: { revenue: 182, manpower_cost: 64, non_manpower_cost: 79, headcount: 560, volume: 301000 },
  Caldera: { revenue: 121, manpower_cost: 55, non_manpower_cost: 44, headcount: 372, volume: 158000 }
};
function demoEconomics(country) {
  const d = DEMO_ECONOMICS[country];
  if (!d) return blankEconomics();
  return Object.assign(blankEconomics({ period: "FY2025", volume_label: "tonnes handled" }), d,
    { validated: country === "Arden", note: "Fictional demo figures. Manpower cost includes overtime and employer contributions.", from: {} });
}
function demoReturns(country) {
  const code = (DEMO_COUNTRIES.find(c => c.country === country) || {}).code || "";
  return (DEMO_RETURNS[country] || []).map((r, i) => Object.assign(normaliseReturn({
    format: "compass-return", format_version: "1.0", generated_at: "2026-07-0" + (i + 2) + "T09:00:00Z",
    source_app: r.source_app, engagement_key: "MERIDIAN" + code, country: country, findings: r.findings
  }), { id: "ret_demo_" + (code || "AR").toLowerCase() + "_" + (i + 1), imported_at: "2026-07-10T09:00:00Z" }));
}
/* Why the demo's differences exist — the owner's judgement, pre-filled. */
function demoComparison() {
  return {
    with: [], skip: [],
    classes: {
      "gateway|Process": { cls: "inherited", note: "Belmar and Caldera still run the pre-merger load-planning process." },
      "commercial|Structure": { cls: "inherited", note: "Caldera's commercial team reports to operations, unchanged since the acquisition." },
      "tdx|Structure": { cls: "chosen", note: "Belmar buys analytics as a service rather than staffing a team." },
      "gateway|People": { cls: "required", note: "Caldera's regulator requires nationally certified load controllers." }
    },
    verdict: "Three countries run one business on three operating models. One difference is required by regulation. The widest gaps are inherited from before the merger, and they cost speed and safety margin in cargo handling.",
    brief: { choices: { 1: { today: 40, norm: 55, ambition: 85 }, 2: { today: 45, norm: 55, ambition: 85 }, 3: { today: 35, norm: 60, ambition: 90, note: "Authority and accountability in different places" }, 4: { today: 25, norm: 50, ambition: 90, note: "Data captured once, no re-keying" } },
      practice: "Belmar's reusable bid pack and one-day price approval\nArden's e-AWB share and ONE Record pilot" },
    asks: "Agree to harmonise the two inherited differences, starting with load planning in Belmar. Confirm that analytics stays a local choice in Belmar for one more cycle. Approve the renewal pilot in Arden."
  };
}
function isDemoState(state) { return !!state && ((state.charter || {}).engagementKey || "").indexOf("MERIDIAN") === 0 && /demo/i.test(state.orgName || ""); }
