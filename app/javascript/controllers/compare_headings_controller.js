import { Controller } from "@hotwired/stimulus"
import { subscribeToStore } from "utils/store_subscription"
import { getCoreStores } from "utils/core_store_access"
import { snapshotColumnLabel } from "utils/diff_scores"

/**
 * Column headings over the query rows' score badges while snapshots are compared:
 * "Current" over the current search's badges (its scorer and any extra scorers), then one
 * heading per snapshot column. The badges have fixed widths, so the headings are placed
 * by measuring the first query row rather than by duplicating its layout.
 *
 * "Current" is left out when the comparison leaves the current search out (the
 * `comparing-without-now` class the snapshot bridge sets on <body>).
 */
export default class extends Controller {
  connect() {
    this.store = getCoreStores().documents
    this.schedule = () => {
      cancelAnimationFrame(this.frame)
      this.frame = requestAnimationFrame(() => this.render())
    }
    this.unsubscribeStore =
      this.store && subscribeToStore(this.store, { change: this.schedule, reset: this.schedule })
    window.addEventListener("resize", this.schedule)
    this.schedule()
  }

  disconnect() {
    cancelAnimationFrame(this.frame)
    this.unsubscribeStore?.()
    window.removeEventListener("resize", this.schedule)
  }

  render() {
    const diffs = this.store?.caseDiffs() || []
    const row = this.element.parentElement?.querySelector(".result-header")
    // Each snapshot column is its badge plus the extra scorers' badges after it.
    const snapshotColumns = []
    row?.querySelectorAll(".diff-score, .diff-score ~ .extra-score").forEach((badge) => {
      if (badge.classList.contains("diff-score")) snapshotColumns.push([badge])
      else snapshotColumns.at(-1)?.push(badge)
    })
    if (diffs.length === 0 || snapshotColumns.length === 0) {
      this.element.hidden = true
      this.element.replaceChildren()
      return
    }

    this.element.hidden = false
    const origin = this.element.getBoundingClientRect().left
    const columns = []

    if (!document.body.classList.contains("comparing-without-now")) {
      const nowBadges = [...row.querySelectorAll(":scope > .qscore-query-badge")]
      if (nowBadges.length > 0) columns.push({ text: "Current", badges: nowBadges })
    }
    snapshotColumns.forEach((badges, index) => {
      const diff = diffs[index] || {}
      columns.push({ text: snapshotColumnLabel(diff), title: diff.name, badges })
    })

    this.element.replaceChildren(
      ...columns.map(({ text, title, badges }) => {
        const first = badges[0].getBoundingClientRect()
        const last = badges.at(-1).getBoundingClientRect()
        const heading = document.createElement("span")
        heading.className = "compare-heading"
        heading.textContent = text
        if (title) heading.title = title
        heading.style.left = `${first.left - origin}px`
        heading.style.minWidth = `${last.right - first.left}px`
        return heading
      })
    )
  }
}
