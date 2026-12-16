import { buildControllerFixture } from "../support/controller_fixture"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import CompareHeadingsController from "controllers/compare_headings_controller"

let testStores

vi.mock("utils/core_store_access", () => ({ getCoreStores: () => testStores || {} }))

// Badges at fixed x positions, as a laid-out query row would have them.
function badge(className, left, width) {
  const element = document.createElement("div")
  element.className = className
  element.getBoundingClientRect = () => ({ left, right: left + width })
  return element
}

describe("CompareHeadingsController", () => {
  let element
  let caseDiffs

  beforeEach(() => {
    caseDiffs = [{ name: "(12/15/2026) Fetch", snapshotId: 116, time: "2026-12-15T16:47:00Z" }]
    const store = new EventTarget()
    store.caseDiffs = () => caseDiffs
    testStores = { documents: store }

    const container = document.createElement("div")
    element = document.createElement("div")
    element.getBoundingClientRect = () => ({ left: 10 })
    const row = document.createElement("div")
    row.className = "result-header"
    // As in the page: the snapshot badges sit in the row's diff-scores container.
    const snapshots = document.createElement("div")
    snapshots.append(
      badge("qscore-query-badge diff-score", 200, 90),
      badge("qscore-query-badge extra-score", 295, 70)
    )
    row.append(
      badge("qscore-query-badge", 10, 90),
      badge("qscore-query-badge extra-score", 105, 70),
      snapshots
    )
    container.append(element, row)
    document.body.append(container)
  })

  afterEach(() => {
    document.body.innerHTML = ""
    document.body.className = ""
    testStores = undefined
  })

  const headings = () =>
    [...element.children].map((heading) => [
      heading.textContent,
      heading.style.left,
      heading.style.minWidth
    ])

  it("puts Current over the current badges and a labelled heading over each snapshot column", () => {
    const controller = buildControllerFixture(CompareHeadingsController, { element })
    controller.store = testStores.documents
    controller.render()

    expect(element.hidden).toBe(false)
    expect(headings()).toEqual([
      ["Current", "0px", "165px"],
      ["#116 · 12/15/26", "190px", "165px"]
    ])
  })

  it("leaves Current out when the comparison does", () => {
    document.body.classList.add("comparing-without-now")
    const controller = buildControllerFixture(CompareHeadingsController, { element })
    controller.store = testStores.documents
    controller.render()

    expect(headings().map(([text]) => text)).toEqual(["#116 · 12/15/26"])
  })

  it("hides itself without a comparison", () => {
    caseDiffs = []
    const controller = buildControllerFixture(CompareHeadingsController, { element })
    controller.store = testStores.documents
    controller.render()

    expect(element.hidden).toBe(true)
    expect(element.children).toHaveLength(0)
  })
})
