# Explore — Backend Handoff & Implementation Spec

This document specifies backend data and API behavior for **Explore → Institutes**, **Explore → Courses**, **Explore → Universities**, and **Explore → Counsellings** in this NestJS project (`docs/explore-api.md` contains the concise endpoint quick reference). All routes are implemented under `/api/v1`.

## Product flow

1. **Institute directory**: searchable, paginated institute list. Filters are Institute type, Management type, State, and University. The filter sheet needs option lists and supports multi-select, select all within a category, clear all, and an explicit View results action.
2. **Institute profile**: one institute with Overview, Closing Ranks, and Fee & More tabs. Overview shows institute metadata, beds, a fee range, and summary previews for ranks and fees.
3. **Closing Ranks**: full institute-scoped rank explorer with search, counselling, quota, category, year (`2024`, `2025`, `2026`, `All`), course classification, round-wise ranks, and rank type (AIR / State Rank).
4. **Fee Details**: full institute-scoped course list with search, year, counselling, quota, and course classification. Selecting a course opens a Fee, Stipend & Bond detail sheet.
5. **Courses directory**: searchable course list. The filter sheet has three independently searchable multi-select groups: Clinical type, Degree type, and Degree term. Selecting filters changes the list after the user taps View results. Course rows are informational and do not navigate to a course detail screen.
6. **Universities directory**: searchable, filterable list with University type and State filters. Selecting a university opens its profile with type, state, optional website, and associated institutes. Selecting an institute opens the same institute detail screen used by Explore → Institutes.
7. **Counsellings directory**: searchable counselling list with a Filters sheet for counselling type and state. Selecting an entry opens its counselling home with counselling info, quick links, timeline, choice-list, announcements, events, and video previews. Quick links reuse the existing Insights experiences. View all on Videos opens the existing Videos screen.

All routes require the same authenticated session as existing `/api/v1/colleges` and `/api/v1/cutoffs` routes. Use JSON, stable IDs, Indian rupee amounts as integer paise-independent rupees, and pagination metadata. Do not send formatted currency strings as the canonical amount.

## Existing API reuse and project alignment

The project preserves all existing `/api/v1/colleges`, `/api/v1/cutoffs`, `/api/v1/courses` (Admin `UG`/`PG` tracks), `/api/v1/counselling-types`, `/api/v1/insights`, `/api/v1/choice-lists`, and `/api/v1/videos` contracts without breaking changes, while implementing the Explore endpoints on top of the shared relational schema (`colleges`, `college_seats`, `closing_ranks`, `universities`, `medical_courses`, `counselling_types`, `counselling_events`, `counselling_announcements`, and `user_counselling_notification_preferences`):

- **Institute-level deduplication:** `/api/v1/colleges` stays seat-row-based for backward compatibility, while `/api/v1/institutes` returns one row per institute regardless of its number of course/quota rows.
- **Institute & University metadata:** `colleges` includes nullable `managementType`, `localDistinction`, and `universityId` (`universities` FK while keeping `universityName` synced).
- **Fee, stipend, bond & deductions:** `college_seats` stores integer tuition/hostel amounts (`hostelFee`, `hostelFeeMin`, `hostelFeeMax`, `hostelFeePeriod`, `hostelFeeDescription`), 3-year stipends (`stipendAmount`, `stipendYear2`, `stipendYear3`), `bondYears`, `bondPenalty`, `feeRemarks`, `bondRemarks`, `stipendRemarks`, `deductionDetails` (mapped to `{ label, description }` in Explore fee detail), `degreeTerm`, `durationYears`, and per-section `feeUpdatedFor`, `bondUpdatedFor`, `stipendUpdatedFor`.
- **Rank types & counts:** `closing_ranks` stores `rankType` (`AIR` | `STATE`) and `displayCount`; Explore closing-rank endpoints map `STATE` to `{ type: "STATE_RANK", label: "SR" }` and return round labels grouped by session/year.
- **Courses route separation:** Because `GET/POST /api/v1/courses` already serves the Admin `UG`/`PG` track lookup, the Explore specialty Courses directory is mounted at **`GET /api/v1/explore/courses`** and **`GET /api/v1/explore/courses/filters`**.
- **Shared Counselling ID:** `/api/v1/counsellings/*` runs directly on `counselling_types.id` so the same UUID works across Explore, Insights, Choice Lists, and Videos, while user notification toggles live in `user_counselling_notification_preferences` (separate from `user_counselling_preferences`).

