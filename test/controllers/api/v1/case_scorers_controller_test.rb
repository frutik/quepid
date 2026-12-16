# frozen_string_literal: true

require 'test_helper'

module Api
  module V1
    class CaseScorersControllerTest < ActionController::TestCase
      let(:user) { users(:random) }

      before do
        @controller = Api::V1::CaseScorersController.new

        login_user user
      end

      describe 'Fetches scorers' do
        let(:acase)   { cases(:with_scorer) }
        let(:scorer)  { scorers(:for_case_with_scorer) }

        test 'returns all scorers owned by user and those shared through teams' do
          get :index, params: { case_id: acase.id }

          assert_response :ok

          data = response.parsed_body

          expected_response = {
            'name'              => scorer.name,
            'scorer_id'         => scorer.id,
            'communal'          => scorer.communal,
            'code'              => scorer.code,
            'scale'             => scorer.scale,
            'owner_id'          => scorer.owner_id,
            'owned'             => false,
            'owner_name'        => scorer.owner.name,
            'show_scale_labels' => scorer.show_scale_labels,
            'scale_with_labels' => scorer.scale_with_labels,
            'teams'             => [],
          }

          assert_equal expected_response, data['default']
        end

        test 'returns a null default instead of erroring when the case has no scorer at all' do
          acase    = cases(:shared_with_team)
          original = Rails.application.config.quepid_default_scorer
          Rails.application.config.quepid_default_scorer = 'a-scorer-name-that-does-not-exist'

          login_user acase.owner
          get :index, params: { case_id: acase.id }

          assert_response :ok
          assert_nil response.parsed_body['default']
        ensure
          Rails.application.config.quepid_default_scorer = original
        end
      end

      describe 'Extra scorers' do
        let(:acase)    { cases(:shared_case) }
        let(:extra)    { scorers(:communal_scorer) }
        let(:another)  { scorers(:valid) }

        before { login_user acase.owner }

        test 'sets the extra scorers and lists them with the case scorers' do
          put :update_extras, params: { case_id: acase.id, scorer_ids: [ extra.id ] }, as: :json

          assert_response :ok
          assert_equal [ extra.id ], response.parsed_body['extras'].pluck('scorer_id')
          assert_equal [ extra ], acase.reload.extra_scorers

          get :index, params: { case_id: acase.id }

          assert_equal [ extra.id ], response.parsed_body['extras'].pluck('scorer_id')
        end

        test 'clears the extra scorers with an empty list' do
          acase.extra_scorers << extra

          put :update_extras, params: { case_id: acase.id, scorer_ids: [] }, as: :json

          assert_response :ok
          assert_empty acase.reload.extra_scorers
        end

        test 'refuses the primary scorer as an extra' do
          put :update_extras, params: { case_id: acase.id, scorer_ids: [ acase.scorer_id ] }, as: :json

          assert_response :bad_request
          assert_empty acase.reload.extra_scorers
        end

        test 'refuses more than the maximum number of extras' do
          scorers = Array.new(Case::MAX_EXTRA_SCORERS + 1) do |i|
            Scorer.create!(name: "extra #{i}", code: 'setScore(1)', scale: [ 0, 1 ], communal: true)
          end

          put :update_extras, params: { case_id: acase.id, scorer_ids: scorers.map(&:id) }, as: :json

          assert_response :bad_request
          assert_empty acase.reload.extra_scorers
        end

        test 'refuses a scorer the user cannot use' do
          hidden = Scorer.create!(name: 'hidden', code: 'setScore(1)', scale: [ 0, 1 ], owner: users(:random_1))

          put :update_extras, params: { case_id: acase.id, scorer_ids: [ hidden.id ] }, as: :json

          assert_response :bad_request
          assert_empty acase.reload.extra_scorers
        end

        test 'drops a scorer from the extras when it becomes the case scorer' do
          acase.extra_scorers << extra

          put :update, params: { case_id: acase.id, id: extra.id }

          assert_response :ok
          assert_empty acase.reload.extra_scorers
        end
      end

      describe 'Updates case scorer' do
        let(:acase)   { cases(:shared_case) }
        let(:scorer)  { scorers(:valid) }

        test 'sets a default scorer successfully' do
          put :update, params: { case_id: acase.id, id: scorer.id }

          assert_response :ok

          acase.reload
          assert_equal acase.scorer_id, scorer.id
        end

        test 'removes default scorer if id is set to 0' do
          acase.scorer = scorer
          acase.save!

          put :update, params: { case_id: acase.id, id: 0 }

          assert_response :ok

          acase.reload
          assert_equal acase.scorer.name, Scorer.system_default_scorer.name
        end

        test 'returns an error if scorer does not exist' do
          put :update, params: { case_id: acase.id, id: 'foo' }

          assert_response :bad_request

          assert_equal [ 'is not valid' ], response.parsed_body['scorer_id']

          acase.reload

          assert_equal acase.scorer.name, Scorer.system_default_scorer.name
        end
      end
    end
  end
end
