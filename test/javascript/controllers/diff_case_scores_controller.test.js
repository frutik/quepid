import { buildControllerFixture } from "../support/controller_fixture"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DiffCaseScoresController from "controllers/diff_case_scores_controller"
import { QueryDocumentsStore } from "stores/query_documents_store"

let testStores

vi.mock("utils/core_store_access", () => ({ getCoreStores: () => testStores || {} }))

describe("DiffCaseScoresController", () => {
  let element
  let store

  beforeEach(() => {
    element = document.createElement("div")
    store = new QueryDocumentsStore()
    testStores = { documents: store }
  })

  afterEach(() => {
    testStores = undefined
  })

  it("renders case-level snapshot scores from the document store", () => {
    store.setCaseDiffs([
      { name: "Baseline", score: { score: 0.75, maxScore: 1 } },
      { name: "Tuned", score: { score: "--", maxScore: 1 } }
    ])

    const controller = buildControllerFixture(DiffCaseScoresController, {
      element
    })
    controller.connect()

    expect(element.querySelectorAll(".case-score")).toHaveLength(2)
    expect(element.textContent).toContain("0.75")
    expect(element.textContent).toContain("Baseline")
    expect(element.textContent).toContain("Tuned")
    expect(element.querySelectorAll(".scorable-score")[1].textContent).toBe("--")
  })

  it("keeps existing score elements first, then one group per snapshot", () => {
    const primary = document.createElement("div")
    primary.className = "case-score"
    element.append(primary)

    store.setCaseDiffs([{ name: "Baseline", score: { score: 0.75 } }])

    const controller = buildControllerFixture(DiffCaseScoresController, {
      element
    })
    controller.connect()

    expect(element.children[0]).toBe(primary)
    expect(element.children[1].dataset.diffCaseScoresGenerated).toBe("true")
    expect(element.children[1].querySelector(".case-score.diff-score")).not.toBeNull()
  })

  it("heads each snapshot group with its id and labels each badge with its scorer", () => {
    store.setCaseDiffs([
      {
        name: "(12/15/2026) Fetch",
        snapshotId: 116,
        time: "2026-12-15T16:47:00Z",
        score: {
          score: 0.06,
          scorerName: "AP@10",
          extras: { 5: { name: "nDCG@10", score: 0.16, maxScore: 1 } }
        }
      }
    ])
    const controller = buildControllerFixture(DiffCaseScoresController, { element })
    controller.connect()

    const group = element.querySelector("[data-diff-case-scores-generated]")
    expect(group.querySelector(".case-score-group-heading").textContent).toBe("#116 · 12/15/26")
    expect(
      [...group.querySelectorAll(".query-score-label")].map((label) => label.textContent)
    ).toEqual(["AP@10", "nDCG@10"])
  })

  it("leads with a Current group of the case's own scores when the comparison includes it", () => {
    const primary = document.createElement("span")
    primary.dataset.qscoreCaseTarget = "label"
    primary.textContent = "AP@10"
    element.append(primary)
    const scoring = new EventTarget()
    scoring.caseScore = {
      score: 0.06,
      maxScore: 1,
      extras: { 5: { name: "nDCG@10", score: 0.17, maxScore: 1 } }
    }
    let includeNow = true
    testStores = { documents: store, scoring, diff: { includeNow: () => includeNow } }
    store.setCaseDiffs([{ name: "Baseline", snapshotId: 116, score: { score: 0.05 } }])
    const controller = buildControllerFixture(DiffCaseScoresController, { element })
    controller.connect()

    const headings = () =>
      [...element.querySelectorAll(".case-score-group-heading")].map((h) => h.textContent)
    expect(headings()).toEqual(["Current", "#116"])
    expect(element.querySelector(".case-score-group").textContent).toBe(
      "Current0.06AP@100.17nDCG@10"
    )

    includeNow = false
    controller.render()
    expect(headings()).toEqual(["#116"])
  })

  it("removes the badges when comparisons are cleared", () => {
    const controller = buildControllerFixture(DiffCaseScoresController, {
      element
    })
    controller.connect()

    store.setCaseDiffs([{ name: "Baseline", score: { score: 0.75 } }])
    expect(element.querySelectorAll(".case-score")).toHaveLength(1)

    store.clearCaseDiffs()
    expect(element.querySelectorAll(".case-score")).toHaveLength(0)
  })

  it("removes the badges when the document store resets", () => {
    const controller = buildControllerFixture(DiffCaseScoresController, {
      element
    })
    controller.connect()

    store.setCaseDiffs([{ name: "Baseline", score: { score: 0.75 } }])
    expect(element.querySelectorAll(".case-score")).toHaveLength(1)

    store.reset()
    expect(element.querySelectorAll(".case-score")).toHaveLength(0)
  })

  it("ignores single-query changes, which cannot change case diffs, without snapshotting every query", () => {
    const controller = buildControllerFixture(DiffCaseScoresController, { element })
    controller.connect()
    store.setCaseDiffs([{ name: "Baseline", score: { score: 0.75 } }])
    const snapshot = vi.spyOn(store, "snapshot")
    const render = vi.spyOn(controller, "render")

    store.collection.upsert({ queryId: 3 })
    store.updateQueryState(3, { notes: true })

    expect(render).not.toHaveBeenCalled()
    store.setCaseDiffs([])
    expect(render).toHaveBeenCalledOnce()
    expect(snapshot).not.toHaveBeenCalled()
    expect(element.querySelectorAll(".case-score")).toHaveLength(0)
  })

  it("renders no badges on a page without a documents store", () => {
    testStores = {}
    const controller = buildControllerFixture(DiffCaseScoresController, { element })

    expect(() => controller.connect()).not.toThrow()
    expect(element.querySelectorAll(".case-score")).toHaveLength(0)
  })

  it("unsubscribes on disconnect", () => {
    const controller = buildControllerFixture(DiffCaseScoresController, {
      element
    })
    controller.connect()
    controller.disconnect()

    store.setCaseDiffs([{ name: "Baseline", score: { score: 0.75 } }])
    expect(element.querySelectorAll(".case-score")).toHaveLength(0)
  })
})
