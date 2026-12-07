const sentenceSegmenter = new Intl.Segmenter('en', {granularity: 'sentence'});
const stop = new Set('a an the are is be was were can could should do does did how for in on at to of by as and or with this that from it its their my i me we you your what which who when where why tell about please'.split(' '));
export const tokens = text => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(word => !stop.has(word));
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const normalize = vector => {
  const norm = Math.sqrt(dot(vector, vector));
  return norm ? vector.map(value => value / norm) : vector;
};
export const cosine = (a, b) => Math.max(-1, Math.min(1, dot(normalize(a), normalize(b))));
const tally = words => {
  const counts = new Map();
  for (const word of words) counts.set(word, (counts.get(word) || 0) + 1);
  return counts;
};

export function chunkDocuments(documents, size = 48, overlap = 8, strategy = 'window') {
  if (!Number.isInteger(size) || size < 12 || !Number.isInteger(overlap) || overlap < 0 || overlap >= size) throw Error('Choose a valid size and overlap smaller than the chunk size.');
  return documents.flatMap(doc => {
    if (strategy === 'sentence') {
      const spans = [...doc.text.matchAll(/[^\n]+/g)].flatMap(line =>
        [...sentenceSegmenter.segment(line[0])].map(({segment, index}) => ({segment, offset: line.index + index})));
      return spans.filter(({segment}) => segment.trim()).map(({segment, offset}, i) => {
        const text = segment.trim();
        const start = offset + segment.indexOf(text);
        return {...doc, id: doc.id + ':' + i, docId: doc.id, text, start, end: start + text.length};
      });
    }
    const spans = [...doc.text.matchAll(/\S+/g)];
    const chunks = [];
    for (let i = 0; i < spans.length; i += size - overlap) {
      const last = spans[Math.min(i + size, spans.length) - 1];
      const start = spans[i].index;
      const end = last.index + last[0].length;
      chunks.push({...doc, id: doc.id + ':' + i, docId: doc.id, text: doc.text.slice(start, end), start, end});
      if (i + size >= spans.length) break;
    }
    return chunks;
  });
}

function principalAxes(multiply, count, rank) {
  const axes = [];
  for (let axis = 0; axis < Math.min(count, rank); axis++) {
    let vector = normalize(Array.from({length: count}, (_, i) => Math.sin((i + 1) * (axis + 1.73))));
    for (let step = 0; step < 32; step++) {
      const next = multiply(vector);
      for (const earlier of axes) {
        const projection = dot(next, earlier);
        for (let i = 0; i < count; i++) next[i] -= projection * earlier[i];
      }
      if (dot(next, next) < 1e-18) {
        vector = null;
        break;
      }
      vector = normalize(next);
    }
    if (!vector || dot(vector, multiply(vector)) < 1e-8) break;
    axes.push(vector);
  }
  return axes;
}

