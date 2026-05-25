/* Riichi Mahjong scoring MVP. The class and type names mirror the requested API:
   RuleType, MahjongRuleEngine, RiichiRuleEngine, SichuanRuleEngine, TileRecognitionService. */

const RuleType = { RIICHI: "riichi", SICHUAN: "sichuan" };
const MeldType = ["chi", "pon", "minkan", "kakan", "ankan"];
const winds = ["east", "south", "west", "north"];
const windNames = { east: "东", south: "南", west: "西", north: "北" };
const zNames = { "1z": "东", "2z": "南", "3z": "西", "4z": "北", "5z": "白", "6z": "发", "7z": "中" };
const meldNames = { chi: "吃", pon: "碰", minkan: "明杠", kakan: "加杠", ankan: "暗杠" };
const tileOrder = ["1m","2m","3m","4m","0m","5m","6m","7m","8m","9m","1p","2p","3p","4p","0p","5p","6p","7p","8p","9p","1s","2s","3s","4s","0s","5s","6s","7s","8s","9s","1z","2z","3z","4z","5z","6z","7z"];
const suitedTiles = tileOrder.filter(t => !t.endsWith("z"));
const allTiles = tileOrder.slice();
const LOW_CONFIDENCE_WARNING = 0.55;

const mockRecognizedTiles = ["2m","3m","4m","3p","4p","0p","6p","7p","8p","2s","3s","4s","6z","6z"];

class MockTileRecognitionService {
  async recognize() {
    await new Promise(resolve => setTimeout(resolve, 450));
    return mockRecognizedTiles.map((tile, index) => ({ tile, confidence: index % 5 === 0 ? 0.72 : 0.94 }));
  }
}

class HttpTileRecognitionService {
  constructor(endpoint = window.location.protocol === "file:" ? "http://127.0.0.1:8000/api/recognize" : "/api/recognize") {
    this.endpoint = endpoint;
  }

  async recognize(file) {
    if (!file) throw new Error("请先上传或拍摄一张图片。");
    const body = new FormData();
    body.append("file", file);

    // The backend returns project tile codes directly, so the editor can use
    // the `hand` array without another recognition-class mapping layer.
    const response = await fetch(this.endpoint, { method: "POST", body });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || `识别服务异常：HTTP ${response.status}`);
    const selectedDetections = (data.detections || []).slice(0, (data.hand || []).length);
    return (data.hand || []).map((tile, index) => ({
      tile,
      confidence: selectedDetections[index]?.confidence ?? 1,
      bbox: selectedDetections[index]?.bbox
    }));
  }
}

class SichuanRuleEngine {
  validateInput() { throw new Error("Sichuan rules are not implemented yet."); }
  analyzeHand() { throw new Error("Sichuan rules are not implemented yet."); }
  calculateScore() { throw new Error("Sichuan rules are not implemented yet."); }
  explain() { return ["川麻规则暂未实现。"]; }
}

class RiichiRuleEngine {
  validateInput(input) {
    const errors = [];
    const totalTiles = input.hand.length + input.melds.reduce((n, m) => n + (m.type?.includes("kan") ? 3 : (m.tiles || []).length), 0);
    if (!input.winningTile) errors.push("请选择胡牌牌。");
    if (input.winningTile && !input.hand.includes(input.winningTile)) errors.push("胡牌牌必须来自当前手牌区。");
    if (totalTiles !== 14) errors.push(`当前牌数为 ${totalTiles}，需要合计 14 张。`);
    [...input.hand, input.winningTile, ...input.doraIndicators, ...input.uraDoraIndicators, ...input.melds.flatMap(m => m.tiles || [])].forEach(tile => {
      if (tile && !allTiles.includes(tile)) errors.push(`未知牌编码：${tile}`);
    });
    if (input.melds.length > 4) errors.push("副露数量不能超过 4 组。");
    input.melds.forEach((meld, index) => errors.push(...validateMeld(meld, index + 1)));
    const playerTiles = [...input.hand, ...input.melds.flatMap(m => m.tiles || [])];
    if (playerTiles.every(tile => allTiles.includes(tile))) {
      Object.entries(countTiles(normalizeTiles(playerTiles))).forEach(([tile, count]) => {
        if (count > 4) errors.push(`${tileLabel(tile)}数量超过四张${["5m","5p","5s"].includes(tile) ? "（红五与普通五合计最多四张）" : ""}。`);
      });
    }
    if (input.context.riichi && input.context.doubleRiichi) errors.push("立直和双立直不能同时选择。");
    if (!Number.isInteger(input.context.honba) || input.context.honba < 0) errors.push("本场数必须是非负整数。");
    if (!Number.isInteger(input.context.riichiSticks) || input.context.riichiSticks < 0) errors.push("供托立直棒必须是非负整数。");
    if (input.context.ippatsu && !input.context.riichi && !input.context.doubleRiichi) errors.push("一发必须建立在立直或双立直之上。");
    if (input.context.rinshan && input.context.winType !== "tsumo") errors.push("岭上开花只适用于自摸。");
    if (input.context.chankan && input.context.winType !== "ron") errors.push("抢杠只适用于荣和。");
    if (input.context.haitei && input.context.houtei) errors.push("海底摸月和河底捞鱼不能同时成立。");
    if (input.context.rinshan && input.context.haitei) errors.push("岭上开花和海底摸月不能同时成立。");
    if (input.context.haitei && input.context.winType !== "tsumo") errors.push("海底摸月只适用于自摸。");
    if (input.context.houtei && input.context.winType !== "ron") errors.push("河底捞鱼只适用于荣和。");
    if (input.context.tenhou && (!input.context.isDealer || input.context.winType !== "tsumo")) errors.push("天和只适用于庄家自摸。");
    if (input.context.chiihou && (input.context.isDealer || input.context.winType !== "tsumo")) errors.push("地和只适用于闲家自摸。");
    if ((input.context.riichi || input.context.doubleRiichi) && hasOpenMeld(input.melds)) errors.push("立直状态下不能有明副露。");
    return { valid: errors.length === 0, errors };
  }

  analyzeHand(input) {
    const tiles = normalizeTiles(input.hand);
    const melds = input.melds.map(m => ({ ...m, tiles: normalizeTiles(m.tiles) }));
    const closedNeed = 14 - melds.reduce((n, m) => n + (m.type.includes("kan") ? 3 : m.tiles.length), 0);
    const closedTiles = tiles.slice(0, closedNeed);
    const decompositions = decomposeHand(closedTiles, melds);
    return { tiles, melds, decompositions };
  }

