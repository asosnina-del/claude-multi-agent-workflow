---
name: error-format
description: Use when writing or changing an API route's error handling or validation.
---

# course-api error format and validation

Follow this pattern in every route in `course-api/routes/`.

## Error response shape

Every error response is JSON with a single `error` string:

```json
{ "error": "message" }
```

Never return plain text, HTML, or extra top-level fields on errors.

## Status codes

| Situation | Status | Example message |
| --- | --- | --- |
| Missing or invalid request body/fields | `400` | `name and email are required` |
| Record does not exist, including a malformed `:id` (non-numeric, fractional, `0`, negative) | `404` | `User not found` |
| Created | `201` | (the new record, not an error) |

## Validation pattern

Validate in the route, before touching the store, and return early:

```js
router.post('/', (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) {
    return res.status(400).json({ error: 'name and email are required' });
  }
  const user = store.createUser({ name, email });
  return res.status(201).json(user);
});
```

For lookups, let the store report a missing record, then return `404`:

```js
const user = store.getUser(Number(req.params.id));
if (!user) {
  return res.status(404).json({ error: 'User not found' });
}
return res.json(user);
```

## Rules

- Validate the request body in the route and return `400` on bad input. Return `404` when a record is missing. A malformed `:id` (non-numeric, fractional, `0`, negative) never matches a record, so it is a `404`, not a `400`. Do not add separate id-format validation.
- Always `return` the response so the handler stops.
- Name the problem in the message (which field, which record); keep it short and human-readable.
- All data access goes through `db/store.js`. Routes never hold state.
- Check body field types, not just presence. Ids are not validated separately: `Number(req.params.id)` gives `NaN`, a fraction, `0` or a negative for malformed ids, and the store lookup finds nothing, so they fall through to `404`.
- Add a test for each error path (400 and 404) in `course-api/tests/`.
