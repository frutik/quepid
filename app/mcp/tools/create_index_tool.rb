# frozen_string_literal: true

class CreateIndexTool < ApplicationMCPTool
  description "Create the index an Elasticsearch or OpenSearch endpoint's URL names, on its cluster. Fails if " \
              'the index exists. The index is marked as made by Quepid, so reindex can fill it and delete_index ' \
              'can delete it.'
  property :search_endpoint_id, type: 'integer', required: true, description: 'e.g. made with clone_search_endpoint'
  property :index_schema, type: 'object', required: true, description: '{"settings": {...}, "mappings": {...}}, as get_index_schema gives'

  def perform
    endpoint = find_index_endpoint(search_endpoint_id)
    service = IndexAdminService.new(endpoint)
    service.create_index(index_schema)
    respond search_endpoint_id: endpoint.id, index: service.index, created: true
  end
end
