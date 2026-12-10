# Choices Feature: Backend Contract Proposal

This document describes the Choices flow observed in the supplied screenshots and the API contract the Flutter mock currently expects. It is a proposal for review with the backend developer, not a claim that these endpoints already exist.

## 1. User flow from the screenshots

1. The **Choices** tab shows the choice-list introduction and a draggable **My Choice Lists** panel.
2. The panel groups saved lists by counselling and course. A search filters counselling groups and list names. Selecting a list opens its folder.
3. **Create choice list** opens a searchable counselling selector.
4. Selecting a counselling opens **Create Choice List**. The user enters a title and chooses:
   - **Custom Choice List**: create an empty draft, then add colleges and order them manually. This path should not require rank/category preferences at creation time.
   - **Auto Generate List**: check the counselling's configuration. If it is incomplete, show **Counselling Not Configured** and offer **Configure**.
5. The AI configuration overview has six sections: Rank, Courses, Institute Type, Institute State, Quota, and Category. Each section is editable and saved for the selected counselling. One reference screenshot shows Rank set to `66`; that is only the screenshot's example value. The current app starts with rank unset and asks the user to enter their own rank. Notifications are not part of this configuration flow.
6. After all six sections are set, continue to generate the recommended list and open its folder.
7. A folder has chance-level filtering, filters, sorting, year selection, table/list views, college details, add-choice, and remove-choice actions. **Add new choice** opens a form with the counselling context and four required selections: Institute, Course, Quota, and Category. Each selection opens a searchable single-select sheet. Adding is enabled after all four have been selected.
8. After choices are added, the list-style view shows order, state, institute, course, quota, and category. The table-style view horizontally scrolls across institute, historical closing ranks by year/round, category, fee, year-one stipend, bond years, bond penalty, beds, and chance level. The supplied reference shows 2024 R1–R5, 2025 R1–R4, and 2026 R1–R2. Values without data display as a dash or unavailable information.
9. Tapping a choice row opens its details sheet: institute name/location, counselling, course, quota, category, and chance level, plus a “Spotted an error? Let us know” action. The row's three-dot menu has **Delete**, **Mark as**, and **Move** with upward/downward arrow icons. Move opens First, Last, or a custom 1-based choice number and saves the resulting order.

10. Folder controls include a multi-select chance-level filter (Safe, Moderate, Aspirational), a filter panel, sorting by choice number or institute name in ascending/descending order, and a download modal for PDF or CSV. The filter panel supports checkbox facets for Quota, Category, State, Institute, Institute type, Course type, Course, and Degree type, plus numeric ranges for Beds, Fee, Bond years, and Bond penalty. “View results” applies selections; “Save filter” saves the current selection for reuse. Sorting only changes the display until the user taps **Apply as My Choice Order**.

## 2. Current local mock behavior

The app currently uses an in-memory mock repository for the Choices feature. It contains sample counselling types, initial lists, sample configuration options, and predefined college rows for both custom entry and AI generation. A new counselling preference starts with every field unset; rank is entered by the user and is never prefilled with the screenshot's example value `66`. AI generation builds a request from all six configured values (rank, courses, institute types, states, quotas, and category), filters the local fixture rows, calculates a chance label from the selected rank/session, and stores the resulting rows in the generated folder. Changes last only until the app process is restarted.

The mock option values are illustrative and must be replaced by backend option data. The mock does not call the live Choices endpoints. The custom-choice selector currently uses the labels shown in the latest screenshots (sample values below); these are not claimed to be complete production catalogues.

Mock coverage at handoff:

| Behavior | Current frontend behavior |
| --- | --- |
| Counselling types and saved choice lists | In-memory repository fixtures; no Choices HTTP request is made. |
| Preference configuration | Rank, courses, institute types, states, quotas, and candidate category are stored in memory per counselling. New preferences start unset. |
| Custom list creation and adding a choice | Creates local list/row data from the mock selector catalogues. |
| AI list generation | Builds the full preference request locally, filters four fixture templates, and uses clearly named sample rows when there is no exact fixture match. |
| Folder row actions | Add, delete, mark-as, and reorder update the in-memory mock list. |
| Folder filters, sorting, year selection, and views | Applied locally in the folder screen; saved filter presets do not sync to the backend. |
| PDF/CSV export | The format picker is implemented, but it does not create or download a file. |
| “Spotted an error? Let us know” | UI placeholder; no submission is sent. |

