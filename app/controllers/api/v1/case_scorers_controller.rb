# frozen_string_literal: true

module Api
  module V1
    class CaseScorersController < Api::ApiController
      before_action :set_case

      def index
        @default           = @case.scorer
        @extras            = @case.extra_scorers
        @communal_scorers  = Scorer.communal

        respond_with @communal_scorers, @default
      end

      def update
        scorer_id = params[:id]

        # rubocop:disable-next Style/IfUnlessModifier
        if scorer_removed?
          scorer_id = nil
        end

        if @case.update scorer_id: scorer_id
          @case.case_extra_scorers.where(scorer_id: @case.scorer_id).delete_all
          Analytics::Tracker.track_case_updated_event current_user, @case
          respond_with @case
        else
          render json: @case.errors, status: :bad_request
        end
      rescue ActiveRecord::InvalidForeignKey
        render json: { error: 'Invalid id' }, status: :bad_request
      end

      # @summary Set the scorers that score the case next to its primary scorer
      # @parameter scorer_ids(body) [Array<Integer>] replaces the whole list; empty clears it
      def update_extras
        scorers = Scorer.for_user(current_user).where(id: Array(params[:scorer_ids]))

        if scorers.size != Array(params[:scorer_ids]).uniq.size
          render json: { extra_scorers: [ 'include a scorer you cannot use' ] }, status: :bad_request
          return
        end

        @case.replace_extra_scorers! scorers
        Analytics::Tracker.track_case_updated_event current_user, @case
        @extras = @case.extra_scorers
        render :extras
      rescue ActiveRecord::RecordInvalid
        render json: @case.errors, status: :bad_request
      end

      private

      def scorer_removed?
        [ 0, '0' ].include?(params[:id])
      end
    end
  end
end
