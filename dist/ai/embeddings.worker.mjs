let model;
self.onmessage = async ({data}) => {
  try {
    model ||= (async () => {
      const {pipeline, env} = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2');
      env.allowLocalModels = false;
      env.backends.onnx.wasm.numThreads = 1;
      return pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        device: 'wasm', dtype: 'q8', revision: 'da5f6ea'
      });
    })();
    const embed = await model;
    const vectors = [];
    for (let i = 0; i < data.texts.length; i += 8) {
      const tensor = await embed(data.texts.slice(i, i + 8), {pooling: 'mean', normalize: true});
      vectors.push(...tensor.tolist());
    }
    self.postMessage({id: data.id, vectors});
  } catch (error) {
    model = undefined;
    self.postMessage({id: data.id, error: error.message});
  }
};
