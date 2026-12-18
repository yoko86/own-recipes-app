/*
 * 仕分け（AIは使わない）
 * 貼り付けた文字や、話して入れた文字を、決まりごとだけで
 * 料理名・何人分・材料・調味料・作り方・メモに分ける。
 *
 * 使い方:  parseRecipe("肉じゃが\n材料(4人分)\n牛肉 200g\n…")
 * 自信がない行は u:true にし、理由を warn に入れる（編集画面で太いわくになる）。
 */

// 調味料とみなす言葉と、そうみなさない例外。ここに足せば賢くなる
const SEASONING =
  /(醤油|しょうゆ|しょう油|ショウユ|みりん|味醂|砂糖|さとう|三温糖|グラニュー糖|塩|酢|ビネガー|酒|ワイン|味噌|みそ|だし|出汁|ダシ|油|オイル|バター|マーガリン|マヨネーズ|ケチャップ|ソース|こしょう|胡椒|コショウ|コンソメ|ブイヨン|鶏ガラ|鶏がら|中華スープ|スープの素|めんつゆ|ポン酢|白だし|豆板醤|甜麺醤|コチュジャン|オイスター|ナンプラー|カレー粉|カレールウ|カレールー|七味|一味|唐辛子|とうがらし|鷹の爪|わさび|からし|マスタード|はちみつ|蜂蜜|味の素|ガラムマサラ|ナツメグ|シナモン|バニラエッセンス|昆布茶|麹|ラー油|八角|花椒|山椒|五香粉|ローリエ|クミン)/;
const NOT_SEASONING =
  /(油揚げ|油あげ|厚揚げ|塩鮭|塩ざけ|塩サバ|塩さば|塩昆布|塩こんぶ|酒粕|酒かす|酢飯|すし飯|甘酢しょうが|だし昆布|みそ汁|味噌汁|バターロール|しょうゆ漬|塩漬|油麩)/;
const isSeasoning = (name) => SEASONING.test(name) && !NOT_SEASONING.test(name);

// 分量の書き方
const NUM = String.raw`(?:\d+(?:\.\d+)?(?:\s*(?:と|・|\+)\s*\d+\/\d+)?(?:\/\d+)?|半)(?:\s*[~〜-]\s*\d+(?:\.\d+)?(?:\/\d+)?)?`;
const UNIT = String.raw`(?:kg|g|mg|ml|cc|cm|l|個|コ|ケ|本|枚|束|把|袋|パック|缶|丁|かけら|かけ|片|株|玉|切れ|合|カップ|杯|尾|匹|房|箱|節|粒|滴|膳|皿|さじ|つ|人前)`;
const WORD = String.raw`(?:少々|少量|適量|適宜|ひとつまみ|ふたつまみ|ひとつかみ|ひとかけ|たっぷり|半分|お好みで|お好み|好みで|ひとふり)`;
const SPOON = String.raw`(?:大さじ|小さじ|カップ|コップ)\s*${NUM}(?:\s*(?:弱|強|杯))?`;
const COUNT = String.raw`${NUM}\s*${UNIT}(?:分|弱|強|半)?`;
// 「5g〜8g」「大さじ1〜大さじ2」のような幅も、1つの分量として読む
const AMOUNT = String.raw`(?:各\s*)?(?:約\s*)?(?:${SPOON}(?:\s*[~〜-]\s*${SPOON})?|${COUNT}(?:\s*[~〜-]\s*${COUNT})?|${WORD})(?:\s*\([^)]{1,20}\))?`;
const RE_AMOUNT_ONLY = new RegExp(`^${AMOUNT}$`, 'i');
const RE_PAIR = new RegExp(
  String.raw`([^\d、。,\n]{1,30}?)[\s:：=…‥・.\-─―]*(${AMOUNT})(?=$|[\s、。,・/／)]|[^\d])`,
  'gi',
);
const RE_TAIL = new RegExp(String.raw`^(.{1,40}?)[\s:：=…‥・.\-─―]*(${AMOUNT})[。、]?$`, 'i');