## Implemented endpoint set

| Method and path | Access | Use |
|---|---|---|
| `GET /api/v1/institutes` | Authenticated | Directory search, filter, pagination, and optional sort |
| `GET /api/v1/institutes/filters` | Authenticated | Stable values for the four filter groups |
| `GET /api/v1/institutes/:instituteId` | Authenticated | Profile metadata and compact rank/fee previews |
| `GET /api/v1/institutes/:instituteId/closing-ranks` | Authenticated | Paginated rank rows grouped by course and round |
| `GET /api/v1/institutes/:instituteId/fee-details` | Authenticated | Paginated fee/stipend/bond course rows |
| `GET /api/v1/institutes/:instituteId/fee-details/:feeRecordId` | Authenticated | Full detail for the selected counselling/quota/session/course record |
| `GET /api/v1/explore/courses` | Authenticated | Searchable, paginated course directory with optional filters *(kept separate from Admin `GET/POST /api/v1/courses`)* |
| `GET /api/v1/explore/courses/filters` | Authenticated | Stable option lists for Clinical type, Degree type, and Degree term |
| `GET /api/v1/universities` | Authenticated | Searchable, paginated university directory with optional filters |
| `GET /api/v1/universities/filters` | Authenticated | Stable filter options for University type and State |
| `GET /api/v1/universities/:universityId` | Authenticated | University profile metadata |
| `GET /api/v1/universities/:universityId/institutes` | Authenticated | Searchable, paginated institutes associated with a university |
| `POST /api/v1/universities` | Admin | Create or update university metadata |
| `GET /api/v1/counsellings` | Authenticated | Searchable, paginated counselling directory |
| `GET /api/v1/counsellings/filters` | Authenticated | Stable counselling type and state filter options |
| `GET /api/v1/counsellings/:counsellingId` | Authenticated | Counselling profile metadata and overview previews |
| `GET /api/v1/counsellings/:counsellingId/quotas` | Authenticated | Quota names available for this counselling |
| `GET /api/v1/counsellings/:counsellingId/timeline` | Authenticated | Timeline events for profile preview and full event screen |
| `GET /api/v1/counsellings/:counsellingId/announcements` | Authenticated | Searchable counselling-scoped announcements |
| `POST /api/v1/counsellings/:counsellingId/announcements` | Admin | Publish a counselling announcement |
| `GET /api/v1/counsellings/:counsellingId/events` | Authenticated | Searchable and date-filterable event list |
| `POST /api/v1/counsellings/:counsellingId/events` | Admin | Create a counselling timeline/calendar event |
| `GET /api/v1/counsellings/:counsellingId/notification-preferences` | Authenticated | User notification choices for this counselling |
| `PATCH /api/v1/counsellings/:counsellingId/notification-preferences` | Authenticated | Save notification choices for this counselling |

Array query filters across all Explore routes accept repeated params (`?state=state_ap&state=state_delhi`), bracket params (`?state[]=state_ap`), or comma-separated values (`?state=state_ap,state_delhi`). Legacy `/colleges` and `/cutoffs` routes remain completely unchanged.

## 1. Institute directory

### `GET /api/v1/institutes`

Query parameters:

| Name | Type | Semantics |
|---|---|---|
| `page` | integer, default `1` | 1-based page |
| `limit` | integer, default `20`, max `100` | Page size |
| `search` | string | Case-insensitive partial match on institute name, city, state, university |
| `instituteType[]` | string[] | Any selected institute type |
| `managementType[]` | string[] | Any selected management type |
| `state[]` | string[] | Any selected state |
| `universityId[]` | UUID[] | Any selected university |
| `sort` | enum | `name_asc` (default), `name_desc`, `beds_desc`, `fee_asc`, `fee_desc` |

Filters across groups are ANDed; multiple values inside one group are ORed. Empty/omitted filter arrays mean no restriction. `fee_asc` / `fee_desc` use the lowest active fee record for the user’s course and must have a deterministic null-last behavior.

Response:

