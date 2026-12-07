# Vector Lab · Retrieval Engineering

**See how different search methods find different answers to the same question.** Vector Lab lets you compare keyword and meaning-based search, combine their rankings, and inspect how documents cluster in a 3D view.

[Try the live demo](https://purvaa-parekh-ai-engineer.jammytrillium4.chatgpt.site/vector-lab.html) and enter a question. Compare keyword, semantic, and hybrid search. Change the chunk size or turn on reranking, then run the twelve-query benchmark to see what changed.

## How it works

Keyword search uses BM25, and hybrid search combines rankings with reciprocal rank fusion. The optional MiniLM mode downloads public model weights and computes embeddings in a browser worker.

## Run locally

Use Node 24 for tests. Serve the frontend with Python or another static server.

```sh
python3 -m http.server 8000 --directory dist
node --test
```

The default LSA mode works without downloading model weights. PCA shows retained variance. Timing excludes embedding and indexing.
