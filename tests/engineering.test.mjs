import assert from 'node:assert/strict';
import test from 'node:test';
import {corpus, judgments} from '../dist/ai/corpus.mjs';
import {benchmark, chunkDocuments, cosine, createIndex, project3D} from '../dist/ai/retrieval.mjs';

test('chunk offsets reproduce the original passages, and malformed overlap is rejected', () => {
  for (const strategy of ['window', 'sentence']) {
    const chunks = chunkDocuments(corpus, 12, 4, strategy);
    assert.ok(chunks.length > corpus.length);
    for (const chunk of chunks) assert.equal(chunk.text, corpus.find(doc => doc.id === chunk.docId).text.slice(chunk.start, chunk.end));
  }
  assert.throws(() => chunkDocuments(corpus, 12, 12), /overlap/);
});

test('BM25, cosine, RRF, and reranking produce scored ranked passages', () => {
  const index = createIndex(chunkDocuments(corpus, 24, 4));
  const query = 'How do keyword and vector results get merged?';
  assert.ok(index.dimensions > 1);
  for (const mode of ['keyword', 'semantic', 'hybrid']) {
    const {hits} = index.search(query, {mode, rerank:true});
    assert.equal(hits[0].chunk.docId, 'retrieval');
    assert.ok(hits[0].rerankScore > 0);
  }
  assert.equal(index.search('zxqvz', {mode:'hybrid'}).hits.length, 0);
  assert.ok(Math.abs(cosine([1, 1], [1, 1]) - 1) < 1e-10);
  assert.equal(cosine([1, 0], [0, 1]), 0);
  assert.equal(cosine([1, 0], [-1, 0]), -1);
});

test('index accepts externally computed embeddings and projects actual vectors', () => {
  const chunks = chunkDocuments(corpus.slice(0, 2));
  const index = createIndex(chunks, 24, [[1, 0], [0, 1]]);
  assert.equal(index.search('no shared terms', {mode:'semantic', queryVector:[0, 1]}).hits[0].chunk.docId, 'shipping');
  const points = project3D([[1,0], [0,1], [0,0]]);
  assert.equal(points.points.length, 3);
  assert.ok(Math.abs(points.variance - 1) < 1e-5);
  assert.equal(project3D([[0,0], [0,0]]).variance, 0);
});

test('benchmark computes hand-checked rank metrics and deduplicates passage IDs', () => {
  const labels = [['query', ['b', 'c']]];
  const ordered = ['a','a','c','b'].map(docId => ({chunk:{docId}}));
  const index = {chunks:ordered, search:() => ({hits:ordered})};
  const result = benchmark(index, labels, {k:2});
  assert.equal(result.recall, .5);
  assert.equal(result.mrr, .5);
  assert.equal(result.ndcg, (1 / Math.log2(3)) / (1 + 1 / Math.log2(3)));
  const live = benchmark(createIndex(chunkDocuments(corpus, 24, 4)), judgments, {mode:'hybrid', k:5});
  assert.equal(live.cases, 12);
  assert.ok(live.recall > .75);
});

test('sentence chunking preserves decimal amounts and their offsets', () => {
  const text = 'The fee is 4.5 dollars.\nPayment is optional.';
  const chunks = chunkDocuments([{id:'sample', text}], 24, 4, 'sentence');
  assert.deepEqual(chunks.map(chunk => chunk.text), ['The fee is 4.5 dollars.', 'Payment is optional.']);
  for (const chunk of chunks) assert.equal(text.slice(chunk.start, chunk.end), chunk.text);
});