// 見出し
const HEADS = [
  ['step', '作り方|つくり方|作りかた|つくりかた|作りカタ|手順|調理手順|レシピ手順'],
  ['sea', '合わせ調味料|あわせ調味料|調味料|煮汁|つけ汁|漬け汁|つけだれ|合わせだれ|味つけ|味付け|たれ|タレ|ソース'],
  ['ing', '材料'],
  ['title', '料理名|料理の名前'],
  ['memo', 'メモ|めも|コツ|こつ|ポイント|備考|アレンジ'],
];
const ALL_HEADS = HEADS.map((h) => h[1]).join('|');
const RE_SERV = /(\d+(?:\s*[~〜-]\s*\d+)?)\s*(人分|人前|個分|枚分|本分|皿分|杯分)/;
const RE_HEAD = new RegExp(
  String.raw`^[\s■□●○◆◇★☆▼【\[<〈《(]*(${ALL_HEADS})[\s】\]>〉》)]*(?:\(([^)]*)\))?[\s:：]*(.*)$`,
);
const RE_STEP_NO = /^\s*(?:\(?(\d{1,2})\)?\s*[.、,):）．]|\(?(\d{1,2})\)?\s+(?=[^\d\s])|[①-⑳])\s*/;
const RE_MARK = /^\s*[(（]?([A-DＡ-Ｄ☆★◎●◇◆※])[)）]?[\s:：.]*(?=[^A-Za-z])/;
const VERB_END = /(る|す|く|む|ぶ|つ|う|ます|です|た|て|で|ない|ください|下さい|完成|出来上がり|できあがり)[。.]?$/;

const SENTENCE_END = /(る|す|く|ぐ|む|ぶ|つ|う|ぬ|た|ない|ください|下さい|完成|出来上がり|できあがり)$/;

// 1つの漢字が、左と右に分かれて2文字に読まれたもの（鰯 → 魚弱）。料理によく出るものだけ元にもどす
const SPLIT = {
  魚: '弱鰯 占鮎 圭鮭 青鯖 春鰆 周鯛 平鮃 有鮪 雪鱈 師鰤 参鯵 喜鱚 曼鰻 堅鰹 豊鱧 尊鱒 里鯉 包鮑 交鮫 秋鰍 而鮞',
  米: '分粉 唐糖 青精',
  酉: '乍酢 作酢 守酎 卒酔',
  食: '反飯 并餅',
  木: '叔椒 兆桃',
  火: '少炒 考烤',
  石: '少砂',
  月: '旨脂 要腰',
  氵: '酉酒',
  シ: '酉酒',
  豆: '支豉',
  禾: '少秒',
};
// 「米分量」「弱火少々」のように、たまたま並んだだけのものは変えない
const joinSplit = (t) =>
  t.replace(/([魚米酉食木火石月氵シ豆禾])(\S)(?![々量し])/g, (m, a, b) => {
    const hit = SPLIT[a].split(' ').find((x) => x[0] === b);
    return hit ? hit[1] : m;
  });

const KANJI = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

function tidyText(text) {
  let t = String(text)
    // ①は先に「1. 」へ。NFKC だけだと、ただの 1 になってしまう
    .replace(/[①-⑳]/g, (c) => `\n${c.charCodeAt(0) - 0x245f}. `)
    .normalize('NFKC')
    .replace(/\u2044/g, '/')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\u3000]+/g, ' ');
  t = joinSplit(t)
    .replace(/(\d)\s*\+\s*(?=\d\/\d)/g, '$1と')
    // 手書きでよくある「しょうゆ 大2」「塩 小1/2」。大1個・大1本は大きさのことなので変えない
    .replace(
      /(^|[\s(、。\p{L}])([大小])\s*(\d+(?:\.\d+)?(?:と\d+\/\d+|\/\d+)?)(?![\d\/と]|\s*(?:個|コ|本|枚|玉|束|株|片|匹|尾|丁|房))/gmu,
      '$1$2さじ$3',
    )
    .replace(/大匙|おおさじ|オオサジ|大サジ/g, '大さじ')
    .replace(/小匙|こさじ|コサジ|小サジ/g, '小さじ')
    .replace(/キログラム|キロ(?=[\s、。\n]|$)/g, 'kg')
    .replace(/グラム/g, 'g')
    .replace(/ミリリットル|ミリリッター|シーシー/g, 'ml')
    .replace(/センチメートル|センチ/g, 'cm')
    .replace(/リットル/g, 'l')
    .replace(/(\d+)\s*分の\s*(\d+)/g, '$2/$1')
    .replace(/(大さじ|小さじ|カップ|コップ)\s*([一二三四五六七八九十])/g, (_, a, b) => a + KANJI[b])
    .replace(/([一二三四五六七八九十])(?=\s*(?:個|本|枚|束|袋|人分|人前|丁|缶|杯|玉|株))/g, (_, a) => KANJI[a]);
  t = t
    .replace(/(\d\s*(?:g|kg|ml|cc|個|本|枚|分|cm)?)\s*から\s*((?:大さじ|小さじ)?\s*\d)/gi, '$1〜$2')
    .replace(/((?:大さじ|小さじ)\s*[\d./と]+)\s*杯/g, '$1');
  return t;
}

