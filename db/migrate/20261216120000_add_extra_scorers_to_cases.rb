# frozen_string_literal: true

# A case can be scored by a few extra scorers next to its primary one. Their case-level
# averages ride on the primary's score row, and their per-query scores on the snapshot query,
# keyed by scorer id, so every reader of "the latest score" keeps reading the primary.
class AddExtraScorersToCases < ActiveRecord::Migration[8.1]
  def change
    create_table :case_extra_scorers do |t|
      t.integer :case_id, null: false
      t.integer :scorer_id, null: false
      t.timestamps
      t.index [ :case_id, :scorer_id ], unique: true
      t.index :scorer_id
    end
    add_foreign_key :case_extra_scorers, :cases
    add_foreign_key :case_extra_scorers, :scorers

    add_column :case_scores, :extra_scores, :text
    add_column :snapshot_queries, :extra_scores, :text
  end
end