  calculateScore(input) {
    const validation = this.validateInput(input);
    if (!validation.valid) return invalidResult(validation.errors);
    const analysis = this.analyzeHand(input);
    const ctx = input.context;
    const closed = !hasOpenMeld(input.melds);
    const allOriginal = [...input.hand, ...input.melds.flatMap(m => m.tiles)];
    const all = normalizeTiles(allOriginal);
    const counts = countTiles(all);
    const shape = winningShape(analysis, counts, input);
    const yaku = [];
    let yakuman = 0;

    if (ctx.nagashiMangan) {
      return finishResult(input, [{ name: "流局满贯", han: 5 }], 5, 30, { normal: 0, red: 0, ura: 0 }, "mangan", ["流局满贯按满贯处理。"]);
    }

    if (!shape.valid) {
      return invalidResult(["当前牌型不能组成合法和牌形：需要 4 组面子 + 1 对雀头，或闭门七对子 / 国士无双。"]);
    }

    if (ctx.tenhou) yakuman += pushYakuman(yaku, "天和");
    if (ctx.chiihou) yakuman += pushYakuman(yaku, "地和");
    if (shape.kokushi) yakuman += pushYakuman(yaku, "国士无双");
    if (isSuuankou(analysis.decompositions, input, closed)) yakuman += pushYakuman(yaku, "四暗刻");
    if (isDaisangen(counts)) yakuman += pushYakuman(yaku, "大三元");
    if (isShousuushi(counts)) yakuman += pushYakuman(yaku, "小四喜");
    if (isDaisuushi(counts)) yakuman += pushYakuman(yaku, "大四喜", 2);
    if (isTsuuiisou(all)) yakuman += pushYakuman(yaku, "字一色");
    if (isChinroutou(all)) yakuman += pushYakuman(yaku, "清老头");
    if (isRyuuiisou(all)) yakuman += pushYakuman(yaku, "绿一色");
    if (isChuurenPoutou(counts, closed)) yakuman += pushYakuman(yaku, "九莲宝灯");
    if (isSuukantsu(analysis.decompositions)) yakuman += pushYakuman(yaku, "四杠子");

    if (yakuman > 0) {
      const limit = yakuman > 1 ? "double_yakuman" : "yakuman";
      return finishResult(input, yaku, yakuman * 13, 0, { normal: 0, red: 0, ura: 0 }, limit, ["役满牌型成立，宝牌不再计入番数。"]);
    }

    const dora = countDora(input, allOriginal);
    const doraHan = dora.normal + dora.red + dora.ura;
    const candidates = buildYakuCandidates(analysis, shape, input, all, counts, closed);
    const best = chooseBestCandidate(candidates, doraHan, ctx);
    if (!best || best.yakuHan === 0) return invalidResult(["当前牌型没有役，不能和牌。宝牌不能单独构成役。"]);

    const han = best.yakuHan + doraHan;
    const limit = getLimit(han, best.fu);
    const explanation = this.explain({ yaku: best.yaku, han, fu: best.fu, dora, limit });
    return finishResult(input, best.yaku, han, best.fu, dora, limit, explanation);
  }

  explain(result) {
    const lines = [];
    if (result.yaku?.length) lines.push(`役种合计 ${result.yaku.reduce((n, y) => n + y.han, 0)} 番：${result.yaku.map(y => `${y.name}${y.han}番`).join("、")}。`);
    const doraTotal = result.dora.normal + result.dora.red + result.dora.ura;
    lines.push(`宝牌共 ${doraTotal} 枚，其中普通 ${result.dora.normal}、红宝 ${result.dora.red}、里宝 ${result.dora.ura}。`);
    lines.push(`最终按 ${result.han} 番 ${result.fu || ""} 符计算。`);
    return lines;
  }
}

function invalidResult(errors) {
  return { valid: false, yaku: [], han: 0, fu: 0, dora: { normal: 0, red: 0, ura: 0 }, limit: "none", payments: {}, explanation: [], errors };
}

function finishResult(input, yaku, han, fu, dora, limit, explanation) {
  return { valid: true, yaku, han, fu, dora, limit, payments: calculatePayments(han, fu, input.context, limit), explanation, errors: [] };
}

function normalizeTile(tile) { return tile?.replace(/^0([mps])$/, "5$1"); }
function normalizeTiles(tiles) { return tiles.map(normalizeTile); }
function isRed(tile) { return /^0[mps]$/.test(tile); }
function suit(tile) { return tile[1]; }
function num(tile) { return Number(tile[0]); }
function isHonor(tile) { return tile.endsWith("z"); }
function isTerminal(tile) { return !isHonor(tile) && (num(tile) === 1 || num(tile) === 9); }
function isYaochu(tile) { return isHonor(tile) || isTerminal(tile); }
function hasOpenMeld(melds) { return melds.some(m => m.type !== "ankan"); }
function countTiles(tiles) { return tiles.reduce((m, t) => (m[t] = (m[t] || 0) + 1, m), {}); }

function validateMeld(meld, index) {
  const errors = [];
  const label = `第 ${index} 个副露`;
  if (!MeldType.includes(meld.type)) {
    errors.push(`${label}类型无效。`);
    return errors;
  }

  const tiles = meld.tiles || [];
  if (!tiles.every(tile => allTiles.includes(tile))) return errors;

  const normalized = normalizeTiles(tiles);
  const sameTile = normalized.every(tile => tile === normalized[0]);
  if (meld.type === "chi") {
    if (tiles.length !== 3) {
      errors.push(`${label}吃牌必须是 3 张。`);
      return errors;
    }
    const sameSuit = new Set(normalized.map(suit)).size === 1;
    const nums = normalized.map(num).sort((a, b) => a - b);
    if (!sameSuit || isHonor(normalized[0]) || nums[0] + 1 !== nums[1] || nums[1] + 1 !== nums[2]) {
      errors.push(`${label}吃牌必须是同花色连续顺子。`);
    }
    return errors;
  }

  if (meld.type === "pon") {
    if (tiles.length !== 3) errors.push(`${label}碰牌必须是 3 张。`);
    else if (!sameTile) errors.push(`${label}碰牌必须是 3 张相同的牌。`);
    return errors;
  }

  if (tiles.length !== 4) errors.push(`${label}杠子必须是 4 张。`);
  else if (!sameTile) errors.push(`${label}杠子必须是 4 张相同的牌。`);
  return errors;
}

function decomposeHand(closedTiles, melds) {
  const counts = countTiles(closedTiles);
  const neededMentsu = 4 - melds.length;
  const results = [];
  for (const pair of Object.keys(counts)) {
    if (counts[pair] < 2) continue;
    counts[pair] -= 2;
    findMentsu(counts, [], neededMentsu, groups => {
      results.push({ pair, groups: groups.concat(melds.map(meldToGroup)) });
    });
    counts[pair] += 2;
  }
  return results;
}

function findMentsu(counts, groups, needed, done) {
  if (groups.length === needed) {
    if (Object.values(counts).every(v => v === 0)) done(groups.slice());
    return;
  }
  const tile = Object.keys(counts).sort(tileSort).find(t => counts[t] > 0);
  if (!tile) return;
  if (counts[tile] >= 3) {
    counts[tile] -= 3;
    groups.push({ type: "triplet", tiles: [tile, tile, tile], open: false });
    findMentsu(counts, groups, needed, done);
    groups.pop();
    counts[tile] += 3;
  }
  if (!isHonor(tile) && num(tile) <= 7) {
    const t2 = `${num(tile) + 1}${suit(tile)}`;
    const t3 = `${num(tile) + 2}${suit(tile)}`;
    if ((counts[t2] || 0) > 0 && (counts[t3] || 0) > 0) {
      counts[tile]--; counts[t2]--; counts[t3]--;
      groups.push({ type: "sequence", tiles: [tile, t2, t3], open: false });
      findMentsu(counts, groups, needed, done);
      groups.pop();
      counts[tile]++; counts[t2]++; counts[t3]++;
    }
  }
}

function meldToGroup(m) {
  const tiles = normalizeTiles(m.tiles);
  const type = m.type === "chi" ? "sequence" : m.type.includes("kan") ? "quad" : "triplet";
  return { type, tiles, open: m.type !== "ankan", meldType: m.type };
}

