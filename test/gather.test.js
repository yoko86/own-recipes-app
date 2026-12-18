// 実行: node test/gather.test.js
// ocr-samples.json は、手書き風の書体で作った見本を ocr.js で読んだ結果（本物のレシピは入れない）
const { recipeFromLines } = require('../js/gather.js');
const assert = require('node:assert');
const samples = require('./ocr-samples.json');
const want = {
  番号つき: {
    title: 'ぶり大根',
    serv: '4人分',
    ing: 3,
    sea: 5,
    steps: [
      '大根は2cmの厚さに切り下ゆでする。',
      'ぶりに塩をふり熱湯をかける。',
      '鍋に全部入れて落としぶたをする。',
      '中火で20分煮る。',
    ],
  },
  材料と作り方が左右: {
    title: 'かぼちゃのスープ',
    serv: '',
    ing: 3,
    sea: 3,
    steps: [
      '玉ねぎをバターでいためる。',
      'かぼちゃと水を入れて煮る。',
      'ミキサーにかける。',
      '牛乳を加えて温める。',
      '冷たくしてもおいしい。',
    ],
  },
  英数字の番号: { title: 'バナナケーキ', serv: '', ing: 4, sea: 2, steps: null },
  合わせ調味料: {
    title: '筑前煮',
    serv: '',
    ing: 6,
    sea: 4,
    steps: ['具を一口大に切る。', '油でいためてだし汁を加える。', 'Aを入れて汁気がなくなるまで煮る。'],
  },
  '煮汁の見出しと、印刷してある字': {
    title: 'さばのみそ煮',
    serv: '',
    ing: 3,
    sea: 5,
    steps: ['煮汁をなべに入れて中火にかけ、さばとしょうがを入れて弱火で15分煮る。', '火を止めて冷ます。'],
  },
};
for (const [name, w] of Object.entries(want)) {
  const r = recipeFromLines(samples[name]);
  assert.deepStrictEqual(
    { title: r.title, serv: r.serv, ing: r.ing.length, sea: r.sea.length },
    { title: w.title, serv: w.serv, ing: w.ing, sea: w.sea },
    name,
  );
  if (w.steps) assert.deepStrictEqual(r.steps, w.steps, name);
  console.log('OK  ', name);
}
