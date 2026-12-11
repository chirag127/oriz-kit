---
title: File format
description: Shape of each JSON data file.
---
Every file has this shape:

```json
{ "version": 1, "updatedAt": "2026-12-12T00:00:00Z", "items": [] }
```

- `version`: schema version, bumped on breaking change.
- `updatedAt`: ISO 8601 time of the last Action run.
- `items`: the records.
