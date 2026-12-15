# Resources API and UI contract

This file defines the backend contract for the Resources section in the Flutter app. The app uses these endpoints directly; resource titles, sessions, content, and external links must come from the API rather than being embedded in the client.

## Current client mode

The Resources repository currently returns local mock API response objects by default. They use the same `{ "success": true, "data": ... }` envelope and field names defined below, so the screens can be reviewed before the backend is available. These fixtures are in `lib/features/resources/data/resources_repository.dart`; all example URLs use `example.com` or `t.me/example` and are placeholders. When the endpoints below are deployed, set `useMockData: false` when constructing `ResourcesRepository` in `lib/main.dart` to switch the screens to real API responses.

## User flow

1. The user opens **Explore → Resources**.
2. The app loads available sessions and selects the first session returned (the API should return newest first). The user can switch between sessions such as 2026, 2025, and 2024.
3. The app loads the resource sets for the selected session. Each row opens a set by its stable ID.
4. The app loads the set detail and renders its description, grouped entries (for example, month headings), dated text, and external links.

The screenshots show example content, including “Pointers”, “Set 0 - ZyNerd Notes”, “Set 1 - NEET PG 2026 Result”, “Set 2 - Info Video 2026”, “Set 3 - Fee Information 2026”, “Set 4 - All India / State Wise Information 2026”, “Set 5 - All India / State Wise Information 2025”, “Set 6 - All Telegram Groups”, “Set 7 - Certificates And Documents Required 2026”, “Set 8 - Institute Wise Joining Documents 2026 & 2025”, “Set 9 - Documents from Prospectus 2026”, and “Set10 - Court Cases 2026”. These are currently represented as client mock fixtures and should be returned as backend-managed records. Keep the `title` as the user-facing display string.

## Common response envelope

Successful responses use the existing API envelope:

```json
{
  "success": true,
  "data": {}
}
```

The client also accepts `data` as a direct array for list endpoints, but the object envelope below is preferred. Return normal HTTP status codes and the project's standard error envelope for failures. IDs are opaque strings. URLs should be absolute HTTPS URLs whenever possible.

## Endpoints

### `GET /api/v1/resources/sessions`

Returns the available resource years/sessions in display order, newest first.

```json
{
  "success": true,
  "data": {
    "sessions": ["2026", "2025", "2024"]
  }
}
```

The app also accepts session items in object form, for example `{ "year": "2026" }`.

### `GET /api/v1/resources/sets?session=2026`

Returns the sets visible for the requested session. Each set needs a stable `id`, display `title`, and optional short `description`. The app displays the rows in the exact order returned.

```json
{
  "success": true,
  "data": {
    "sets": [
      {
        "id": "pointers-2026",
        "title": "Pointers",
        "description": "Important counselling pointers for 2026."
      },
      {
        "id": "zynerd-notes-2026",
        "title": "Set 0 - ZyNerd Notes",
        "description": "ZyNerd Notes"
      },
      {
        "id": "state-information-2026",
        "title": "Set 4 - All India / State Wise Information 2026",
        "description": "Published information and Telegram groups."
      }
    ]
  }
}
```

Use valid unique IDs. A set can appear in more than one session if appropriate. Return an empty `sets` array when the session has no content.

### `GET /api/v1/resources/sets/{setId}`

Returns one set's detail. `description` is optional. Content may be supplied as ungrouped `entries`, grouped `groups`, or both. Groups are rendered in response order and support month headings or other section labels. Each entry can show a date, title, description/text, and zero or more links.

```json
{
  "success": true,
  "data": {
    "id": "zynerd-notes-2026",
    "title": "Set 0 - ZyNerd Notes",
    "description": "ZyNerd Notes",
    "groups": [
      {
        "title": "March - 2025",
        "entries": [
          {
            "date": "07.03.2025",
            "text": "All India Special Stray Round Seat Matrix has been uploaded in ZyNerd",
            "links": [
              { "label": "ZyNerd Note", "url": "https://example.com/zynerd-note" }
            ]
          }
        ]
      },
      {
        "title": "February - 2025",
        "entries": [
          {
            "date": "25.02.2025",
            "text": "ZyNerd Round 4 or Stray Allotments Upload Update",
            "links": [
              { "label": "ZyNerd Note", "url": "https://example.com/zynerd-note" }
            ]
          }
        ]
      }
    ]
  }
}
```

State-wise information can use the same schema, with two links per entry:

```json
{
  "success": true,
  "data": {
    "id": "state-information-2026",
    "title": "Set 4 - State Counseling 2023 — All Published Information / 2024 Telegram groups",
    "description": "State Counseling 2023 — All Published Information / 2024 Telegram groups",
    "entries": [
      {
        "title": "Andhra Pradesh Government Quota PG 2023 - All Information",
        "links": [
          { "label": "Data", "url": "https://example.com/data" },
          { "label": "Telegram Group", "url": "https://t.me/example" }
        ]
      },
      {
        "title": "Delhi PG 2023 - All Information",
        "links": [
          { "label": "Data", "url": "https://example.com/delhi-data" }
        ]
      }
    ]
  }
}
```

Supported entry fields:

| Field | Type | Purpose |
| --- | --- | --- |
| `date` | string | Optional date shown before entry text, e.g. `07.03.2025`. |
| `title` | string | Optional short entry heading. |
| `description` | string | Optional body text. The client also reads `text` as the body text. |
| `links` | array | Optional clickable links, each with `label` and absolute `url`. |

Supported group fields are `title` and `entries` (the client also accepts `name` and `items`). The detail response title should be the full page heading; the set-list title is used as a fallback while the detail loads.

## Backend behavior

- Preserve list ordering from the source content; do not sort entries alphabetically unless that is the intended editorial order.
- Return the selected session's sets only from the sets endpoint. The `session` query value is a year string.
- Return 404 for an unknown set ID and a validation error for a missing/invalid session.
- Ensure `setId` values remain stable so bookmarked or cached detail routes do not change when a title is edited.
- Do not return HTML for entry bodies. Use plain text plus `links` so the app can render links safely and accessibly.
- Include all records; the current app contract does not paginate resource sets or set detail content.
- Keep links and link labels paired in the same array element. The app opens each valid link in the external browser.

## Flutter integration map

| UI action/data | Endpoint |
| --- | --- |
| Initial session tabs | `GET /api/v1/resources/sessions` |
| Session selection and list rows | `GET /api/v1/resources/sets?session={year}` |
| Tap a set row | `GET /api/v1/resources/sets/{setId}` |

The API base URL already includes `/api/v1`; in Flutter code the paths are `/resources/sessions`, `/resources/sets`, and `/resources/sets/{setId}`.