This is simulated repository behavior, not a mock HTTP server. Replacing it with backend integration still requires implementing the proposed endpoints and mapping their responses into the existing screen models.

## 3. Existing documented endpoints

The existing `colleges-and-choice-lists-api.md` documents these routes:

| Method | Route | Documented purpose |
| --- | --- | --- |
| GET | `/api/v1/counselling-types` | List counselling types |
| GET | `/api/v1/choice-lists` | List the user's folders/lists |
| POST | `/api/v1/choice-lists` | Create a choice list |
| POST | `/api/v1/choice-lists/auto-generate` | Generate a recommended list |
| GET | `/api/v1/choice-lists/:id` | Read a list and its choices |
| POST | `/api/v1/choice-lists/:id/items` | Add choices |
| PATCH | `/api/v1/choice-lists/:id/reorder` | Reorder choices |
| DELETE | `/api/v1/choice-lists/:id/items/:itemId` | Remove a choice |
| PUT | `/api/v1/choice-lists/:id/save` | Save/sync the list |
| GET | `/api/v1/colleges` | Search/filter colleges |

All routes are documented as requiring the access-token Bearer header.

## 4. Contract gaps to resolve

### 4.1 Custom draft creation requires AI inputs today

The current docs mark `session`, `neetRank`, and `candidateCategory` required for `POST /choice-lists`. The screenshot flow creates a blank Custom folder first and fills choices afterward. Rank and category belong to AI recommendations and should not block an empty custom draft.

**Proposed behavior:** let Custom create a minimal draft using `title` and `counsellingTypeId` (and `course`/`session` only if the backend truly needs them to identify the folder). Make rank/category optional until the user enters them later.

The documented `PUT /choice-lists/:id/save` requires `items[]` and does not include `session`, `course`, or `counsellingType`. It cannot currently update all folder metadata/preferences after creation. Add a draft update endpoint or extend the existing update contract.

### 4.2 Auto-generation configuration has no documented read/save API

The screenshots show six saved configuration sections, but no endpoint in the current API guide loads or saves them. The auto-generate endpoint also does not document the full multi-select configuration shown in the UI (courses, institute types, institute states, quotas) or the selected candidate category.

**Proposed endpoints:**

```http
GET /api/v1/counselling-types/:counsellingTypeId/preferences
PUT /api/v1/counselling-types/:counsellingTypeId/preferences
```

The GET response should include saved preferences, completeness, and the available options needed to render each selector. The PUT request should persist the selected values for the current user and counselling.

Suggested preference shape (IDs/slugs are preferred over display labels):

```json
{
  "session": "2026",
  "rank": {
    "value": 66,
    "type": "AIR"
  },
  "courses": ["course-id-1"],
  "instituteTypes": ["GOVT", "DEEMED"],
  "instituteStates": ["Meghalaya"],
  "quotas": ["AIQ", "STATE_QUOTA"],
  "category": "GEN"
}
```

`rank.type` is a backend decision: the UI reference mentions both AIR and State Rank, so the API must define how the rank is identified. The response should provide the supported rank types and option values instead of requiring the app to guess them.

Example GET response:

```json
{
  "data": {
    "counsellingTypeId": "counselling-id",
    "session": "2026",
    "isConfigured": false,
    "configuredSections": 1,
    "preferences": {
      "rank": { "value": 66, "type": "AIR" },
      "courses": [],
      "instituteTypes": [],
      "instituteStates": [],
      "quotas": [],
      "category": null
    },
    "availableOptions": {
      "courses": [],
      "instituteTypes": [],
      "instituteStates": [],
      "quotas": [],
      "categories": [],
      "rankTypes": ["AIR", "STATE"]
    }
  }
}
```

