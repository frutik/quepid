# frozen_string_literal: true

require 'test_helper'

class IndexAdminServiceTest < ActiveSupport::TestCase
  ES = 'http://es.test:9200'

  let(:doug) { users(:doug) }
  let(:source) { endpoint('wands') }
  let(:target) { endpoint('wands-k1') }

  def endpoint index
    SearchEndpoint.create!(name: index, search_engine: 'es', api_method: 'POST', owner: doug,
                           endpoint_url: "#{ES}/#{index}/_search", basic_auth_credential: 'elastic:secret')
  end

  def stub_json verb, path, body
    stub_request(verb, "#{ES}/#{path}").to_return(status: 200, body: body.to_json,
                                                  headers: { 'Content-Type' => 'application/json' })
  end

  def stub_mapping index, meta
    stub_json(:get, "#{index}/_mapping", { index => { 'mappings' => { '_meta' => meta }.compact } })
  end

  test 'with_index swaps only the index, keeping a path prefix and the query' do
    assert_equal 'https://h/es/new/_search?x=1', IndexAdminService.with_index('https://h/es/old/_search?x=1', 'new')
    assert_raises(IndexAdminService::Error) { IndexAdminService.with_index('https://h/_search', 'new') }
    assert_raises(IndexAdminService::Error) { IndexAdminService.with_index('https://h/a,b/_search', 'new') }
  end

  test 'schema leaves out what the cluster sets itself, behind an alias too' do
    stub_json(:get, 'wands/_settings', { 'wands_v2' => { 'settings' => { 'index' => {
      'number_of_shards' => '2', 'uuid' => 'abc', 'creation_date' => '1', 'version' => { 'created' => '9' },
      'blocks' => { 'write' => 'true' }, 'similarity' => { 'default' => { 'type' => 'BM25' } }
    } } } })
    stub_json(:get, 'wands/_mapping', { 'wands_v2' => { 'mappings' => { 'properties' => { 'title' => { 'type' => 'text' } } } } })

    schema = IndexAdminService.new(source).schema

    assert_equal({ 'number_of_shards' => '2', 'similarity' => { 'default' => { 'type' => 'BM25' } } },
                 schema.dig('settings', 'index'))
    assert_equal 'text', schema.dig('mappings', 'properties', 'title', 'type')
  end

  test 'schema refuses an alias over several indices' do
    stub_json(:get, 'wands/_settings', { 'a' => {}, 'b' => {} })

    assert_raises(IndexAdminService::Error) { IndexAdminService.new(source).schema }
  end

  test 'create_index marks the index as made by Quepid, keeping its own _meta' do
    create = stub_request(:put, "#{ES}/wands-k1")
      .with(body:    { settings: { index: { similarity: { default: { type: 'BM25', k1: 1.5, b: 0.3 } } } },
                       mappings: { _meta: { team: 'search', created_by: 'quepid' } } },
            headers: { 'Authorization' => "Basic #{Base64.strict_encode64('elastic:secret')}" })
      .to_return(status: 200, body: '{}')

    IndexAdminService.new(target).create_index(
      settings: { index: { similarity: { default: { type: 'BM25', k1: 1.5, b: 0.3 } } } },
      mappings: { _meta: { team: 'search' } }
    )

    assert_requested create
  end

  test 'create_index reports an index that already exists' do
    stub_request(:put, "#{ES}/wands-k1").to_return(status: 400, body: '{"error":"resource_already_exists_exception"}')

    error = assert_raises(IndexAdminService::Error) { IndexAdminService.new(target).create_index({}) }
    assert_match(/resource_already_exists/, error.message)
  end

  describe 'reindex_from' do
    test 'starts the copy into a marked index and answers the task' do
      stub_mapping('wands-k1', IndexAdminService::MARKER)
      reindex = stub_request(:post, "#{ES}/_reindex?refresh=true&wait_for_completion=false")
        .with(body: { source: { index: 'wands' }, dest: { index: 'wands-k1' } })
        .to_return(status: 200, body: { task: 'n1:7' }.to_json)

      assert_equal 'n1:7', IndexAdminService.new(target).reindex_from(IndexAdminService.new(source))
      assert_requested reindex
    end

    test 'refuses a target create_index did not make, another cluster or the source itself' do
      stub_mapping('wands-k1', { 'team' => 'search' })

      assert_raises(IndexAdminService::Error) { IndexAdminService.new(target).reindex_from(IndexAdminService.new(source)) }

      elsewhere = SearchEndpoint.new(search_engine: 'es', endpoint_url: 'http://other:9200/wands/_search')
      assert_raises(IndexAdminService::Error) { IndexAdminService.new(target).reindex_from(IndexAdminService.new(elsewhere)) }
      assert_raises(IndexAdminService::Error) { IndexAdminService.new(source).reindex_from(IndexAdminService.new(source)) }
      assert_not_requested :post, "#{ES}/_reindex?refresh=true&wait_for_completion=false"
    end
  end

  describe 'reindex_status' do
    test 'refuses anything but a task id' do
      assert_raises(IndexAdminService::Error) { IndexAdminService.new(target).reindex_status('../wands') }
    end

    test 'reports progress while running' do
      stub_json(:get, '_tasks/n1:7', { 'completed' => false, 'task' => { 'status' => { 'total' => 10, 'created' => 4 } } })

      assert_equal({ 'task' => 'n1:7', 'completed' => false, 'total' => 10, 'created' => 4 },
                   IndexAdminService.new(target).reindex_status('n1:7'))
    end

    test 'reports the documents the target holds once completed' do
      stub_json(:get, '_tasks/n1:7', { 'completed' => true, 'task' => { 'status' => { 'total' => 10, 'created' => 10 } },
                                       'response' => { 'failures' => [] } })
      stub_json(:get, 'wands-k1/_count', { 'count' => 10 })

      status = IndexAdminService.new(target).reindex_status('n1:7')

      assert status['completed']
      assert_equal 10, status['documents']
      assert_empty status['failures']
    end
  end

  test 'delete_index deletes only a marked index' do
    stub_mapping('wands-k1', IndexAdminService::MARKER)
    delete = stub_json(:delete, 'wands-k1', {})

    IndexAdminService.new(target).delete_index

    assert_requested delete

    stub_mapping('wands', nil)
    assert_raises(IndexAdminService::Error) { IndexAdminService.new(source).delete_index }
    assert_not_requested :delete, "#{ES}/wands"
  end

  test 'a connection failure is reported as an error' do
    stub_request(:get, "#{ES}/wands/_settings").to_raise(Faraday::ConnectionFailed.new('refused'))

    assert_raises(IndexAdminService::Error) { IndexAdminService.new(source).schema }
  end
end
