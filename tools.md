# Tools: Backend Handoff

This document is the backend handoff for the **Explore → Tools → Allotment Mapping** flow. The screenshots describe the client experience; the API contract below is proposed because the app currently has no allotment-mapping endpoint.

## Contract conventions

The endpoints and names below are proposed contracts for backend implementation; they are not existing production routes. Unless a section says otherwise:

- Use JSON and wrap successful payloads in `{ "data": ... }`.
- Use one-based `page` and a bounded `limit`; return `total`, `page`, `limit`, and `hasMore` for paginated lists. `total` is the number of matches before pagination.
- Use stable string IDs for entities and filter selections. Display names are labels, not identifiers.
- Multi-select query values may be repeated or comma-separated. Ranges are inclusive. Keep ordering deterministic.
- Use a consistent error envelope, for example `{ "error": { "code": "INVALID_SELECTION", "message": "The selected round is unavailable.", "details": {} } }`. Return `401` unauthenticated, `403` unauthorized, `400` malformed parameters, `404` unknown IDs, and `422` known but unpublished or invalid combinations.
- Do not expose candidate personally identifying information beyond fields explicitly required by the UI and authorized for the user.

## Current client behavior

- The counselling picker reads the existing `GET /counselling-types` endpoint.
- Session and round choices are currently client-side (`2026`, `2025`, `2024`; rounds `1` and `2`). The backend should eventually provide available sessions and rounds for each counselling.
- Mapping rows and the record count currently use clearly isolated demo data in `allotment_mapping_screen.dart`. They are not fetched from an allotment-mapping API and must not be treated as production data.
- The Merit List switch is disabled and displays “Merit list not published by the counselling authority yet.” until publication status is available from the API.
- Search, filtering, table/card presentation, and expanded mapping details are currently handled in the client for the demo records.

## Flow

1. User opens Allotment Mapping and reads the short explanation.
2. User selects a counselling, session, and round in sequence.
3. The results page shows summary metadata, merit-list availability, record count, and the mapping rows.
4. User can filter rows, switch between table and card layouts, and expand a rank card to view mappings in other counselling sessions.

## Existing API dependency

`GET /api/v1/counselling-types` is already used by the app to populate counselling pickers. Expected list fields are `id`, `name`, and optional `subtitle` / `section`. Keep the IDs stable because the client uses them as the counselling identifier.

## Proposed endpoints

### Available sessions and rounds

`GET /api/v1/allotment-mapping/options?counsellingTypeId={id}`

```json
{
  "data": {
    "counsellingTypeId": "all-india-pg",
    "sessions": [
      { "year": 2026, "rounds": [1, 2], "meritListPublished": false },
      { "year": 2025, "rounds": [1, 2, 3], "meritListPublished": true },
      { "year": 2024, "rounds": [1, 2, 3], "meritListPublished": true }
    ]
  }
}
```

Only return sessions and rounds with published allotment data. The UI should not assume that every counselling has the same years or round count.

The options response should also include the available filter values, or expose them through an optional `?includeFilters=true` flag. Each filter option is `{ "id": "...", "name": "..." }`; include `states`, `institutes`, `courses`, `quotas`, `categories`, `admissionStatuses`, `joinedStatuses`, `mappedCounsellings`, and mapped `rounds` when available. This endpoint's `sessions[].rounds` values are the valid selected-counselling rounds.

### Mapping records

`GET /api/v1/allotment-mapping?counsellingTypeId={id}&session=2026&round=1&page=1&limit=50`

Optional query parameters:

- `includeMeritList=true` — include unallotted candidates when that counselling has published its merit list.
- `admitted=true|false` — filter by the candidate's admitted status for the selected counselling.
- `quotaId`, `categoryId`, `instituteId`, `courseId`, `state` — server-side filters when supplied.
- `aiRankMin`, `aiRankMax`, `stateRankMin`, `stateRankMax` — inclusive rank ranges.
- `joinedOnly=true` — return only candidates marked as joined/admitted.
- `onlyMapped=true` — omit rows that have no allotments in other counsellings.
- `mappedCounsellingTypeId` and `rounds` — constrain mapped allotments; `rounds` may be repeated or sent as a comma-separated list.
- `search` — search rank, institute, course, quota, category, or mapped counselling.

Suggested response:

