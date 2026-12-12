# Insights API and UI handoff

This document describes the four Explore > Insights flows implemented as a
front-end mock: **Allotments**, **Closing Ranks**, **Seat Matrix**, and **Fee,
Stipend & Bond**. The UI currently reads local fixture data through
`InsightsRepository`; it does not call an Insights endpoint yet. Existing
choice-list, counselling-types, video, notification, and authentication APIs
are outside this contract and should remain unchanged.

## 1. Shared screen behavior

Each Insights flow starts with an information screen and then opens a
counselling picker bottom sheet. The sheet searches and groups the counselling
types and returns the selected counselling ID/name before opening results.
Counselling options reuse the existing `GET /api/v1/counselling-types` client
and repository; this is not a new Insights endpoint.

The results screen has:

- A back button and the selected counselling name.
- Search across institute, city/state, and course in reports that expose the search field.
- Session/year selection (2024, 2025, 2026); Closing Ranks also has an `All`
  selection that displays rounds across all three sessions.
- A filters sheet with selectable facets, `Clear filters`, `Save filter`, and
  `View results` actions. Saved filter sets are local to the current screen in
  the current mock build.
- Sorting by report-specific options. Allotments uses default, institute, fee,
  and closing rank with direction. Closing Ranks and Seat Matrix use a radio
  sort sheet for institute, course, fee, stipend year 1, bond years, beds, and
  closing rank by session/round. Fee, Stipend & Bond uses a radio sort sheet
  for default, institute name, course name, fee, stipend year 1, bond years,
  and beds.
- Table and card result views. Tapping a result opens its details sheet.
- Year/round closing-rank values and missing-data values shown as an em dash.
  The mock has columns for 2024 R1–R5, 2025 R1–R4, and 2026 R1–R2.

The tutorial video tile is currently a placeholder. The sample result records
are illustrative only. Counts and all clinical/counselling data must come from
the backend when the Insights API is available.

## 2. Proposed API routes

Use the authenticated API root already configured by the app:

```text
https://<api-host>/api/v1
```

### Counselling catalog

The existing `GET /api/v1/counselling-types` endpoint can provide the selector
options. For Allotments, return the individual counselling records shown in the
reference picker, not only broad buckets such as “All India”, “State Quota”,
or “Management / NRI”. Each row needs a stable ID, display name, course/level,
applicable sessions, and a grouping field (`section`, such as `Central`,
`Open States`, or a state name). The Insights response should resolve the
submitted ID and include the display name so the client does not infer it from
labels. Until the detailed rows arrive, the Flutter Allotments picker uses
preview options with `preview:` IDs; those must never be sent to backend APIs.

### Results

```http
GET /api/v1/insights/allotments
GET /api/v1/insights/closing-ranks
GET /api/v1/insights/seat-matrix
GET /api/v1/insights/fees-stipend-bond
```

These should share the query contract below, and return the record fields
appropriate to the selected report. Responses should be paginated server-side;
the UI can request more records while scrolling.

### Filter catalog

```http
GET /api/v1/insights/filters?report=allotments&counsellingTypeId=<id>&session=2026
```

The response must return only filter options valid for the selected counselling
and report. This prevents invalid combinations (for example, quotas or course
types unavailable to a counselling).

### Result details

```http
GET /api/v1/insights/{report}/{recordId}?counsellingTypeId=<id>&session=2026
```

This provides the expanded institute/seat details, remarks, fee/bond detail,
vacancies, and closing ranks used by the result details sheet. The concrete
contract below requires it; result list rows also contain the same detail
fields so the current UI can open a details sheet without another request.

## 3. Query contract

All four result routes should accept:

