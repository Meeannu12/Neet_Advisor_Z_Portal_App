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
- Search across institute, city/state, and course.
- Session/year selection (2024, 2025, 2026).
- A filters sheet with selectable facets, `Clear filters`, `Save filter`, and
  `View results` actions. Saved filter sets are local to the current screen in
  the current mock build.
- Sorting by default, institute, fee, or closing rank, with ascending or
  descending direction.
- Table and card result views. Tapping a result opens its details sheet.
- Year/round closing-rank values and missing-data values shown as an em dash.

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
vacancies, and closing ranks used by the result details sheet. It can be
omitted if the list response always contains all those fields and payload size
is acceptable.

## 3. Query contract

All four result routes should accept:

| Query parameter                | Type                             | Meaning                                                                               |
| ------------------------------ | -------------------------------- | ------------------------------------------------------------------------------------- |
| `counsellingTypeId`            | string, required                 | Counselling type stable ID                                                            |
| `session`                      | string, required                 | Session/year selected in the UI; agree on canonical format (e.g. `2026` vs `2026-27`) |
| `page`                         | integer, default `1`             | One-based page number                                                                 |
| `limit`                        | integer, default `30`, max `100` | Page size                                                                             |
| `search`                       | string, optional                 | Match institute, city/state, course, and applicable identifiers                       |
| `sortBy`                       | enum, optional                   | `default`, `institute`, `fee`, `closingRank`, `choiceNumber` where applicable         |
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
      "rank": 108
    },
    {
      "session": "2025",
      "round": "ROUND_1",
      "rankType": "AIR",
      "categoryId": "GEN",
      "rank": 103
    },
    {
      "session": "2026",
      "round": "ROUND_1",
      "rankType": "AIR",
      "categoryId": "GEN",
      "rank": 98
    }
  ],
  "fee": {
    "annualTuition": 54500,
    "currency": "INR",
    "hostelFee": null,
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

Fields not applicable to a report can be omitted or returned as `null`; choose
one convention and document it. The UI treats missing values as “—”. Include
`closingRanks[]` for Allotments and Closing Ranks. Seat Matrix should include
seat/vacancy counts. Fee, Stipend & Bond should include fee, stipend and bond
objects plus their remarks.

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
hostel fee (nullable, displayed as “Info not available”), `updatedFor`, and
remarks. Bond needs duration, penalty, `updatedFor` per value, and remarks.
Stipend should allow year-wise values (at least years 1–3), an `updatedFor`
session and remarks. Deduction details are a list of label/value pairs. Keep
currency explicit and format INR amounts in Indian digit grouping.

### Closing Ranks

Return closing-rank values by session, round, and category. A missing
combination is not rank `0`; either omit the entry or set `rank: null`, and the
client renders it as “—”. Support filtering by rank type and rank range.

### Seat Matrix

Return seat counts by institute, course, quota, category, state, session and
round. Recommended additional data:

```json
"seats": {
  "total": 120,
  "available": 8,
  "allotted": 112,
  "vacancies": 3
}
```

Clarify whether `vacancies` means current vacant seats, sanctioned seats, or
reported allotment vacancies. Do not use one ambiguous count for all three.

### Fee, Stipend & Bond

Return annual tuition and hostel-fee bounds where available, stipend (ideally
year-wise), bond years, bond penalty, currency and remarks. Preserve raw
remarks from the source because they can contain important one-off charges or
bond conditions. Include an `updatedAt` or source freshness marker per record.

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

## 9. Mock-to-backend replacement checklist

1. Agree on session representation (`2026` or academic-year string) and the
   canonical round/category/quota identifiers.
2. Implement the four result routes, common envelope, pagination and sort
   semantics.
3. Implement the scoped filter catalog with full options, including range
   bounds and searchable catalogues.
4. Confirm whether detail fields can be included in the result row or require
   the detail endpoint.
5. Confirm meanings and units for beds, vacancies, tuition, stipend, bond years
   and penalty. Values are INR unless the payload explicitly says otherwise.
6. Ensure row `id` is stable for favorite/choice-list actions and detail reads.
7. Replace the local `InsightsRepository.mock()` implementation with a Dio API
   client/repository and keep the screen's model mapping intact.

The current Flutter fixture uses representative rows and locally filtered
facets to make the screens interactive before these endpoints exist. Its
sample counts and data are not production values.
