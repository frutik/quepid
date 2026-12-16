import { buildControllerFixture } from "../support/controller_fixture"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import ExtraCaseScoresController from "controllers/extra_case_scores_controller"
import { CaseScoreStore } from "stores/case_score_store"
import { getJson, putJson } from "api/json"

let testStores

vi.mock("api/json", () => ({ getJson: vi.fn(), putJson: vi.fn() }))
vi.mock("utils/core_store_access", () => ({ getCoreStores: () => testStores || {} }))

const extraWidget = () => document.querySelector(".case-score.extra-score")

describe("ExtraCaseScoresController", () => {
  let widget
  let element
  let store

  beforeEach(() => {
    widget = document.createElement("div")
    element = document.createElement("div")
    element.className = "case-score"
    widget.append(element)
    document.body.append(widget)
    store = new CaseScoreStore()
    testStores = { scoring: store }
  })

  afterEach(() => {
    testStores = undefined
    document.body.innerHTML = ""
  })

  it("renders one badge per extra scorer right after the primary badge", () => {
    const controller = buildControllerFixture(ExtraCaseScoresController, { element })
    controller.connect()

    store.setLatestScoreInfo({
      allRated: true,
      score: 0.77,
      queries: {},
      extras: { 5: { name: "AP@10", score: 0.0627, maxScore: 1 } }
    })

    const badges = widget.querySelectorAll(".case-score.extra-score")
    expect(badges).toHaveLength(1)
    expect(element.nextElementSibling).toBe(badges[0])
    expect(badges[0].querySelector(".scorable-score").textContent).toBe("0.06")
    expect(badges[0].querySelector(".query-score-label").textContent).toBe("AP@10")
  })

  it("keeps each widget across rescoring and only updates the badge, without a graph", () => {
    const controller = buildControllerFixture(ExtraCaseScoresController, { element })
    controller.connect()
    const extras = (score) => ({ 5: { name: "AP@10", score, maxScore: 1 } })

    store.setLatestScoreInfo({ score: 1, queries: {}, extras: extras(0.2) })
    const widget = extraWidget()
    store.setLatestScoreInfo({ score: 1, queries: {}, extras: extras(0.4) })

    expect(extraWidget()).toBe(widget)
    expect(widget.querySelector(".qgraph")).toBeNull()
    expect(widget.querySelector(".scorable-score").textContent).toBe("0.40")
  })

  it("removes one extra with its ×, keeping the others, and announces the new scorers", async () => {
    putJson.mockResolvedValue({ extras: [{ scorer_id: 6 }] })
    getJson.mockResolvedValue({ default: { scorer_id: 1 } })
    const controller = buildControllerFixture(ExtraCaseScoresController, {
      element,
      values: {
        caseId: 9,
        extrasUrl: "/api/cases/9/scorers/extras",
        scorersUrl: "/api/cases/9/scorers"
      }
    })
    controller.connect()
    store.setLatestScoreInfo({
      score: 1,
      queries: {},
      extras: {
        5: { name: "AP@10", score: 0.2, maxScore: 1 },
        6: { name: "RR@10", score: 0.9, maxScore: 1 }
      }
    })
    const selected = vi.fn()
    document.addEventListener("pick-scorer:selected", selected)

    const button = extraWidget().querySelector(".extra-score-remove")
    expect(button.getAttribute("aria-label")).toBe("Stop showing AP@10")
    button.click()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(putJson).toHaveBeenCalledWith("/api/cases/9/scorers/extras", { scorer_ids: [6] })
    expect(selected.mock.calls[0][0].detail).toEqual({
      caseId: 9,
      scorer: { scorer_id: 1 },
      extras: [{ scorer_id: 6 }]
    })
    document.removeEventListener("pick-scorer:selected", selected)
  })

  it("renders no badge without extras and removes its badges when extras go away", () => {
    const controller = buildControllerFixture(ExtraCaseScoresController, { element })
    controller.connect()
    expect(widget.children).toHaveLength(1)

    store.setLatestScoreInfo({ score: 1, queries: {}, extras: { 5: { name: "AP@10", score: 1 } } })
    store.setLatestScoreInfo({ score: 1, queries: {} })

    expect(widget.querySelectorAll(".extra-score")).toHaveLength(0)

    store.setLatestScoreInfo({ score: 1, queries: {}, extras: { 5: { name: "AP@10", score: 1 } } })
    controller.disconnect()
    expect(widget.querySelectorAll(".extra-score")).toHaveLength(0)
  })
})
