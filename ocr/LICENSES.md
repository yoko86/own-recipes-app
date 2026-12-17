# 手書きの読み取りに使っているもの

このフォルダのファイルは、それぞれの作者が公開しているものです。「うちのレシピ帳」の作者が作ったものではありません。

| ファイル | もとの名前 | 作者 | ライセンス |
| --- | --- | --- | --- |
| `rec30.onnx` | `parseq-ndl-24x256-30-tiny-499epoch-261124.onnx` | 国立国会図書館（[NDLOCR-Lite](https://github.com/ndl-lab/ndlocr-lite)） | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) |
| `rec50.onnx` | `parseq-ndl-24x384-50-tiny-278epoch-261124.onnx` | 同上 | CC BY 4.0 |
| `chars.json` の `ndl` | `NDLmoji.yaml` の文字の一覧 | 同上 | CC BY 4.0 |
| `line.onnx` | `PP-OCRv6_det_small.onnx` | [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)（Baidu）。ONNX形式は[RapidOCR](https://github.com/RapidAI/RapidOCR)の配布物から | [Apache License 2.0](APACHE-2.0.txt) |
| `recpp.onnx`、`chars.json` の `pp` | `PP-OCRv6_rec_small.onnx` | 同上 | Apache License 2.0 |
| `ort.wasm.min.js`、`ort-wasm-simd-threaded.*` | [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1 | Microsoft | MIT License |

## 変えたところ

`.onnx` の4つは、読みこみを軽くするために、中の数値（重み）を8ビットに圧縮しています。しくみは変えていません。
国立国会図書館やPaddleOCRが、このアプリをすすめたり、保証したりしているわけではありません。

NDLOCR-Lite に入っている、行を見つける部品（DEIMv2。DINOv3 License の対象）は使っていません。

## MIT License（ONNX Runtime Web）

Copyright (c) Microsoft Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
