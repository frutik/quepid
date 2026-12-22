import { buildControllerFixture } from "../support/controller_fixture"
import { describe, expect, it } from "vitest"
import DiffScoreController from "controllers/diff_score_controller"

describe("DiffScoreController", () => {
  it("renders a diff score from the document store", () => {
    const element = document.createElement("div")
    element.innerHTML = '<span data-diff-score-target="value"></span>'
    const controller = buildControllerFixture(DiffScoreController, {
      element,
      targets: {
        value: element.querySelector("span")
      },
      values: {
        queryId: "1",
        index: 0
      },
      overrides: {
        store: {
          query: () => ({ diffs: { searchers: [{ score: { score: 0.5 } }] } })
        }
      }
    })

    controller.render()

    expect(controller.valueTarget.textContent).toBe("0.50")
    expect(controller.element.style.backgroundColor).toContain("hsl")
  })

  it("adds the snapshot's extra scorers after its badge", () => {
    const container = document.createElement("div")
    const element = document.createElement("div")
    element.innerHTML = '<span data-diff-score-target="value"></span>'
    container.append(element)
    const extras = { 5: { name: "nDCG@10", score: 0.16, maxScore: 1 } }
    const controller = buildControllerFixture(DiffScoreController, {
      element,
      targets: { value: element.querySelector("span") },
      values: { queryId: "1", index: 0 },
      overrides: {
        store: { query: () => ({ diffs: { searchers: [{ score: { score: 0.5, extras } }] } }) }
      }
    })

    controller.render()
    controller.render()

    expect([...container.children].map((badge) => badge.textContent)).toEqual([
      "0.50",
      "0.16nDCG@10"
    ])
  })

  it("renders an unscored state when the diff is not ready", () => {
    const element = document.createElement("div")
    element.innerHTML = '<span data-diff-score-target="value"></span>'
    const controller = buildControllerFixture(DiffScoreController, {
      element,
      targets: {
        value: element.querySelector("span")
      },
      values: {
        queryId: "1",
        index: 0
      },
      overrides: {
        store: { query: () => ({ diffs: { searchers: [] } }) }
      }
    })

    controller.render()

    expect(controller.valueTarget.textContent).toBe("?")
  })
})