```json
{
  "data": [
    {
      "id": "inst_001",
      "name": "Rangaraya Medical College, Kakinada",
      "shortName": "RMC Kakinada",
      "city": "Kakinada",
      "state": { "id": "state_ap", "name": "Andhra Pradesh" },
      "instituteType": { "id": "government", "name": "Government Institute" },
      "managementType": { "id": "state_authority", "name": "State Authority" },
      "university": { "id": "univ_ntruhs", "name": "NTR University of Health Sciences, Vijayawada" },
      "beds": 1450,
      "localDistinction": "AU Local",
      "feeRange": { "min": 30000, "max": 30000, "currency": "INR", "session": 2026 },
      "courseCount": 24
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "totalPages": 1
}
```

The directory row can omit `feeRange` if not available; do not substitute zero. Institute `id` is stable and is the key used for navigation to all subresources.

### `GET /api/v1/institutes/filters`

Return distinct, active filter values for the current course/stream, not just the current page. The UI uses these as multi-select lists.

```json
{
  "instituteTypes": [{ "id": "government", "name": "Government Institute" }],
  "managementTypes": [{ "id": "state_authority", "name": "State Authority" }],
  "states": [{ "id": "state_ap", "name": "Andhra Pradesh" }],
  "universities": [{ "id": "univ_ntruhs", "name": "NTR University of Health Sciences, Vijayawada" }]
}
```

Each array is alphabetically sorted (except an explicit `Unclassified` state value, which should appear first). The backend can optionally return `count` per option, but clients should not depend on it.

## 2. Institute profile and previews

### `GET /api/v1/institutes/:instituteId`

Return the institute metadata and compact previews for the selected default session/counselling/quota. A profile should not return the full rank history for every course.

```json
{
  "id": "inst_001",
  "name": "Rangaraya Medical College, Kakinada",
  "city": "Kakinada",
  "state": { "id": "state_ap", "name": "Andhra Pradesh" },
  "instituteType": { "id": "government", "name": "Government Institute" },
  "managementType": { "id": "state_authority", "name": "State Authority" },
  "university": { "id": "univ_ntruhs", "name": "NTR University of Health Sciences, Vijayawada" },
  "beds": 1450,
  "localDistinction": "AU Local",
  "feeRange": { "min": 30000, "max": 54700, "currency": "INR", "session": 2026 },
  "availableSessions": [2024, 2025, 2026],
  "closingRankPreview": {
    "counselling": { "id": "counselling_aiq", "name": "All India Counseling - PG Medical" },
    "quota": { "id": "aiq", "name": "AIQ" },
    "category": { "id": "gen", "name": "GEN" },
    "courseIds": ["course_anaesthesia", "course_anatomy"],
    "series": [
      { "session": 2024, "round": 1, "rank": 15799, "rankType": "AIR" },
      { "session": 2024, "round": 2, "rank": 17314, "rankType": "AIR" },
      { "session": 2024, "round": 3, "rank": 20874, "rankType": "AIR" },
      { "session": 2025, "round": 1, "rank": 15270, "rankType": "AIR" },
      { "session": 2026, "round": 1, "rank": 17932, "rankType": "AIR" }
    ]
  },
  "feePreview": {
    "session": 2026,
    "counsellingId": "counselling_aiq",
    "quotaId": "aiq",
    "courses": [
      { "courseId": "course_anaesthesia", "courseName": "MD Anaesthesiology", "feeRecordId": "fee_001", "tuitionFee": 30000, "stipendYear1": 63864, "bondYears": 0, "bondPenalty": 0, "currency": "INR" }
    ]
  }
}
```

Profile fields `managementType`, `localDistinction`, `beds`, and university relation are required by the reference screen; values may be null when officially unavailable.

## 3. Closing-rank explorer

### `GET /api/v1/institutes/:instituteId/closing-ranks`

Query parameters:

| Name | Type | Semantics |
|---|---|---|
| `page`, `limit` | integer | Standard pagination |
| `search` | string | Partial course/program name |
| `counsellingId` | UUID | Selected counselling |
| `quotaId` | string/UUID | Selected quota |
| `categoryId` | string/UUID | Candidate category, e.g. `GEN`, `SC-PwD`, `EWS`, `OBC`, `SC`, `ST`, `GEN-PwD`, `OBC-PwD` |
| `session` | integer or `all` | `2024`, `2025`, `2026`, or `all` |
| `courseClassification` | enum | `ALL`, `CLINICAL`, `PRE_CLINICAL`, `PARA_CLINICAL`, `NON_CLINICAL` |
| `sort` | enum | `course_asc` default, `course_desc`, `rank_asc`, `rank_desc` |