| Query parameter                | Type                             | Meaning                                                                               |
| ------------------------------ | -------------------------------- | ------------------------------------------------------------------------------------- |
| `counsellingTypeId`            | string, required                 | Counselling type stable ID                                                            |
| `session`                      | string, required                 | `2024`, `2025`, `2026`; Closing Ranks also accepts `ALL` |
| `page`                         | integer, default `1`             | One-based page number                                                                 |
| `limit`                        | integer, default `30`, max `100` | Page size                                                                             |
| `search`                       | string, optional                 | Match institute, city/state, course, and applicable identifiers                       |
| `sortBy`                       | string enum, optional            | Use the exact per-report values in section 9.1 |
| `sortOrder`                    | enum, optional                   | `asc` or `desc`                                                                       |
| `rankMin`, `rankMax`           | integer, optional                | AIR or state rank range, according to `rankType`                                      |
| `rankType`                     | enum, optional                   | `AIR` or `STATE`; required when rank bounds are supplied                              |
| `rounds[]`                     | string[], optional               | Round codes, e.g. `ROUND_1`                                                           |
| `quotas[]`                     | string[], optional               | Stable quota IDs/slugs                                                                |
| `categories[]`                 | string[], optional               | Stable category IDs/slugs                                                             |
| `states[]`                     | string[], optional               | State IDs/codes                                                                       |
| `instituteIds[]`               | string[], optional               | Stable institute IDs                                                                  |
| `instituteTypes[]`             | string[], optional               | Stable institute-type IDs/slugs                                                       |
| `bedsMin`, `bedsMax`           | integer, optional                | Bed-count range                                                                       |
| `feeMin`, `feeMax`             | number, optional                 | Annual tuition-fee range in INR                                                       |
| `bondYearsMin`, `bondYearsMax` | integer, optional                | Bond-duration range                                                                   |
| `courseIds[]`                  | string[], optional               | Stable course IDs                                                                     |
| `courseTypes[]`                | string[], optional               | Course type IDs/slugs                                                                 |
| `degreeTypes[]`                | string[], optional               | Degree type IDs/slugs                                                                 |

Selections within one facet are OR-ed. Different facets are AND-ed. Unset
facets do not filter. Define whether a missing fee/bond/bed value is excluded
from range filters or included as unknown; return that policy consistently.

Use stable IDs in requests and responses. Labels shown here are presentation
examples only. Do not accept display names as the durable API identifier.

## 4. Common response envelope

```json
{
  "data": {
    "report": "allotments",
    "counsellingType": {
      "id": "counselling-type-id",
      "name": "All India Counseling - PG Medical"
    },
    "session": "2026",
    "total": 59817,
    "page": 1,
    "limit": 30,
    "hasMore": true,
    "availableSessions": ["2024", "2025", "2026"],
    "records": []
  }
}
```

`total` is the number matching the filters/search, not the number returned in
the current page. Return the same envelope and pagination semantics for all
four reports.

## 5. Record shape

Common fields for each report record:

```json
{
  "id": "seat-or-allotment-record-id",
  "institute": {
    "id": "institute-id",
    "name": "Vardhman Mahavir Medical College & Safdarjung Hospital",
    "city": "New Delhi",
    "state": { "id": "DL", "name": "Delhi" },
    "address": "New Delhi, Delhi",
    "type": { "id": "GOVT", "name": "Government Institute" },
    "beds": 2873
  },
  "course": {
    "id": "course-id",
    "name": "MD Dermatology",
    "type": "Clinical",
    "degreeType": "MD"
  },
  "round": { "id": "ROUND_1", "name": "Round 1" },
  "quota": { "id": "AIQ", "name": "All India Quota" },
  "category": { "id": "GEN", "name": "General" },
  "vacancies": 1,
  "allotmentRank": { "type": "AIR", "value": 3 },
  "closingRanks": [
    {
      "session": "2024",
      "round": "ROUND_1",
      "rankType": "AIR",
      "categoryId": "GEN",
      "rank": 108,
      "displayCount": 1
    },
    {
      "session": "2025",
      "round": "ROUND_1",
      "rankType": "AIR",
      "categoryId": "GEN",
      "rank": 142,
      "displayCount": 2
    },
    {
      "session": "2026",
      "round": "ROUND_1",
      "rankType": "AIR",
      "categoryId": "GEN",
      "rank": 12,
      "displayCount": 1
    }
  ],
  "fee": {
    "annualTuition": 54500,
    "currency": "INR",
    "hostelFee": null,
    "hostelFeeDescription": "Verify if hostel is available; hostel fee is not applicable for these courses. HRA is deducted after hostel allotment.",
    "updatedFor": "2026",
    "remarks": "Fees are based on the MCC Participating Institute information. Kindly verify with the institute at the time of admission."
  },
  "stipend": {
    "year1": 136008,
    "year2": 139680,
    "year3": 143568,
    "currency": "INR",
    "updatedFor": "2026",
    "remarks": "-"
  },
  "bond": {
    "years": 1,
    "penalty": 2000000,
    "currency": "INR",
    "updatedFor": "2026",
    "remarks": "-"
  },
  "deductionDetails": [
    { "label": "Seat Leaving Penalty (Course discontinuation)", "value": "Rs. 10 Lakhs." }
  ],
  "remarks": "Additional seat/institute remarks",
  "updatedAt": "2026-12-10T10:00:00.000Z"
}
```

