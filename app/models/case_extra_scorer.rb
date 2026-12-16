# frozen_string_literal: true

# == Schema Information
#
# Table name: case_extra_scorers
#
#  id         :bigint           not null, primary key
#  created_at :datetime         not null
#  updated_at :datetime         not null
#  case_id    :integer          not null
#  scorer_id  :integer          not null
#
# Indexes
#
#  index_case_extra_scorers_on_case_id_and_scorer_id  (case_id,scorer_id) UNIQUE
#  index_case_extra_scorers_on_scorer_id              (scorer_id)
#
# Foreign Keys
#
#  fk_rails_...  (case_id => cases.id)
#  fk_rails_...  (scorer_id => scorers.id)
#

# A scorer that scores a case next to its primary scorer.
class CaseExtraScorer < ApplicationRecord
  belongs_to :case
  belongs_to :scorer
end