export function createIndex(chunks, rank = 24, suppliedVectors) {
  const rows = chunks.map(chunk => {
    const words = tokens(chunk.title + ' ' + chunk.text);
    return {chunk, count: tally(words), length: words.length};
  });
  const df = new Map();
  for (const row of rows) for (const word of row.count.keys()) df.set(word, (df.get(word) || 0) + 1);
  const idf = word => Math.log(1 + (rows.length - (df.get(word) || 0) + .5) / ((df.get(word) || 0) + .5));
  const weigh = count => new Map([...count].filter(([word]) => df.has(word)).map(([word, frequency]) => [word, (1 + Math.log(frequency)) * idf(word)]));
  const tfidf = rows.map(row => weigh(row.count));
  const meanLength = rows.reduce((sum, row) => sum + row.length, 0) / Math.max(1, rows.length) || 1;
  const sparseDot = (a, b) => {
    let sum = 0;
    for (const [word, weight] of a) sum += weight * (b.get(word) || 0);
    return sum;
  };
  const axes = suppliedVectors ? [] : (() => {
    const gram = tfidf.map(a => tfidf.map(b => sparseDot(a, b)));
    return principalAxes(v => gram.map(row => dot(row, v)), rows.length, rank)
      .map(v => ({v, singular: Math.sqrt(dot(v, gram.map(row => dot(row, v))))}));
  })();
  const lsa = weights => {
    const products = tfidf.map(row => sparseDot(row, weights));
    return normalize(axes.map(({v, singular}) => dot(v, products) / singular));
  };
  const vectors = suppliedVectors ? suppliedVectors.map(normalize) : tfidf.map(lsa);
  const embed = query => lsa(weigh(tally(tokens(query))));
  const byScore = key => (a, b) => b[key] - a[key] || a.chunk.id.localeCompare(b.chunk.id);
  const dimensions = vectors[0]?.length || 0;

  function search(query, {mode = 'hybrid', k = 5, rerank = false, queryVector = embed(query), department = 'All'} = {}) {
    const sequence = tokens(query);
    const words = [...new Set(sequence)];
    const unitQuery = normalize(queryVector);
    const available = rows.flatMap(({chunk, count, length}, i) => {
      if (department !== 'All' && department !== chunk.department) return [];
      const keyword = words.reduce((sum, word) => {
        const f = count.get(word) || 0;
        return sum + idf(word) * f * 2.2 / (f + 1.2 * (.25 + .75 * length / meanLength));
      }, 0);
      return [{chunk, keyword, similarity: Math.max(-1, Math.min(1, dot(unitQuery, vectors[i]))), i}];
    });
    const lexical = available.filter(row => row.keyword > 0).sort(byScore('keyword'));
    const semantic = available.filter(row => row.similarity >= (suppliedVectors ? .28 : .08)).sort(byScore('similarity'));
    const lexicalRanks = new Map(lexical.map((row, i) => [row.i, i + 1]));
    const semanticRanks = new Map(semantic.map((row, i) => [row.i, i + 1]));
    const selected = mode === 'keyword' ? lexical : mode === 'semantic' ? semantic : [...new Set([...lexical, ...semantic])];
    const hits = selected.map(row => {
      const lexicalRank = lexicalRanks.get(row.i);
      const semanticRank = semanticRanks.get(row.i);
      const fusion = (lexicalRank ? 1 / (60 + lexicalRank) : 0) + (semanticRank ? 1 / (60 + semanticRank) : 0);
      return {...row, lexicalRank, semanticRank, fusion, score: mode === 'keyword' ? row.keyword : mode === 'semantic' ? row.similarity : fusion};
    }).sort(byScore('score'));
    if (rerank && words.length) {
      const top = hits.splice(0, 20);
      const pairs = sequence.slice(1).map((word, i) => sequence[i] + ' ' + word);
      for (const hit of top) {
        const passage = tokens(hit.chunk.text).join(' ');
        const coverage = words.filter(word => (' ' + passage + ' ').includes(' ' + word + ' ')).length / words.length;
        const phrase = pairs.length ? pairs.filter(pair => pair && (' ' + passage + ' ').includes(' ' + pair + ' ')).length / pairs.length : 0;
        hit.rerankScore = .60 * coverage + .25 * phrase + .15 * Math.max(0, hit.similarity);
      }
      hits.unshift(...top.sort(byScore('rerankScore')));
    }
    return {hits: hits.slice(0, k), vectors, queryVector, dimensions};
  }
  return {search, embed, vectors, dimensions, chunks};
}

export function benchmark(index, judgments, options, queryVectors = []) {
  const timings = [];
  const misses = [];
  const metrics = {recall: 0, mrr: 0, ndcg: 0};
  for (const [i, [query, labels]] of judgments.entries()) {
    const start = performance.now();
    const ordered = index.search(query, {...options, queryVector: queryVectors[i], k: index.chunks.length}).hits;
    const seen = new Set();
    const docs = ordered.filter(({chunk}) => {
      if (seen.has(chunk.docId)) return false;
      seen.add(chunk.docId);
      return true;
    }).slice(0, options.k);
    timings.push(performance.now() - start);
    const matches = docs.map(({chunk}) => labels.includes(chunk.docId));
    const first = matches.indexOf(true);
    const missing = labels.filter(id => !docs.some(({chunk}) => chunk.docId === id));
    if (missing.length) misses.push({query, missing});
    const ideal = labels.slice(0, options.k).reduce((sum, _, rank) => sum + 1 / Math.log2(rank + 2), 0);
    metrics.recall += matches.filter(Boolean).length / labels.length;
    metrics.mrr += first < 0 ? 0 : 1 / (first + 1);
    metrics.ndcg += matches.reduce((sum, match, rank) => sum + Number(match) / Math.log2(rank + 2), 0) / ideal;
  }
  timings.sort((a, b) => a - b);
  return {...Object.fromEntries(Object.entries(metrics).map(([key, value]) => [key, value / judgments.length])),
    p95: timings[Math.ceil(.95 * timings.length) - 1], cases: judgments.length, misses};
}

export function project3D(vectors) {
  const dimensions = vectors[0]?.length || 0;
  if (!dimensions) return {points: vectors.map(() => [0, 0, 0]), variance: 0};
  const mean = Array.from({length: dimensions}, (_, i) => vectors.reduce((sum, v) => sum + v[i], 0) / vectors.length);
  const centered = vectors.map(v => v.map((value, i) => value - mean[i]));
  const gram = centered.map(a => centered.map(b => dot(a, b)));
  const axes = principalAxes(v => gram.map(row => dot(row, v)), vectors.length, 3);
  const total = centered.reduce((sum, v) => sum + dot(v, v), 0);
  const values = axes.map(v => Math.max(0, dot(v, gram.map(row => dot(row, v)))));
  return {points: centered.map((_, i) => Array.from({length: 3}, (_, axis) => (axes[axis]?.[i] || 0) * Math.sqrt(values[axis] || 0))),
    variance: total ? values.reduce((a, b) => a + b, 0) / total : 0};
}