Include the fields specified for each report. Nullable scalar values must be
returned as `null`; collection fields must be returned as `[]` when empty.
Include `closingRanks[]` for Allotments, Closing Ranks, and Seat Matrix. Each
entry may include `displayCount` when the source provides the parenthetical
value shown beside a rank; use `null` when unavailable. Fee, Stipend & Bond
must include fee, stipend, and bond objects plus their remarks.

## 6. Report-specific requirements

### Allotments

The report is the allotment-history view. It needs the institute, course,
round, quota, category, state, vacancies, seat/choice identifiers, and
round/session rank history. Support both table and card rendering without a
second data contract. Return the applicable rank values for each session and
round. The UI can show the actual allotment vacancy count and allow row details.

The reference Allotments screen has two presentations. The table includes
Round, rank, State, Institute, Course, Quota, Category, Fee, Stipend Year 1,
Bond Years, Bond Penalty, and Beds; the horizontal table keeps Institute
visible while the other columns scroll. The card shows the selected rank type
and value with Round, then Institute, State/Beds, Course/Fee, Quota/Category,
and a heart action. The session selector offers 2024, 2025, and 2026. The rank
selector must distinguish All India Rank from State Rank. Do not treat a
closing rank as the candidate's allotted rank: return the actual allotment rank
for the selected rank type.

Add these fields to an Allotment record so the UI does not infer them:

```json
{
  "allotmentRank": { "type": "AIR", "value": 1 },
  "round": { "id": "ROUND_1", "name": "Round 1" },
  "fee": { "annualTuition": 54500, "currency": "INR" },
  "stipend": { "year1": 136008, "currency": "INR" },
  "bond": { "years": 1, "penalty": 2000000, "currency": "INR" },
  "choiceListReferences": []
}
```

The heart opens the existing choice-list selector, grouped by the target
counselling/course, with list title and item count, and a Create new list
action. Each row must include stable `instituteId`, `courseId`, `quotaId`, and
`categoryId` (plus `counsellingTypeId`) so the existing choice-list add endpoint
can save a real selection. Until those identifiers are returned by the Insights
API, the client can only demonstrate the selector locally; it must not submit
fixture IDs to the real choice-list API.
In the current frontend preview, selecting a folder adds the fixture row to an
in-memory choice-list overlay. The folder screen reads that overlay and shows
the row and count during the app session. It is not synced to the server and is
discarded when the process restarts.

Tapping an allotment row opens the details sheet. Include institute name, state,
beds, course, quota, category and the actual allotment rank, followed by Fee,
Bond, Stipend and Deduction detail cards. The fee card needs annual tuition,
hostel fee (nullable, displayed as “Info not available”), an optional
`hostelFeeDescription` for explanatory source text, `updatedFor`, and remarks.
Bond needs duration, penalty, `updatedFor` per value, and remarks. Stipend
should allow year-wise values (at least years 1–3), an `updatedFor` session
and remarks. Deduction details are a list of label/value pairs. Keep currency
explicit and format INR amounts in Indian digit grouping.

### Closing Ranks

Return closing-rank values by session, round, rank type, and category. Its
detail sheet also presents counselling, course, quota, category, fee, hostel
fee notes, bond, year-wise stipend, deductions, and full rank history. A
missing combination is not rank `0`; omit the entry or set `rank: null`, and
the client renders it as “—”. Support filtering by rank type and rank
range. Closing Ranks can show 2024, 2025, 2026, or all sessions together. The
current mock displays rounds 1–5 for 2024, 1–4 for 2025, and 1–2 for 2026;
return only rounds available in the source. `displayCount`, when supplied, is
rendered in parentheses after the rank.

### Seat Matrix

