# frozen_string_literal: true

class DeleteIndexTool < ApplicationMCPTool
  description "Delete the index an endpoint's URL names, if create_index made it, and archive the endpoint; " \
              'tries and snapshots that used it are kept'
  property :search_endpoint_id, type: 'integer', required: true

  def perform
    endpoint = find_index_endpoint(search_endpoint_id)
    # Checked first, so an endpoint that cannot be saved archived does not lose its index.
    endpoint.mark_archived
    endpoint.validate!
    IndexAdminService.new(endpoint).delete_index
    endpoint.save!
    respond search_endpoint_json(endpoint)
  end
end
