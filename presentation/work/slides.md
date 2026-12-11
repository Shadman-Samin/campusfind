# CampusFind final on-slide copy

Mirrors work/build_deck.py and final work/slide_evidence.json. Browser acceptance is PARTIAL: the full 3D gate timed out and Firefox font-preload warnings failed the measured subset warning gate.

## 1. Title Slide

{
  "product": "CampusFind",
  "subtitle": "AI-Based Lost and Found Matching System",
  "occasion": "Capstone Project · Final Presentation",
  "group": "Team 3 · Section 44_B2",
  "institution": "Daffodil International University",
  "department": "Department of Software Engineering",
  "members": [
    [
      "Shadman Samin",
      "251-35-536"
    ],
    [
      "Nusrat Jahan Neha",
      "251-35-418"
    ],
    [
      "Jannatul Ferdous Mim",
      "251-35-079"
    ]
  ],
  "hero_caption": "Start with a place. Follow a lead.",
  "thread_labels": [
    "LOST",
    "FOUND"
  ],
  "tagline": [
    "PUBLIC DETAILS.",
    "PRIVATE PROOF.",
    "HUMAN DECISIONS."
  ]
}

Sources: README.md; CAMPUSFIND_PRESENTATION_AGENT_PROMPT.md

## 2. Problem Statement & Objectives

{
  "problem_label": "The recovery gap",
  "headline": "Finding a lead is only the start.",
  "problem": [
    "Related reports are difficult to compare.",
    "English, Bangla and Banglish describe objects differently.",
    "Public proof risks privacy; similar items invite false claims."
  ],
  "objectives": [
    "Unify place-first reporting and search",
    "Rank plausible multilingual leads",
    "Explain shared and different details",
    "Keep ownership proof private",
    "Require human approval and safe pickup"
  ]
}

Sources: README.md; explanation.md; src/ai/matcher.ts; src/routes/claims.ts

## 3. Requirements & Scope

{
  "users": "Students / report owners     Finders     Campus desk staff",
  "functional": [
    "Authenticate user accounts",
    "Publish and search reports",
    "Suggest and explain matches",
    "Submit private ownership claims",
    "Review and approve ownership",
    "Confirm pickup and returned status"
  ],
  "quality": [
    "Privacy",
    "Multilingual",
    "Accessibility",
    "Deployability"
  ],
  "in_scope": "Reports → claims → return",
  "out_of_scope": "Image AI / full Bangla UI"
}

Sources: README.md; docs/IMPLEMENTED_VS_SIMULATED.md; docs/DESIGN_SYSTEM.md; src/routes/ui-cases.ts

## 4. System Architecture

{
  "placeholder": "System Architecture Diagram: insert here",
  "components": [
    [
      "Browser",
      "Vanilla modules + Three.js"
    ],
    [
      "API",
      "Hono routes + Zod"
    ],
    [
      "Data",
      "Drizzle + libSQL/SQLite"
    ],
    [
      "Matching",
      "Pluggable text providers"
    ],
    [
      "Media",
      "Private originals / sensitive blur"
    ],
    [
      "Deployment",
      "Node / Vercel / Docker"
    ]
  ],
  "stack": "TypeScript / Hono / Zod / Drizzle / libSQL / Sharp / Three.js"
}

Sources: package.json; src/app.ts; src/db/schema.ts; src/ai/provider.ts; src/services/media.ts; docs/UI_ARCHITECTURE.md

## 5. System Design

{
  "placeholders": [
    "UML Use Case Diagram: insert here",
    "Data Flow Diagram (Level 1): insert here",
    "ERD: insert here",
    "Sequence Diagram (claim-to-return): insert here"
  ],
  "decisions": [
    [
      "Hybrid signals",
      "Context supports public text."
    ],
    [
      "One lost + one found",
      "One claim links both reports."
    ],
    [
      "Public ≠ private",
      "Proof stays outside scoring."
    ],
    [
      "24-hour pickup code",
      "Expiry and lockout limit risk."
    ]
  ]
}

Sources: src/ai/matcher.ts; src/db/schema.ts; src/routes/claims.ts; src/services/pickup-code.ts

## 6. Implementation

{
  "screens": [
    {
      "key": "matches",
      "caption": "matcher.ts · Plain-language matching explanations"
    },
    {
      "key": "explorer",
      "caption": "places.js · Illustrative DIU place explorer"
    },
    {
      "key": "desk",
      "caption": "account.js · Staff ownership review"
    },
    {
      "key": "dark",
      "caption": "recovery.js · Private recovery workflow"
    }
  ],
  "modules": "Also implemented: auth.ts / claims.ts / media.ts / provider.ts"
}