Return seat data by institute, course, quota, category, state, session and
round. The screen has a session selector plus an expandable Closing Rank
Filters section with rank type and a 2024/2025/2026/All rank-history selector.
Its table includes institute, course, round, quota, category, state, seat
display value, fee, stipend year 1, bond years, bond penalty, beds, and the
selected closing-rank columns. The card shows vacancies and round in its
header, then institute/course/fee/quota/category and a horizontally scrollable
rank history. The detail sheet includes course, quota, category, actual
vacancies, full closing-rank history, and the Fee, Bond, Stipend, and
Deduction details.

Required seat data:

```json
"seats": {
  "displayValue": "0+2(VV)",
  "total": 120,
  "available": 8,
  "allotted": 112,
  "vacancies": 3
}
```

Keep current vacant seats, sanctioned seats, allotted seats, and reported
allotment vacancies separate. The exact mapping is defined in section 9.3.

### Fee, Stipend & Bond

The Fee, Stipend & Bond results show the selected session (2024, 2025, or
2026), result count, table/card toggle, and the Filters and Sort actions. The
results page does not show the choice-list preference or an inline search
field. In table view, show State, Institute, Course, Quota, Fee, Stipend Year
1, Bond Years, Bond Penalty, and Beds. Financial values can carry a `*` when
source remarks exist, plus a compact session badge such as `'26`. In card view,
show institute, state and beds, course and quota, then Fee, Stipend Year 1,
and Bond Years with Bond Penalty. The default mock page starts with the UCMS,
Lady Hardinge, MAMC, VMMC, and ABVIMS examples from the reference screens.

Opening a row shows institute name, state, beds, course, and quota, followed by
the detail cards in this order:

1. Fee Details: annual fee, hostel fee (or explanatory hostel-fee text),
   `updatedFor`, and source remarks.
2. Bond Details: bond years and penalty, with `updatedFor` per value, plus
   remarks.
3. Stipend Details: every supplied year (at least years 1–3), `updatedFor`,
   and remarks.
4. Deduction Details: a list of `{label, value}` entries when present, such as
   the seat-leaving penalty.

Preserve raw source remarks because they can include one-off charges, hostel
conditions, HRA/TDS deductions, or bond conditions. Include an `updatedAt` or
source freshness marker per record. A missing hostel fee should remain distinct
from a textual explanation such as “Rs. 16,000 (Hostel fee may vary…)”.

## 7. Filter catalog response

The filter sheet in the reference includes Rank, Rounds, Quota, Category,
State, Institute, Institute type, Beds, Fee, Bond, Course, Course type and
Degree type. Each option must be scoped by report, counselling type and
session.

```json
{
  "data": {
    "report": "allotments",
    "facets": [
      {
        "key": "rounds",
        "label": "Rounds",
        "type": "multiSelect",
        "options": [{ "id": "ROUND_1", "label": "Round 1" }]
      },
      {
        "key": "quotas",
        "label": "Quota",
        "type": "multiSelect",
        "options": [{ "id": "AIQ", "label": "AIQ" }]
      },
      {
        "key": "categories",
        "label": "Category",
        "type": "multiSelect",
        "options": [{ "id": "GEN", "label": "GEN" }]
      },
      {
        "key": "states",
        "label": "State",
        "type": "multiSelect",
        "options": [{ "id": "DL", "label": "Delhi" }]
      },
      {
        "key": "instituteTypes",
        "label": "Institute type",
        "type": "multiSelect",
        "options": [{ "id": "GOVT", "label": "Government Institute" }]
      },
      {
        "key": "rank",
        "label": "Rank",
        "type": "range",
        "min": 1,
        "max": 2000000
      },
      {
        "key": "beds",
        "label": "Beds",
        "type": "range",
        "min": 0,
        "max": 10000
      },
      {
        "key": "fee",
        "label": "Fee",
        "type": "range",
        "min": 0,
        "max": 10000000,
        "currency": "INR"
      },
      {
        "key": "bondYears",
        "label": "Bond",
        "type": "range",
        "min": 0,
        "max": 10
      },
      {
        "key": "courses",
        "label": "Course",
        "type": "multiSelect",
        "options": [{ "id": "course-id", "label": "MD Dermatology" }]
      },
      {
        "key": "courseTypes",
        "label": "Course type",
        "type": "multiSelect",
        "options": [{ "id": "CLINICAL", "label": "Clinical" }]
      },
      {
        "key": "degreeTypes",
        "label": "Degree type",
        "type": "multiSelect",
        "options": [{ "id": "MD", "label": "MD" }]
      }
    ]
  }
}
```