function winningShape(analysis, counts, input) {
  const closed = input.melds.length === 0;
  const standard = analysis.decompositions.length > 0;
  const chiitoi = closed && isChiitoi(counts);
  const kokushi = closed && isKokushi(counts);
  return { valid: standard || chiitoi || kokushi, standard, chiitoi, kokushi };
}
function buildYakuCandidates(analysis, shape, input, all, counts, closed) {
  const candidates = [];
  const contextYaku = contextYakuList(input, closed);
  const commonYaku = commonYakuList(all, closed);

  analysis.decompositions.forEach(d => {
    const yaku = [...contextYaku, ...commonYaku, ...decompositionYakuList(d, input, closed)];
    const yakuHan = yaku.reduce((sum, item) => sum + item.han, 0);
    candidates.push({ yaku, yakuHan, fu: calculateFu(input, d, counts, closed, false) });
  });

  if (shape.chiitoi) {
    const yaku = [...contextYaku, ...commonYaku, { name: "七对子", han: 2 }];
    const yakuHan = yaku.reduce((sum, item) => sum + item.han, 0);
    candidates.push({ yaku, yakuHan, fu: 25 });
  }

  return candidates;
}
function contextYakuList(input, closed) {
  const ctx = input.context;
  const yaku = [];
  if (ctx.riichi) yaku.push({ name: "立直", han: 1 });
  if (ctx.doubleRiichi) yaku.push({ name: "双立直", han: 2 });
  if (ctx.ippatsu) yaku.push({ name: "一发", han: 1 });
  if (ctx.rinshan) yaku.push({ name: "岭上开花", han: 1 });
  if (ctx.chankan) yaku.push({ name: "抢杠", han: 1 });
  if (ctx.haitei) yaku.push({ name: "海底摸月", han: 1 });
  if (ctx.houtei) yaku.push({ name: "河底捞鱼", han: 1 });
  if (closed && ctx.winType === "tsumo") yaku.push({ name: "门前清自摸和", han: 1 });
  return yaku;
}
function commonYakuList(all, closed) {
  const yaku = [];
  if (isTanyao(all)) yaku.push({ name: "断幺九", han: 1 });
  if (isHonroutou(all)) yaku.push({ name: "混老头", han: 2 });
  if (isChinitsu(all)) yaku.push({ name: "清一色", han: closed ? 6 : 5 });
  else if (isHonitsu(all)) yaku.push({ name: "混一色", han: closed ? 3 : 2 });
  return yaku;
}
function decompositionYakuList(d, input, closed) {
  const yaku = [];
  const ryanpeikou = isRyanpeikou(d, closed);
  if (closed && isPinfu(d, input)) yaku.push({ name: "平和", han: 1 });
  if (ryanpeikou) yaku.push({ name: "二杯口", han: 3 });
  else if (isIipeikou(d, closed)) yaku.push({ name: "一杯口", han: 1 });
  yaku.push(...yakuhai(d, input));
  if (isToitoi(d)) yaku.push({ name: "对对和", han: 2 });
  if (isSanankou(d, input)) yaku.push({ name: "三暗刻", han: 2 });
  if (isSanshokuDoukou(d)) yaku.push({ name: "三色同刻", han: 2 });
  if (isSankantsu(d)) yaku.push({ name: "三杠子", han: 2 });
  if (isShousangen(d)) yaku.push({ name: "小三元", han: 2 });
  if (isSanshoku(d)) yaku.push({ name: "三色同顺", han: closed ? 2 : 1 });
  if (isIttsuu(d)) yaku.push({ name: "一气通贯", han: closed ? 2 : 1 });
  if (isJunchan(d)) yaku.push({ name: "纯全带幺九", han: closed ? 3 : 2 });
  else if (isChanta(d)) yaku.push({ name: "混全带幺九", han: closed ? 2 : 1 });
  return yaku;
}
function chooseBestCandidate(candidates, doraHan, ctx) {
  return candidates
    .filter(candidate => candidate.yakuHan > 0)
    .sort((a, b) => candidateScore(b, doraHan, ctx) - candidateScore(a, doraHan, ctx))[0] || null;
}
function candidateScore(candidate, doraHan, ctx) {
  const han = candidate.yakuHan + doraHan;
  const limit = getLimit(han, candidate.fu);
  const base = basePoints(han, candidate.fu, limit);
  const winMultiplier = ctx.winType === "ron" ? (ctx.isDealer ? 6 : 4) : (ctx.isDealer ? 6 : 4);
  return base * winMultiplier + candidate.yakuHan / 100 + candidate.fu / 1000;
}
function isKokushi(counts) {
  const need = ["1m","9m","1p","9p","1s","9s","1z","2z","3z","4z","5z","6z","7z"];
  return need.every(t => counts[t] >= 1) && need.some(t => counts[t] >= 2);
}
function isChiitoi(counts) { return Object.values(counts).filter(v => v === 2).length === 7; }
function isTanyao(all) { return all.every(t => !isYaochu(t)); }
function isHonroutou(all) { return all.every(isYaochu) && all.some(isHonor) && all.some(isTerminal); }
function isPinfu(d, input) {
  if (!d || d.groups.some(g => g.type !== "sequence")) return false;
  if (pairValueFu(d.pair, input) > 0) return false;
  return waitFu(d, normalizeTile(input.winningTile)) === 0;
}
function sequenceKeys(d) {
  return d.groups.filter(g => g.type === "sequence").map(g => g.tiles.join(""));
}
function isIipeikou(d, closed) {
  if (!closed) return false;
  const counts = countTiles(sequenceKeys(d));
  return Object.values(counts).some(count => count >= 2);
}
function isRyanpeikou(d, closed) {
  if (!closed) return false;
  const seq = sequenceKeys(d);
  if (seq.length !== 4) return false;
  const counts = Object.values(countTiles(seq));
  return counts.length === 2 && counts.every(count => count === 2);
}
function yakuhai(d, input) {
  const out = [];
  const seat = windTile(input.context.seatWind);
  const round = windTile(input.context.roundWind);
  d.groups.filter(g => g.type === "triplet" || g.type === "quad").forEach(g => {
    const t = g.tiles[0];
    if (t === round) out.push({ name: "役牌：场风", han: 1 });
    if (t === seat) out.push({ name: "役牌：自风", han: 1 });
    if (t === "5z") out.push({ name: "役牌：白", han: 1 });
    if (t === "6z") out.push({ name: "役牌：发", han: 1 });
    if (t === "7z") out.push({ name: "役牌：中", han: 1 });
  });
  return out;
}
function isToitoi(d) { return d?.groups.every(g => g.type === "triplet" || g.type === "quad"); }
function isClosedTripletGroup(g, input) {
  if (g.type !== "triplet" && g.type !== "quad") return false;
  if (g.open) return false;
  return !(input.context.winType === "ron" && g.tiles.includes(normalizeTile(input.winningTile)) && !g.meldType);
}
function isSanankou(d, input) {
  return d.groups.filter(g => isClosedTripletGroup(g, input)).length >= 3;
}
function isSanshoku(d) {
  const seq = d?.groups.filter(g => g.type === "sequence").map(g => `${num(g.tiles[0])}${suit(g.tiles[0])}`) || [];
  return [1,2,3,4,5,6,7].some(n => ["m","p","s"].every(su => seq.includes(`${n}${su}`)));
}
function isIttsuu(d) {
  const seq = d?.groups.filter(g => g.type === "sequence").map(g => `${num(g.tiles[0])}${suit(g.tiles[0])}`) || [];
  return ["m","p","s"].some(su => [1,4,7].every(n => seq.includes(`${n}${su}`)));
}
function isSanshokuDoukou(d) {
  const triplets = d?.groups
    .filter(g => g.type === "triplet" || g.type === "quad")
    .filter(g => !isHonor(g.tiles[0]))
    .map(g => `${num(g.tiles[0])}${suit(g.tiles[0])}`) || [];
  return [1,2,3,4,5,6,7,8,9].some(n => ["m","p","s"].every(su => triplets.includes(`${n}${su}`)));
}
function isSankantsu(d) { return d?.groups.filter(g => g.type === "quad").length >= 3; }
function isShousangen(d) {
  const dragonTriplets = d.groups.filter(g => (g.type === "triplet" || g.type === "quad") && ["5z","6z","7z"].includes(g.tiles[0])).length;
  return dragonTriplets === 2 && ["5z","6z","7z"].includes(d.pair);
}
function groupHasYaochu(g) { return g.tiles.some(isYaochu); }
function groupHasTerminal(g) { return g.tiles.some(isTerminal); }
function isChanta(d) {
  return d.groups.some(g => g.type === "sequence") && isYaochu(d.pair) && d.groups.every(groupHasYaochu);
}
function isJunchan(d) {
  return d.groups.some(g => g.type === "sequence") && isTerminal(d.pair) && d.groups.every(groupHasTerminal);
}
function isHonitsu(all) {
  const suits = new Set(all.filter(t => !isHonor(t)).map(suit));
  return suits.size === 1 && all.some(isHonor);
}
function isChinitsu(all) { return new Set(all.map(suit)).size === 1 && !all.some(isHonor); }
function isTsuuiisou(all) { return all.every(isHonor); }
function isChinroutou(all) { return all.every(isTerminal); }
function isRyuuiisou(all) {
  const greenTiles = new Set(["2s","3s","4s","6s","8s","6z"]);
  return all.every(tile => greenTiles.has(tile));
}
function isChuurenPoutou(counts, closed) {
  if (!closed) return false;
  const tiles = Object.keys(counts).filter(tile => counts[tile] > 0);
  if (!tiles.length || tiles.some(isHonor)) return false;
  if (new Set(tiles.map(suit)).size !== 1) return false;
  const su = suit(tiles[0]);
  const needed = { 1: 3, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 3 };
  return Object.entries(needed).every(([n, count]) => (counts[`${n}${su}`] || 0) >= count);
}
function isDaisangen(counts) { return ["5z","6z","7z"].every(t => counts[t] >= 3); }
function isDaisuushi(counts) { return ["1z","2z","3z","4z"].every(t => counts[t] >= 3); }
function isShousuushi(counts) {
  return ["1z","2z","3z","4z"].filter(t => counts[t] >= 3).length === 3 && ["1z","2z","3z","4z"].some(t => counts[t] === 2);
}
function isSuuankou(decomps, input, closed) {
  if (!closed) return false;
  return decomps.some(d => d.groups.every(g => g.type === "triplet" || g.type === "quad") && (input.context.winType === "tsumo" || d.pair === normalizeTile(input.winningTile)));
}
function isSuukantsu(decomps) { return decomps.some(d => d.groups.filter(g => g.type === "quad").length >= 4); }
function pushYakuman(yaku, name, mult = 1) { yaku.push({ name, han: mult * 13 }); return mult; }