// 話して入れた文のように、改行がないものを見出しの前で区切る
function breakHeads(t) {
  const plain = new RegExp(
    String.raw`(^|[\s。、.,)])(${ALL_HEADS})(?![\s:：]*${AMOUNT})(?=$|[\s:：(。、]|は[、\s])(?:は(?=[、\s]))?`,
    'g',
  );
  return (
    t
      // 「材料は牛肉が…」「作り方は肉を…」。文の始まりにあるときだけ、見出しとみなす
      .replace(/(^|[。\n]\s*)(料理名|料理の名前|材料|作り方|つくり方|作りかた)は[、\s]*/g, '$1\n$2\n')
      .replace(new RegExp(String.raw`(^|[。\n]\s*)(調味料)は[、\s]*(?=[^。\n]*${AMOUNT})`, 'gi'), '$1\n$2\n')
      .replace(plain, (m, pre, word) => `${pre}\n${word}\n`)
      .replace(/\n[ 、。,:：]+/g, '\n')
  );
}

function cleanName(s, spoken = false) {
  let mark = '';
  let n = s.trim().replace(/^[・\-–—*•、。,\s]+/, '');
  const m = n.match(RE_MARK);
  if (m && n.length > m[0].length) {
    mark = m[1].normalize('NFKC');
    n = n.slice(m[0].length);
  }
  n = n.replace(/[\s:：…‥・.\-─―、。,=]+$/, '').trim();
  // 話し言葉の「牛肉が200g」「しょうゆを大さじ2」。「しょうが」は料理の名前なので残す
  if (spoken)
    n = n
      .replace(/(?:を|(?<!しょう|ショウ|みょう)が|(?<=[\p{Script=Han}\p{Script=Katakana}ー])は)$/u, '')
      .replace(/^(?:それと|それから|あと|あとは|と|で)(?=[\p{Script=Han}\p{Script=Katakana}])/u, '');
  return { name: (mark ? `(${mark}) ` : '') + n, marked: !!mark, bare: n };
}

function splitSentences(text) {
  return text
    .split(/(?<=[。!?！？])/)
    .map((s) => s.trim())
    .filter((s) => s && !/^[。、.,]+$/.test(s));
}

function guessCat(title) {
  const rules = [
    ['汁物', /(汁|スープ|ポタージュ|シチュー|味噌汁|みそ汁|鍋$)/],
    ['お菓子', /(ケーキ|クッキー|プリン|ゼリー|まんじゅう|団子|だんご|マフィン|ドーナツ|タルト|アイス|ようかん)/],
    ['漬物', /(漬け$|漬$|漬物|ピクルス|ぬか漬|浅漬|キムチ)/],
    [
      'ごはん・麺',
      /(ごはん|ご飯|丼|どんぶり|パスタ|スパゲ|うどん|そば|そうめん|ラーメン|チャーハン|炒飯|カレー|おにぎり|寿司|すし|リゾット|ドリア|グラタン|焼きそば)/,
    ],
    [
      '副菜',
      /(和え|あえ|きんぴら|サラダ|煮物|おひたし|お浸し|煮びたし|煮浸し|ナムル|マリネ|酢の物|だし巻|卵焼|冷奴|白和え)/,
    ],
    [
      '主菜',
      /(肉|豚|牛|鶏|鮭|さば|鯖|ぶり|鰤|いわし|鰯|あじ|鯵|鯛|かれい|煮つけ|煮付け|につけ|魚|ハンバーグ|から揚げ|唐揚げ|照り焼き|生姜焼き|しょうが焼き|炒め|フライ|天ぷら|コロッケ|餃子|煮$)/,
    ],
  ];
  return rules.find(([, re]) => re.test(title))?.[0] || 'その他';
}

