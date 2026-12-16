import { getJson } from "api/json"
import { createScorer } from "utils/scorer_runtime"

/**
 * The case's default scorer and its extra scorers: the one place the core UI
 * loads, selects and builds scorers. Every scorer it hands out comes from createScorer() with the
 * same `scorerOptions`, so callers never construct scorers themselves.
 *
 *   getDefault()     -> the current default scorer (a createScorer() object)
 *   getExtras()      -> the extra scorers, scored next to the default
 *   select(data)     -> builds a scorer from API JSON and makes it the default
 *   selectExtras(list)-> builds the extra scorers from a list of API JSON
 *   bootstrap(caseNo)-> loads the case's default and extras from GET api/cases/:id/scorers
 *
 * `scorerOptions` is passed straight to createScorer() (schedule,
 * refreshRatedDocs).
 */
export function createScorerCatalog({ scorerOptions = {} } = {}) {
  const build = (data) => createScorer(data, scorerOptions)
  let defaultScorer = build()
  let extraScorers = []

  return {
    getDefault() {
      return defaultScorer
    },

    getExtras() {
      return extraScorers
    },

    selectExtras(list) {
      extraScorers = (list || []).map(build)
      return Promise.resolve(extraScorers)
    },

    select(data) {
      defaultScorer = build(data)
      return Promise.resolve(defaultScorer)
    },

    bootstrap(caseNo) {
      return getJson(`api/cases/${caseNo}/scorers`).then((response) => {
        const data = response || {}
        defaultScorer = build(data.default)
        extraScorers = (data.extras || []).map(build)
        return data
      })
    }
  }
}