function calculateFu(input, d, counts, closed, useChiitoi = isChiitoi(counts)) {
  if (useChiitoi) return 25;
  if (!d) return 30;
  if (isPinfu(d, input) && input.context.winType === "tsumo") return 20;
  if (isPinfu(d, input) && input.context.winType === "ron") return 30;
  let fu = 20;
  if (closed && input.context.winType === "ron") fu += 10;
  if (input.context.winType === "tsumo") fu += 2;
  fu += pairValueFu(d.pair, input);
  fu += waitFu(d, normalizeTile(input.winningTile));
  d.groups.forEach(g => {
    if (g.type !== "triplet" && g.type !== "quad") return;
    const yaochu = isYaochu(g.tiles[0]);
    const open = g.open || (input.context.winType === "ron" && g.tiles.includes(normalizeTile(input.winningTile)) && !g.meldType);
    if (g.type === "quad") fu += open ? (yaochu ? 16 : 8) : (yaochu ? 32 : 16);
    else fu += open ? (yaochu ? 4 : 2) : (yaochu ? 8 : 4);
  });
  return Math.ceil(Math.max(fu, 30) / 10) * 10;
}
function pairValueFu(pair, input) {
  let fu = 0;
  if (["5z","6z","7z"].includes(pair)) fu += 2;
  if (pair === windTile(input.context.seatWind)) fu += 2;
  if (pair === windTile(input.context.roundWind)) fu += 2;
  return fu;
}
function waitFu(d, win) {
  if (d.pair === win) return 2;
  const seq = d.groups.filter(g => g.type === "sequence" && g.tiles.includes(win));
  for (const g of seq) {
    const nums = g.tiles.map(num).sort((a, b) => a - b);
    const w = num(win);
    if (w === nums[1]) return 2;
    if (nums[0] === 1 && w === 3) return 2;
    if (nums[0] === 7 && w === 7) return 2;
  }
  return 0;
}
function windTile(w) { return `${winds.indexOf(w) + 1}z`; }

function doraFromIndicator(indicator) {
  const t = normalizeTile(indicator);
  const s = suit(t);
  const n = num(t);
  if (s === "z") {
    if (n <= 4) return `${n === 4 ? 1 : n + 1}z`;
    return `${n === 7 ? 5 : n + 1}z`;
  }
  return `${n === 9 ? 1 : n + 1}${s}`;
}
function countDora(input, allOriginal) {
  const normalTiles = normalizeTiles(allOriginal);
  const countByIndicators = inds => inds.map(doraFromIndicator).reduce((sum, tile) => sum + normalTiles.filter(t => t === tile).length, 0);
  return {
    normal: countByIndicators(input.doraIndicators || []),
    red: allOriginal.filter(isRed).length,
    ura: (input.context.riichi || input.context.doubleRiichi) ? countByIndicators(input.uraDoraIndicators || []) : 0
  };
}

function getLimit(han, fu) {
  if (han >= 13) return "yakuman";
  if (han >= 11) return "sanbaiman";
  if (han >= 8) return "baiman";
  if (han >= 6) return "haneman";
  if (han >= 5 || (han === 4 && fu >= 40) || (han === 3 && fu >= 70)) return "mangan";
  return "none";
}
function basePoints(han, fu, limit) {
  const table = { mangan: 2000, haneman: 3000, baiman: 4000, sanbaiman: 6000, yakuman: 8000, double_yakuman: 16000 };
  return table[limit] || Math.min(fu * Math.pow(2, han + 2), 2000);
}
function ceil100(n) { return Math.ceil(n / 100) * 100; }
function calculatePayments(han, fu, ctx, limit) {
  const base = basePoints(han, fu, limit);
  const honba = (ctx.honba || 0) * 300;
  const sticks = (ctx.riichiSticks || 0) * 1000;
  if (ctx.winType === "ron") {
    const ron = ceil100(base * (ctx.isDealer ? 6 : 4)) + honba;
    return { type: ctx.isDealer ? "dealer_ron" : "non_dealer_ron", ron, sticks, total: ron + sticks };
  }
  if (ctx.isDealer) {
    const each = ceil100(base * 2) + (ctx.honba || 0) * 100;
    return { type: "dealer_tsumo", dealerAll: each, sticks, total: each * 3 + sticks };
  }
  const child = ceil100(base) + (ctx.honba || 0) * 100;
  const dealer = ceil100(base * 2) + (ctx.honba || 0) * 100;
  return { type: "non_dealer_tsumo", child, dealer, sticks, total: child * 2 + dealer + sticks };
}
function tileSort(a, b) { return tileOrder.indexOf(displayRed(a)) - tileOrder.indexOf(displayRed(b)); }
function displayRed(t) { return t === "5m" ? "5m" : t; }

const engine = new RiichiRuleEngine();
const recognizer = new HttpTileRecognitionService();
const app = document.querySelector("#app");
const viewLabel = document.querySelector("#viewLabel");
const backBtn = document.querySelector("#backBtn");
const settingsBtn = document.querySelector("#settingsBtn");

let routeStack = [];
let state = defaultState();
let selectedHandIndexes = [];
let indicatorDrafts = { dora: "1m", ura: "1m" };

function defaultState() {
  return {
    ruleType: "riichi",
    imageUrl: "",
    imageFile: null,
    lastRecognition: null,
    hand: ["2m","3m","4m","3p","4p","0p","6p","7p","8p","2s","3s","4s","6z","6z"],
    winningTile: "",
    melds: [],
    doraIndicators: [],
    uraDoraIndicators: [],
    context: {
      winType: "tsumo", isDealer: false, seatWind: "east", roundWind: "east", honba: 0, riichiSticks: 0,
      riichi: false, doubleRiichi: false, ippatsu: false, rinshan: false, chankan: false,
      haitei: false, houtei: false, tenhou: false, chiihou: false, nagashiMangan: false
    },
    lastResult: null
  };
}

