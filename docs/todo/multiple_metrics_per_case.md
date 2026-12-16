# Multiple metrics per case

Plan for scoring a case with more than one scorer: the primary scorer as today, plus a short list of extra scorers stored on the case. Scope is full: background runs, MCP, and the live case UI.

## Where things stand

- A case has one `scorer_id`. Every scoring path uses only that scorer: the browser through `scorer_catalog.js` (one default scorer), background runs through `FetchService#score_snapshot` (`snapshot.scorer`).
- `case_scores` already has a `scorer_id` column, and `CaseScoresController#index` already filters by the case's scorer. Extra metrics can be extra rows there, with no schema change to that table.
- Bug to fix first: `CaseScoreManager` compares a new score with `@case.last_score`, the latest row for any scorer. With two scorers saving in turn it would never match and would add a row on every save. It must look up the latest row for the same scorer.
- Snapshot comparisons in the browser are rescored live with the default scorer. Stored per-query scores matter only for background runs.
- Upstream history: o19s/quepid#51 ("Showing multiple query scores") was closed wontfix in 2020; #840 is the open discussion on what metrics Quepid needs.

## Data model

- `Case has_and_belongs_to_many :extra_scorers`, join table `cases_extra_scorers` (`case_id`, `scorer_id`, unique index). The primary `scorer_id` keeps its role: main score, colours, history chart. Cap at about 4 extras, since the browser rescores with each one on every rating change.
- Per-query extra scores in background runs: JSON column `snapshot_queries.extra_scores`, `{ "<scorer_id>": score }`, like the JSON already stored in `case_scores.queries`. The alternative is a `snapshot_query_scores` table: easier to query, but a new model on an already large table.

## PRs

### 1. Model and API

- Association and migration; cloning a case copies `extra_scorers` (next to `self.scorer = original_case.scorer`).
- `GET api/cases/:id/scorers` also returns `extras`.
- An endpoint to set the extras: each must be a scorer the user can see, and not the primary.
- `case_scores#update` accepts `scorer_id`, if it is the primary or one of the extras.
- `CaseScoreManager` compares against the latest score for the same scorer.
- `case_scores#index` takes an optional `scorer_id`.
- Tests for each.

### 2. Background runs

- `FetchService#score_snapshot` scores each query with every scorer and fills `extra_scores`.
- One `case_scores` row is saved per scorer.
- The snapshot JSON exposes `extra_scores`.

### 3. Live case UI

- `scorer_catalog` keeps the extras next to the default.
- `scoreQuery` and `scoreAllQueries` run each extra and add `extras: { scorerId: { score, maxScore } }`.
- On completion, one score is saved per scorer.
- The case header shows the primary as today, plus one small badge per extra (name and value).
- Query rows show the primary only, with the extras in a tooltip, so the row layout stays the same.

### 4. Scorer picker and snapshot comparison

- The scorer picker modal gets an "Also show" multi-select saved through the new endpoint, following the existing modal's structure.
- `diff_case_scores_controller` shows the extras for each compared snapshot.

### 5. MCP (on the MCP branch)

- `update_case` accepts `extra_scorer_ids`.
- `get_snapshot_scores` and `list_snapshots` return the extra scores.
- The `run-experiment` skill reports them.

## Left out

- The history chart and sparkline stay on the primary scorer; a picker for them can come later.
- Extra scores on query rows appear in a tooltip only, not as columns.
- Book-level metrics.

## Open decisions

- Per-query extra scores: JSON column on `snapshot_queries` (chosen) or a separate table.
- Name: "extra scorers" (chosen) or "secondary metrics". It shows in the UI and the API.
- Upstream: given #51, open an upstream issue for the maintainer's view before building past PR 1.

## Still to check

- How a live query gets its scorer (`getDefaultScorer` in `live_query_runtime_owner.js`), for PR 3.
- Whether case export and import need the extra scorers.