### 4.3 Auto-generate must accept the complete preference snapshot

The current documented `POST /choice-lists/auto-generate` requires `session`, `neetRank`, and `candidateCategory`; it documents only a single `course`, `counsellingType`, and `domicileState`. The UI allows multiple courses, institute types, states, and quotas, plus one candidate category. The Flutter mock now passes this complete snapshot with the request, so generation is deterministic for the exact values the user just configured and does not depend on a potentially stale preference record.

**Required contract change:** accept the current preference snapshot on auto-generation. The preferences endpoint should still save the settings for future edits, but auto-generation should use the values in this request as its source of truth.

```http
POST /api/v1/choice-lists/auto-generate
```

```json
{
  "title": "My PG choice list",
  "counsellingTypeId": "counselling-id",
  "counsellingType": "All India Counseling - PG Medical",
  "course": "PG",
  "session": "2026",
  "round": "ROUND_1",
  "neetRank": 66,
  "rankType": "AIR",
  "courses": ["course-id-1", "course-id-2"],
  "instituteTypes": ["GOVERNMENT", "DEEMED"],
  "instituteStates": ["Meghalaya", "Manipur"],
  "quotas": ["AIQ", "DNB_POST_MBBS"],
  "candidateCategory": "GEN",
  "limit": 50
}
```

`counsellingTypeId` and catalogue IDs/slugs should be canonical. The display-name `counsellingType` field above is included to keep the mock/API boundary explicit and may be omitted once the server resolves the ID. Values within each array are OR-ed; the selected dimensions are AND-ed. `All India` in `instituteStates` means no state restriction. `rankType` must be one of the backend-supported rank types (the mock currently sends `AIR`). `neetRank: 66` is an example only; the app starts unset and sends the rank entered by the user. **Session format needs agreement:** the current mock sends a year such as `2026`, while the existing API guide uses an academic session such as `2025-26`. Decide the canonical value and align the client, cutoff data, and API examples. The endpoint should validate that all six configuration sections are present, use this request snapshot to generate rows, create the list and list items atomically, and return both the created list summary and generated items.

Suggested response shape:

```json
{
  "data": {
    "list": {
      "id": "choice-list-id",
      "title": "My PG choice list",
      "counsellingTypeId": "counselling-id",
      "counsellingType": "All India Counseling - PG Medical",
      "course": "PG",
      "session": "2026",
      "round": "ROUND_1",
      "neetRank": 66,
      "rankType": "AIR",
      "candidateCategory": "GEN",
      "status": "SAVED",
      "itemCount": 2,
      "createdAt": "2026-12-09T12:00:00.000Z"
    },
    "items": [
      {
        "id": "choice-item-id-1",
        "collegeSeatId": "college-seat-id-1",
        "priorityOrder": 1,
        "chanceTag": "REALISTIC",
        "userChanceTag": null,
        "collegeId": "college-id-1",
        "collegeName": "NEIGRIHMS, Shillong",
        "state": "Meghalaya",
        "city": "Shillong",
        "instituteType": "GOVT",
        "programName": "DNB Anaesthesiology",
        "course": "PG",
        "counsellingType": "All India Counseling - PG Medical",
        "quotaName": "DNB Post MBBS",
        "seatCategory": "GEN",
        "address": "Shillong, Meghalaya",
        "annualTuitionFee": 180000,
        "stipendAmount": 90000,
        "bondYears": 2,
        "bondPenalty": "1000000",
        "bedsCount": 50,
        "closingRanks": [
          {"session": "2024-25", "round": "ROUND_1", "candidateCategory": "GEN", "closingRank": 19000},
          {"session": "2025-26", "round": "ROUND_1", "candidateCategory": "GEN", "closingRank": 18200},
          {"session": "2026-27", "round": "ROUND_1", "candidateCategory": "GEN", "closingRank": 18000}
        ]
      }
    ]
  }
}
```

