import { averageScore, scoreToColor } from "utils/scoring"

const LEGACY_UNSCORED_STYLE = { "background-color": "hsl(0, 0%, 0%, 0.5)" }

/**
 * Scoring operations extracted from the legacy live-query runtime.
 *
 * Promise scheduling is injected so callers can supply their own async runtime.
 */
export function scoreQuery({
  query,
  docs,
  ratingsStore,
  scorer,
  extraScorers = [],
  depthOfRating
}) {
  const bestDocs = ratingsStore.bestDocs()
  const scoreWith = (aScorer) =>
    Promise.resolve(aScorer.score(query, query.numFound, docs, bestDocs, query.options) || 0)
  const maxScore = scorer.maxScore() || 1

  return Promise.all([scoreWith(scorer), scoreExtras(extraScorers, scoreWith)]).then(
    ([score, extras]) => {
      const docsToCheck = query.docs.slice(0, depthOfRating)
      let allRated = true
      let countMissingRatings = 0

      docsToCheck.forEach((doc) => {
        if (!doc.hasRating()) {
          allRated = false
          countMissingRatings += 1
        }
      })

      return {
        score: score || 0,
        maxScore,
        // With extra scorers on the page, each badge names its scorer.
        ...(extras && { scorerName: scorer.name, extras }),
        allRated,
        countMissingRatings,
        // The score display uses a style object for the '?' / null state and a
        // color string for resolved scores. Keep that public shape.
        backgroundColor:
          score === "?" || score === null ? LEGACY_UNSCORED_STYLE : scoreToColor(score, maxScore)
      }
    }
  )
}

// Keyed by scorer id; undefined when the case has none. A failing extra scorer
// leaves only its own score empty.
function scoreExtras(extraScorers, scoreWith) {
  if (extraScorers.length === 0) return Promise.resolve(undefined)

  return Promise.all(
    extraScorers.map((extra) =>
      Promise.resolve()
        .then(() => scoreWith(extra))
        .catch(() => null)
        .then((score) => [
          String(extra.scorerId),
          { score, maxScore: extra.maxScore() || 1, name: extra.name }
        ])
    )
  ).then(Object.fromEntries)
}

/**
 * Score a collection and aggregate the same case-level read model that
 * the live-query runtime's latest score shape currently exposes.
 */
export function scoreAllQueries({ scorableCollection, logger = console }) {
  const scores = []
  const extraScores = {}
  let allRated = true
  const queryScores = {}
  const scorables = Array.isArray(scorableCollection)
    ? scorableCollection
    : Object.values(scorableCollection || {})

  const promises = scorables.map((scorable) =>
    Promise.resolve(scorable.score()).then((scoreInfo) => {
      if (!scoreInfo.allRated) allRated = false

      if (scoreInfo.score === null) {
        logger.log("Skipping null score in scoreAll calculation")
        return undefined
      }

      scores.push(scoreInfo.score)
      Object.entries(scoreInfo.extras || {}).forEach(([scorerId, extra]) => {
        extraScores[scorerId] ||= { name: extra.name, maxScore: extra.maxScore, scores: [] }
        if (extra.score !== null) extraScores[scorerId].scores.push(extra.score)
      })
      queryScores[scorable.queryId] = {
        score: scoreInfo.score,
        maxScore: scoreInfo.maxScore,
        ...(scoreInfo.extras && { scorerName: scoreInfo.scorerName, extras: scoreInfo.extras }),
        text: scorable.queryText,
        numFound: scorable.numFound,
        allRated: scoreInfo.allRated,
        countMissingRatings: scoreInfo.countMissingRatings
      }

      return scoreInfo
    })
  )

  return Promise.all(promises).then(() => ({
    allRated,
    score: averageScore(scores),
    ...(Object.keys(extraScores).length > 0 && {
      extras: Object.fromEntries(
        Object.entries(extraScores).map(([scorerId, { name, maxScore, scores: values }]) => [
          scorerId,
          { name, maxScore, score: averageScore(values) }
        ])
      )
    }),
    queries: queryScores
  }))
}

/**
 * Own the case-level scoring lifecycle without owning the live query objects.
 *
 * The current case page injects live query objects through `getScorables`,
 * while the orchestration and completion contract remain runtime-owned. The
 * completion callback lets callers publish the result to their own state.
 */
export function createCaseScoringRuntime({
  getScorables,
  logger = console,
  onComplete = () => {}
}) {
  return {
    scoreAll(scorables) {
      const isFullScoreAll = scorables === undefined
      const collection = isFullScoreAll ? getScorables() : scorables

      return scoreAllQueries({
        scorableCollection: collection,
        logger
      }).then((scoreInfo) => {
        onComplete(scoreInfo, { isFullScoreAll })
        return scoreInfo
      })
    }
  }
}
