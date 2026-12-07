import {corpus, judgments, challengeJudgments} from './corpus.mjs';
import {benchmark, chunkDocuments, createIndex, project3D} from './retrieval.mjs';
import {byId as $, element, row} from './ui.mjs';
import {createPlot} from './plot.mjs';

const plot = createPlot($('plot'));
let state;
let worker;
let request = 0;
const cache = new Map();
const percent = n => (n * 100).toFixed(1) + '%';
const indexOptions = () => ({model: $('model').value, strategy: $('strategy').value, size: +$('size').value, overlap: +$('overlap').value});
const indexIsCurrent = () => state && JSON.stringify(state.settings) === JSON.stringify(indexOptions());
const options = () => ({mode: $('mode').value, k: +$('top').value, rerank: $('rerank').checked});

async function vectors(texts) {
  const pending = [...new Set(texts.filter(text => !cache.has(text)))];
  if (!pending.length) return texts.map(text => cache.get(text));
  const result = await new Promise((resolve, reject) => {
    worker ||= new Worker(new URL('./embeddings.worker.mjs', import.meta.url), {type: 'module'});
    const id = ++request;
    const finish = () => {
      clearTimeout(timer);
      worker?.removeEventListener('message', receive);
      worker?.removeEventListener('error', fail);
    };
    const fail = event => { finish(); reject(Error(event.message || 'Embedding worker stopped.')); };
    const receive = ({data}) => {
      if (data.id !== id) return;
      finish();
      if (data.error) reject(Error(data.error)); else resolve(data.vectors);
    };
    const timer = setTimeout(() => {
      finish();
      worker.terminate();
      worker = undefined;
      reject(Error('Model load timed out. Try the local LSA index.'));
    }, 45000);
    worker.addEventListener('message', receive);
    worker.addEventListener('error', fail);
    worker.postMessage({id, texts: pending});
  });
  pending.forEach((text, i) => cache.set(text, result[i]));
  const output = texts.map(text => cache.get(text));
  while (cache.size > 400) cache.delete(cache.keys().next().value);
  return output;
}

async function exclusive(task) {
  const controls = [...document.querySelectorAll('#index,#search-form button,#benchmark,#reset,main input,main select')];
  const before = controls.map(control => control.disabled);
  controls.forEach(control => { control.disabled = true; });
  try { await task(); } catch (error) { $('status').textContent = error.message; }
  finally { controls.forEach((control, i) => { control.disabled = before[i]; }); updateChunkInputs(); }
}

async function retrieve() {
  if (!indexIsCurrent()) throw Error('Rebuild the index to apply your changed settings.');
  const query = $('query').value.trim();
  if (!query) throw Error('Enter a query.');
  if (!Number.isInteger(+$('top').value) || +$('top').value < 1 || +$('top').value > 12) throw Error('Choose top K from 1 to 12.');
  if (state.neural) $('status').textContent = 'Embedding query locally…';
  const queryVector = state.neural ? (await vectors([query]))[0] : undefined;
  const started = performance.now();
  const result = state.index.search(query, {...options(), queryVector});
  const time = performance.now() - started;
  const projection = project3D([...result.vectors, result.queryVector]);
  plot.set(projection.points, result.hits.map(hit => hit.i), result.vectors.length);
  $('metadata').replaceChildren(...[
    state.neural ? 'MiniLM' : 'Corpus-fitted LSA', state.index.chunks.length + ' chunks', result.dimensions + ' dimensions',
    percent(projection.variance) + ' variance in 3D'
  ].map(text => element('span', text)));
  $('hits').replaceChildren(...result.hits.map((hit, i) => row(
    (i + 1) + ' · ' + hit.chunk.title + ' · ' + hit.chunk.id,
    hit.chunk.text + '\nCosine ' + hit.similarity.toFixed(3) + ' · BM25 ' + hit.keyword.toFixed(3) + ' · RRF ' + hit.fusion.toFixed(4) +
      (hit.rerankScore === undefined ? '' : ' · Rerank ' + hit.rerankScore.toFixed(3))
  )));
  if (!result.hits.length) $('hits').append(element('p', 'No passages met this configuration’s retrieval criteria.'));
  $('status').textContent = result.hits.length + ' passages · search ' + time.toFixed(2) + ' ms';
}

