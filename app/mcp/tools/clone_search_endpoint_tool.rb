# frozen_string_literal: true

class CloneSearchEndpointTool < ApplicationMCPTool
  description 'Copy an Elasticsearch or OpenSearch endpoint you own onto another index of the same cluster, ' \
              'with its credentials and headers; create that index with create_index if it does not exist'
  property :search_endpoint_id, type: 'integer', required: true
  property :index_name, type: 'string', required: true, description: 'the index the copy searches'
  property :name, type: 'string', description: 'default: "<endpoint name> → <index_name>"'

  def perform
    parent = find_index_endpoint(search_endpoint_id)
    raise Error, 'An index name is lowercase letters, digits, ".", "_" and "-"' unless index_name.match?(/\A[a-z0-9][a-z0-9._-]*\z/)

    clone = parent.dup
    clone.assign_attributes(name: name.presence || "#{parent.name} → #{index_name}", owner: current_user, archived: false,
                            endpoint_url: IndexAdminService.with_index(parent.endpoint_url, index_name))
    clone.save!
    respond search_endpoint_json(clone)
  end
end
