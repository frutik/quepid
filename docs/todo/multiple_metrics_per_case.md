# Multiple metrics per case

Plan for scoring a case with more than one scorer: the primary scorer as today, plus a short list of extra scorers stored on the case. Scope is full: background runs, MCP, and the live case UI.

## Where things stand

- A case has one `scorer_id`. Every scoring path uses only that scorer: the browser through `scorer_catalog.js` (one default scorer), background runs through `FetchService#score_snapshot` (`snapshot.scorer`).
- `case_scores` has a `scorer_id` column, but over a dozen readers take "the latest score" without filtering by scorer (case lists, teams, home, the API, annotations, `CaseScoreManager`). Extra rows per scorer would show an extra scorer's number under the primary's name, so extras ride on the primary's row instead (see Data model).
- Snapshot comparisons in the browser are rescored live with the default scorer. Stored per-query scores matter only for background runs.
- Upstream history: o19s/quepid#51 ("Showing multiple query scores") was closed wontfix in 2020; #840 is the open discussion on what metrics Quepid needs.

## Data model

- `Case has_many :extra_scorers, through: :case_extra_scorers` (join model `CaseExtraScorer`, unique on `case_id, scorer_id`; RuboCop forbids new HABTM). The primary `scorer_id` keeps its role: main score, the header widget with the score graph, every "latest score"; each extra gets a header badge without a graph. At most `Case::MAX_EXTRA_SCORERS` (2), so three scorers per case in all, since the browser rescores with each one on every rating change. `Case#replace_extra_scorers!` checks the cap and refuses the primary before assigning.
- Case-level averages: JSON column `case_scores.extra_scores`, `{ "<scorer_id>": average }`, on the primary's row.
- Per-query extra scores in background runs: JSON column `snapshot_queries.extra_scores`, same shape.

## PRs

### 1. Model and API

- Association and migration; cloning a case copies `extra_scorers` (next to `self.scorer = original_case.scorer`).
- `GET api/cases/:id/scorers` also returns `extras`.
- An endpoint to set the extras: each must be a scorer the user can see, and not the primary.
- `case_scores#update` accepts `extra_scores`; `CaseScoreManager` updates them in place with the score and treats changed extras as a new score.
- Tests for each.

### 2. Background runs

- `FetchService#score_snapshot` scores each query with every scorer and fills `extra_scores`.
- The case score row carries the extras' averages in `extra_scores`.
- The snapshot JSON exposes `extra_scores`.

### 3. Live case UI

- `scorer_catalog` keeps the extras next to the default.
- `scoreQuery` and `scoreAllQueries` run each extra and add `extras: { scorerId: { score, maxScore } }`.
- On completion, the extras' averages are saved with the primary score.
- The case header shows the primary as today, plus one badge per extra (no graph), next to the primary's; each badge has an × that removes that extra.
- Each query row shows a smaller badge per extra scorer (score and name) after its main badge, colored on that scorer's own scale.

### 4. Scorer picker and snapshot comparison

- The scorer picker modal gets an "Also show" section under the scorer lists: the extras as removable chips and an "Add scorer…" dropdown, saved through the new endpoint. Clicking a row still only picks the case scorer.
- `diff_case_scores_controller` shows the extras for each compared snapshot.

### 5. MCP (on the MCP branch)

- `update_case` accepts `extra_scorer_ids`.
- `get_snapshot_scores` and `list_snapshots` return the extra scores.
- The `run-experiment` skill reports them.

## Left out

- Book-level metrics.

## Open decisions

- Per-query extra scores: JSON column on `snapshot_queries` (chosen) or a separate table.
- Case-level extras: on the primary's `case_scores` row (chosen) rather than a row per scorer.
- Name: "extra scorers" (chosen) or "secondary metrics". It shows in the UI and the API.
- Upstream: given #51, open an upstream issue for the maintainer's view before building past PR 1.

## Still to check

- Whether case export and import need the extra scorers.