Response rows are grouped by course; each rank cell is keyed by session and round. Missing data is `null`, which the UI renders as `-`. Preserve a count/seat count when supplied by source data (the screen renders `rank (count)`). AIR and State Rank are separate rank types and should not be collapsed into one number.

Always return the complete valid `filters.counsellings`, `filters.quotas`, and `filters.categories` catalogs for the institute, including stable `id` and display `name` values. The client builds these selectors from the response and sends the selected IDs as `counsellingId`, `quotaId`, and `categoryId`. Include `State Quota` when it has valid closing-rank records; do not return only `AIQ` if state-quota records are available. The IDs returned in these catalogs must be accepted unchanged by this endpoint.

```json
{
  "filters": {
    "counsellings": [{ "id": "counselling_aiq", "name": "All India Counseling - PG Medical" }],
    "quotas": [{ "id": "aiq", "name": "AIQ" }],
    "categories": [{ "id": "gen", "name": "GEN" }],
    "sessions": [2024, 2025, 2026],
    "courseClassifications": ["CLINICAL", "PRE_CLINICAL", "PARA_CLINICAL", "NON_CLINICAL"]
  },
  "rounds": [{ "session": 2024, "round": 1, "label": "2024 R1" }, { "session": 2024, "round": 2, "label": "2024 R2" }],
  "data": [
    {
      "course": { "id": "course_anaesthesia", "name": "MD Anaesthesiology", "classification": "CLINICAL" },
      "rankTypes": [
        { "type": "AIR", "label": "AIR", "values": [{ "session": 2024, "round": 1, "rank": 15799, "count": 4 }, { "session": 2024, "round": 2, "rank": 17314, "count": 4 }, { "session": 2024, "round": 3, "rank": 20874, "count": 5 }] },
        { "type": "STATE_RANK", "label": "SR", "values": [{ "session": 2024, "round": 1, "rank": 15799, "count": 4 }] }
      ]
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 24,
  "totalPages": 2
}
```

Each rank value uses `rank: null` for no reported cutoff. `count` is nullable. Counselling, quota, and category selections must be honored together. Server returns only matching courses and available round columns; do not fabricate rounds for a year.

## 4. Fee, stipend, and bond explorer

### `GET /api/v1/institutes/:instituteId/fee-details`

Query parameters: `page`, `limit`, `search`, `session` (`2024|2025|2026`), `counsellingId`, `quotaId`, and `courseClassification` (same enum as ranks). Return one row per course + session + counselling + quota fee record. Default session should be the latest available session for the institute.

Return the complete valid `filters.counsellings` and `filters.quotas` catalogs with stable IDs and display names. The client uses those options in its selectors and sends selected IDs unchanged as `counsellingId` and `quotaId`. Include `State Quota` when it has fee records for the institute.

```json
{
  "filters": {
    "sessions": [2024, 2025, 2026],
    "counsellings": [{ "id": "counselling_aiq", "name": "All India Counseling - PG Medical" }],
    "quotas": [{ "id": "aiq", "name": "AIQ" }],
    "courseClassifications": ["CLINICAL", "PRE_CLINICAL", "PARA_CLINICAL", "NON_CLINICAL"]
  },
  "data": [
    {
      "feeRecordId": "fee_001",
      "course": { "id": "course_anaesthesia", "name": "MD Anaesthesiology", "classification": "CLINICAL", "degreeType": "Degree", "durationYears": 3 },
      "session": 2026,
      "counselling": { "id": "counselling_aiq", "name": "All India Counseling - PG Medical" },
      "quota": { "id": "aiq", "name": "AIQ" },
      "tuitionFee": 30000,
      "stipendYear1": 63864,
      "bondYears": 0,
      "bondPenalty": 0,
      "currency": "INR",
      "updatedFor": 2026
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 24,
  "totalPages": 2
}
```

### `GET /api/v1/institutes/:instituteId/fee-details/:feeRecordId`

The detail route must use the selected fee record ID so the modal matches the selected course/session/counselling/quota combination.