```json
{
  "data": {
    "counsellingTypeId": "all-india-pg",
    "counsellingName": "All India Counseling - PG Medical",
    "session": 2026,
    "round": 1,
    "total": 28723,
    "page": 1,
    "limit": 50,
    "hasMore": true,
    "meritList": {
      "published": false,
      "message": "Merit list not published by the counselling authority yet."
    },
    "records": [
      {
        "id": "mapping-record-id",
        "rank": 1,
        "quota": { "id": "aiq", "name": "AIQ" },
        "category": { "id": "gen", "name": "GEN" },
        "institute": {
          "id": "institute-id",
          "name": "ABVIMS (Dr RML Hosp), Delhi",
          "state": "Delhi"
        },
        "course": { "id": "course-id", "name": "General Medicine" },
        "admitted": true,
        "mappings": [
          {
            "counsellingTypeId": "all-india-pg",
            "counsellingName": "All India PG",
            "session": 2026,
            "round": 2,
            "rank": 1,
            "institute": "ABVIMS (Dr RML Hosp), Delhi",
            "course": "General Medicine",
            "admitted": true
          }
        ]
      }
    ]
  }
}
```

`total` is the result count before pagination. Each record represents a rank in the selected counselling and contains zero or more allotments/mappings for that candidate across other counselling rounds. Return stable record IDs and normalize rank as an integer. `admitted` may be `null` if the authority has not published the status; the UI should display an unknown state instead of treating it as false.

## Saved filters (follow-up)

The filter sheet supports separate selected-counselling and mapped-counselling scopes, rank ranges, joined/admission status, mapped-only rows, counselling, institute, course, quota, category, state, and rounds. The client currently applies these filters to the local demo rows and keeps saved filters in memory only. To persist saved filters across sessions/devices, expose:

- `GET /api/v1/allotment-mapping/saved-filters`
- `POST /api/v1/allotment-mapping/saved-filters`
- `DELETE /api/v1/allotment-mapping/saved-filters/{filterId}`

Suggested saved-filter fields: `id`, `name`, `filters`, `createdAt`, and `updatedAt`. A saved `filters` object should preserve rank ranges, scope, selected values, joined-only, and mapped-only settings.

Use this shape for `GET` list results and the `POST` request/response (the create response includes the generated ID and timestamps):

```json
{
  "data": {
    "savedFilters": [
      {
        "id": "saved-filter-id",
        "name": "Delhi General Medicine",
        "filters": {
          "scope": "mappedCounsellings",
          "aiRank": { "min": 1, "max": 2000000 },
          "states": ["Delhi"],
          "courseIds": ["course-id"],
          "rounds": ["1", "2"],
          "joinedOnly": false,
          "onlyMapped": true
        },
        "createdAt": "2026-12-14T10:00:00Z",
        "updatedAt": "2026-12-14T10:00:00Z"
      }
    ]
  }
}
```

`POST` accepts `{ "name": "...", "filters": { ... } }`; return the created object in `data`. `DELETE` returns `{ "data": { "deleted": true } }`. These endpoints are optional if saved-filter persistence is not part of this release.

## Backend behavior and errors

- Enforce authenticated user access using the app’s existing auth middleware.
- Return an empty `records` list with `total: 0` when the selected combination has no data.
- Return a distinct merit-list publication state; do not omit the field when the list is unavailable.
- Validate counselling ID, session, round, page, and limit. Use `400` for invalid selections and `404` when counselling metadata does not exist.
- Keep response ordering deterministic, preferably by rank ascending and then institute/course.
- Do not return personally identifying candidate details. The mapping feature needs rank and allotment attributes only.

## Client integration work after endpoint delivery

1. Add an API/repository for options and paginated mapping results.
2. Replace the screen's demo rows/count with API data and loading, empty, and error states.
3. Enable Merit List only when the chosen session says `meritListPublished: true`.
4. Send filters and pagination to the server; preserve selected filters when switching layouts.
5. Add saved-filter persistence if it is in scope for the backend release.

## Rank Scan

### Current client status

The Rank Scan tile opens a separate screen with a session selector, table/card modes, row-detail sheet, and a multi-category filter panel. The current screen uses local sample allotment rows and a static total count to reproduce the supplied design. No Rank Scan endpoint is currently present in the client; the shown records must be replaced before production use.

### Proposed endpoints

- `GET /api/v1/rank-scan/options` — available sessions and filter-option counts/values.
- `GET /api/v1/rank-scan?session=2026&page=1&limit=50` — paginated records and total count.
- `GET /api/v1/rank-scan/saved-filters` — saved filter presets for the authenticated user.
- `POST /api/v1/rank-scan/saved-filters` — persist a named filter preset.
- `DELETE /api/v1/rank-scan/saved-filters/{filterId}` — remove a preset.

Options response contract:

```json
{
  "data": {
    "sessions": [2026, 2025, 2024],
    "filters": {
      "rounds": ["0", "1", "1.5", "2", "3"],
      "quotas": [{ "id": "aiq", "name": "AIQ" }],
      "categories": [{ "id": "gen", "name": "GEN" }],
      "states": [{ "id": "delhi", "name": "Delhi" }],
      "institutes": [{ "id": "institute-id", "name": "ABVIMS (Dr RML Hosp), Delhi" }],
      "instituteTypes": [{ "id": "government", "name": "Government Institute" }],
      "courses": [{ "id": "course-id", "name": "General Medicine" }],
      "courseTypes": [{ "id": "clinical", "name": "Clinical" }],
      "degreeTypes": [{ "id": "md", "name": "MD" }],
      "counsellings": [{ "id": "all-india-pg", "name": "All India PG" }],
      "admissionStatuses": ["Admitted", "Not Admitted", "Info NA"],
      "joinedStatuses": ["Joined", "Not joined", "Info NA"]
    }
  }
}
```