Large Institute/Course option sets need server-side search and paging. Include a
`searchable` flag or use a shared option route if loading every item is too
large.

## 8. Example request and response

```http
GET /api/v1/insights/allotments?counsellingTypeId=counselling-id&session=2026&page=1&limit=30&rankType=AIR&rankMin=1&rankMax=200000&rounds[]=ROUND_1&quotas[]=AIQ&states[]=DL&sortBy=closingRank&sortOrder=asc
Authorization: Bearer <access-token>
```

The API must return filtered records, a correct `total`, and the closing-rank
history needed to show the multi-year comparison. Search and filters must be
applied before pagination. Stable ordering is required between pages.

## 9. Concrete backend contract

Implement the concrete choices in this section as the API contract. They
resolve the earlier examples: sessions use four-digit years; absent numeric
values use JSON `null`; collections with no values use `[]`; all amount fields
are INR; and the frontend should not infer IDs, ranks, vacancies, or freshness
from display text. All endpoints use the standard `data` envelope below.

### 9.1 Routes and parameters

| Method and route | Required query | Purpose |
| --- | --- | --- |
| `GET /api/v1/insights/allotments` | `counsellingTypeId`, `session` | Candidate allotment history and choice-list row data |
| `GET /api/v1/insights/closing-ranks` | `counsellingTypeId`, `session` | Closing-rank rows; `session=ALL` returns all sessions |
| `GET /api/v1/insights/seat-matrix` | `counsellingTypeId`, `session` | Seat matrix for the selected main session |
| `GET /api/v1/insights/fees-stipend-bond` | `counsellingTypeId`, `session` | Institute/course financial details |
| `GET /api/v1/insights/filters` | `report`, `counsellingTypeId`, `session` | Valid filter facets for that result view |
| `GET /api/v1/insights/{report}/{recordId}` | `counsellingTypeId`, `session` | Complete record detail; `{report}` is one of the four route names above |

`session` is exactly `2024`, `2025`, or `2026`. Closing Ranks also accepts
`ALL`. Seat Matrix accepts optional `rankHistorySession=2024|2025|2026|ALL`;
this controls which rank-history columns are returned and does not change the
main seat-matrix session. Other reports reject `ALL` and
`rankHistorySession`.

All result routes accept `page` (default `1`), `limit` (default `30`, max
`100`), `search`, `sortBy`, `sortOrder`, and report-supported filters. Arrays
are sent as repeated query keys, for example
`quotas[]=AIQ&quotas[]=DU`. `sortOrder` is `asc` or `desc`, default `asc`.
`sortBy` values are:

| Report | `sortBy` values |
| --- | --- |
| Allotments | `default`, `institute`, `fee`, `closingRank`, `choiceNumber` |
| Closing Ranks | `default`, `institute`, `course`, `fee`, `stipendYear1`, `bondYears`, `beds`, `closingRank:<session>:<round>` |
| Seat Matrix | `default`, `institute`, `course`, `fee`, `stipendYear1`, `bondYears`, `beds`, `closingRank:<session>:<round>` |
| Fee, Stipend & Bond | `default`, `institute`, `course`, `fee`, `stipendYear1`, `bondYears`, `beds` |

Closing-rank sorting examples: `closingRank:2026:1`. `default` means stable
source order. If a sort value is missing, place that row after rows with a
value, regardless of sort direction. Apply search, filters, and sorting before
pagination. Keep ordering stable between pages by using `id` as a final
tie-breaker.

Range parameters are inclusive. For unknown values, a record does not match a
range filter. Multiple selected values in one facet are OR-ed; separate facets
are AND-ed. `rankMin`/`rankMax` require `rankType=AIR|STATE`.

Supported filter query names: `rankMin`, `rankMax`, `rankType`, `rounds[]`,
`quotas[]`, `categories[]`, `states[]`, `instituteIds[]`,
`instituteTypes[]`, `bedsMin`, `bedsMax`, `feeMin`, `feeMax`,
`bondYearsMin`, `bondYearsMax`, `courseIds[]`, `courseTypes[]`, and
`degreeTypes[]`. Unsupported filter keys for a report should return `400` with
`error.code=UNSUPPORTED_FILTER`; do not silently report unfiltered results.