```json
{
  "feeRecordId": "fee_001",
  "course": { "id": "course_hospital_admin", "name": "MD Hospital Administration", "classification": "NON_CLINICAL", "degreeType": "Degree", "durationYears": 3 },
  "session": 2026,
  "counselling": { "id": "counselling_aiq", "name": "All India Counseling - PG Medical" },
  "quota": { "id": "aiq", "name": "AIQ" },
  "fee": {
    "tuition": 30000,
    "hostel": { "min": 10000, "max": 25000, "period": "YEAR", "description": "Rs. 10,000 to Rs. 25,000 p.a. (for Govt Institutes)" },
    "remarks": "Mode of Payment: DD / Challan. Total Rs. 55,600 to be paid at admission.",
    "updatedFor": 2026
  },
  "bond": { "years": 0, "penalty": 0, "remarks": "No bond notified for AIQ as of now.", "updatedFor": 2026 },
  "stipend": { "year1": 63864, "year2": 64604, "year3": 68005, "remarks": "-", "updatedFor": 2026 },
  "deductions": [{ "label": "Seat Leaving Penalty (Course discontinuation)", "description": "Rs. 3 Lakhs + stipend received + 3 years debarment." }],
  "currency": "INR"
}
```

Optional sections/individual values may be null or omitted when no verified information exists. `0` means a confirmed zero and must not stand in for unknown data. Keep remarks as plain text, preserving punctuation and line-readable content. The UI uses `updatedFor` independently for fee, bond, and stipend; a field can have no update marker.

## 5. Courses directory

The course browser is a flat directory backed by `medical_courses`. Search and filters update the list in place; selecting a row has no detail navigation. Mounted under `/api/v1/explore/courses` so Admin `GET/POST /api/v1/courses` (`UG`/`PG` tracks) remains intact.

### `GET /api/v1/explore/courses`

Query parameters:

| Name | Type | Semantics |
|---|---|---|
| `page` | integer, default `1` | 1-based page |
| `limit` | integer, default `30`, max `100` | Page size |
| `search` | string | Case-insensitive partial match on course name and term |
| `clinicalType[]` | string[] | Values such as `CLINICAL`, `NON_CLINICAL`, `PARA_CLINICAL`, `PRE_CLINICAL`; multiple values are ORed |
| `degreeType[]` | string[] | Values such as `DEGREE`, `DEGREE_6_YEARS`, `DIPLOMA`; multiple values are ORed |
| `degreeTerm[]` | string[] | Values such as `DNB`, `DIPLOMA`, `MCH`, `MD`, `MPH`, `MS`; multiple values are ORed |

Filter groups combine with AND. Omitted or empty groups do not constrain results. Return course options independently of institute availability; a course should occur once even if it is offered by many institutes.

Response:

```json
{
  "data": [
    {
      "id": "course_diploma_anaesthesia",
      "name": "Diploma in Anaesthesia",
      "clinicalType": { "id": "para_clinical", "name": "Para-Clinical" },
      "degreeType": { "id": "diploma", "name": "Diploma" },
      "degreeTerm": { "id": "diploma", "name": "Diploma" },
      "durationYears": 2
    },
    {
      "id": "course_md_general_medicine",
      "name": "Doctor of Medicine in General Medicine",
      "clinicalType": { "id": "clinical", "name": "Clinical" },
      "degreeType": { "id": "degree", "name": "Degree" },
      "degreeTerm": { "id": "md", "name": "MD" },
      "durationYears": 3
    }
  ],
  "page": 1,
  "limit": 30,
  "total": 2,
  "totalPages": 1
}
```

### `GET /api/v1/explore/courses/filters`

Return stable, distinct options for the three filter groups. These catalogs must not depend on the current search text or current result page. Each option needs a stable ID and a display name; the mobile client submits IDs to the list endpoint.

```json
{
  "clinicalTypes": [
    { "id": "clinical", "name": "Clinical" },
    { "id": "non_clinical", "name": "Non-Clinical" },
    { "id": "para_clinical", "name": "Para-Clinical" },
    { "id": "pre_clinical", "name": "Pre-Clinical" }
  ],
  "degreeTypes": [
    { "id": "degree", "name": "Degree" },
    { "id": "degree_6_years", "name": "Degree(6 Years)" },
    { "id": "diploma", "name": "Diploma" }
  ],
  "degreeTerms": [
    { "id": "dnb", "name": "DNB" },
    { "id": "diploma", "name": "Diploma" },
    { "id": "mch", "name": "MCh" },
    { "id": "md", "name": "MD" },
    { "id": "mph", "name": "MPH" },
    { "id": "ms", "name": "MS" }
  ]
}
```

