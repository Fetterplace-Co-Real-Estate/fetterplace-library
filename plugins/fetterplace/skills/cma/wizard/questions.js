/* CMA intake question bank. Claude asks these in chat (the /cma skill) and the Wizard shows them.
 * applies: property types it applies to. map: subject field the answer sets (engine input).
 * critical: unanswered critical questions lower the confidence score. */
(function (root) {
  const ALL = ["sfr", "condo", "mfg", "land", "multi"], IMP = ["sfr", "condo", "mfg", "multi"], HOUSE = ["sfr", "mfg", "multi"];
  const Q = [
    // Verify the record (MLS and assessor disagree often)
    { id: "verify_gla", cat: "Verify the record", applies: IMP, type: "number", map: "gla", critical: true, q: "Finished above-grade square feet — measured, assessor, or MLS? Which number do you trust?", why: "Living area is the largest adjustment. Assessor and prior-MLS figures disagree often; one bad number moves value 5%+." },
    { id: "verify_bsmt", cat: "Verify the record", applies: HOUSE, type: "text", q: "Any below-grade area? Finished vs unfinished square feet, and is it daylight or walk-out?", why: "Basement square feet are adjusted at a fraction of above-grade GLA; daylight/walk-out finishes earn more." },
    { id: "verify_rooms", cat: "Verify the record", applies: IMP, type: "text", q: "Bedrooms (legal: window + closet) and full / three-quarter / half baths as they exist today?", why: "Non-conforming bedrooms and miscounted baths are common MLS errors." },
    { id: "unpermitted", cat: "Verify the record", applies: IMP, type: "text", critical: true, q: "Any additions, garage conversions, or finished space done without permits?", why: "Unpermitted area is usually valued as lesser space; lenders and appraisers may exclude it." },

    // Condition & updates
    { id: "condition", cat: "Condition & updates", applies: IMP, type: "choice", map: "condition", critical: true, options: [["1", "C1 New, never lived in"], ["2", "C2 Like new / fully renovated"], ["3", "C3 Well maintained, some updates"], ["4", "C4 Adequately maintained, dated"], ["5", "C5 Needs significant repair"], ["6", "C6 Major damage / unsafe"]], q: "Overall condition, using the appraisal C1–C6 scale?", why: "Condition is the second-largest driver after size. Rated on an absolute scale, then compared with each comp's photos." },
    { id: "quality", cat: "Condition & updates", applies: IMP, type: "choice", map: "quality", options: [["2", "Q2 Custom, high-end materials"], ["3", "Q3 Upgraded semi-custom"], ["4", "Q4 Standard tract / builder grade"], ["5", "Q5 Economy, basic materials"], ["6", "Q6 Substandard"]], q: "Construction quality (Q-rating) — materials and workmanship, not updates?", why: "Quality is separate from condition: a Q3 home in C4 condition is not a Q4 home." },
    { id: "kitchen", cat: "Condition & updates", applies: IMP, type: "text", q: "Kitchen: year last remodeled and what was done (cabinets, counters, appliances)?", why: "Kitchens and baths drive C-rating; dates let us match against comp photos." },
    { id: "bathsUpd", cat: "Condition & updates", applies: IMP, type: "text", q: "Bathrooms: which were updated, and when?", why: "Same as kitchen — sets the condition step." },
    { id: "roof", cat: "Condition & updates", applies: IMP, type: "text", critical: true, q: "Roof: material and year replaced? Any leaks?", why: "A roof near end of life is a negotiated credit; buyers price it in after inspection." },
    { id: "hvac", cat: "Condition & updates", applies: IMP, type: "text", q: "Heating and cooling: system type (heat pump, furnace, baseboard, ductless) and age?", why: "Heat pumps / AC are a growing premium in the PNW; electric baseboard reads as dated." },
    { id: "waterHeater", cat: "Condition & updates", applies: IMP, type: "text", q: "Water heater age; windows (single/double pane, year); siding type?", why: "Smaller items, but they shape the inspection and the C-rating." },
    { id: "plumbElec", cat: "Condition & updates", applies: IMP, type: "text", q: "Any polybutylene or galvanized plumbing, or a Federal Pacific / Zinsco panel?", why: "Insurance and lender red flags that buyers discount heavily." },
    { id: "deferred", cat: "Condition & updates", applies: IMP, type: "text", critical: true, q: "What will an inspector find? Known repairs, water intrusion, rot, settling, mold, pests (Form 17 items)?", why: "Known defects become repair credits; pricing ahead of them avoids a renegotiation." },

    // Systems
    { id: "sewer", cat: "Systems", applies: ALL, type: "choice", map: "sewer", critical: true, options: [["sewer", "Public sewer"], ["septic", "Conventional septic"], ["septic-alt", "Alternative / pressure septic (annual O&M)"]], q: "Public sewer or septic? If septic, system type, bedroom rating, last inspection and pumping date?", why: "Washington requires septic inspection at sale; an alternative system or undersized rating limits buyers." },
    { id: "water", cat: "Systems", applies: ALL, type: "choice", map: "water", options: [["public", "Public / purveyor"], ["individual", "Individual well"], ["shared", "Shared well"]], q: "Water source? If a well: shared agreement recorded, flow test, water quality test?", why: "Shared wells without a recorded agreement complicate financing." },
    { id: "solar", cat: "Systems", applies: IMP, type: "text", q: "Solar panels — owned or leased? Generator?", why: "Leased solar can need buyer qualification and reads as a lien; owned adds modestly." },

    // Site & location
    { id: "view", cat: "Site & location", applies: ALL, type: "choice", map: "viewGrade", critical: true, options: [["0", "None"], ["1", "Territorial / limited"], ["2", "Partial water or mountain"], ["3", "Good water / Olympics"], ["4", "Panoramic water"]], q: "View from the main living area, and could it be blocked (trees, future building)?", why: "Water view premiums run from single digits to 25%+ and rise with closeness to the water." },
    { id: "waterfront", cat: "Site & location", applies: ALL, type: "text", q: "Waterfront? Front feet, bank height (no/low/medium/high), beach type, tidelands owned, bulkhead, dock or buoy permits?", why: "Waterfront must be compared with waterfront; front feet and bank height set the value." },
    { id: "road", cat: "Site & location", applies: ALL, type: "choice", map: "road", options: [["quiet", "Quiet street / cul-de-sac"], ["moderate", "Collector street"], ["busy", "Busy street"], ["arterial", "Backs to / fronts arterial"], ["highway", "Next to highway (SR-16, SR-3, SR-305)"]], q: "Traffic exposure — what's the street like, and is there road noise in the yard?", why: "Busy-road locations sell for roughly 4–9% less in hedonic studies." },
    { id: "lotUse", cat: "Site & location", applies: ALL, type: "number", map: "usablePct", q: "About what percent of the lot is usable (not steep, wetland, or buffer)?", why: "Critical areas and slopes cut site value; Kitsap's ravines and wetlands make this matter." },
    { id: "nuisance", cat: "Site & location", applies: ALL, type: "text", q: "Anything nearby that buyers will notice — power lines, commercial use, shooting range, base noise, rail?", why: "External obsolescence is location-specific and can't be fixed by the owner." },
    { id: "access", cat: "Site & location", applies: ALL, type: "text", q: "Access: shared driveway or private road? Road maintenance agreement recorded? Easements?", why: "Unrecorded maintenance agreements are a financing and title issue." },
    { id: "flood", cat: "Site & location", applies: ALL, type: "text", q: "Flood zone, drainage problems, or standing water in winter?", why: "Flood insurance cost reduces what buyers can pay." },
    { id: "schools", cat: "Site & location", applies: ["sfr", "condo", "mfg", "multi"], type: "text", q: "School district and any boundary the comps should respect?", why: "District lines can split otherwise identical neighborhoods." },

    // Extras
    { id: "adu", cat: "Extras", applies: HOUSE, type: "choice", map: "adu", options: [["none", "None"], ["attached", "Attached ADU (permitted)"], ["detached", "Detached ADU / DADU (permitted)"], ["unpermitted", "Living space, not permitted as ADU"]], q: "Any ADU or mother-in-law unit — permitted as an ADU, separate entrance, kitchen, current rent?", why: "Permitted ADUs add value and income; unpermitted units are valued as bonus space." },
    { id: "shop", cat: "Extras", applies: HOUSE, type: "number", map: "shopSf", q: "Detached shop, barn, or garage square feet (beyond the attached garage)? Power, heat, 220?", why: "Shops are a strong draw in Kitsap; adjusted per square foot by finish." },
    { id: "garage", cat: "Extras", applies: IMP, type: "number", map: "garage", q: "Garage or carport spaces (attached + detached)? RV parking?", why: "Per-space garage adjustment; RV parking adds for rural buyers." },
    { id: "outdoor", cat: "Extras", applies: HOUSE, type: "text", q: "Outdoor living: deck/patio, fencing, landscaping, hot tub, pool?", why: "Contributes modestly; pools add little in the PNW." },

    // Condo
    { id: "hoa", cat: "Condo / HOA", applies: ["condo", "sfr", "mfg"], type: "number", map: "hoaMonthly", q: "HOA dues per month, and what they include (water, sewer, garbage, insurance, utilities)?", why: "Buyers trade dues dollars for mortgage dollars; $100/mo more dues is roughly $15k less loan at today's rates." },
    { id: "special", cat: "Condo / HOA", applies: ["condo", "sfr"], type: "text", critical: true, q: "Any special assessments pending or voted? Reserve study date and percent funded?", why: "Underfunded reserves and pending assessments can stop financing and kill deals." },
    { id: "litigation", cat: "Condo / HOA", applies: ["condo"], type: "text", critical: true, q: "Any HOA litigation, insurance claims, or building envelope work?", why: "Litigation can make the project non-warrantable." },
    { id: "fha", cat: "Condo / HOA", applies: ["condo"], type: "text", q: "Is the project FHA/VA approved? Rental cap? Owner-occupancy ratio?", why: "FHA/VA approval widens the buyer pool; rental caps narrow investor demand." },
    { id: "unitPos", cat: "Condo / HOA", applies: ["condo"], type: "text", q: "Floor, corner or interior, view side, parking stalls, storage, elevator?", why: "Same-building comps still differ by floor, exposure and parking." },

    // Manufactured
    { id: "mfgTitle", cat: "Manufactured home", applies: ["mfg"], type: "text", critical: true, q: "Title eliminated (real property) or still titled with DOL? Land owned?", why: "Only real-property manufactured homes on owned land compare to each other for financing." },
    { id: "mfgFound", cat: "Manufactured home", applies: ["mfg"], type: "text", critical: true, q: "Year built (pre-1976 HUD code?), single/double/triple wide, HUD tags, engineer's foundation certification?", why: "Lenders require HUD tags and a permanent-foundation cert; pre-June-1976 homes are hard to finance." },

    // Land
    { id: "landUtil", cat: "Land", applies: ["land"], type: "text", critical: true, q: "Perc test or septic design approved? Power, water and road at the lot line?", why: "Utility and septic status can swing raw land value by multiples." },
    { id: "landZone", cat: "Land", applies: ["land"], type: "text", q: "Zoning, minimum lot size, critical-area buffers, can it be divided?", why: "Development potential is the main driver for land." },

    // Multi-family
    { id: "rents", cat: "Income", applies: ["multi"], type: "text", critical: true, q: "Current rents, lease terms, and expenses (taxes, insurance, utilities paid by owner)?", why: "Multi-family needs a gross rent multiplier and cap-rate check next to the comps." },

    // Seller & market context
    { id: "timeline", cat: "Seller & strategy", applies: ALL, type: "text", q: "Seller's timeline, reason for moving, and the net they need?", why: "Shapes pricing strategy, not value. Kept out of the seller report." },
    { id: "prep", cat: "Seller & strategy", applies: ALL, type: "text", q: "What will be done before listing — paint, repairs, staging, pre-inspection?", why: "Lets us value as-is and as-prepared." },
    { id: "credits", cat: "Seller & strategy", applies: ALL, type: "text", q: "Open to a buyer credit or rate buydown instead of a price cut?", why: "Concessions are in roughly half of sales; deciding now protects the list price." },
    { id: "offmkt", cat: "Seller & strategy", applies: ALL, type: "text", q: "Any neighborhood sales, pocket listings, or coming-soon competition you know about that isn't in Matrix?", why: "Off-MLS sales and upcoming listings change the competition." },
    { id: "occupancy", cat: "Seller & strategy", applies: ALL, type: "text", q: "Owner-occupied, vacant, or tenant-occupied (lease end)?", why: "Tenants limit showings and some buyers; vacant homes show worse unstaged." }
  ];
  const CATS = [...new Set(Q.map(q => q.cat))];
  const API = { QUESTIONS: Q, CATEGORIES: CATS, forType: t => Q.filter(q => q.applies.includes(t || "sfr")) };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else root.CMAQuestions = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