function go(view, push = true) {
  if (push && routeStack[routeStack.length - 1] !== view) routeStack.push(view);
  if (!push && routeStack.length === 0) routeStack.push(view);
  renderView(view);
}
function renderView(view) {
  ({ home: renderHome, rules: renderRules, capture: renderCapture, edit: renderEdit, result: renderResult, history: renderHistory }[view])();
}
function setLabel(label) { viewLabel.textContent = label; backBtn.style.visibility = routeStack.length > 1 ? "visible" : "hidden"; }
backBtn.onclick = () => {
  routeStack.pop();
  renderView(routeStack[routeStack.length - 1] || "home");
};
settingsBtn.onclick = () => go("rules");

function renderHome() {
  setLabel("首页");
  app.innerHTML = `
    <section class="hero">
      <div class="brand-pane">
        <h1>日麻拍照算点 MVP</h1>
        <p>拍照或手动录入胡牌牌面，确认宝牌指示牌、副露和局面信息后，自动计算役种、番符、点数并保存历史。</p>
      </div>
      <div class="entry-panel stack">
        <button class="primary full" data-go="capture">开始拍照算分</button>
        <button class="secondary full" data-go="edit">手动输入算分</button>
        <button class="ghost full" data-go="history">历史记录</button>
        <button class="ghost full" data-go="rules">规则设置</button>
      </div>
    </section>`;
  bindGo();
}

function renderRules() {
  setLabel("规则设置");
  app.innerHTML = `
    <section class="panel stack">
      <h2>规则选择</h2>
      <div class="rule-card">
        <div><b>日麻 Riichi Mahjong</b><br><small>当前启用，所有算分走 riichi 引擎。</small></div>
        <span class="badge">已启用</span>
      </div>
      <div class="rule-card">
        <div><b>川麻 Sichuan Mahjong</b><br><small>已预留接口，计分暂未实现。</small></div>
        <button class="ghost" id="sichuanBtn">未开放</button>
      </div>
    </section>`;
  document.querySelector("#sichuanBtn").onclick = () => alert("川麻规则暂未开放");
}

function renderCapture() {
  setLabel("拍照 / 上传");
  app.innerHTML = `
    <section class="wide-grid">
      <div class="panel stack">
        <h2>拍照 / 上传胡牌图片</h2>
        <div class="upload-box" id="previewBox"><p>请将胡牌后的手牌横向摆放，确保牌面完整清晰。<br>如有副露，请稍后在确认页手动添加。<br>宝牌指示牌可在确认页手动添加。</p></div>
        <div class="small-row">
          <label class="primary"><input id="fileInput" type="file" accept="image/*" capture="environment" hidden>拍照 / 上传</label>
          <button class="ghost" id="resetImage">重新拍摄</button>
          <button class="secondary" id="recognizeBtn">识别牌面</button>
          <button class="ghost" data-go="edit">转为手动输入</button>
        </div>
      </div>
      <div class="panel">
        <h3>当前识别策略</h3>
        <p>MVP 使用本地 YOLO11n CPU 后端识别牌面，识别后请在确认页核对低置信度结果。</p>
      </div>
    </section>`;
  bindGo();
  document.querySelector("#fileInput").onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    state.imageFile = file;
    state.imageUrl = URL.createObjectURL(file);
    document.querySelector("#previewBox").innerHTML = `<img src="${state.imageUrl}" alt="上传图片预览">`;
  };
  document.querySelector("#resetImage").onclick = () => { state.imageUrl = ""; state.imageFile = null; state.lastRecognition = null; renderCapture(); };
  document.querySelector("#recognizeBtn").onclick = async () => {
    const btn = document.querySelector("#recognizeBtn");
    btn.textContent = "识别中...";
    btn.disabled = true;
    try {
      const recognized = await recognizer.recognize(state.imageFile);
      if (!recognized.length) throw new Error("没有识别到麻将牌，请换一张更清晰的图片。");
      state.hand = recognized.map(r => r.tile);
      state.winningTile = "";
      state.lastRecognition = {
        count: recognized.length,
        minConfidence: Math.min(...recognized.map(r => r.confidence)),
        lowCount: recognized.filter(r => r.confidence < LOW_CONFIDENCE_WARNING).length
      };
      alert(state.lastRecognition.lowCount ? `识别完成：${state.lastRecognition.lowCount} 张牌置信度偏低，请在确认页核对。` : "识别完成。");
      go("edit");
    } catch (error) {
      alert(error.message || "识别失败，请检查后端服务是否已启动。");
      btn.textContent = "识别牌面";
      btn.disabled = false;
    }
  };
}

function renderEdit() {
  selectedHandIndexes = selectedHandIndexes.filter(i => i >= 0 && i < state.hand.length);
  setLabel("牌面工作台");
  app.innerHTML = `
    <section class="score-workbench stack">
      ${renderTileBoard()}
      ${renderContextPanel()}
      <div class="panel stack">
        <h3>补牌到手牌</h3>
        ${renderAddTileBank()}
      </div>
      <button class="primary full" id="calcBtn">计算点数</button>
    </section>`;
  bindTileEditing();
  bindContextEditing();
}