The filter sheet supports multi-select, Select all for the currently visible/search-matched options, and Clear filters. View results submits all selected option IDs together. Search inside a filter group is client-side over the returned catalog (or may be server-backed for a large catalog); it must not clear selections hidden by the search text.

## 6. Universities directory and profile

### `GET /api/v1/universities`

Query parameters:

| Name | Type | Semantics |
|---|---|---|
| `page` | integer, default `1` | 1-based page |
| `limit` | integer, default `20`, max `100` | Page size |
| `search` | string | Case-insensitive partial match on university name, type, and state |
| `universityType[]` | string[] | Any selected university type |
| `state[]` | string[] | Any selected state |

University type and state filters combine with AND; values within one filter group combine with OR. Omitted/empty arrays do not constrain results. The directory displays one row per university, even when it is associated with many institutes.

```json
{
  "data": [
    {
      "id": "univ_ntruhs",
      "name": "NTR University of Health Sciences, Vijayawada",
      "universityType": { "id": "state_govt_university", "name": "State Govt University" },
      "state": { "id": "state_ap", "name": "Andhra Pradesh" },
      "websiteUrl": "https://ntruhs.ap.gov.in",
      "instituteCount": 5
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "totalPages": 1
}
```

### `GET /api/v1/universities/filters`

Return stable options for University type and State, independent of page/search. The filter sheet supports searchable multi-select, select all among currently visible options, clear all, and explicit View results.

```json
{
  "universityTypes": [
    { "id": "cps_mumbai", "name": "CPS Mumbai" },
    { "id": "central_autonomous", "name": "Central Autonomous" },
    { "id": "central_university", "name": "Central University" },
    { "id": "deemed", "name": "Deemed to be University" },
    { "id": "nbe", "name": "NBE" },
    { "id": "state_autonomous", "name": "State Autonomous" },
    { "id": "state_govt_university", "name": "State Govt University" },
    { "id": "state_private_university", "name": "State Private University" }
  ],
  "states": [
    { "id": "state_unclassified", "name": "Unclassified" },
    { "id": "state_ap", "name": "Andhra Pradesh" },
    { "id": "state_delhi", "name": "Delhi" }
  ]
}
```

### `GET /api/v1/universities/:universityId`

Return one university's profile metadata. `websiteUrl` is nullable; `instituteCount` is the total active relationship count.

```json
{
  "id": "univ_ntruhs",
  "name": "NTR University of Health Sciences, Vijayawada",
  "universityType": { "id": "state_govt_university", "name": "State Govt University" },
  "state": { "id": "state_ap", "name": "Andhra Pradesh" },
  "websiteUrl": "https://ntruhs.ap.gov.in",
  "instituteCount": 5
}
```

### `GET /api/v1/universities/:universityId/institutes`

Return institutes connected to the selected university. Support `page`, `limit`, and `search` on institute name, city, and state. Use the same institute summary shape as `GET /api/v1/institutes`, including stable institute ID, university, fee range, and beds. Selecting a row routes to `GET /api/v1/institutes/:instituteId` and reuses the existing institute details flow.

```json
{
  "data": [
    {
      "id": "inst_001",
      "name": "Rangaraya Medical College, Kakinada",
      "city": "Kakinada",
      "state": { "id": "state_ap", "name": "Andhra Pradesh" },
      "instituteType": { "id": "government", "name": "Government Institute" },
      "managementType": { "id": "state_authority", "name": "State Authority" },
      "university": { "id": "univ_ntruhs", "name": "NTR University of Health Sciences, Vijayawada" },
      "beds": 1450,
      "feeRange": { "min": 30000, "max": 30000, "currency": "INR", "session": 2026 }
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 5,
  "totalPages": 1
}
```

## 7. Counsellings directory and profile

### `GET /api/v1/counsellings`

Query parameters:

