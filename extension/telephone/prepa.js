// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Avant tf.min.js : TensorFlow.js essaie « regeneratorRuntime = … » puis, si ça échoue, Function(…),
// interdit dans une extension (CSP). Déclarer la variable suffit à éviter le second cas.
if (!("regeneratorRuntime" in globalThis)) globalThis.regeneratorRuntime = undefined;
