# Vector Lab · Retrieval Engineering

Compare BM25, semantic search and reciprocal rank fusion with optional reranking. Rebuild the index with different chunk settings, inspect the projected embeddings and rerun the twelve-query benchmark. The optional MiniLM mode downloads public model assets and processes text in a browser worker.

[Live application](https://purvaa-parekh-ai-engineer.jammytrillium4.chatgpt.site/vector-lab.html)

## Run locally

Use Node 24 for tests. Serve the frontend with Python or another static server.

```sh
python3 -m http.server 8000 --directory dist
node --test
```

The default LSA mode works without downloading model weights. PCA shows retained variance. Timing excludes embedding and indexing.