function tileSection(title, key, tiles) {
  const selectId = key === "dora" ? "doraSelect" : "uraSelect";
  const addId = key === "dora" ? "addDora" : "addUra";
  const inactiveUra = key === "ura" && tiles.length > 0 && !(state.context.riichi || state.context.doubleRiichi);
  return `<div class="tile-lane indicator-lane ${inactiveUra ? "inactive-indicator" : ""}">
    <div class="lane-head">
      <h3>${title}${inactiveUra ? "（未启用）" : ""}</h3>
      <div class="indicator-add">
        ${tileSelect("", selectId, indicatorDrafts[key] || "1m")}
        <button class="secondary" id="${addId}">添加</button>
      </div>
    </div>
    ${inactiveUra ? `<p class="lane-note">需勾选立直或双立直后才计入番数</p>` : ""}
    <div class="tile-row" data-zone="${key}">${tiles.map((t, i) => renderTile(t, true, false, key, i)).join("") || `<span class="empty-lane">暂无</span>`}</div>
  </div>`;
}
function renderTileBoard() {
  const meldTileCount = state.melds.reduce((sum, meld) => sum + (meld.type.includes("kan") ? 3 : meld.tiles.length), 0);
  const totalTiles = state.hand.length + meldTileCount;
  const physicalTiles = state.hand.length + state.melds.reduce((sum, meld) => sum + meld.tiles.length, 0);
  return `<div class="panel tile-board">
    <div class="section-head">
      <div>
        <h2>牌面识别与确认</h2>
        <div class="tile-counts">
          <span>闭门 ${state.hand.length} 张</span>
          <span>副露 ${state.melds.length} 组</span>
          <b>有效 ${totalTiles} / 14</b>
          ${physicalTiles !== totalTiles ? `<span>显示 ${physicalTiles} 张</span>` : ""}
        </div>
      </div>
      <div class="tool-row">
        <button class="secondary" id="sortHand">排序</button>
        <button class="accent" id="setWinningTile" ${selectedHandIndexes.length === 1 ? "" : "disabled"}>设为胡牌</button>
      </div>
    </div>
    ${renderRecognitionReference()}
    <div class="full-hand-row">${renderFullHandTiles()}</div>
    ${state.winningTile ? "" : `<p class="action-hint">请选择胡牌：选中手牌中的一张牌后点击“设为胡牌”，或双击手牌。</p>`}
    <div class="mark-toolbar">
      <button class="secondary" data-mark-meld="chi" ${canMarkMeld("chi") ? "" : "disabled"}>吃</button>
      <button class="secondary" data-mark-meld="pon" ${canMarkMeld("pon") ? "" : "disabled"}>碰</button>
      <button class="secondary" data-mark-meld="minkan" ${canMarkMeld("minkan") ? "" : "disabled"}>明杠</button>
      <button class="secondary" data-mark-meld="kakan" ${canMarkMeld("kakan") ? "" : "disabled"}>加杠</button>
      <button class="secondary" data-mark-meld="ankan" ${canMarkMeld("ankan") ? "" : "disabled"}>暗杠</button>
      <button class="ghost" id="clearSelection" ${selectedHandIndexes.length ? "" : "disabled"}>清除选择</button>
      <button class="danger" id="clearMelds" ${state.melds.length ? "" : "disabled"}>清空副露</button>
      <button class="danger" id="clearHand" ${state.hand.length ? "" : "disabled"}>清空手牌</button>
    </div>
    <div id="livePreview">${renderLivePreview()}</div>
    <div class="board-zones indicator-strip">
      <div class="tile-lane winning-lane"><h3>胡牌</h3><div class="tile-row">${state.winningTile ? renderTile(state.winningTile, true, true, "winning", 0) : `<span class="empty-lane">未设置</span>`}</div></div>
      ${tileSection("宝牌指示牌", "dora", state.doraIndicators)}
      ${tileSection("里宝指示牌", "ura", state.uraDoraIndicators)}
    </div>
  </div>`;
}
function renderRecognitionReference() {
  if (!state.imageUrl) return "";
  const summary = state.lastRecognition
    ? `<div class="recognition-meta">
        <span>识别 ${state.lastRecognition.count} 张</span>
        <span>最低置信度 ${Math.round(state.lastRecognition.minConfidence * 100)}%</span>
        ${state.lastRecognition.lowCount ? `<b>${state.lastRecognition.lowCount} 张需核对</b>` : "<span>置信度正常</span>"}
      </div>`
    : "";
  return `<div class="recognition-reference">
    <img src="${state.imageUrl}" alt="上传图片对比">
    <div>
      <b>上传图片对比</b>
      ${summary || `<p>当前图片仅作人工核对参考。</p>`}
    </div>
  </div>`;
}
function renderFullHandTiles() {
  const effectiveTiles = state.hand.length + state.melds.reduce((sum, meld) => sum + (meld.type.includes("kan") ? 3 : meld.tiles.length), 0);
  const emptySlots = Array.from({ length: Math.max(0, 14 - effectiveTiles) }, () => `<span class="tile empty-slot"></span>`).join("");
  const closed = `<div class="tile-row hand-row" data-zone="hand">${state.hand.map((t, i) => renderTile(t, true, state.winningTile === t, "hand", i, selectedHandIndexes.includes(i))).join("") || `<span class="empty-lane">暂无闭门手牌</span>`}</div>`;
  const melds = state.melds.map((m, i) => `
    <div class="inline-meld" data-meld-index="${i}">
      <div class="meld-label">${meldNames[m.type]}</div>
      <div class="tile-row">${m.tiles.map(t => renderTile(t, false, false, "meld")).join("")}</div>
      <button class="danger" data-del-meld="${i}">删除</button>
    </div>`).join("");
  return `${closed}${melds}${emptySlots ? `<div class="tile-row empty-slots">${emptySlots}</div>` : ""}`;
}
function renderTile(tile, removable, selected, zone, index, marked = false) {
  const dora = shouldHighlightTile(tile, zone);
  return `<span class="tile ${isRed(tile) ? "red" : ""} ${dora ? "dora" : ""} ${selected ? "selected" : ""} ${marked ? "marked" : ""}" draggable="${zone === "hand"}" data-zone="${zone || ""}" data-index="${index ?? ""}" data-tile="${tile}">${tileLabel(tile)}${removable ? "<button title='删除'>×</button>" : ""}</span>`;
}
function tileLabel(tile) {
  if (zNames[tile]) return zNames[tile];
  if (isRed(tile)) return `赤5${{m:"万",p:"筒",s:"索"}[tile[1]]}`;
  return `${tile[0]}${{m:"万",p:"筒",s:"索"}[tile[1]] || ""}`;
}
function shouldHighlightTile(tile, zone) {
  if (!allTiles.includes(tile) || zone === "dora" || zone === "ura") return false;
  if (isRed(tile)) return true;
  const indicators = [
    ...state.doraIndicators,
    ...(state.context.riichi || state.context.doubleRiichi ? state.uraDoraIndicators : [])
  ];
  const doraTiles = indicators.map(doraFromIndicator);
  return doraTiles.includes(normalizeTile(tile));
}
function parseTiles(text) {
  const out = [];
  String(text).replace(/\s/g, "").replace(/([0-9]+)([mpsz])/g, (_, nums, su) => {
    nums.split("").forEach(n => out.push(`${n}${su}`));
  });
  return out.filter(t => allTiles.includes(t));
}
function tileSelect(label, id, value = "1m") {
  return `<div class="field ${label ? "" : "compact-field"}">${label ? `<label>${label}</label>` : ""}<select id="${id}">${allTiles.map(t => `<option value="${t}" ${t === value ? "selected" : ""}>${tileLabel(t)}</option>`).join("")}</select></div>`;
}
function renderAddTileBank() {
  const groups = [
    ["万子", ["1m","2m","3m","4m","5m","6m","7m","8m","9m"]],
    ["筒子", ["1p","2p","3p","4p","5p","6p","7p","8p","9p"]],
    ["索子", ["1s","2s","3s","4s","5s","6s","7s","8s","9s"]],
    ["字牌", ["1z","2z","3z","4z","5z","6z","7z"]],
    ["赤宝牌", ["0m","0p","0s"]]
  ];
  return `<div class="add-bank-groups">${groups.map(([title, tiles]) => `
    <div class="add-bank-row">
      <h4>${title}</h4>
      <div class="tile-bank compact-bank">${tiles.map(t => `<button class="tile-btn ${isRed(t) ? "red" : ""}" data-add-hand="${t}">${tileLabel(t)}</button>`).join("")}</div>
    </div>`).join("")}</div>`;
}
function selectedTiles() {
  return selectedHandIndexes.slice().sort((a, b) => a - b).map(i => state.hand[i]).filter(Boolean);
}
function canMarkMeld(type) {
  const tiles = selectedTiles().sort(tileSort);
  if (!tiles.length) return false;
  return validateMeld({ type, tiles }, 1).length === 0;
}
function visibleTileCounts(extraTile) {
  const tiles = [
    ...state.hand,
    ...state.melds.flatMap(m => m.tiles),
    ...state.doraIndicators,
    ...state.uraDoraIndicators
  ];
  if (extraTile) tiles.push(extraTile);
  return countTiles(normalizeTiles(tiles));
}
function canAddVisibleTile(tile) {
  if (!allTiles.includes(tile)) return false;
  return Object.values(visibleTileCounts(tile)).every(count => count <= 4);
}
function effectiveTileCount() {
  return state.hand.length + state.melds.reduce((sum, meld) => sum + (meld.type.includes("kan") ? 3 : meld.tiles.length), 0);
}
function addTileToHand(tile) {
  if (effectiveTileCount() >= 14) return alert("当前有效牌数已达到 14 张，请先删除或标记副露。");
  if (!canAddVisibleTile(tile)) return alert(`${tileLabel(tile)}已达到可见数量上限。`);
  state.hand.push(tile);
  selectedHandIndexes = [];
  renderEdit();
}
function addIndicator(key, tile) {
  if (!canAddVisibleTile(tile)) return alert(`${tileLabel(tile)}已达到可见数量上限，不能再作为指示牌添加。`);
  if (state[key].length >= 5) return alert("指示牌最多 5 张。");
  state[key].push(tile);
  renderEdit();
}
function renderContextPanel() {
  const c = state.context;
  return `<div class="panel stack">
    <h3>局面信息</h3>
    <div class="form-grid">
      ${selectField("和牌方式", "winType", [["tsumo","自摸"],["ron","荣和"]], c.winType)}
      ${selectField("是否庄家", "isDealer", [[false,"闲家"],[true,"庄家"]], c.isDealer)}
      ${selectField("自风", "seatWind", winds.map(w => [w, windNames[w]]), c.seatWind)}
      ${selectField("场风", "roundWind", winds.map(w => [w, windNames[w]]), c.roundWind)}
      ${numberField("本场数（连庄/流局）", "honba", c.honba)}
      ${numberField("供托立直棒", "riichiSticks", c.riichiSticks)}
    </div>
    <div class="checks">${["riichi:立直","doubleRiichi:双立直","ippatsu:一发","rinshan:岭上开花","chankan:抢杠","haitei:海底摸月","houtei:河底捞鱼","tenhou:天和","chiihou:地和","nagashiMangan:流局满贯"].map(x => {
      const [k, label] = x.split(":");
      return `<label class="check"><input type="checkbox" data-check="${k}" ${c[k] ? "checked" : ""}>${label}</label>`;
    }).join("")}</div>
  </div>`;
}
function bindTileEditing() {
  document.querySelectorAll("[data-add-hand]").forEach(btn => btn.onclick = () => addTileToHand(btn.dataset.addHand));
  document.querySelectorAll(".tile button").forEach(btn => btn.onclick = e => {
    e.stopPropagation();
    const tile = btn.parentElement;
    const zone = tile.dataset.zone;
    const i = Number(tile.dataset.index);
    if (zone === "hand") {
      state.hand.splice(i, 1);
      selectedHandIndexes = selectedHandIndexes.filter(index => index !== i).map(index => index > i ? index - 1 : index);
      if (state.winningTile && !state.hand.includes(state.winningTile)) state.winningTile = "";
    }
    if (zone === "dora") state.doraIndicators.splice(i, 1);
    if (zone === "ura") state.uraDoraIndicators.splice(i, 1);
    if (zone === "winning") state.winningTile = "";
    renderEdit();
  });
  document.querySelectorAll(".tile[data-zone='hand']").forEach(tile => {
    tile.onclick = () => {
      const index = Number(tile.dataset.index);
      selectedHandIndexes = selectedHandIndexes.includes(index)
        ? selectedHandIndexes.filter(i => i !== index)
        : selectedHandIndexes.concat(index);
      renderEdit();
    };
    tile.ondblclick = () => {
      state.winningTile = tile.dataset.tile;
      selectedHandIndexes = [Number(tile.dataset.index)];
      renderEdit();
    };
  });
  document.querySelector("#setWinningTile").onclick = () => {
    if (selectedHandIndexes.length !== 1) return;
    state.winningTile = state.hand[selectedHandIndexes[0]];
    renderEdit();
  };
  document.querySelector("#sortHand").onclick = () => { state.hand.sort(tileSort); selectedHandIndexes = []; renderEdit(); };
  document.querySelector("#clearSelection").onclick = () => { selectedHandIndexes = []; renderEdit(); };
  document.querySelectorAll("[data-mark-meld]").forEach(btn => btn.onclick = () => markSelectedMeld(btn.dataset.markMeld));
  document.querySelector("#clearMelds").onclick = () => {
    state.hand.push(...state.melds.flatMap(m => m.tiles));
    state.melds = [];
    selectedHandIndexes = [];
    renderEdit();
  };
  document.querySelector("#clearHand").onclick = () => {
    state.hand = [];
    state.winningTile = "";
    selectedHandIndexes = [];
    renderEdit();
  };
  document.querySelectorAll("[data-del-meld]").forEach(btn => btn.onclick = () => {
    const [meld] = state.melds.splice(Number(btn.dataset.delMeld), 1);
    if (meld) state.hand.push(...meld.tiles);
    selectedHandIndexes = [];
    renderEdit();
  });
  document.querySelector("#doraSelect").onchange = e => { indicatorDrafts.dora = e.target.value; };
  document.querySelector("#uraSelect").onchange = e => { indicatorDrafts.ura = e.target.value; };
  document.querySelector("#addDora").onclick = () => {
    indicatorDrafts.dora = document.querySelector("#doraSelect").value;
    addIndicator("doraIndicators", indicatorDrafts.dora);
  };
  document.querySelector("#addUra").onclick = () => {
    indicatorDrafts.ura = document.querySelector("#uraSelect").value;
    addIndicator("uraDoraIndicators", indicatorDrafts.ura);
  };
  document.querySelector("#calcBtn").onclick = () => {
    state.lastResult = engine.calculateScore(currentInput());
    showResultModal(state.lastResult);
  };
  let dragIndex = null;
  document.querySelectorAll(".tile[data-zone='hand']").forEach(el => {
    el.ondragstart = () => { dragIndex = Number(el.dataset.index); };
    el.ondragover = e => e.preventDefault();
    el.ondrop = e => {
      e.preventDefault();
      const to = Number(el.dataset.index);
      const [moved] = state.hand.splice(dragIndex, 1);
      state.hand.splice(to, 0, moved);
      selectedHandIndexes = [];
      renderEdit();
    };
  });
}
function markSelectedMeld(type) {
  const indexes = selectedHandIndexes.slice().sort((a, b) => a - b);
  const tiles = indexes.map(i => state.hand[i]).sort(tileSort);
  const meld = { type, tiles };
  const errors = validateMeld(meld, state.melds.length + 1);
  if (errors.length) return alert(errors.join("\n"));
  state.melds.push(meld);
  indexes.slice().reverse().forEach(i => state.hand.splice(i, 1));
  selectedHandIndexes = [];
  if (state.winningTile && !state.hand.includes(state.winningTile)) state.winningTile = "";
  renderEdit();
}
function bindContextEditing() {
  const c = state.context;
  document.querySelectorAll("[data-field]").forEach(el => el.onchange = () => {
    const k = el.dataset.field;
    if (el.type === "number") {
      c[k] = normalizeContextNumber(el.value);
      el.value = c[k];
    } else {
      c[k] = el.value === "true" ? true : el.value === "false" ? false : el.value;
    }
    updateLivePreview();
  });
  document.querySelectorAll("[data-check]").forEach(el => el.onchange = () => {
    c[el.dataset.check] = el.checked;
    renderEdit();
  });
}