Provide filter values across the selected dataset, not only the current page. If values depend on session, accept `session` on this endpoint and return only valid values for that session. The list record should include `stateRank` when available; the UI uses AI rank, state rank, counselling, round, state, institute, course, quota, category, admission status, and joined status.

Suggested list query fields: `aiRankMin`, `aiRankMax`, `rounds`, `quotaIds`, `categoryIds`, `states`, `instituteIds`, `instituteTypes`, `courseIds`, `courseTypes`, `degreeTypes`, `counsellingTypeIds`, `admissionStatuses`, and `joinedStatuses`. Multi-value fields may be repeated or comma-separated. `search` can match rank and the visible allotment labels.

Suggested list response:

```json
{
  "data": {
    "session": 2026,
    "total": 116645,
    "page": 1,
    "limit": 50,
    "hasMore": true,
    "records": [
      {
        "id": "rank-scan-row-id",
        "aiRank": 1,
        "stateRank": 1,
        "counselling": { "id": "all-india-pg", "name": "All India PG" },
        "round": "2",
        "state": "Delhi",
        "institute": { "id": "institute-id", "name": "ABVIMS (Dr RML Hosp), Delhi" },
        "course": { "id": "course-id", "name": "General Medicine" },
        "quota": { "id": "aiq", "name": "AIQ" },
        "category": { "id": "gen", "name": "GEN" },
        "admissionStatus": "Not Admitted",
        "joinedStatus": "Not joined"
      }
    ]
  }
}
```

The detail sheet needs institute name/state, counselling, course, quota, category, and AI rank; the list row also needs round, admission status, and joined status. Keep rank numeric and round as a string because sources may include values such as `1.5`. Return only data the user is authorized to see and avoid personal candidate details.

The filter-options endpoint should provide authoritative values for each filter category. The client currently derives options from its tiny sample dataset, so options must not be inferred from the paginated current page in production. Store saved filter settings as an object containing the rank range and selected values for each category.

For saved-filter responses and mutations, reuse the contract under Allotment Mapping: list returns `{ "data": { "savedFilters": [...] } }`, create accepts `{ "name": "...", "filters": { ... } }` and returns the created object in `data`, and delete returns `{ "data": { "deleted": true } }`. Rank Scan filter JSON must support AI/state rank ranges, rounds, all filter category ID arrays, and admission/joined status arrays. Scope presets to the authenticated user.

## Seat Increases

### Current client status

The **Explore → Tools → Seat Increase** tile opens a dedicated screen with a session selector, total record and seat-increase summaries, table/card layouts, a multi-category filter panel, and a record detail sheet. The client currently uses a small local sample based on the supplied screenshots; the displayed 2,745 record count and 9,783 total increase are reference values, not API data. Replace these values and sample rows when the endpoint is available.

### Proposed endpoints

- `GET /api/v1/seat-increases/options` — available sessions and filter values/counts.
- `GET /api/v1/seat-increases?session=2026&page=1&limit=50` — paginated increases and summary.
- `GET /api/v1/seat-increases/saved-filters` — saved presets for the signed-in user.
- `POST /api/v1/seat-increases/saved-filters` — persist a named preset.
- `DELETE /api/v1/seat-increases/saved-filters/{filterId}` — delete a preset.

Options response contract:

```json
{
  "data": {
    "sessions": [2026, 2025, 2024],
    "filters": {
      "states": [{ "id": "karnataka", "name": "Karnataka" }],
      "institutes": [{ "id": "institute-id", "name": "AJIMS, Mangalore" }],
      "instituteTypes": [{ "id": "private", "name": "Private Institute" }],
      "courses": [{ "id": "course-id", "name": "MD Emergency Medicine" }],
      "courseTypes": [{ "id": "clinical", "name": "Clinical" }],
      "degreeTypes": [{ "id": "md", "name": "MD" }]
    }
  }
}
```

Accept `session` on the options endpoint if available filters differ by session. Return IDs for filter values; the list endpoint accepts those IDs.

Optional list query fields: `states`, `instituteIds`, `instituteTypes`, `courseIds`, `courseTypes`, `degreeTypes`, and `search`. Multi-value filters may be repeated or comma-separated. `search` can match institute, state, course, and remarks. Preserve selected filters when changing table/card layouts.

Suggested response:

