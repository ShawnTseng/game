/*
 * i18n.js: every user-facing string, in Traditional Chinese (zh) and English (en).
 * Templates use {name} placeholders; numbers are passed in, never written into the code.
 *
 * Browser: plain <script>; sets globalThis.I18N.  Node: require or import it.
 * Rule for this file: no em dash or en dash anywhere (test-i18n.mjs checks it).
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.I18N = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LANGS = ['zh', 'en'];

  const zh = {
    'doc.title': '熱搜保衛戰（暫名）',
    'game.name': '熱搜保衛戰',
    'lang.zh': '中文',
    'lang.en': 'English',

    'lobby.gate': '▶ 出發',
    'lobby.swap': '⇄ {name}',
    'lobby.vote': '🗳 投票',
    'lobby.hintKeys': 'WASD／方向鍵 移動',
    'lobby.hintTouch': '按住拖曳 移動',
    'key.enter': 'Enter',
    'key.esc': 'Esc',
    'panel.close': '✕ 關閉',
    'hero.blade.name': '皮衣刀客',
    'hero.rocketeer.name': '馬一龍',
    'hero.crisp.name': '泰勒酥',

    'fair.chip': '🔒 封條 {c} ⓘ',
    'fair.chipNext': '🔒 下一局 {c} ⓘ',
    'fair.title': '🔒 這局的封條',
    'fair.commitLabel': '封條',
    'fair.seedLabel': '幸運字',
    'fair.reroll': '🎲 換一個',
    'info.fair': '開局前，遊戲先想好一組秘密碼，把它封起來：封條是用 SHA-256 從秘密碼算出來的一串字，秘密碼改一個字，封條就整個不一樣。每次升級和補給箱，都由「秘密碼＋幸運字＋第幾抽」算出來。你看到封條之後還能改幸運字，所以遊戲沒辦法事先挑對自己有利的秘密碼。結束時打開封條，你可以自己重算每一抽。',
    'info.demo': '△ 示範版：秘密碼現在是在你的瀏覽器產生，用來示範怎麼核對，還不能防止作者作弊。之後會改由伺服器或區塊鏈產生和保管。',
    'seedWords': '珍奶,雞排,滷肉飯,芒果冰,小籠包,鹹酥雞,豆花,鳳梨酥,胡椒餅,蔥抓餅',

    'event.name': '外星人搶熱搜',
    'event.effect': '👍 掉落 +50%',

    'vote.title': '🗳 下週英雄',
    'vote.button': '投一票',
    'vote.count': '{n} 票',
    'vote.count.one': '{n} 票',
    'vote.more': 'ⓘ 票存在哪裡',
    'info.vote': '現在的票只存在這台電腦上。之後會把每個人的票記在區塊鏈上，大家一起計票。',
    'vote.congee': '粥董',
    'vote.ronaldough': '西螺',
    'vote.messy': '梅嘻',

    'hud.hp': '血量 {hp} / {max}',
    'hud.hpLow': '△ 血量低 {hp} / {max}',
    'hud.xp': 'Lv {lv}．👍 {xp} / {next}',
    'hud.kills': '擊退 {n}',
    'hud.pause': '⏸ 暫停',
    'hud.boss': '{name} {hp} / {max}',
    'hud.slotLv': 'Lv{lv}',
    'banner.elite': '🛸 大飛碟！打倒會掉 🎁',
    'banner.boss': '🛸 外星母艦！打倒就贏',
    'banner.ring': '👾 被包圍了！',
    'enemy.elite': '大飛碟',
    'enemy.boss': '外星母艦',

    'lvl.title': '升級！Lv {lv}',
    'odds.toggle': 'ⓘ 機率表',
    'lvl.note': '三張不會重複：抽到一張，就把它的籤拿掉，從剩下的籤再抽。',
    'cat.weapon_new': '✚ 新武器',
    'cat.weapon_up': '▲ 武器升級',
    'cat.passive': '● 加成',
    'cat.fallback': '♥ 回血',
    'card.prob': '機率 {pct}%',
    'card.noDraw': '只剩這個',
    'prob': '{w}/{W} = {pct}%',
    'prob.unknown': '機率不明',
    'item.lv': '{name} Lv{lv}',
    'item.heal30': '回血 {pct}%',
    'item.heal30.desc': '立刻回復 {pct}% 最大血量',

    'name.knife': '飛刀',
    'name.rocket': '火箭',
    'name.sonic': '音波',
    'name.chain': '轉發',
    'name.fans': '粉絲加持',
    'name.speed': '快轉',
    'name.heat': '熱度',
    'name.magnet': '流量磁鐵',
    'intro.knife': '飛刀繞著你轉',
    'intro.rocket': '追蹤外星人，撞到就爆炸',
    'intro.sonic': '音波圈把外星人震開',
    'intro.chain': '電一隻，再轉發給下一隻',
    'stat.change': '{stat} {from}→{to}',
    'stat.knife.count': '刀數',
    'stat.knife.dmg': '傷害',
    'stat.knife.radius': '轉圈範圍',
    'stat.rocket.count': '火箭數',
    'stat.rocket.dmg': '傷害',
    'stat.rocket.blast': '爆炸範圍',
    'stat.rocket.turn': '追蹤力',
    'stat.rocket.cd': '幾秒一次',
    'stat.sonic.dmg': '傷害',
    'stat.sonic.radius': '範圍',
    'stat.sonic.cd': '幾秒一次',
    'stat.sonic.push': '擊退',
    'stat.chain.dmg': '傷害',
    'stat.chain.bounces': '轉發次數',
    'stat.chain.cd': '幾秒一次',
    'pdesc.fans': '最大血量 +{hp}，並回血 {hp}',
    'pdesc.speed': '移動速度 +{pct}%',
    'pdesc.heat': '傷害 +{pct}%',
    'pdesc.magnet': '撿讚範圍 +{pct}%',

    'chest.title': '補給箱 🎁',
    'chest.col.prize': '獎品',
    'chest.col.weight': '籤數',
    'chest.col.chance': '機率',
    'chest.heal': '回血 50%',
    'chest.vacuum': '吸取全部讚',
    'chest.bomb': '清屏炸彈',
    'chest.legend': '傳說：所有武器 +1 等',
    'chest.legendNote': '武器都滿級時，「傳說」改成回血 50%。',
    'chest.legendMaxed': '△ 武器都滿級了，改成回血 50%',
    'chest.claim': '收下',
    'chest.won': '◆ 抽中',
    'chest.rules': 'ⓘ 規則',

    'pause.title': '⏸ 暫停',
    'pause.poolTitle': '現在升級可以抽到的',
    'pause.col.option': '選項',
    'pause.col.category': '類別',
    'pause.col.weight': '籤數',
    'pause.col.first': '第 1 張的機率',
    'pause.rules': '怎麼抽：還沒有的武器每個放 {wNew} 支籤，已有的武器升級每個 {wUp} 支，加成每個 {wPassive} 支。每次升級抽 {k} 張不重複；全部滿級時改給「回血 {heal}%」。',
    'pause.empty': '全部滿級了，升級會改給回血。',
    'pause.chestTitle': '補給箱獎品表',
    'pause.total': '合計',
    'pause.resume': '▶ 繼續',
    'pause.giveUp': '🏳 結束這局',

    'end.win': '◆ 守住了！',
    'end.lose': '✕ 被洗版了',
    'end.surrender': '△ 撤退了',
    'end.stats': '{hero}．⏱ {time}．擊退 {kills}．Lv {lv}',
    'end.again': '▶ 再玩一局',
    'end.lobby': '🏠 回廣場',
    'share.copy': '📋 複製分享',
    'share.copied': '◆ 已複製',
    'share.copyFail': '△ 沒辦法自動複製，請手動選取',
    'share.head.win': '{game}｜守住了！',
    'share.head.lose': '{game}｜被洗版了',
    'share.head.surrender': '{game}｜先撤退',
    'share.hero': '英雄：{emoji} {hero}',
    'share.stats': '撐了 {time}．擊退 {kills} 隻外星人．Lv {lv}',
    'share.rarest': '最稀有的一抽：{item}（機率 {prob}）',
    'share.noDraw': '最稀有的一抽：這局沒有抽卡',
    'share.commit': '🔒 封條：{c}',
    'share.verifiable': '有這局的核對資料，誰都能重算每一抽。',

    'verify.title': '🔓 封條打開了',
    'verify.commit': '🔒 封條（開局前）',
    'verify.seed': '🔓 秘密碼（現在打開）',
    'verify.player': '幸運字',
    'verify.recompute': '重新計算核對',
    'verify.tamper': '試著竄改',
    'verify.details': 'ⓘ 封條和每一抽',
    'verify.copyProof': '📋 複製核對資料',
    'verify.ok': '◆ 全部對得上（{n} 抽）',
    'verify.ok.one': '◆ 全部對得上（{n} 抽）',
    'verify.fail': '✕ 對不上：{msg}',
    'verify.tampered': '△ 已竄改',
    'verify.noDraws': '這局沒有抽卡可以竄改',
    'verify.rowLevel': '升級 #{k} 第 {step} 抽：{item}（機率 {prob}）',
    'verify.rowChest': '補給箱 #{k}：{item}（機率 {prob}）',
    'verify.chosen': '← 你選的',
    'info.verify': '怎麼核對：用 SHA-256 把秘密碼算一次，要等於開局前的封條；每一抽用 HMAC-SHA256(秘密碼, 「幸運字|n|a」) 重算，n 是第幾抽、a 是第幾次重試，都從 0 算起（會讓機率不平均的數字丟掉重抽）；每個選項的籤數要等於公開的數字；再從英雄的第一把武器重播這局，每次升級可以抽的選項都要跟當時一樣。「複製核對資料」會複製一份 JSON 格式的紀錄，給想自己寫程式核對的人。',
    'verify.err.seed-format': '秘密碼的格式不對',
    'verify.err.player-seed': '幸運字的格式不對',
    'verify.err.commitment': '打開的秘密碼跟開局前的封條 {expected} 對不上（算出來是 {actual}）',
    'verify.err.log-format': '紀錄的格式不對',
    'verify.err.entry-format': '第 {entry} 筆紀錄的格式不對',
    'verify.err.category': '第 {entry} 筆有機率表裡沒有的類別「{category}」',
    'verify.err.weight': '第 {entry} 筆：{item} 的籤數是 {actual}，公開的是 {expected}',
    'verify.err.duplicate': '第 {entry} 筆：{item} 出現兩次',
    'verify.err.chest-table': '第 {entry} 筆：補給箱的獎品表跟公開的不同',
    'verify.err.draw-number': '第 {entry} 筆：應該是第 {expected} 抽，紀錄寫第 {actual} 抽',
    'verify.err.count': '第 {entry} 筆：應該抽 {expected} 次，紀錄有 {actual} 次',
    'verify.err.pick': '第 {n} 抽：重算是「{expected}」，紀錄寫「{actual}」',
    'verify.err.draw-total': '這局應該有 {expected} 抽，紀錄有 {actual} 抽',
    'verify.err.hero': '紀錄裡的英雄不對',
    'verify.err.pool': '第 {entry} 筆：升級時可以抽的選項跟當時該有的不同（多了、少了或順序被換過）',
    'verify.err.chosen': '第 {entry} 筆：選的卡不在抽出來的卡裡',
  };

  const en = {
    'doc.title': 'Trending Defense (working title)',
    'game.name': 'Trending Defense',
    'lang.zh': '中文',
    'lang.en': 'English',

    'lobby.gate': '▶ Play',
    'lobby.swap': '⇄ {name}',
    'lobby.vote': '🗳 Vote',
    'lobby.hintKeys': 'WASD or arrows to move',
    'lobby.hintTouch': 'Hold and drag to move',
    'key.enter': 'Enter',
    'key.esc': 'Esc',
    'panel.close': '✕ Close',
    'hero.blade.name': 'Jacket Blade',
    'hero.rocketeer.name': 'Rocket Ma',
    'hero.crisp.name': 'Taylor Crisp',

    'fair.chip': '🔒 Seal {c} ⓘ',
    'fair.chipNext': '🔒 Next run {c} ⓘ',
    'fair.title': '🔒 This run’s seal',
    'fair.commitLabel': 'Seal',
    'fair.seedLabel': 'Lucky word',
    'fair.reroll': '🎲 New word',
    'info.fair': 'Before the run the game picks a secret code and seals it: the seal is a string computed from the code with SHA-256, and changing one character of the code changes the whole seal. Every level-up and Supply Crate is computed from secret code + lucky word + draw number. You can still change your lucky word after you see the seal, so the game cannot pick a code that suits itself. At the end the seal is opened and you can recompute every draw yourself.',
    'info.demo': '△ Demo build: for now the secret code is made in your browser to show how the check works, so it cannot stop the author from cheating yet. Later a server or a blockchain will make and keep it.',
    'seedWords': 'boba,mango,dumpling,noodle,waffle,pudding,taco,mochi,pretzel,cookie',

    'event.name': 'Aliens Hijack Trending',
    'event.effect': '👍 drops +50%',

    'vote.title': '🗳 Next week’s hero',
    'vote.button': 'Vote',
    'vote.count': '{n} votes',
    'vote.count.one': '{n} vote',
    'vote.more': 'ⓘ Where votes are kept',
    'info.vote': 'For now votes stay on this computer. Later every player’s vote will be recorded on a blockchain and counted together.',
    'vote.congee': 'Congee Chief',
    'vote.ronaldough': 'Ronaldough',
    'vote.messy': 'Messy',

    'hud.hp': 'HP {hp} / {max}',
    'hud.hpLow': '△ Low HP {hp} / {max}',
    'hud.xp': 'Lv {lv} · 👍 {xp} / {next}',
    'hud.kills': 'Defeated {n}',
    'hud.pause': '⏸ Pause',
    'hud.boss': '{name} {hp} / {max}',
    'hud.slotLv': 'Lv{lv}',
    'banner.elite': '🛸 Big Saucer! It drops 🎁',
    'banner.boss': '🛸 Mothership! Defeat it to win',
    'banner.ring': '👾 Surrounded!',
    'enemy.elite': 'Big Saucer',
    'enemy.boss': 'Alien Mothership',

    'lvl.title': 'Level up! Lv {lv}',
    'odds.toggle': 'ⓘ Odds table',
    'lvl.note': 'No repeats: once a card is drawn, its tickets come out and the next card is drawn from the tickets left.',
    'cat.weapon_new': '✚ New weapon',
    'cat.weapon_up': '▲ Weapon upgrade',
    'cat.passive': '● Boost',
    'cat.fallback': '♥ Heal',
    'card.prob': 'Chance {pct}%',
    'card.noDraw': 'Only option',
    'prob': '{w}/{W} = {pct}%',
    'prob.unknown': 'unknown chance',
    'item.lv': '{name} Lv{lv}',
    'item.heal30': 'Heal {pct}%',
    'item.heal30.desc': 'Restore {pct}% of max HP now',

    'name.knife': 'Orbit Knives',
    'name.rocket': 'Homing Rockets',
    'name.sonic': 'Sound Wave',
    'name.chain': 'Repost Chain',
    'name.fans': 'Fan Boost',
    'name.speed': 'Fast Forward',
    'name.heat': 'Hype',
    'name.magnet': 'Traffic Magnet',
    'intro.knife': 'Knives circle around you',
    'intro.rocket': 'Seek aliens, explode on impact',
    'intro.sonic': 'A sound ring knocks aliens back',
    'intro.chain': 'Zaps one alien, reposts to the next',
    'stat.change': '{stat} {from}→{to}',
    'stat.knife.count': 'Knives',
    'stat.knife.dmg': 'Damage',
    'stat.knife.radius': 'Circle size',
    'stat.rocket.count': 'Rockets',
    'stat.rocket.dmg': 'Damage',
    'stat.rocket.blast': 'Blast size',
    'stat.rocket.turn': 'Homing',
    'stat.rocket.cd': 'Seconds apart',
    'stat.sonic.dmg': 'Damage',
    'stat.sonic.radius': 'Range',
    'stat.sonic.cd': 'Seconds apart',
    'stat.sonic.push': 'Knockback',
    'stat.chain.dmg': 'Damage',
    'stat.chain.bounces': 'Reposts',
    'stat.chain.cd': 'Seconds apart',
    'pdesc.fans': 'Max HP +{hp} and heal {hp}',
    'pdesc.speed': 'Move speed +{pct}%',
    'pdesc.heat': 'Damage +{pct}%',
    'pdesc.magnet': 'Like pickup range +{pct}%',

    'chest.title': 'Supply Crate 🎁',
    'chest.col.prize': 'Prize',
    'chest.col.weight': 'Tickets',
    'chest.col.chance': 'Chance',
    'chest.heal': 'Heal 50%',
    'chest.vacuum': 'Vacuum all likes',
    'chest.bomb': 'Screen Clear Bomb',
    'chest.legend': 'Legendary: all weapons +1 level',
    'chest.legendNote': 'If every weapon is maxed, Legendary heals 50% instead.',
    'chest.legendMaxed': '△ All weapons are maxed, so you heal 50% instead',
    'chest.claim': 'Claim',
    'chest.won': '◆ Won',
    'chest.rules': 'ⓘ Rules',

    'pause.title': '⏸ Paused',
    'pause.poolTitle': 'What a level-up can draw now',
    'pause.col.option': 'Option',
    'pause.col.category': 'Type',
    'pause.col.weight': 'Tickets',
    'pause.col.first': 'Chance as card 1',
    'pause.rules': 'How it draws: {wNew} tickets for each weapon you lack, {wUp} for each upgrade to one you own, {wPassive} for each boost. Each level-up draws {k} different cards; when everything is maxed you get Heal {heal}%.',
    'pause.empty': 'Everything is maxed, so level-ups heal instead.',
    'pause.chestTitle': 'Supply Crate prize table',
    'pause.total': 'Total',
    'pause.resume': '▶ Resume',
    'pause.giveUp': '🏳 End run',

    'end.win': '◆ Feed defended!',
    'end.lose': '✕ Feed flooded',
    'end.surrender': '△ Retreated',
    'end.stats': '{hero} · ⏱ {time} · defeated {kills} · Lv {lv}',
    'end.again': '▶ Play again',
    'end.lobby': '🏠 Back to plaza',
    'share.copy': '📋 Copy share text',
    'share.copied': '◆ Copied',
    'share.copyFail': '△ Could not copy automatically. Please select the text.',
    'share.head.win': '{game} | Feed defended!',
    'share.head.lose': '{game} | Flooded',
    'share.head.surrender': '{game} | Retreated',
    'share.hero': 'Hero: {emoji} {hero}',
    'share.stats': 'Survived {time} · defeated {kills} aliens · Lv {lv}',
    'share.rarest': 'Rarest draw: {item} (chance {prob})',
    'share.noDraw': 'Rarest draw: no draws this run',
    'share.commit': '🔒 Seal: {c}',
    'share.verifiable': 'With this run’s check data, anyone can recompute every draw.',

    'verify.title': '🔓 Seal opened',
    'verify.commit': '🔒 Seal (before the run)',
    'verify.seed': '🔓 Secret code (opened now)',
    'verify.player': 'Lucky word',
    'verify.recompute': 'Recompute & verify',
    'verify.tamper': 'Try tampering',
    'verify.details': 'ⓘ Seal and every draw',
    'verify.copyProof': '📋 Copy check data',
    'verify.ok': '◆ Everything matches ({n} draws)',
    'verify.ok.one': '◆ Everything matches ({n} draw)',
    'verify.fail': '✕ Mismatch: {msg}',
    'verify.tampered': '△ Tampered',
    'verify.noDraws': 'No draws to tamper with in this run',
    'verify.rowLevel': 'Level-up #{k}, draw {step}: {item} (chance {prob})',
    'verify.rowChest': 'Supply Crate #{k}: {item} (chance {prob})',
    'verify.chosen': '← your pick',
    'info.verify': 'How it checks: SHA-256 of the secret code must equal the seal shown before the run; every draw is recomputed with HMAC-SHA256(secret code, "lucky word|n|a"), where n counts draws and a counts retries, both from 0 (a number that would make the odds uneven is thrown away and drawn again); every option’s tickets must match the public numbers; then the run is replayed from the hero’s first weapon, and every level-up must offer exactly what it could offer at that point. Copy check data copies the record as JSON, for anyone who wants to check it with their own code.',
    'verify.err.seed-format': 'the secret code is malformed',
    'verify.err.player-seed': 'the lucky word is malformed',
    'verify.err.commitment': 'the opened secret code does not match the seal {expected} shown before the run (it gives {actual})',
    'verify.err.log-format': 'the log is malformed',
    'verify.err.entry-format': 'record {entry} is malformed',
    'verify.err.category': 'record {entry} uses a type that is not in the odds table: {category}',
    'verify.err.weight': 'record {entry}: {item} has {actual} tickets, the public number is {expected}',
    'verify.err.duplicate': 'record {entry}: {item} appears twice',
    'verify.err.chest-table': 'record {entry}: the crate prize table differs from the public one',
    'verify.err.draw-number': 'record {entry}: this should be draw {expected}, the log says draw {actual}',
    'verify.err.count': 'record {entry}: expected {expected} draws, the log has {actual}',
    'verify.err.pick': 'draw {n}: recomputed {expected}, the log says {actual}',
    'verify.err.draw-total': 'this run should have {expected} draws, the log has {actual}',
    'verify.err.hero': 'the hero in the log is not valid',
    'verify.err.pool': 'record {entry}: what the level-up could draw differs from what this hero had at that point (items added, removed or reordered)',
    'verify.err.chosen': 'record {entry}: the chosen card is not one of the cards drawn',
  };

  const STRINGS = { zh: zh, en: en };
  const PLACEHOLDER = /\{([A-Za-z0-9_]+)\}/g;

  function format(template, params) {
    return template.replace(PLACEHOLDER, function (m, k) {
      return params && Object.prototype.hasOwnProperty.call(params, k) && params[k] != null ? String(params[k]) : m;
    });
  }

  function placeholders(template) {
    const out = [];
    String(template).replace(PLACEHOLDER, function (m, k) {
      if (out.indexOf(k) === -1) out.push(k);
      return m;
    });
    return out.sort();
  }

  function has(lang, key) {
    return Object.prototype.hasOwnProperty.call(STRINGS[lang] || {}, key);
  }

  /**
   * Text for a key. Falls back to Chinese, then shows [key] so a gap is easy to spot.
   * When params.n is 1 and "<key>.one" exists, that singular form is used ("1 vote").
   */
  function t(lang, key, params) {
    const table = STRINGS[lang] || STRINGS.zh;
    if (params && String(params.n) === '1' && Object.prototype.hasOwnProperty.call(table, key + '.one')) key += '.one';
    let s = Object.prototype.hasOwnProperty.call(table, key) ? table[key] : STRINGS.zh[key];
    if (s === undefined) return '[' + key + ']';
    return params ? format(s, params) : s;
  }

  /** ?lang=zh|en wins, then the saved choice, then the browser language (zh* means Chinese). */
  function pickLang(opts) {
    const o = opts || {};
    const m = /[?&]lang=(zh|en)(?:&|#|$)/i.exec(o.search || '');
    if (m) return m[1].toLowerCase();
    if (o.stored === 'zh' || o.stored === 'en') return o.stored;
    return /^zh/i.test(o.navLang || '') ? 'zh' : 'en';
  }

  return { LANGS: LANGS, STRINGS: STRINGS, t: t, format: format, placeholders: placeholders, has: has, pickLang: pickLang };
});
