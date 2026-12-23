// Reads the words in a picture with Tesseract. Loaded only when a picture is dropped; everything runs in this browser and nothing is uploaded.
export async function readImage(file) {
  const img = await createImageBitmap(file), k = img.width < 1000 ? 2 : 1, c = document.createElement('canvas'); // small text reads better enlarged
  c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const { default: T } = await import('../ocr/tesseract.esm.min.js'), base = new URL('../ocr/', import.meta.url).href;
  const w = await T.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base.slice(0, -1), workerBlobURL: false, cacheMethod: 'none' });
  try { return (await w.recognize(c)).data.text; } finally { w.terminate(); }
}