Sources: public/js/pages.js; src/ai/matcher.ts; public/js/recovery.js; src/routes/claims.ts; public/js/places.js; public/explorer.js; public/js/account.js; src/routes/ui-cases.ts

## 7. System Demonstration

{
  "story": "Farmgate / light-grey canvas backpack",
  "steps": [
    [
      "01  REPORT",
      "Lost and found pair"
    ],
    [
      "02  MATCH",
      "Compare public details"
    ],
    [
      "03  CLAIM",
      "Submit private proof"
    ],
    [
      "04  REVIEW",
      "Finder decides ownership"
    ],
    [
      "05  APPROVE + CODE",
      "Private pickup code"
    ],
    [
      "06  PICKUP / RETURN",
      "Both reports returned"
    ]
  ],
  "cue": "LIVE DEMO",
  "commands": "npm ci → npm run demo | http://localhost:3001/",
  "fallback": "2 minutes live · backup/demo.webm · private values redacted"
}

Sources: docs/DEMO_SCRIPT.md; src/db/showcase.ts; src/routes/claims.ts; README.md

## 8. Testing & Results

{
  "table": [
    [
      "Unit; zones8/8",
      "FAIL",
      "261/263 passed"
    ],
    [
      "TypeScript",
      "PASS",
      "No errors"
    ],
    [
      "Browser flow",
      "PARTIAL",
      "C+F / 28 axe"
    ],
    [
      "Design",
      "PASS",
      "58/58 pairs"
    ],
    [
      "Production",
      "PASS",
      "Restart + pickup"
    ],
    [
      "Lexical eval.",
      "RUN",
      "40 queries"
    ]
  ],
  "metric": "30 / 30",
  "metric_label": "Positive queries with a relevant top-five lead",
  "findings": [
    "20/30 ranked the correct item first.",
    "6/10 no-match queries still received leads."
  ],
  "failure_caption": "2 showcase tests failed; Firefox font warnings failed browser gate.",
  "source_caption": "Fresh lexical run; docs/phase34-readiness.md describes evaluation.",
  "browser_slide_note": "Full 3D gate timed out (20 min). Synthetic results are not field accuracy."
}

Sources: work/test_evidence.md; work/slide_evidence.json; work/test_logs/01-unit.log; work/test_logs/05-zones.log; work/test_logs/02-check-design.log; work/test_logs/04-production.log; work/test_logs/06-browser-reports.log; work/test_logs/browser-reports-metrics.json; work/test_logs/07-local-offline.log; work/test_logs/matching-lexical.json; docs/phase34-readiness.md

## 9. Conclusion & Future Work

{
  "delivered": [
    "Place-first, multilingual leads",
    "Private review and safe handover",
    "One coherent recovery lifecycle"
  ],
  "current_limits": [
    "Synthetic evaluation only",
    "No semantic image matching",
    "Illustrated demo item fixtures"
  ],
  "next_priorities": [
    "Independent bilingual pilot",
    "Calibrate unseen / no-match cases",
    "Bangla UI and delivery retries"
  ],
  "closing": "A lead starts the recovery. Private proof and people complete it."
}

Sources: README.md; docs/showcase.md; docs/IMPLEMENTED_VS_SIMULATED.md; docs/UI_REDESIGN_REPORT.md

## 10. Individual Contributions

{
  "qualifier": "PROPOSED WORK AREAS — CONFIRM WITH TEAM",
  "cards": [
    {
      "name": "Shadman Samin",
      "id": "251-35-536",
      "role": "Interface & places",
      "bullets": [
        "App shell and reports",
        "Report wizard previews",
        "Places and 3D explorer",
        "Responsive UI and docs"
      ]
    },
    {
      "name": "Nusrat Jahan Neha",
      "id": "251-35-418",
      "role": "API & recovery",
      "bullets": [
        "API and authentication",
        "Claim linkage and review",
        "Pickup codes and return",
        "Schema and docs"
      ]
    },
    {
      "name": "Jannatul Ferdous Mim",
      "id": "251-35-079",
      "role": "Matching & quality",
      "bullets": [
        "Multilingual matching",
        "Embedding providers",
        "Media privacy and tests",
        "Evaluation and docs"
      ]
    }
  ],
  "shared": "All members contributed equally across design, implementation and testing."
}

Sources: work/contribution_split.md; CAMPUSFIND_PRESENTATION_AGENT_PROMPT.md; public/js/; src/routes/; src/ai/; tests/