```json
{
  "data": {
    "session": 2026,
    "total": 2745,
    "totalSeatIncrease": 9783,
    "page": 1,
    "limit": 50,
    "hasMore": true,
    "records": [
      {
        "id": "seat-increase-record-id",
        "state": "Karnataka",
        "institute": {
          "id": "institute-id",
          "name": "AJIMS, Mangalore",
          "fullName": "AJ Institute of Medical Sciences & Research Centre, Mangalore",
          "type": "Private Institute"
        },
        "course": {
          "id": "course-id",
          "name": "MD Emergency Medicine",
          "courseType": "Clinical",
          "degreeType": "MD"
        },
        "fromSeats": 3,
        "toSeats": 6,
        "increase": 3,
        "remarks": "Increase in Seats in 2026 session"
      }
    ]
  }
}
```

`increase` should equal `toSeats - fromSeats`; return it explicitly for display and validation. The detail sheet uses the same record fields as the list. The options endpoint should provide authoritative filter values rather than deriving them from the current page. Return deterministic ordering and only published records for the requested session. Saved filters should contain selected values by category and be scoped to the authenticated user.

For saved-filter responses and mutations, reuse the contract under Allotment Mapping: list returns `{ "data": { "savedFilters": [...] } }`, create accepts `{ "name": "...", "filters": { ... } }` and returns the created object in `data`, and delete returns `{ "data": { "deleted": true } }`. Seat Increase filter JSON contains the session, selected state/institute/type/course values, and search text.

## Merit List

### Current client status

The **Explore → Tools → Merit List** tile now opens an intro, then guides the user through list type, counselling, and round selection. The result screen has candidate cards/table, sort choices, filters for roll number, marks, AI rank, state rank, and category, plus a candidate detail sheet. The client currently contains a small local example dataset; the displayed `364 Candidates` count and sample candidate data are for layout only and are not production records.

### Proposed endpoints

- `GET /api/v1/merit-lists/options` — available list types, counsellings, sessions, and rounds.
- `GET /api/v1/merit-lists?counsellingId={id}&listType={type}&session=2026&round=1&page=1&limit=50` — paginated candidate rows and total count.

Options endpoint query parameters are optional and progressively narrow the valid choices: `listType`, `counsellingId`, and `session`. Suggested response:

```json
{
  "data": {
    "listTypes": [
      { "id": "in-service", "name": "In-Service Merit List" },
      { "id": "in-service-minority", "name": "In-Service Minority Merit List" },
      { "id": "non-service", "name": "Non-Service Merit List" },
      { "id": "non-service-minority", "name": "Non-Service Minority Merit List" },
      { "id": "non-service-pwd", "name": "Non-Service PwD Merit List" }
    ],
    "counsellings": [
      { "id": "andhra-pradesh-govt-pg", "name": "Andhra Pradesh Government Quota - PG Medical" }
    ],
    "sessions": [
      { "year": 2026, "rounds": ["1"], "published": true }
    ],
    "filters": {
      "categories": [{ "id": "bca-fem", "name": "BCA-FEM" }]
    }
  }
}
```

Return only valid/published choices at each selection step; if the caller supplies `listType` or `counsellingId`, constrain the subsequent options accordingly. Category options are for the chosen list/session/round.

Optional result query fields: `rollNo`, `marksMin`, `marksMax`, `aiRankMin`, `aiRankMax`, `stateRankMin`, `stateRankMax`, and `categories`. Sorting should accept `sortBy=default|aiRank|stateRank|marks` and `sortOrder=asc|desc`. For multiple selected categories, support an explicit `categoryMatch=any|all` (the UI offers both). Validate that the requested list type, counselling, session, and round exist and are published before returning results.

Suggested response:

```json
{
  "data": {
    "counsellingId": "andhra-pradesh-govt-pg",
    "counsellingName": "Andhra Pradesh Government Quota - PG Medical",
    "listType": "in-service",
    "listTypeName": "In-Service Merit List",
    "session": 2026,
    "round": "1",
    "total": 364,
    "page": 1,
    "limit": 50,
    "hasMore": true,
    "records": [
      {
        "id": "merit-candidate-row-id",
        "serialNumber": 1,
        "rollNumber": "26661014114",
        "marks": 494.0,
        "allIndiaRank": 13561,
        "stateRank": 1,
        "categories": ["BCA-FEM"]
      }
    ]
  }
}
```

The options response should expose only published combinations as shown above. Keep result ordering deterministic; for `sortBy=default`, return the official merit list order. The client filters locally for its sample data, but production filtering and sorting should use the result query parameters described above. Restrict rows to the eligibility and publication scope of the selected list; do not include candidate names, contact details, or other unnecessary personal data. The current Merit List filter UI has no save-filter control, so saved-filter routes above are optional/future scope and are not needed to implement the supplied screen flow.
