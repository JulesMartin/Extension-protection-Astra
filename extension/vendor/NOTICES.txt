# Third-party notices · Composants tiers

Astra bundles the following third-party files. They are **not** covered by Astra's license
(PolyForm Strict 1.0.0, see `LICENSE`): each keeps its own license, reproduced or referenced below.
They are redistributed unmodified.

Astra inclut les fichiers tiers suivants. Ils ne sont **pas** couverts par la licence d'Astra :
chacun garde la sienne, reproduite ou citée ci-dessous. Ils sont redistribués sans modification.

| File · Fichier | Project · Projet | Version | License · Licence |
|---|---|---|---|
| `extension/vendor/tf.min.js` | TensorFlow.js (`@tensorflow/tfjs`), Google LLC | 4.22.0 | Apache-2.0 (the Layers part: MIT) |
| `extension/vendor/coco-ssd.min.js` | COCO-SSD (`@tensorflow-models/coco-ssd`), Google LLC | 2.2.3 | Apache-2.0 |
| `extension/modeles/ssdlite_mobilenet_v2/*` | SSDLite MobileNet v2 weights for COCO-SSD, published by Google at `https://storage.googleapis.com/tfjs-models/savedmodel/ssdlite_mobilenet_v2/` (TensorFlow Object Detection API model zoo) | as downloaded 2026-12-17 | Apache-2.0 |

Sources:
- https://github.com/tensorflow/tfjs (npm `@tensorflow/tfjs`)
- https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd (npm `@tensorflow-models/coco-ssd`)
- https://github.com/tensorflow/models/tree/master/research/object_detection

## Apache License 2.0

TensorFlow.js: Copyright 2024 Google LLC. All Rights Reserved.
COCO-SSD: Copyright 2023 Google LLC. All Rights Reserved.

Licensed under the Apache License, Version 2.0 (the "License"); you may not use these files except
in compliance with the License. You may obtain a copy of the License at
http://www.apache.org/licenses/LICENSE-2.0 . A full copy is included in
`extension/vendor/LICENSE-APACHE-2.0.txt`.

Unless required by applicable law or agreed to in writing, software distributed under the License
is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
implied. See the License for the specific language governing permissions and limitations under the
License.

None of these projects ships a NOTICE file.

## MIT License (TensorFlow.js Layers, part of `tf.min.js`)

Copyright 2018 Google LLC

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction,
including without limitation the rights to use, copy, modify, merge, publish, distribute,
sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT
OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Development only · Seulement pour les tests

`puppeteer-core` (Apache-2.0) and the npm packages above are development dependencies: they are not
part of what is distributed, except the files listed in the table.
