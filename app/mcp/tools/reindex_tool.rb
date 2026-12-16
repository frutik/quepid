# frozen_string_literal: true

class ReindexTool < ApplicationMCPTool
  description "Start copying every document of one endpoint's index into another's, on the cluster, in the " \
              'background. The target index must have been made by create_index. Answers the task to poll with ' \
              'reindex_status.'
  property :source_search_endpoint_id, type: 'integer', required: true
  property :target_search_endpoint_id, type: 'integer', required: true

  def perform
    source = IndexAdminService.new(find_index_endpoint(source_search_endpoint_id))
    target_endpoint = find_index_endpoint(target_search_endpoint_id)
    task = IndexAdminService.new(target_endpoint).reindex_from(source)
    respond task_id: task, poll: "reindex_status with search_endpoint_id #{target_endpoint.id} and task_id \"#{task}\": " \
                                 'done when completed is true, failures and error are empty and documents equals total'
  end
end