### 9.2 Exact result response and record schema

Every result endpoint returns this envelope. `total` is the filtered total,
not the current page length; `hasMore` is true exactly when another page
exists. Return every property below; use `null` for unknown single values and
an empty array for empty collections. `records` is an array of records in the
report-specific shapes in section 9.3.

```json
{
  "data": {
    "report": "fees-stipend-bond",
    "counsellingType": {
      "id": "counselling-type-id",
      "name": "All India Counseling - PG Medical"
    },
    "session": "2026",
    "total": 11143,
    "page": 1,
    "limit": 30,
    "hasMore": true,
    "availableSessions": ["2024", "2025", "2026"],
    "records": []
  }
}
```

Shared record properties:

```json
{
  "id": "stable-record-id",
  "institute": {
    "id": "stable-institute-id",
    "name": "University College of Medical Sciences & GTB Hospital, New Delhi",
    "city": "Delhi",
    "state": { "id": "DL", "name": "Delhi" },
    "address": "Delhi, India",
    "type": { "id": "GOVT", "name": "Government Institute" },
    "beds": 1526
  },
  "course": {
    "id": "stable-course-id",
    "name": "MS Orthopaedics",
    "type": { "id": "CLINICAL", "name": "Clinical" },
    "degreeType": { "id": "MS", "name": "MS" }
  },
  "round": { "id": "ROUND_1", "name": "Round 1", "number": 1 },
  "quota": { "id": "DU", "name": "DU" },
  "category": { "id": "GEN", "name": "GEN" },
  "fee": {
    "annualTuition": 47220,
    "currency": "INR",
    "hostelFee": null,
    "hostelFeeDescription": "Rs. 16,000 (Hostel fee may vary, Kindly verify with the institute)",
    "updatedFor": "2026",
    "remarks": "Mode of Payment : Online. Total Rs. 57,220 to be paid at the time of admissions (Includes Annual fees : Rs. 47,220 + Caution Money (Refundable) : Rs. 10,000)."
  },
  "bond": {
    "years": 1,
    "penalty": 20000000,
    "currency": "INR",
    "updatedFor": "2026",
    "remarks": "-"
  },
  "stipend": {
    "year1": 136062,
    "year2": 139836,
    "year3": 143610,
    "currency": "INR",
    "updatedFor": "2026",
    "remarks": "Includes HRA. Tax deduction applicable. Rs. 16000 - 18000 may be deducted for HRA if staying in Hostel. 95k to 1 lakh in hand if TDS and HRA deducted."
  },
  "deductionDetails": [
    { "label": "Seat Leaving Penalty (Course discontinuation)", "value": "Rs. 10 Lakhs." }
  ],
  "remarks": null,
  "updatedAt": "2026-12-10T10:00:00.000Z"
}
```

`fee.annualTuition`, `fee.hostelFee`, `bond.penalty`, and stipend year values
are integer whole-rupee amounts in INR (not paise). `hostelFee`
and `hostelFeeDescription` are independent: return a number when known, a
description when the source supplies text, and `null` when each is unknown.
`updatedFor` is a four-digit session string or `null`. Remarks are unmodified
source strings or `null`; do not replace `null` with a dash. The app displays
the dash when a remarks field is null/empty.

### 9.3 Report-specific record fields

Add these fields to the shared record for each report. All fields shown are
required, including nullable fields and empty arrays.

**Allotments** adds the candidate's actual rank values, choice identifiers,
and closing history:

```json
{
  "allotmentRanks": [
    { "rankType": "AIR", "value": 3, "stateId": null },
    { "rankType": "STATE", "value": 91, "stateId": "DL" }
  ],
  "choiceNumber": 12,
  "counsellingTypeId": "counselling-type-id",
  "instituteId": "stable-institute-id",
  "courseId": "stable-course-id",
  "quotaId": "AIQ",
  "categoryId": "GEN",
  "vacancies": 1,
  "closingRanks": [
    { "session": "2024", "round": "ROUND_1", "rankType": "AIR", "categoryId": "GEN", "rank": 108, "displayCount": 1 },
    { "session": "2025", "round": "ROUND_1", "rankType": "AIR", "categoryId": "GEN", "rank": 142, "displayCount": 2 },
    { "session": "2026", "round": "ROUND_1", "rankType": "AIR", "categoryId": "GEN", "rank": 12, "displayCount": 1 }
  ],
  "choiceListReferences": []
}
```

