# frozen_string_literal: true

class GetIndexSchemaTool < ApplicationMCPTool
  description "The settings and mappings of an Elasticsearch or OpenSearch endpoint's index, without what the " \
              'cluster sets itself, ready to change and pass to create_index'
  read_only
  property :search_endpoint_id, type: 'integer', required: true

  def perform
    endpoint = find_index_endpoint(search_endpoint_id)
    respond IndexAdminService.new(endpoint).schema
  end
end