async function rebuild() {
  $('bench-out').replaceChildren();
  const settings = indexOptions();
  const neural = settings.model === 'mini';
  const chunks = settings.strategy === 'sentence' ? chunkDocuments(corpus, 24, 4, 'sentence') :
    chunkDocuments(corpus, settings.size, settings.overlap);
  $('status').textContent = neural ? 'Loading MiniLM and indexing in the browser. First use downloads model weights.' : 'Fitting the corpus index…';
  const started = performance.now();
  const embeddings = neural ? await vectors(chunks.map(chunk => chunk.title + ' ' + chunk.text)) : undefined;
  const index = createIndex(chunks, 24, embeddings);
  const indexTime = performance.now() - started;
  state = {index, neural, settings};
  await retrieve();
  $('status').textContent += ' · index ' + indexTime.toFixed(1) + ' ms';
}

async function compareMethods() {
  if (!indexIsCurrent()) throw Error('Rebuild the index to apply your changed settings.');
  $('status').textContent = state.neural ? 'Embedding benchmark queries locally…' : 'Evaluating retrieval methods…';
  const cases = activeJudgments();
  const vectorsForQueries = state.neural ? await vectors(cases.map(([query]) => query)) : [];
  const k = options().k;
  if (!Number.isInteger(k) || k < 1 || k > 12) throw Error('Choose top K from 1 to 12.');
  const table = element('table');
  const labels = ['Method', 'Recall@' + k, 'MRR@' + k, 'nDCG@' + k, 'Search p95'];
  const headings = table.createTHead().insertRow();
  headings.append(...labels.map(text => { const cell = element('th', text); cell.scope = 'col'; return cell; }));
  const body = table.createTBody();
  const failures = element('details');
  failures.append(element('summary', 'Inspect missed judgments'));
  for (const [label, mode, rerank] of [['Keyword', 'keyword', false], ['Semantic', 'semantic', false], ['Hybrid', 'hybrid', false], ['Hybrid + rerank', 'hybrid', true]]) {
    const result = benchmark(state.index, cases, {mode, rerank, k}, vectorsForQueries);
    failures.append(row(label, result.misses.map(({query, missing}) => query + ' · missing ' + missing.join(', ')).join('\n') || 'All judged documents found at this cutoff.'));
    const tr = body.insertRow();
    for (const value of [label, percent(result.recall), result.mrr.toFixed(3), result.ndcg.toFixed(3), result.p95.toFixed(2) + ' ms']) {
      tr.append(element('td', value));
    }
  }
  $('bench-out').replaceChildren(element('p', cases.length + ' labeled queries · active index and chunk settings', 'small'), table, failures);
  $('status').textContent = 'Benchmarked ' + cases.length + ' labeled queries.';
}

$('index').onclick = () => exclusive(rebuild);
$('search-form').onsubmit = event => { event.preventDefault(); exclusive(retrieve); };
$('benchmark').onclick = () => exclusive(compareMethods);
$('reset').onclick = () => exclusive(async () => {
  for (const [id, value] of Object.entries({model:'lsa', strategy:'window', size:24, overlap:4, mode:'hybrid', top:5, query:'How do keyword and vector results get merged?'})) $(id).value = value;
  $('rerank').checked = false;
  updateChunkInputs();
  await rebuild();
});
$('left').onclick = () => plot.turn(-.25);
$('right').onclick = () => plot.turn(.25);
$('zoom').onclick = () => plot.zoom();
function updateChunkInputs() {
  $('size').disabled = $('overlap').disabled = $('strategy').value === 'sentence';
}
for (const id of ['model', 'strategy', 'size', 'overlap']) $(id).onchange = () => {
  updateChunkInputs();
  $('bench-out').replaceChildren();
  if (!indexIsCurrent()) $('status').textContent = 'Index settings changed. Rebuild to apply them.';
};
function activeJudgments() { return $('suite').value === 'challenge' ? challengeJudgments : judgments; }
function showJudgments() {
  $('judgments').replaceChildren(...activeJudgments().map(([query, ids]) => row(query, ids.join(', '))));
  $('bench-out').replaceChildren();
}
$('suite').onchange = showJudgments;
showJudgments();
exclusive(rebuild);