Return both AIR and state-rank entries in `allotmentRanks` when available.
`stateId` is required for `STATE` and `null` for `AIR`. `vacancies` is the
source's reported actual allotment vacancy count. `choiceListReferences` is
reserved for saved server-side associations; return `[]` when none. The UI
uses the stable institute/course/quota/category/counselling IDs to add this
row to an existing choice list; do not provide mock IDs.

**Closing Ranks** adds `closingRanks` and uses `rankType` and category to
identify each published rank:

```json
{
  "rankType": "AIR",
  "vacancies": null,
  "closingRanks": [
    { "session": "2024", "round": "ROUND_1", "rankType": "AIR", "categoryId": "GEN", "rank": 108, "displayCount": 1 },
    { "session": "2025", "round": "ROUND_1", "rankType": "AIR", "categoryId": "GEN", "rank": 142, "displayCount": 2 },
    { "session": "2026", "round": "ROUND_1", "rankType": "AIR", "categoryId": "GEN", "rank": 12, "displayCount": 1 }
  ]
}
```

`rank` and `displayCount` are nullable integers. `closingRanks` contains only
source-provided combinations; the UI renders a missing combination as `—`.
`round`/`category` on the parent identify the row. For state ranks include
`stateId` on each closing-rank item.

**Seat Matrix** adds seat counts and closing ranks for that seat combination:

```json
{
  "seats": {
    "displayValue": "0+2(VV)",
    "sanctioned": 120,
    "available": 8,
    "allotted": 112,
    "actualVacancies": 3
  },
  "closingRanks": [
    { "session": "2024", "round": "ROUND_1", "rankType": "AIR", "categoryId": "GEN", "rank": 108, "displayCount": 1 }
  ]
}
```

`displayValue` is the source label shown in the Seats column (for example,
`1`, `8`, or `0+2(VV)`). The four numeric counts are nullable integers.
`actualVacancies` is the count shown in the card header; it must not be
substituted with `available`, `sanctioned`, or `allotted`. Include the selected
rank-history entries for 2024 R1–R5, 2025 R1–R4, and 2026 R1–R2 where the
source has them.

**Fee, Stipend & Bond** uses the shared `fee`, `bond`, `stipend`, and
`deductionDetails` objects. `closingRanks` is `[]` and `vacancies` is `null`
unless the fee source explicitly supplies them. These records are keyed by
institute/course/quota (and session), not by allotment round. Keep `round` as
`null` when the source does not define one.

### 9.4 Filter catalog shape

`GET /api/v1/insights/filters` returns only facets supported for the requested
report/counselling/session. Use stable option IDs in requests and responses.
The `range` shape has inclusive integer/amount bounds and units; the
`multiSelect` shape has `options`. Large course/institute catalogues set
`searchable: true`; their option values are fetched from the same route with
`facet=<key>&search=<text>&page=<n>&limit=<n>`.

For the initial facet catalog request, omit `facet`, `search`, `page`, and
`limit`; return all supported facets and up to 30 initial options per facet.
For option search, return only that facet's options using this shape:

```json
{
  "data": {
    "report": "fees-stipend-bond",
    "counsellingTypeId": "counselling-type-id",
    "session": "2026",
    "facet": "instituteIds",
    "page": 1,
    "limit": 30,
    "hasMore": false,
    "options": [
      { "id": "stable-institute-id", "label": "University College of Medical Sciences" }
    ]
  }
}
```

