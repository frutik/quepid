# frozen_string_literal: true

json.extras extras do |scorer|
  if scorer.communal?
    json.partial! 'api/v1/scorers/communal_scorer', scorer: scorer
  else
    json.partial! 'api/v1/scorers/scorer', scorer: scorer
  end
end
