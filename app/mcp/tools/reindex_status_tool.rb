# frozen_string_literal: true

class ReindexStatusTool < ApplicationMCPTool
  description 'How far a reindex has got: documents total, created and updated so far, failures, and once ' \
              'completed the number of documents the target index holds'
  read_only
  property :search_endpoint_id, type: 'integer', required: true, description: 'the reindex target'
  property :task_id, type: 'string', required: true, description: 'as reindex answered'

  def perform
    respond IndexAdminService.new(find_index_endpoint(search_endpoint_id)).reindex_status(task_id)
  end
end