function parseRecipe(input) {
  const out = { title: '', serv: '', cat: 'その他', ing: [], sea: [], steps: [], memo: '', warn: [] };
  const lines = breakHeads(tidyText(input))
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  let mode = ''; // '' は、まだ見出しが出ていないところ
  let waiting = []; // 分量がまだ見つかっていない材料
  const stepLines = [];
  const memoLines = [];
  const oddities = [];
  const order = []; // 紙に書いてあった順

  const addItem = (rawName, amount, forced) => {
    const { name, marked, bare } = cleanName(rawName, !!amount);
    if (!bare) return null;
    const item = { n: name, a: (amount || '').trim().replace(/\s+/g, ''), u: false };
    const toSea = forced === 'sea' || marked || isSeasoning(bare);
    (toSea ? out.sea : out.ing).push(item);
    order.push(item);
    if (!item.a) waiting.push(item);
    return item;
  };
  const takeServ = (s) => {
    const m = s.match(RE_SERV);
    if (!m) return s;
    if (!out.serv) out.serv = m[1].replace(/\s/g, '') + m[2];
    return s
      .replace(m[0], '')
      .replace(/[(（]\s*[)）]/g, '')
      .trim();
  };
  // 1行に「名前＋分量」がいくつか並んでいれば、全部取り出す
  const pairsIn = (line) => {
    const found = [...line.matchAll(RE_PAIR)].filter((m) => cleanName(m[1]).bare);
    const rest = line.replace(RE_PAIR, '').replace(/[\s、。,・/()]+/g, '');
    return { found, rest };
  };
  // 「米粉120g、片栗粉20g、塩1.5g。」のように、分量を並べただけの文か
  const isList = (line) => {
    const { found, rest } = pairsIn(line.replace(/(です|ます)?[。.]$/, ''));
    return (
      found.length >= 2 &&
      !(rest.length > 3 && /(る|す|く|ぐ|む|ぶ|う|た|て|ます|です)$/.test(rest)) &&
      rest.length <= 20
    );
  };
  const looksLikeStep = (line) =>
    RE_STEP_NO.test(line) || (!isList(line) && (/。/.test(line) || (line.length >= 12 && VERB_END.test(line))));

  for (let line of lines) {
    const head = line.match(RE_HEAD);
    if (head && !/^[をがはにもの]/.test(head[3]) && !RE_AMOUNT_ONLY.test(head[3])) {
      // 「ソース焼きそば」のように、見出しの言葉で始まるだけの料理名は見出しにしない
      const alone =
        !head[3] ||
        /[\s:：】\]>〉》)]/.test(
          line.slice(line.indexOf(head[1]) + head[1].length, line.length - head[3].length) || '',
        );
      if (alone) {
        mode = HEADS.find(([, words]) => new RegExp(`^(?:${words})$`).test(head[1]))[0];
        if (head[2]) takeServ(head[2]);
        line = takeServ(head[3]);
        if (!line) continue;
      }
    }

    if (mode === 'title') {
      const [first, ...others] = line.split(/[。、\n]|です/);
      out.title = first.trim();
      mode = '';
      line = others.join('、').replace(/^[、\s]+/, '');
      if (!line) continue;
    }
    if (mode === 'memo') {
      memoLines.push(line);
      continue;
    }
    if (mode === 'step') {
      stepLines.push(line);
      continue;
    }

    // ここから下は、材料・調味料・見出しの前
    line = takeServ(line);
    if (!line) continue;

    if (RE_AMOUNT_ONLY.test(line)) {
      // 分量だけの行。先に出た材料へ、上から順に当てはめる
      const item = waiting.shift();
      if (item) {
        item.a = line.replace(/\s+/g, '');
        if (waiting.length) oddities.push(item);
      }
      continue;
    }
    if (
      mode === '' &&
      !out.title &&
      !new RegExp(AMOUNT, 'i').test(line) &&
      !/。./.test(line) &&
      line.length <= 30 &&
      !(/。$/.test(line) && VERB_END.test(line))
    ) {
      out.title = line;
      continue;
    }
    if (
      looksLikeStep(line) &&
      !(mode && RE_TAIL.test(line) && !/。/.test(line.slice(0, -1)) && !RE_STEP_NO.test(line))
    ) {
      stepLines.push(line);
      if (mode !== 'sea' || RE_STEP_NO.test(line)) mode = 'step';
      continue;
    }

    if (isList(line)) line = line.replace(/(です|ます)?[。.]$/, '');
    const { found, rest } = pairsIn(line);
    // 「赤唐辛子 1」のように、数だけで単位のないもの
    const bareNum = mode && !found.length && line.match(/^(\D{1,20}?)\s+(\d{1,4}(?:\/\d+)?(?:〜\d+)?)$/);
    if (bareNum) {
      addItem(bareNum[1], bareNum[2], mode);
      continue;
    }
    if (found.length) {
      // 「米粉ベーグル、米粉120g、…」の、最初の言葉を料理名にする
      const lead = line.split(/[、,\s]/)[0];
      const titled = !out.title && mode === '' && rest && rest.startsWith(lead) && !new RegExp(AMOUNT, 'i').test(lead);
      if (titled) out.title = lead;
      found.forEach((m, i) => {
        let name = m[1];
        // 「肉じゃが 牛肉200g」と続けて話したときは、最初の言葉を料理名にする
        if (i === 0 && !out.title && mode === '' && /\S\s+\S/.test(name.trim())) {
          const [first, ...others] = name.trim().split(/\s+/);
          out.title = first;
          name = others.join(' ');
        }
        addItem(name, m[2], mode);
      });
      const left = titled ? '' : rest;
      if (left && left.length > 1) addItem(left, '', mode);
      continue;
    }
    // 分量がない行
    if (mode === 'ing' || mode === 'sea') {
      for (const part of line.split(/[、,]/)) addItem(part, '', mode);
    } else if (!out.title) out.title = line;
    else if (line.length <= 12) addItem(line, '', mode);
    else stepLines.push(line);
  }

  // 作り方：番号があれば番号ごとに、なければ「。」ごとに分ける
  const numbered = stepLines.filter((l) => RE_STEP_NO.test(l)).length >= 2;
  if (numbered) {
    for (const l of stepLines) {
      if (RE_STEP_NO.test(l)) out.steps.push(l.replace(RE_STEP_NO, '').trim());
      else if (out.steps.length) out.steps[out.steps.length - 1] += l;
      else out.steps.push(l);
    }
  } else {
    // 「。」を使う人の文は「。」まで、使わない人の文は「焼く」「入れる」のような言い切りまでを1つの手順にする
    const usesMaru = stepLines.filter((l) => /。/.test(l)).length * 2 >= stepLines.length;
    const ended = (t) => /[。!?]$/.test(t) || (!usesMaru && SENTENCE_END.test(t));
    let buf = '';
    const pieces = usesMaru ? stepLines : stepLines.flatMap((l) => l.split(/(?<=[るすくぐむぶつうぬた])\s+/));
    for (const raw of pieces) {
      const bullet = /^[・*•\-]/.test(raw);
      if (buf && bullet) {
        out.steps.push(...splitSentences(buf));
        buf = '';
      }
      buf += raw.replace(RE_STEP_NO, '').replace(/^[・*•\-]\s*/, '');
      if (ended(buf)) {
        out.steps.push(...splitSentences(buf));
        buf = '';
      }
    }
    if (buf) out.steps.push(...splitSentences(buf));
  }
  out.steps = out.steps.map((s) => s.trim()).filter(Boolean);
  out.memo = memoLines.join('\n').replace(/^[:：\s]+/, '');
  out.title = out.title
    .replace(/^[\s■□●○◆◇★☆▼【\[<〈《「『]+|[\s】\]>〉》」』。、:：]+$/g, '')
    .replace(/(の(作り方|つくり方|レシピ)|レシピ)$/, '')
    .trim();
  out.cat = guessCat(out.title);

  // 調味料にはさまれた「水」「湯」は、煮汁の一部とみなして調味料の仲間に入れる
  order.forEach((x, i) => {
    if (!out.ing.includes(x) || !/^(水|お湯|湯|熱湯)$/.test(x.n)) return;
    const near = [order[i - 1], order[i + 1]].filter(Boolean);
    if (!near.length || !near.every((y) => out.sea.includes(y))) return;
    out.ing.splice(out.ing.indexOf(x), 1);
    out.sea.push(x);
    out.sea.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  });

  // 見てほしいところ
  for (const i of [...out.ing, ...out.sea]) {
    // 「(うめぼし)」は、あれば入れるもの。分量がなくても聞かない
    if (!i.a && /^\(.+\)$/.test(i.n)) continue;
    if (!i.a) {
      i.u = true;
      out.warn.push(`「${i.n}」の分量が見つかりませんでした。`);
    } else if (/(大さじ|小さじ)(\d+)/.test(i.a) && Number(RegExp.$2) >= 8) {
      i.u = true;
      out.warn.push(`「${i.n}」の分量（${i.a}）は多めです。合っていますか？`);
    } else if (/[?？□■]/.test(i.n + i.a)) {
      i.u = true;
      out.warn.push(`「${i.n}」に読めない文字があります。`);
    }
  }
  if (oddities.length) {
    oddities.forEach((i) => (i.u = true));
    out.warn.push('材料と分量が別々に入っていたので、上から順に組み合わせました。ずれていないか見てください。');
  }
  if (!out.title) out.warn.unshift('料理名が見つかりませんでした。');
  if (!out.steps.length) out.warn.push('作り方が見つかりませんでした。');
  out.empty = !out.ing.length && !out.sea.length && !out.steps.length;
  return out;
}

if (typeof module !== 'undefined')
  module.exports = { parseRecipe, RE_AMOUNT_ONLY, RE_TAIL, RE_HEAD, RE_SERV, SENTENCE_END, joinSplit, isSeasoning };
