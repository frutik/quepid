import { Controller } from "@hotwired/stimulus"
import { subscribeToStore } from "utils/store_subscription"
import { formatScore, scoreToColor, renderScoreState } from "utils/scoring"
import { getCoreStores } from "utils/core_store_access"
import { snapshotColumnLabel } from "utils/diff_scores"

/**
 * Renders the case-level snapshot comparison scores.
 *
 * The live-query runtime still calculates these scores while scoring is being
 * migrated, but the header no longer depends on the old qscore-case
 * component or its scope bindings.
 */
export default class extends Controller {
  connect() {
    this.store = getCoreStores().documents
    // Case diffs change only with case-wide events; a single query's change can't affect them,
    // and re-rendering on every query's change during a large case's load adds up.
    this.onStoreChange = (event) => {
      if (event.detail.queryId == null) this.render()
    }
    this.unsubscribeStore =
      this.store &&
      subscribeToStore(this.store, { change: this.onStoreChange, reset: this.onStoreChange })
    // The "Current" group follows the case's own scores.
    this.scoring = getCoreStores().scoring
    this.onScoringChange = () => this.render()
    this.unsubscribeScoring =
      this.scoring && subscribeToStore(this.scoring, { change: this.onScoringChange })
    this.render()
  }

  disconnect() {
    this.unsubscribeStore?.()
    this.unsubscribeScoring?.()
  }

  render() {
    this.element
      .querySelectorAll("[data-diff-case-scores-generated]")
      .forEach((group) => group.remove())
    const searchers = this.store?.caseDiffs() || []
    if (searchers.length > 0 && getCoreStores().diff?.includeNow?.() === true) {
      this.element.append(this.nowGroup())
    }

    // One group per snapshot, like a query row's column: its heading ("#116 · 12/15/26"),
    // then its scorer's badge and its extra scorers' badges, each labelled with its scorer.
    searchers.forEach((searcher) => {
      const group = document.createElement("div")
      group.className = "case-score-group"
      group.dataset.diffCaseScoresGenerated = "true"
      group.title = searcher.name || "Snapshot"

      const heading = document.createElement("div")
      heading.className = "case-score-group-heading"
      heading.textContent = snapshotColumnLabel(searcher)

      const badges = document.createElement("div")
      badges.className = "case-score-group-badges"
      badges.append(
        this.badge("case-score diff-score", searcher.score, searcher.score?.scorerName),
        ...Object.values(searcher.score?.extras || {}).map((extra) =>
          this.badge("case-score extra-score diff-extra", extra, extra.name)
        )
      )

      group.append(heading, badges)
      this.element.append(group)
    })
  }

  // The current search's scores as the first group, standing in for the case's own widgets,
  // which the header hides while comparing. Its scorer's name is the case score's own label.
  nowGroup() {
    const caseScore = this.scoring?.caseScore || {}
    const scorerName = this.element.querySelector("[data-qscore-case-target='label']")?.textContent
    const group = document.createElement("div")
    group.className = "case-score-group"
    group.dataset.diffCaseScoresGenerated = "true"
    const heading = document.createElement("div")
    heading.className = "case-score-group-heading"
    heading.textContent = "Current"
    const badges = document.createElement("div")
    badges.className = "case-score-group-badges"
    badges.append(
      this.badge("case-score diff-score", caseScore, scorerName),
      ...Object.values(caseScore.extras || {}).map((extra) =>
        this.badge("case-score extra-score diff-extra", extra, extra.name)
      )
    )
    group.append(heading, badges)
    return group
  }

  badge(className, { score, maxScore } = {}, labelText) {
    const badge = document.createElement("div")
    badge.className = className
    const rating = document.createElement("div")
    rating.className = "header-rating"
    const shown = score ?? "?"
    rating.style.backgroundColor = scoreToColor(shown, maxScore || 1)
    const value = document.createElement("span")
    value.className = "scorable-score"
    value.textContent = formatScore(shown)
    const label = document.createElement("span")
    label.className = "query-score-label low-profile"
    label.textContent = labelText || ""
    rating.append(value, label)
    renderScoreState(rating, shown)
    badge.append(rating)
    return badge
  }
}