Return `items: []` and a valid created list when the preferences match no seats, so the user can still open and edit the generated folder. Each generated row must use the same item shape as `GET /choice-lists/:id` and include the fields needed by the folder's table/list views and college details sheet. Keep the existing guide's field names (`chanceTag`, `annualTuitionFee`, `stipendAmount`, `bedsCount`, and `quotaName`) and extend the row with `seatCategory`, `address`, `userChanceTag`, and `closingRanks[]`. Each closing-rank entry should identify its session, round, candidate category, and rank; missing entries display as a dash. The API guide uses sessions such as `2025-26`, while the screenshots label tabs by year (2024, 2025, 2026); confirm the canonical session format and document how it maps to the year label.

#### Mock AI rows and ranking behavior

The current local implementation uses four predefined seat templates (NEIGRIHMS, Regional Institute of Medical Sciences, North Eastern Indira Gandhi Regional Institute, and Grant Government Medical College). It filters exact fixture matches by selected course, institute type, state, quota, and category. If the selected values have no exact fixture match, it creates clearly named `Sample Institute` rows by projecting the selected values onto the templates, so the demo folder does not appear broken for combinations the small fixture set does not cover. It selects the cutoff matching `<session> R1` (falling back to the fixture's default closing rank) and computes a mock chance label relative to the supplied rank. This fixture and threshold logic exist only to make the complete flow usable before the backend is ready; production recommendations and thresholds must be determined server-side.

### 4.4 College catalog fields/options need alignment

The current documented `POST /choice-lists/:id/items` accepts `collegeSeatId`, `priorityOrder`, and optional `notes`. The Custom **Add new choice** UI instead asks the user to select a counselling context, institute, course, quota, and category. The backend must provide the catalogues for those selectors and a way to resolve that combination to the actual seat. Prefer stable IDs in the app and request body; labels below are for display only.

Suggested catalogue needs (these can be separate routes or one filterable endpoint):

```http
GET /api/v1/counselling-types/:counsellingTypeId/choice-options?search=&field=institute
GET /api/v1/counselling-types/:counsellingTypeId/choice-options?search=&field=course
GET /api/v1/counselling-types/:counsellingTypeId/choice-options?search=&field=quota
GET /api/v1/counselling-types/:counsellingTypeId/choice-options?search=&field=category
```

Each result should carry a stable ID and display name. Institute results should also carry state and institute type. Course, quota, and category options should be scoped to the selected counselling and, where applicable, the chosen institute/course so the form cannot produce an invalid combination. For large datasets, support server-side search and pagination.

After selection, either expose an endpoint that resolves the selected IDs to a valid `collegeSeatId`, then call the existing add-item endpoint, or extend each entry in the existing `items[]` request to accept the selected IDs and resolve the seat server-side. Keep the existing `collegeSeatId` form supported for current clients.

Proposed extended request (the selected-ID fields are **not** in the current API guide):

```http
POST /api/v1/choice-lists/:id/items
```

```json
{
  "items": [
    {
      "counsellingTypeId": "counselling-id",
      "instituteId": "institute-id",
      "courseId": "course-id",
      "quotaId": "quota-id",
      "categoryId": "seat-category-id",
      "priorityOrder": 1
    }
  ]
}
```

The response should include the created list-item ID, resolved `collegeSeatId`, selected labels/IDs, and its resulting priority order. Keep the existing `collegeSeatId` request supported if other clients already use it.

#### Screenshot values to seed/confirm for the custom form

These are example display values from the supplied screenshots, not a complete or canonical catalogue:

- **Institute:** Aayush NRI HPL, Vijayawada; ACSR Medical College, Nellore; ASRAM Hosp, Eluru, Andhra; Alluri Sitaram Raju, Eluru; AmaraHosp, Karakambadi, Tirupati; Andhra Hospital, Vijayawada; Andhra Med Coll, Vizag; Ankura HospWom&Child, Tirupathi; Area Hospital, Gudivada, AP; Apollo Hospital, Kakinada; Apollo Hospital, Vizag; Apollo IMS & Research Centre, Chittoor.
- **Course:** DA, DCARDIO, DCH, DCP, DCM, DDVL, DDIAB, DEM, DFM, DHEALTHA, DHEALTHE, DUA.
- **Quota:** APMgmt-CA NRI, APMgmt-CA SF, APMgmt-S1-All-CatB, APMgmt-S1B-LOC-CatB, APMgmt-S2-CatC-NRI, APMgmt-S3-CatC-Inst.
- **Category:** CA SF, S1, S1A, S1B, S2, S3.

The category above describes the seat/category option shown while adding a choice. It is distinct from the AI configuration's candidate category (for example `GEN`, `EWS`, `OBC`, `SC`, or `ST`) unless the backend confirms these are the same domain. Do not map one to the other based on similar wording alone.

The counselling field is prefilled from the current choice-list context in the form. Confirm whether backend catalogue lookups should use the choice list's `counsellingTypeId` and whether a list can contain rows from only that counselling.

### 4.5 Responses and errors

Please confirm consistent response envelopes and validation errors for list creation, preferences, auto-generation, add/remove/reorder, and college search. In particular, define responses for:

- counselling preferences not configured;
- no colleges matching the saved preferences;
- a duplicate list title, if titles must be unique;
- stale list versions / multi-device conflicts.

### 4.6 Row actions and choice details

The existing API guide already documents remove and reorder endpoints. The frontend's row menu additionally needs a **Mark as** action for a user-assigned chance label (Safe / Moderate / Aspirational). The existing API's computed `chanceTag` enum is `DREAM | REALISTIC | SAFE | UNKNOWN`; retain those canonical values and map them in the UI as `DREAM → Aspirational`, `REALISTIC → Moderate`, and `SAFE → Safe`. Store the user's override separately as `userChanceTag` (`DREAM | REALISTIC | SAFE`) so recommendation recalculation does not erase it. The choice details sheet needs counselling, course, quota, seat category, institute location/details, and the displayed chance label.

Proposed chance-level update endpoint (not in the existing API guide):

```http
PATCH /api/v1/choice-lists/:id/items/:itemId
```

```json
{ "userChanceTag": "REALISTIC" }
```

Return the updated item using the same item shape documented for auto-generation and folder details.

For **Move up/down**, the UI turns First, Last, or Custom choice number into an ordered item list. The existing API guide already defines `PATCH /api/v1/choice-lists/:id/reorder` with `version` and `orderedItemIds` (choice-list item IDs, not college-seat IDs). Send every item ID in the new order; the server resequences `priorityOrder` and returns the updated folder. The UI's **Apply as My Choice Order** uses the same operation.

The existing `DELETE /choice-lists/:id/items/:itemId` covers Delete; the UI asks the user to confirm before calling it. The details-sheet “Spotted an error? Let us know” action needs a destination or endpoint from product/backend; it is currently only a UI placeholder.

### 4.7 Folder filters, sorting, and export

The filter panel needs filter values scoped to the current choice list/counselling and numeric range metadata for Beds, Fee, Bond years, and Bond penalty. Prefer returning filter facets and min/max bounds from the server rather than making the app infer valid values from only the currently loaded page.

Suggested endpoint:

```http
GET /api/v1/choice-lists/:id/filter-options
```

Example response shape:

```json
{
  "data": {
    "quota": [{ "id": "quota-id", "name": "AFMS" }],
    "category": [{ "id": "category-id", "name": "GEN" }],
    "states": [{ "id": "state-id", "name": "Meghalaya" }],
    "institutes": [{ "id": "institute-id", "name": "100 Bedded MCh Hospital, Panaliar" }],
    "instituteTypes": [{ "id": "type-id", "name": "Government Institute" }],
    "courses": [{ "id": "course-id", "name": "DA" }],
    "courseTypes": [{ "id": "clinical", "name": "Clinical" }],
    "degreeTypes": [{ "id": "diploma", "name": "Diploma" }],
    "chanceLevels": ["SAFE", "REALISTIC", "DREAM", "UNKNOWN"],
    "ranges": {
      "bedsCount": { "min": 0, "max": 10000 },
      "annualTuitionFee": { "min": 0, "max": 10000000 },
      "bondYears": { "min": 0, "max": 10 },
      "bondPenalty": { "min": 800000, "max": 10000000 }
    }
  }
}
```

The frontend currently applies filters to the in-memory list. Confirm whether production filtering should be server-side for paginated folders, and define the query parameter format for multiple values/ranges. Also define where saved filter presets live (per user, list, or device) and provide read/write endpoints if they should sync.

The existing API guide documents only Excel export (`GET /choice-lists/:id/export`). The current UI asks for **Download as PDF** and **Download as CSV**. Extend that export route with a format parameter, preserving Excel if needed:

```http
GET /api/v1/choice-lists/:id/export?format=pdf
GET /api/v1/choice-lists/:id/export?format=csv
```

Return the correct file content type and filename. The frontend shows the PDF/CSV menu, but actual file generation/download remains unconnected until this API is available.

Sorting by choice number or institute name is display-only. **Apply as My Choice Order** sends the resulting ordered item IDs to the existing reorder endpoint and persists the new order. Keep display sort separate from `priorityOrder` until the user explicitly applies it.

## 5. Suggested response shapes

### List groups (`GET /choice-lists`)

The existing flat `data[]` response is sufficient for grouping by `counsellingTypeId` and `course` in the app. Each item should include:

```json
{
  "id": "list-id",
  "title": "My PG choice list",
  "course": "PG",
  "session": "2026",
  "counsellingTypeId": "counselling-id",
  "counsellingType": "All India Counseling",
  "status": "DRAFT",
  "itemCount": 0,
  "createdAt": "2026-12-08T10:00:00.000Z",
  "updatedAt": "2026-12-08T10:00:00.000Z"
}
```

### Custom create (`POST /choice-lists`)

Proposed minimal body for an empty draft:

```json
{
  "title": "My custom list",
  "counsellingTypeId": "counselling-id",
  "course": "PG",
  "session": "2026"
}
```

Return the created list object, including its stable `id`, `status: "DRAFT"`, and `itemCount: 0`.

### Folder details (`GET /choice-lists/:id`)

Return the list metadata and ordered items using the same item shape shown in the auto-generate response above. Preserve existing API names (`id`, `collegeSeatId`, `chanceTag`, `annualTuitionFee`, `stipendAmount`, `bedsCount`, and `quotaName`) and add `userChanceTag` plus `closingRanks[]` history. The current API guide already uses a flattened item shape; extend it with the missing UI fields instead of returning a second, differently named item schema. Confirm whether fee, stipend, bond, and beds belong on the seat, institute, or a session-specific record. Return the available year/round columns for the selected counselling/session because round counts can change.

## 6. Decisions needed from backend

1. Can Custom draft creation omit rank, category, and session? Which fields are truly necessary to create an empty folder?
2. Are user preferences scoped by counselling type, course, session, or a combination?
3. What rank types are supported (AIR, State Rank, marks-to-rank estimate), and what is the exact configuration payload?
4. The current API defines `candidateCategory` as one enum value. Confirm that the AI configuration's Category is single-select; are courses, states, institute types, and quotas multi-select? Confirm the separate seat-category catalogue and its relationship, if any, to `candidateCategory`.
5. What canonical IDs/slugs map to the UI quota labels?
6. Should AI generation create the folder in one request, or create a draft first and then populate it?
7. What happens if preferences are complete but zero colleges match?
8. Which choice-list fields can be updated after draft creation, and which endpoint saves/reorders/removes choices?
9. Can backend provide counselling-scoped, searchable institute/course/quota/seat-category catalogues and resolve a selected combination to a `collegeSeatId`? What are the stable IDs and valid dependency rules between these four selectors?
10. Can folder filter facets/ranges be returned by an endpoint and can saved filter presets sync per user? What export format parameter supports PDF/CSV alongside the existing XLSX response?

## 7. Frontend integration plan after contract approval

Keep the screen and Cubit flow unchanged. Replace the mock repository implementation with Dio-backed methods for list retrieval, counselling options, preference read/write, custom draft creation, AI generation, folder details, and college item operations. Keep the response/request models aligned with the agreed contract and remove the mock source once API behavior is verified.