function selectField(label, key, options, value) {
  return `<div class="field"><label>${label}</label><select data-field="${key}">${options.map(([v, text]) => `<option value="${v}" ${String(v) === String(value) ? "selected" : ""}>${text}</option>`).join("")}</select></div>`;
}
function numberField(label, key, value) {
  return `<div class="field"><label>${label}</label><input data-field="${key}" type="number" min="0" max="99" step="1" inputmode="numeric" value="${normalizeContextNumber(value)}"></div>`;
}
function normalizeContextNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(99, Math.floor(n)));
}
function currentInput() {
  return { hand: state.hand, winningTile: state.winningTile, melds: state.melds, doraIndicators: state.doraIndicators, uraDoraIndicators: state.uraDoraIndicators, context: state.context };
}

function renderLivePreview() {
  const r = engine.calculateScore(currentInput());
  const doraTotal = r.dora.normal + r.dora.red + r.dora.ura;
  const ctx = state.context;
  const uraEnabled = ctx.riichi || ctx.doubleRiichi;
  const inactiveUra = state.uraDoraIndicators.length > 0 && !uraEnabled;
  const doraDetail = `普通 ${r.dora.normal} / 红宝 ${r.dora.red} / 里宝 ${r.dora.ura}${inactiveUra ? "（未启用）" : ""}`;
  return `<div class="panel live-preview ${r.valid ? "ready" : "blocked"}">
    <div class="section-head">
      <h3>实时计分</h3>
      <span class="badge ${r.valid ? "" : "locked"}">${r.valid ? "可胡" : "未成立"}</span>
    </div>
    <p class="context-line">${ctx.isDealer ? "庄家" : "闲家"} · ${ctx.winType === "tsumo" ? "自摸" : "荣和"} · 自风${windNames[ctx.seatWind]} / 场风${windNames[ctx.roundWind]}</p>
    ${inactiveUra ? `<p class="notice-line">里宝指示牌已添加，但需要立直或双立直才会计入番数。</p>` : ""}
    ${r.valid ? `
      <div class="preview-metrics">
        <div><b>${r.han}</b><span>番</span></div>
        <div><b>${r.fu}</b><span>符</span></div>
        <div><b>${doraTotal}</b><span>宝牌</span></div>
        <div><b>${paymentTotal(r.payments)}</b><span>总收入</span></div>
      </div>
      <p class="dora-line">${doraDetail}</p>
      <div class="preview-yaku">${r.yaku.map(y => `<span>${y.name}${y.han}番</span>`).join("")}${doraTotal ? `<span>宝牌${doraTotal}番</span>` : ""}</div>
      <p>${paymentText(r.payments)}</p>
    ` : `<p>${r.errors.join("；")}</p>`}
  </div>`;
}
function updateLivePreview() {
  const preview = document.querySelector("#livePreview");
  if (preview) preview.innerHTML = renderLivePreview();
}