| Name | Type | Semantics |
|---|---|---|
| `page` | integer, default `1` | 1-based page |
| `limit` | integer, default `20`, max `100` | Page size |
| `search` | string | Case-insensitive partial match on display name, state/region, and counselling type |
| `counsellingType[]` | string[] | Selected type IDs; OR within this group |
| `state[]` | string[] | Selected state/region IDs; OR within this group |

When both filters are provided they are ANDed. The directory is sorted by `displayName` ascending by default. Each counselling must have a stable ID that is also accepted by Insights, event, announcement, quota, and preference endpoints.

```json
{
  "data": [
    {
      "id": "counselling_mcc_pg",
      "displayName": "All India Counseling - PG Medical",
      "region": { "id": "central", "name": "Central" },
      "counsellingType": { "id": "all_india", "name": "All India" },
      "iconUrl": null
    },
    {
      "id": "counselling_ap_gov_pg",
      "displayName": "Andhra Pradesh Government Quota - PG Medical",
      "region": { "id": "state_ap", "name": "Andhra Pradesh" },
      "counsellingType": { "id": "government_quota", "name": "Government Quota" },
      "iconUrl": null
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 2,
  "totalPages": 1
}
```

### `GET /api/v1/counsellings/filters`

Return stable catalogs independent of the current query/page. The app presents them as searchable multi-select sections, with select-all per section, Clear filters, and an explicit View results action.

```json
{
  "counsellingTypes": [
    { "id": "all_india", "name": "All India" },
    { "id": "afms", "name": "AFMS" },
    { "id": "government_quota", "name": "Government Quota" },
    { "id": "management_quota", "name": "Management Quota" },
    { "id": "dnb_post_mbbs", "name": "DNB Post MBBS" },
    { "id": "cps", "name": "CPS" }
  ],
  "states": [
    { "id": "central", "name": "Central" },
    { "id": "sponsored", "name": "Sponsored" },
    { "id": "state_ap", "name": "Andhra Pradesh" }
  ]
}
```

### `GET /api/v1/counsellings/:counsellingId`

Return profile header values, external information links, compact timeline/announcement/event/video previews, and user notification settings. Do not duplicate Insights, Choice Lists, or Videos data in this response: those screens already have their own resources. A link URL can be `null` when no official destination is available.

```json
{
  "id": "counselling_mcc_pg",
  "displayName": "All India Counseling - PG Medical",
  "region": { "id": "central", "name": "Central" },
  "counsellingType": { "id": "all_india", "name": "All India" },
  "links": {
    "websiteUrl": "https://mcc.nic.in/pg-medical-counselling/",
    "registrationUrl": "https://mcc.nic.in/pg-medical-counselling/",
    "prospectusUrl": null
  },
  "previews": {
    "timeline": [],
    "announcements": [],
    "events": [],
    "videos": []
  },
  "notificationPreferences": {
    "nerdUpdates": true,
    "announcements": true,
    "eventReminders": true,
    "videos": true
  }
}
```

### `GET /api/v1/counsellings/:counsellingId/quotas`

Return quota labels and stable IDs in display order. The counselling home displays the available quota list; the quota catalog must reflect the selected counselling and current course/session.

```json
{
  "data": [
    { "id": "aiq", "name": "AIQ" },
    { "id": "amu", "name": "AMU" },
    { "id": "bhu", "name": "BHU" },
    { "id": "dnb_post_mbbs", "name": "DNB Post MBBS" }
  ]
}
```

### Timeline, announcements, and events

`GET /api/v1/counsellings/:counsellingId/timeline` returns `{ "data": [{ "id", "title", "startAt", "endAt", "status", "description", "officialUrl" }] }`. `status` is `upcoming`, `live`, `ended`, or `on_hold`; dates must be ISO-8601 with timezone. The same records power the home timeline preview and the full events list/calendar.

`GET /api/v1/counsellings/:counsellingId/announcements` and `/events` accept `page`, `limit`, `search`, `from`, and `to`. Events additionally accept `status[]` and return `startAt`, nullable `endAt`, status, event type, round label, and official link. Announcements return published date, title, summary, category, and official URL. Results are newest-first and paginated.

`GET` and `PATCH /api/v1/counsellings/:counsellingId/notification-preferences` are scoped to the authenticated user. PATCH accepts the four boolean fields shown in the notification sheet (`nerdUpdates`, `announcements`, `eventReminders`, `videos`) and returns the saved preference object.

