import { Controller } from "@hotwired/stimulus"
import { subscribeToStore } from "utils/store_subscription"
import { formatScore, scoreToColor, renderScoreState } from "utils/scoring"
import { getCoreStores } from "utils/core_store_access"
import { getJson, putJson } from "api/json"
import { CORE_EVENTS } from "utils/core_events"

/**
 * Renders one score badge per extra scorer (no history graph; that stays the
 * primary's) right after the primary case score widget this controller sits on. The widgets are siblings so the `.case-score` position
 * rules in qscore.css apply to them as they do to the snapshot comparison
 * badges.
 *
 * Widgets are kept per scorer id and only their badges update on rescoring.
 *
 * Each widget's × removes that scorer from the case's extras, then announces the
 * change the way the scorer picker does, so the case rescores and the header refreshes.
 */
export default class extends Controller {
  static values = {
    caseId: Number,
    extrasUrl: String,
    scorersUrl: String
  }

  connect() {
    this.store = getCoreStores().scoring
    this.widgets = new Map()
    this.unsubscribeStore =
      this.store && subscribeToStore(this.store, { change: () => this.render() })
    this.render()
  }

  disconnect() {
    this.unsubscribeStore?.()
    this.widgets.forEach((widget) => widget.remove())
    this.widgets.clear()
  }

  render() {
    const extras = this.store?.caseScore?.extras || {}

    this.widgets.forEach((widget, scorerId) => {
      if (!(scorerId in extras)) {
        widget.remove()
        this.widgets.delete(scorerId)
      }
    })

    let previous = this.element
    Object.entries(extras).forEach(([scorerId, extra]) => {
      if (!this.widgets.has(scorerId)) this.widgets.set(scorerId, this.widget(scorerId))
      const widget = this.widgets.get(scorerId)
      this.renderBadge(widget.querySelector(".header-rating"), extra)
      previous.after(widget)
      previous = widget
    })
  }

  widget(scorerId) {
    const widget = document.createElement("div")
    widget.className = "case-score extra-score"

    const rating = document.createElement("div")
    rating.className = "header-rating"
    const value = document.createElement("span")
    value.className = "scorable-score"
    const label = document.createElement("span")
    label.className = "query-score-label low-profile"
    rating.append(value, label)

    const remove = document.createElement("button")
    remove.type = "button"
    remove.className = "btn-close extra-score-remove"
    remove.addEventListener("click", () => this.removeExtra(scorerId, remove))

    widget.append(rating, remove)
    return widget
  }

  async removeExtra(scorerId, button) {
    button.disabled = true
    const remaining = Object.keys(this.store?.caseScore?.extras || {}).filter(
      (id) => id !== scorerId
    )
    try {
      const { extras } = await putJson(this.extrasUrlValue, { scorer_ids: remaining.map(Number) })
      const { default: scorer } = await getJson(this.scorersUrlValue)
      document.dispatchEvent(
        new CustomEvent(CORE_EVENTS.PICK_SCORER_SELECTED, {
          detail: { caseId: this.caseIdValue, scorer, extras }
        })
      )
    } catch (error) {
      console.error("extra-case-scores: could not remove the scorer", error)
      button.disabled = false
    }
  }

  renderBadge(rating, { name, score, maxScore }) {
    const shown = score ?? "?"
    rating.style.backgroundColor = scoreToColor(shown, maxScore || 1)
    rating.querySelector(".scorable-score").textContent = formatScore(shown)
    rating.querySelector(".query-score-label").textContent = name
    rating.nextElementSibling?.setAttribute("aria-label", `Stop showing ${name}`)
    renderScoreState(rating, shown)
  }
}
