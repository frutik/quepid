# frozen_string_literal: true

require 'addressable/uri'

# Index administration for an Elasticsearch or OpenSearch search endpoint, on the cluster and index
# its URL names, with its own credentials and headers (the MCP index tools). Quepid stores nothing
# about the indices it makes: create_index marks each one in its mapping _meta (MARKER), and only a
# marked index can be filled by reindex or deleted.
class IndexAdminService
  class Error < StandardError; end

  ENGINES = %w[es os].freeze
  MARKER = { 'created_by' => 'quepid' }.freeze
  # Settings the cluster sets on its own (creating an index with them fails), a write block that
  # would stop a copy, and policies and ingest pipelines that would act on a copy.
  GENERATED_SETTINGS = %w[uuid creation_date version provided_name routing resize history_uuid blocks
                          lifecycle default_pipeline final_pipeline].freeze

  # "http://es:9200/wands/_search" with index "x" is "http://es:9200/x/_search".
  def self.with_index url, index
    uri = Addressable::URI.parse(url)
    segments = uri.path.split('/', -1)
    segments[index_position(segments, url)] = index
    uri.path = segments.join('/')
    uri.to_s
  end

  # The index is the path segment before the first _ segment (_search), so a proxy prefix is kept.
  def self.index_position segments, url
    at = segments.index { |segment| segment.start_with?('_') }
    raise Error, "#{url} names no index before its _search path" unless at && segments[at - 1].present?
    raise Error, "#{url} names more than one index" if segments[at - 1].match?(/[,*]/)

    at - 1
  end

  attr_reader :index

  def initialize endpoint
    @endpoint = endpoint
    @uri = Addressable::URI.parse(endpoint.endpoint_url)
    segments = @uri.path.split('/', -1)
    at = self.class.index_position(segments, endpoint.endpoint_url)
    @index = segments[at]
    @base_path = segments[0...at].join('/')
  end

  # scheme://host:port and any proxy path prefix: reindex copies only within one cluster.
  def cluster
    "#{@uri.scheme}://#{@uri.authority}#{@base_path}"
  end

  # The index's settings and mappings, without what the cluster sets itself: a schema create_index takes.
  def schema
    settings = single(request(:get, "#{@index}/_settings")).dig('settings', 'index').except(*GENERATED_SETTINGS)
    mappings = single(request(:get, "#{@index}/_mapping"))['mappings']
    { 'settings' => { 'index' => settings }, 'mappings' => mappings }
  end

  def create_index schema
    schema = schema.to_h.deep_stringify_keys
    mappings = schema.fetch('mappings', {})
    mappings['_meta'] = mappings.fetch('_meta', {}).merge(MARKER)
    request(:put, @index, body: schema.merge('mappings' => mappings))
  end

  # Starts copying every document of source's index into this one; answers the task id at once.
  def reindex_from source
    raise Error, 'Source and target are on different clusters' unless source.cluster == cluster
    raise Error, 'Source and target are the same index' if source.index == @index

    check_marked
    # refresh: the copy is searchable, and countable by reindex_status, as soon as the task completes.
    request(:post, '_reindex', params: { wait_for_completion: false, refresh: true },
                               body:   { source: { index: source.index }, dest: { index: @index } })['task']
  end

  # How far a reindex task has got; once completed, also how many documents the index holds.
  def reindex_status task
    raise Error, "#{task} is not a task id such as \"node:123\"" unless task.to_s.match?(/\A[\w.-]+:\d+\z/)

    status = request(:get, "_tasks/#{task}")
    progress = status.dig('task', 'status') || {}
    result = { 'task' => task, 'completed' => true == status['completed'],
               'total' => progress['total'], 'created' => progress['created'], 'updated' => progress['updated'],
               'failures' => status.dig('response', 'failures')&.first(5), 'error' => status['error'] }
    return result.compact unless result['completed']

    result.merge('documents' => request(:get, "#{@index}/_count")['count']).compact
  end

  def delete_index
    check_marked
    request(:delete, @index)
  end

  private

  # Refuses an index create_index did not make, so a reindex or delete cannot touch anyone else's.
  def check_marked
    meta = single(request(:get, "#{@index}/_mapping")).dig('mappings', '_meta') || {}
    raise Error, "#{@index} was not made by create_index" unless MARKER <= meta
  end

  def single response
    raise Error, "#{@index} stands for #{response.size} indices; use an endpoint on one index" unless 1 == response.size

    response.values.first
  end

  def request verb, path, body: nil, params: {}
    url = @uri.dup
    url.path = "#{@base_path}/#{path}"
    url.query = nil
    client = HttpClientService.new(url.to_s, headers:     (@endpoint.custom_headers.presence || {}).merge('Content-Type' => 'application/json'),
                                             credentials: @endpoint.basic_auth_credential)
    response = :delete == verb ? client.delete(params: params) : client.public_send(verb, params: params, body: body&.to_json)
    raise Error, "#{verb.upcase} #{path} answered #{response.status}: #{response.body.to_s.truncate(500)}" unless response.success?

    response.body.present? ? JSON.parse(response.body) : {}
  rescue Faraday::Error => e
    raise Error, "#{verb.upcase} #{path} failed: #{e.message}"
  end
end
