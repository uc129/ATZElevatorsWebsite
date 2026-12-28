# Project documentation

Index of all project docs under `docshub/`. Update this file whenever a doc is added, renamed, or its status changes. Conventions: see the `docs-conventions` skill.

Started on 18-Nov-2026. The design prototype (audit, sitemap, desktop and phone homepage) lives on the "ATZ Elevators Website" Claude Design canvas.

## Plans

| Date       | Doc                                                                    | Status | Summary                                                                                                                                         |
| ---------- | ---------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-18 | [Website foundation plan](plans/2026-11-18-website-foundation-plan.md) | done   | Next.js + Tailwind v4 + cuicui, no database, ERP tokens and UI rules; seven steps from repo bootstrap to tests; all seven steps done            |
| 2026-11-18 | [Find your lift guide plan](plans/2026-11-18-find-your-lift-plan.md)   | draft  | Six-question guide at /find-your-lift: rules-based lift recommendation, works without JavaScript, ends in a pre-filled quote; seven build steps |

## Notes

| Date       | Doc                                                                                 | Status | Summary                                                                                                                                                                                               |
| ---------- | ----------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-18 | [Survey of elevator company websites](notes/2026-11-18-elevator-websites-survey.md) | done   | Otis, KONE, Schindler, TK Elevator, Johnson Lifts and Nibav: features, patterns and 16 ranked recommendations for ATZ (decision tools, AMC switching, modernisation guide, self-service with the ERP) |

## Requests

| Date       | Doc                                                                                                     | Status | Summary                                                                                                                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-18 | [Request to the ERP for website enquiries and complaints](requests/2026-11-18-erp-enquiries-request.md) | open   | Asks the ERP backend for a website enquiry endpoint (key, idempotency, exact value lists); enquiries built on both sides, city list pending in the ERP; outlines complaint logging and tracking, where customers will sign in; filed as ERP PR #327 |

## Decisions (ADRs)

See the [decision log](adr/README.md).