function renderResult() {
  setLabel("结果");
  const r = state.lastResult || engine.calculateScore(currentInput());
  const doraTotal = r.dora.normal + r.dora.red + r.dora.ura;
  app.innerHTML = `
    <section class="panel stack">
      <h2>${r.valid ? "和牌成立" : "无法和牌"}</h2>
      ${!r.valid ? `<div class="error">${r.errors.join("<br>")}</div>` : `
        <div class="result-total">
          <div class="metric"><b>${r.han}</b><span>番数</span></div>
          <div class="metric"><b>${r.fu}</b><span>符数</span></div>
          <div class="metric"><b>${doraTotal}</b><span>宝牌</span></div>
          <div class="metric"><b>${paymentTotal(r.payments)}</b><span>总收入</span></div>
        </div>
        <div class="grid">
          <div class="panel"><h3>役种</h3><div class="list">${r.yaku.map(y => `<div class="rule-card"><span>${y.name}</span><b>${y.han} 番</b></div>`).join("")}${doraTotal ? `<div class="rule-card"><span>宝牌</span><b>${doraTotal} 番</b></div>` : ""}</div></div>
          <div class="panel"><h3>点数支付</h3><p>${paymentText(r.payments)}</p><p class="muted">本场加点和供托已计入显示总额。</p></div>
        </div>
        <div class="panel"><h3>计算说明</h3><ol>${r.explanation.map(x => `<li>${x}</li>`).join("")}</ol></div>`}
      <div class="small-row">
        <button class="ghost" id="backToEdit">返回修改</button>
        <button class="secondary" id="saveBtn" ${r.valid ? "" : "disabled"}>保存历史</button>
        <button class="ghost" id="shareBtn">分享</button>
      </div>
    </section>`;
  bindGo();
  document.querySelector("#backToEdit").onclick = () => {
    routeStack[routeStack.length - 1] = "edit";
    renderView("edit");
  };
  document.querySelector("#saveBtn").onclick = saveHistory;
  document.querySelector("#shareBtn").onclick = () => navigator.clipboard?.writeText(resultSummary(r)).then(() => alert("结果摘要已复制。")).catch(() => alert(resultSummary(r)));
}
function paymentText(p) {
  const suffix = p.sticks ? `；供托收入 ${p.sticks} 点，总收入 ${paymentTotal(p)} 点` : `；总收入 ${paymentTotal(p)} 点`;
  if (p.ron) return `荣和：放铳者支付 ${p.ron} 点${suffix}`;
  if (p.dealerAll) return `庄家自摸：每名闲家支付庄家 ${p.dealerAll} 点${suffix}`;
  return `闲家自摸：庄家支付 ${p.dealer} 点，另两名闲家各支付 ${p.child} 点${suffix}`;
}
function paymentTotal(p) { return p.total || p.ron || 0; }
function resultSummary(r) { return r.valid ? `${r.han}番${r.fu}符 ${paymentText(r.payments)}` : r.errors.join("；"); }
function resultDetailHtml(r) {
  const doraTotal = r.dora.normal + r.dora.red + r.dora.ura;
  if (!r.valid) return `<div class="error">${r.errors.join("<br>")}</div>`;
  return `
    <div class="result-total">
      <div class="metric"><b>${r.han}</b><span>番数</span></div>
      <div class="metric"><b>${r.fu}</b><span>符数</span></div>
      <div class="metric"><b>${doraTotal}</b><span>宝牌</span></div>
      <div class="metric"><b>${paymentTotal(r.payments)}</b><span>总收入</span></div>
    </div>
    <div class="grid">
      <div class="panel"><h3>役种</h3><div class="list">${r.yaku.map(y => `<div class="rule-card"><span>${y.name}</span><b>${y.han} 番</b></div>`).join("")}${doraTotal ? `<div class="rule-card"><span>宝牌</span><b>${doraTotal} 番</b></div>` : ""}</div></div>
      <div class="panel"><h3>点数支付</h3><p>${paymentText(r.payments)}</p><p class="muted">本场加点和供托已计入显示总额。</p></div>
    </div>
    <div class="panel"><h3>计算说明</h3><ol>${r.explanation.map(x => `<li>${x}</li>`).join("")}</ol></div>`;
}
function showResultModal(r) {
  document.querySelector(".modal-backdrop")?.remove();
  document.body.insertAdjacentHTML("beforeend", `
    <div class="modal-backdrop">
      <div class="modal">
        <div class="section-head">
          <h2>${r.valid ? "详细计算结果" : "无法和牌"}</h2>
          <button class="icon-btn" id="closeResultModal" title="关闭">×</button>
        </div>
        <div class="stack">${resultDetailHtml(r)}</div>
        <div class="small-row modal-actions">
          <button class="secondary" id="modalSaveBtn" ${r.valid ? "" : "disabled"}>保存历史</button>
          <button class="ghost" id="modalShareBtn">分享</button>
        </div>
      </div>
    </div>`);
  document.querySelector("#closeResultModal").onclick = () => document.querySelector(".modal-backdrop")?.remove();
  document.querySelector("#modalSaveBtn").onclick = saveHistory;
  document.querySelector("#modalShareBtn").onclick = () => navigator.clipboard?.writeText(resultSummary(r)).then(() => alert("结果摘要已复制。")).catch(() => alert(resultSummary(r)));
  document.querySelector(".modal-backdrop").onclick = e => {
    if (e.target.classList.contains("modal-backdrop")) e.currentTarget.remove();
  };
}

function saveHistory() {
  const records = JSON.parse(localStorage.getItem("mahjong.history") || "[]");
  records.unshift({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), ruleType: state.ruleType, imageUrl: state.imageUrl, input: currentInput(), result: state.lastResult });
  localStorage.setItem("mahjong.history", JSON.stringify(records));
  alert("已保存到历史记录。");
}
function renderHistory() {
  setLabel("历史记录");
  const records = JSON.parse(localStorage.getItem("mahjong.history") || "[]");
  app.innerHTML = `
    <section class="panel stack">
      <h2>历史记录</h2>
      <div class="list">${records.length ? records.map(rec => `
        <div class="history-item">
          <div><b>${new Date(rec.createdAt).toLocaleString()}</b><br><span class="muted">${rec.ruleType} · ${rec.input.hand.map(tileLabel).join(" ")} · ${rec.result.han}番${rec.result.fu}符 · ${paymentText(rec.result.payments)}</span></div>
          <div class="small-row"><button class="secondary" data-view-history="${rec.id}">查看详情</button><button class="danger" data-del-history="${rec.id}">删除</button></div>
        </div>`).join("") : `<p class="muted">暂无历史记录。</p>`}</div>
    </section>`;
  document.querySelectorAll("[data-del-history]").forEach(btn => btn.onclick = () => {
    localStorage.setItem("mahjong.history", JSON.stringify(records.filter(r => r.id !== btn.dataset.delHistory)));
    renderHistory();
  });
  document.querySelectorAll("[data-view-history]").forEach(btn => btn.onclick = () => {
    const rec = records.find(r => r.id === btn.dataset.viewHistory);
    state = { ...state, ...rec.input, imageUrl: rec.imageUrl, ruleType: rec.ruleType, lastResult: rec.result };
    go("result");
  });
}

function bindGo() {
  document.querySelectorAll("[data-go]").forEach(btn => btn.onclick = () => go(btn.dataset.go));
}

routeStack = [];
go("home");