The profile quick links route to the existing Insights endpoints (`allotments`, `closing-ranks`, `seat-matrix`, `fees-stipend-bond`) and carry the selected counselling ID as initial context. The Videos preview links to the existing Videos experience, filtered to the selected counselling when supported. Choice-list previews use the existing choice-list API; do not add parallel counselling-owned copies.

## Shared rules and acceptance criteria

- **Course scope**: use the authenticated user's course where the account is course-scoped; if Explore supports explicit course selection later, pass the selected course in query parameters.
- **Pagination**: return `page`, `limit`, `total`, `totalPages`; stable sort order must prevent duplicate or skipped records between pages.
- **Search**: trim whitespace, case-insensitive partial matching. Do not require exact phrase/case.
- **Relationships**: all course fee and rank records must include counselling and quota identity. Institute profile identity remains stable when fee/rank data changes.
- **Data provenance**: keep source/last-updated metadata on the backend even if the first UI version only displays the session label. Do not derive official fee, rank, bond, or stipend amounts.
- **Empty states**: return empty `data` and `total: 0`, not an error, for valid filters with no matching records.
- **Error shape**: follow the existing API's standard error envelope for invalid IDs, unauthorized requests, and validation failures.
- **Screens represented**: directory + filters; profile Overview; profile rank and fee previews; full rank explorer; full fee explorer; fee/bond/stipend/deduction detail sheet.
- **Courses directory**: searchable rows show course name, clinical type, degree type, and duration; filter catalog has clinical type, degree type, and degree term. Rows do not require a detail endpoint.
- **Universities directory**: search and filter by university type and state; profile displays university name/type/state/website and associated institutes; selecting an institute opens its existing institute detail experience.
- **Counsellings directory**: search by name/region/type; filters use stable counselling type and state catalogs. Profile actions open the official URL, quota list, existing Insights, existing Choice Lists, counselling events/announcements, and existing Videos destination as appropriate.

## Backend implementation checklist (Completed)

1. [x] Added `managementType`, `localDistinction`, and `universityId` relation (`universities` FK) on `College` (`src/modules/colleges/entities/college.entity.ts`, `src/modules/universities/entities/university.entity.ts`).
2. [x] Modeled fee/stipend/bond fields on `CollegeSeat` (`annualTuitionFee`, `hostelFee`, `hostelFeeMin`, `hostelFeeMax`, `hostelFeePeriod`, `hostelFeeDescription`, `stipendAmount`, `stipendYear2`, `stipendYear3`, `bondYears`, `bondPenalty`, remarks, `deductionDetails`, `degreeTerm`, `durationYears`, `feeUpdatedFor`, `bondUpdatedFor`, `stipendUpdatedFor`).
3. [x] Modeled closing ranks in `ClosingRank` by course/seat, session, round, category (including `GEN-PwD`, `OBC-PwD`, `SC-PwD`), and rank type (`AIR`, `STATE` mapped to `STATE_RANK` / `SR`), including `displayCount`.
4. [x] Implemented `GET /api/v1/institutes` & `GET /api/v1/institutes/filters` in `src/modules/institutes/`.
5. [x] Implemented `GET /api/v1/institutes/:instituteId`, `/closing-ranks`, `/fee-details`, and `/fee-details/:feeRecordId`.
6. [x] Added Rangaraya Medical College reference rows in `colleges-dummy-data.csv`, migration `1795800000000-AddExploreModulesAndMetadata.ts`, and documented final paths in `docs/explore-api.md`.
7. [x] Implemented `GET /api/v1/explore/courses` & `GET /api/v1/explore/courses/filters` in `src/modules/explore-courses/`.
8. [x] Implemented `GET /api/v1/universities`, `/filters`, `/:universityId`, `/:universityId/institutes`, and Admin `POST /api/v1/universities` in `src/modules/universities/`.
9. [x] Implemented `GET /api/v1/counsellings`, `/filters`, `/:counsellingId`, `/quotas`, `/timeline`, `/announcements`, `/events`, `/notification-preferences` (`GET`/`PATCH`), plus Admin `POST` routes in `src/modules/counsellings/`, reusing `CounsellingType.id` across Explore, Insights, Choice Lists, and Videos.