```json
{
  "data": {
    "report": "fees-stipend-bond",
    "counsellingTypeId": "counselling-type-id",
    "session": "2026",
    "facets": [
      { "key": "states", "label": "State", "type": "multiSelect", "searchable": false, "options": [{ "id": "DL", "label": "Delhi" }] },
      { "key": "instituteIds", "label": "Institute", "type": "multiSelect", "searchable": true, "options": [{ "id": "stable-institute-id", "label": "University College of Medical Sciences" }] },
      { "key": "quotas", "label": "Quota", "type": "multiSelect", "searchable": false, "options": [{ "id": "DU", "label": "DU" }] },
      { "key": "courseIds", "label": "Course", "type": "multiSelect", "searchable": true, "options": [{ "id": "stable-course-id", "label": "MS Orthopaedics" }] },
      { "key": "fee", "label": "Fee", "type": "range", "min": 0, "max": 10000000, "step": 1000, "unit": "INR" },
      { "key": "bondYears", "label": "Bond", "type": "range", "min": 0, "max": 10, "step": 1, "unit": "years" },
      { "key": "beds", "label": "Beds", "type": "range", "min": 0, "max": 10000, "step": 100, "unit": "beds" }
    ]
  }
}
```

Allotments and Closing Ranks additionally expose Rank, Rounds, Category,
Institute type, Course type, and Degree type. Seat Matrix additionally exposes
Rounds and the same seat/institute/course facets. The Fee, Stipend & Bond UI
filters by State, Institute, Course, Quota, Fee, Bond years, and Beds. Rank
facets use `{ "key": "rank", "label": "Rank", "type": "range", "min": 1,
"max": 2000000, "step": 1000, "unit": "rank", "rankTypes": ["AIR",
"STATE"] }`.

### 9.5 Detail, counselling, and error responses

The detail endpoint returns `{ "data": { ...complete report record... } }`;
the record shape is the same as the report's list item. The list endpoint must
also include all fields required by the current UI so opening a detail sheet
does not require a second request. The detail endpoint remains available for
refresh/deep links.

Use these request forms. Add the shared paging/sort parameters and any
report-supported filters from section 9.1 as needed:

```http
GET /api/v1/insights/allotments?counsellingTypeId=counselling-type-id&session=2026&rankType=AIR&page=1&limit=30
GET /api/v1/insights/closing-ranks?counsellingTypeId=counselling-type-id&session=ALL&rankType=AIR&page=1&limit=30
GET /api/v1/insights/seat-matrix?counsellingTypeId=counselling-type-id&session=2026&rankHistorySession=ALL&page=1&limit=30
GET /api/v1/insights/fees-stipend-bond?counsellingTypeId=counselling-type-id&session=2026&page=1&limit=30
GET /api/v1/insights/filters?report=fees-stipend-bond&counsellingTypeId=counselling-type-id&session=2026
GET /api/v1/insights/fees-stipend-bond/record-id?counsellingTypeId=counselling-type-id&session=2026
```

The existing counselling catalog must return grouped, selectable choices in
this shape (retain any current fields too):

```json
{
  "data": [
    { "id": "stable-counselling-id", "name": "All India Counseling - PG Medical", "section": "Central", "subtitle": "Central", "courseLevel": "PG Medical", "sessions": ["2024", "2025", "2026"] }
  ]
}
```

Use HTTP `400` for invalid query/filter combinations, `401` for missing or
expired authentication, `403` for an authenticated user without access, `404`
for unknown counselling or record IDs, and `500` for unexpected failures.
Return a consistent error body:

```json
{
  "error": {
    "code": "UNSUPPORTED_FILTER",
    "message": "The filter is not supported for this report.",
    "details": { "filter": "rankMin", "report": "fees-stipend-bond" }
  }
}
```

Use `details: null` when there are no field-level details. Never return a
successful empty result for an invalid counselling ID or unsupported filter.

## 10. Backend implementation checklist

1. Create the routes and DTOs exactly as specified in section 9; use `2024`,
   `2025`, `2026`, and `ALL` only where specified.
2. Populate the counselling catalogue with real stable IDs, grouped sections,
   and supported sessions. Never accept the app's `preview:` IDs.
3. Provide stable IDs for every record, institute, course, quota, category,
   state, institute type, course type, and degree type.
4. Return remarks and year-wise values from source data; keep unknown numeric
   fields null and unknown collections empty.
5. Keep `vacancies`, `seats.available`, `seats.sanctioned`, and
   `seats.actualVacancies` semantically distinct.
6. Verify page totals, filtering, sorting, and detail lookups against the
   schemas above. Replace `InsightsRepository.mock()` with the API-backed
   repository without changing those response semantics.

The current Flutter fixture uses representative rows and locally filtered
facets to make the screens interactive before these endpoints exist. Its
sample counts and data are not production values.
