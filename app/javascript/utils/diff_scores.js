import { averageScore, scoreToColor } from "utils/scoring"
import { formatShortDate } from "utils/date_format"

/** A snapshot column's short label, "#116 · 12/15/26": snapshot names repeat, ids do not. */
export function snapshotColumnLabel({ snapshotId, time, name } = {}) {
  if (snapshotId == null) return name || "Snapshot"
  const date = formatShortDate(time)
  return date ? `#${snapshotId} · ${date}` : `#${snapshotId}`
}

/**
 * Build the plain case-level read model used by the Stimulus diff-score header.
 * Query diff searchers remain owned by the live case engine for now; this
 * helper owns only the aggregation and display data.
 */
export function buildCaseDiffScores(queries, maxScore = 1) {
  const queryList = Array.isArray(queries) ? queries : Object.values(queries || {})
  const firstQuery = queryList.find((query) => query?.diffs?.getSearchers)
  if (!firstQuery) return []

  return firstQuery.diffs.getSearchers().map((templateSearcher, searcherIndex) => {
    let totalScore = 0
    let validScores = 0
    let allRated = true
    let scorerName
    const extraScores = {}

    queryList.forEach((query) => {
      const searcher = query?.diffs?.getSearcher?.(searcherIndex)
      const scoreInfo = searcher?.diffScore
      if (!scoreInfo) return

      if (typeof scoreInfo.score === "number") {
        totalScore += scoreInfo.score
        validScores += 1
      }
      if (!scoreInfo.allRated) allRated = false
      scorerName ||= scoreInfo.scorerName
      Object.entries(scoreInfo.extras || {}).forEach(([scorerId, extra]) => {
        extraScores[scorerId] ||= { name: extra.name, maxScore: extra.maxScore, scores: [] }
        extraScores[scorerId].scores.push(extra.score)
      })
    })

    const score = validScores > 0 ? totalScore / validScores : "--"
    const effectiveMaxScore = maxScore || 1

    return {
      name: templateSearcher.name(),
      version: templateSearcher.version(),
      ...(templateSearcher.snapshot && {
        snapshotId: templateSearcher.snapshot.id,
        time: templateSearcher.snapshot.time
      }),
      score: {
        score,
        maxScore: effectiveMaxScore,
        allRated,
        backgroundColor: scoreToColor(score, effectiveMaxScore),
        ...(Object.keys(extraScores).length > 0 && {
          scorerName,
          extras: Object.fromEntries(
            Object.entries(extraScores).map(([scorerId, { name, maxScore, scores }]) => [
              scorerId,
              { name, maxScore, score: averageScore(scores) }
            ])
          )
        })
      }
    }
  })
}
