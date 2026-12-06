/*
 * i18n.js: every user-facing string, in Traditional Chinese (zh) and English (en).
 * Templates use {name} placeholders; numbers are passed in, never written into the code.
 *
 * How the game works is said in ordinary game words (經驗值 XP, 寶箱 chest, 撤退 retreat, 倒下
 * defeated, 回城 back to town); the world's own names are for places, people and the story
 * (owner, 12/6). test-i18n.mjs checks the old world words for these are gone.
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
    'doc.title': '無影島',
    // ⚙️ 語言: each language by its own name
    'lang.zh': '中文',
    'lang.en': 'English',

    'map.title': '地圖',
    'map.go': '▶',
    'map.goLabel': '出發',
    'map.suggest': '建議 {lv}',
    'map.lifted': '贏 {n} 次',
    'map.lifted.one': '贏 {n} 次',
    'map.boss': '王',
    'place.town': '霧邊鎮',
    'place.beach': '巨骨灘',
    'place.orchard': '果實林',
    'menu.skills': '技能',
    'lobby.hintTouch': '👆 拖曳',
    // ⚙️ 快捷鍵: every key in one place, as the key's own face and a word or two; no screen shows a key
    'key.move': 'W A S D',
    'key.arrows': '↑ ↓ ← →',
    'key.enter': 'Enter',
    'key.esc': 'Esc',
    'key.pause': 'P',
    'key.skills': 'K',
    'key.bag': 'I',
    'key.cards': '1 2 3',
    'key.mute': 'M',
    'keys.move': '移動',
    'keys.ok': '確定／出發',
    'keys.pause': '暫停／關閉',
    'keys.cards': '選卡',
    'keys.mute': '🔊／🔇',
    'panel.close': '✕',
    'panel.closeLabel': '關閉',
    'btn.ok': '確定',
    'btn.cancel': '取消',
    // asked before a step that leaves something behind
    'ask.chars': '換角色？',
    'ask.apply': '套用？',
    'ask.load': '蓋掉現在的存檔？',
    'hero.pioneer.name': '劍士',
    'hero.lookout.name': '弓箭手',
    'hero.stargazer.name': '法師',
    'hero.lamplighter.name': '牧師',

    // The desk (one map per character) and the character maker. Only a character's level says "Lv".
    'char.lv': 'Lv {lv}',
    'desk.new': '新角色',
    'desk.del': '刪除',
    'desk.delSure': '再按一次刪除',
    'gear.icon': '⚙️',
    'gear.label': '設定',
    'gear.chars': '🗺️ 選擇角色',
    'gear.keys': '⌨️ 快捷鍵',
    'gear.lang': '🌐 語言',
    // ⚙️'s sound switch: the speaker and a switch, no words; its name is read aloud
    'sound.on': '🔊',
    'sound.off': '🔇',
    'sound.label': '聲音',
    'create.icon': '▶',
    'create.go': '開始',
    // the maker's name field (read aloud); a new character starts with one of charNames, ready to use
    'make.name': '名字',
    'open.line': '打倒王，霧就會散。',
    'look.job': '職業',
    'look.sex': '性別',
    'look.sex.m': '男',
    'look.sex.f': '女',
    'look.face': '臉',
    'look.hair': '髮型',
    'look.hairColor': '髮色',
    'look.skin': '膚色',

    'info.demo': '△ 示範版：秘密碼現在是在你的瀏覽器產生，用來示範怎麼核對，還不能防止作者作弊。之後會改由伺服器或區塊鏈產生和保管。',
    'seedWords': '地圖,羅盤,營火,腳印,背包,繩子,帳篷,望遠鏡,貝殼,漂流木',
    'charNames': '阿森,小霧,海生,阿浪,曉光,星禾,遠山,雨晴',


    'hud.hp': '♥ {hp} / {max}',
    'hud.hpLow': '△ ♥ {hp} / {max}',
    'hud.kills': '💀 {n}',
    'hud.pause': '⏸',
    'hud.pauseLabel': '暫停',
    // the Island Fish's bar, read aloud (on screen the bar is its picture and how much is left)
    'enemy.islandfish': '島背巨魚',
    'enemy.eldertree': '老果樹',

    'odds.toggle': 'ⓘ 機率表',
    'lvl.note': '三張不會重複：抽到一張，就把它的籤拿掉，從剩下的籤再抽。',
    'cat.weapon_new': '新攻擊',
    'cat.weapon_up': '攻擊升級',
    'cat.passive': '加成',
    'prob': '{w}/{W} = {pct}%',
    'prob.unknown': '機率不明',
    'item.heal30': '回 {pct}% 血量',

    'name.slash': '寬刃劍',
    'name.arrow': '長弓',
    'name.star': '星杖',
    'name.lamp': '提燈',
    'name.stew': '魚湯',
    'name.tailwind': '順風',
    'name.courage': '勇氣',
    'name.lodestone': '磁石',
    'intro.slash': '近身砍，推開',
    'intro.arrow': '遠射，穿過 1 隻',
    'intro.star': '星星砸向怪群',
    'intro.lamp': '光圈推開怪，回血',
    'stat.change': '{stat} {from}→{to}',
    'pdesc.stew': '血量 +{hp}',
    'pdesc.tailwind': '跑速 +{pct}%',
    'pdesc.courage': '傷害 +{pct}%',
    'pdesc.lodestone': '撿東西範圍 +{pct}%',

    'chest.col.prize': '獎品',
    'chest.col.weight': '籤數',
    'chest.col.chance': '機率',
    'chest.heal': '回一半血',
    'chest.vacuum': '經驗值全吸過來',
    'chest.bomb': '全畫面爆炸',
    'chest.legend': '所有攻擊 +1 級',
    'chest.legendNote': '攻擊都滿級時，「所有攻擊 +1 級」改成回一半血。',
    'chest.claim': '收下',

    'pause.poolTitle': '現在升級可以抽到的',
    'pause.col.option': '選項',
    'pause.col.category': '類別',
    'pause.col.weight': '籤數',
    'pause.col.first': '第 1 張的機率',
    'pause.rules': '怎麼抽：還沒有的攻擊每個放 {wNew} 支籤，已有的攻擊升級每個 {wUp} 支，加成每個 {wPassive} 支。每次升級抽 {k} 張不重複；全部滿級時改給「回 {heal}% 血量」。',
    'pause.empty': '全部滿級了，升級會改給回血。',
    'pause.chestTitle': '寶箱獎品表',
    'pause.total': '合計',
    'pause.resume': '▶ 繼續',
    'pause.giveUp': '↩ 撤退',

    // The end screen: how it ended in big words over its own picture, the night's two numbers, and
    // what the character got (experience, a level).
    'end.win': '勝利',
    'end.lose': '倒下',
    'end.surrender': '撤退',
    'end.time': '⏱ {time}',
    'end.exp': '+{n} 經驗值',
    'end.lvUp': '升級！',
    'end.again': '▶ 再出發',
    'end.lobby': '🏠 回城',

    // Gear (items.md): the window that opens a run's sacks, a piece's rarity on its frame, and the
    // pieces (temporary names, cute and plain: the nearest place has the most everyday things).
    'loot.label': '戰利品',
    'loot.wear': '穿上',
    'loot.worn': '✓ 穿著',
    'loot.ok': '收下',
    'bag.label': '背包',
    'bag.off': '脫下',
    'part.head': '帽子',
    'part.body': '衣服',
    'part.hand': '武器',
    'bag.aria': '{rare}{name}，{v}',
    'rare.1': '普通',
    'rare.2': '精良',
    'rare.3': '稀有',
    'rare.4': '傳說',
    'eq.beach.sword': '海玻璃劍',
    'eq.beach.bow': '漂流木弓',
    'eq.beach.staff': '珊瑚杖',
    'eq.beach.lamp': '貝殼燈',
    'eq.beach.vest': '條紋背心',
    'eq.beach.hat': '草帽',
    'eq.serpent.crest': '鰭冠頭帶',
    'eq.islandfish.cape': '海草披風',
    'eq.islandfish.hat': '小樹帽',
    'share.copied': '◆ 已複製',
    'share.copyFail': '△ 請手動複製',

    'verify.commit': '🔒 封條（開局前）',
    'verify.seed': '🔓 秘密碼（現在打開）',
    'verify.player': '幸運字',
    'verify.recompute': '重新計算核對',
    'verify.tamper': '試著竄改',
    'verify.details': 'ⓘ 這局的每一抽',
    'verify.copyProof': '📋 複製核對資料',
    'verify.ok': '◆ 全部對得上（{n} 抽）',
    'verify.ok.one': '◆ 全部對得上（{n} 抽）',
    'verify.fail': '✕ 對不上：{msg}',
    'verify.tampered': '△ 已竄改',
    'verify.noDraws': '這局沒有抽卡可以竄改',
    'verify.rowLevel': '升級 #{k} 第 {step} 抽：{item}（機率 {prob}）',
    'verify.rowChest': '寶箱 #{k}：{item}（機率 {prob}）',
    'verify.chosen': '← 你選的',
    'info.verify': '怎麼核對：用 SHA-256 把秘密碼算一次，要等於開局前的封條；每一抽用 HMAC-SHA256(秘密碼, 「幸運字|n|a」) 重算，n 是第幾抽、a 是第幾次重試，都從 0 算起（會讓機率不平均的數字丟掉重抽）；每個選項的籤數要等於公開的數字；再從職業一開始的攻擊重播這局，每次升級可以抽的選項都要跟當時一樣。「複製核對資料」會複製一份 JSON 格式的紀錄，給想自己寫程式核對的人。',
    'verify.err.seed-format': '秘密碼的格式不對',
    'verify.err.player-seed': '幸運字的格式不對',
    'verify.err.commitment': '打開的秘密碼跟開局前的封條 {expected} 對不上（算出來是 {actual}）',
    'verify.err.log-format': '紀錄的格式不對',
    'verify.err.entry-format': '第 {entry} 筆紀錄的格式不對',
    'verify.err.category': '第 {entry} 筆有機率表裡沒有的類別「{category}」',
    'verify.err.weight': '第 {entry} 筆：{item} 的籤數是 {actual}，公開的是 {expected}',
    'verify.err.duplicate': '第 {entry} 筆：{item} 出現兩次',
    'verify.err.chest-table': '第 {entry} 筆：寶箱的獎品表跟公開的不同',
    'verify.err.draw-number': '第 {entry} 筆：應該是第 {expected} 抽，紀錄寫第 {actual} 抽',
    'verify.err.count': '第 {entry} 筆：應該抽 {expected} 次，紀錄有 {actual} 次',
    'verify.err.pick': '第 {n} 抽：重算是「{expected}」，紀錄寫「{actual}」',
    'verify.err.draw-total': '這局應該有 {expected} 抽，紀錄有 {actual} 抽',
    'verify.err.hero': '紀錄裡的職業不對',
    'verify.err.pool': '第 {entry} 筆：升級時可以抽的選項跟當時該有的不同（多了、少了或順序被換過）',
    'verify.err.chosen': '第 {entry} 筆：選的卡不在抽出來的卡裡',
    'verify.err.loot-table': '第 {entry} 筆：戰利品的表跟公開的不同',
    'verify.err.tool': '第 {entry} 筆：重抽、不要或優先的紀錄對不上',
    'verify.err.tool-count': '第 {entry} 筆：{tool} 用了 {actual} 次，每局只有 {expected} 次',

    // Skill tree: names from jobs.md; {v} is the amount (+4%, -4%, +8).
    'skill.pioneer.whirl': '旋風斬',
    'skill.pioneer.power': '開刃',
    'skill.pioneer.area': '斬棘',
    'skill.pioneer.speed': '快刀',
    'skill.lookout.multi': '多重箭',
    'skill.lookout.power': '滿弓',
    'skill.lookout.area': '桅頂',
    'skill.lookout.speed': '連珠',
    'skill.stargazer.freeze': '冰凍',
    'skill.stargazer.power': '一等星',
    'skill.stargazer.area': '星雲',
    'skill.stargazer.speed': '流星雨',
    'skill.lamplighter.pillar': '光柱',
    'skill.lamplighter.power': '燈芯',
    'skill.lamplighter.area': '反光罩',
    'skill.lamplighter.speed': '添油',
    'skill.hp': '厚斗篷',
    'skill.move': '輕裝',
    'skill.pickup': '撒網',
    'skillfx.whirl': '每 {v} 秒，砍四周一圈',
    'skillfx.multi': '每次多射 {v} 支',
    'skillfx.freeze': '每 {v} 秒，凍住身邊的怪',
    'skillfx.pillar': '每 {v} 秒，光柱打最強的怪',
    'skillfx.power': '攻擊傷害 {v}',
    'skillfx.area': '攻擊範圍 {v}',
    'skillfx.speed': '出手間隔 {v}',
    'skillfx.hp': '血量 {v}',
    'skillfx.move': '跑速 {v}',
    'skillfx.pickup': '撿東西範圍 {v}',
    'skills.points': '技能點 {n}',
    'attr.points': '素質點 {n}',
    'attr.str': '力量',
    'attr.agi': '敏捷',
    'attr.int': '智力',
    'attr.spi': '精神',
    'skills.points.one': '技能點 {n}',
    'skills.auto': '推薦',
    'skills.reset': '重置',
    'skills.tier1': '一轉',
    'skills.tierTitle': '{name} {a}/{b}',
    'pips.aria': '{name}，{lv}/{max}',
    'tool.reroll': '重抽這三張，還有 {n} 次',
    'tool.banish': '這局不要哪一張：按這個再選卡，還有 {n} 次',
    'tool.pin': '之後優先出哪一張：按這個再選卡，還有 {n} 次',
    'skills.change': '{a} → {b}',
    'skills.minus': '－',
    'skills.plus': '＋',
    'skills.undoFirst': '🔒 {names}',
    'skills.readOnly': '△ 請重新整理',
    'end.sp': '技能點 +{n}',
    'end.sp.one': '技能點 +{n}',
    'end.spOne': '（⏱ +{a}）',
    'end.spBoth': '（⏱ +{a}　{boss} +{b}）',

    // ⚙️ 存檔: 存檔 downloads the save as a file, 讀檔 loads one back
    'save.title': '💾 存檔',
    'save.backup': '⬇ 存檔',
    'save.restore': '⬆ 讀檔',
    'save.restored': '◆ 已讀檔',
    'save.bad.format': '✕ 這不是存檔',
    'save.bad.check': '✕ 檔案不完整',
    'save.bad.content': '✕ 讀不出來',
    'save.bad.newer': '✕ 請重新整理',

    // ⚙️ 戰績: four numbers, each under its picture
    'stats.title': '📊 戰績',
    'stats.runs': '總局數',
    'stats.wins': '勝場',
    'stats.best': '撐最久',
    'stats.most': '一局最多打倒',
  };

  const en = {
    'doc.title': 'Nusquamia',
    // ⚙️ Language: each language by its own name
    'lang.zh': '中文',
    'lang.en': 'English',

    'map.title': 'Map',
    'map.go': '▶',
    'map.goLabel': 'Start',
    'map.suggest': 'Suggested {lv}',
    'map.lifted': '{n} wins',
    'map.lifted.one': '{n} win',
    'map.boss': 'Boss',
    'place.town': 'Fogside',
    'place.beach': 'Bone Beach',
    'place.orchard': 'Fruit Grove',
    'menu.skills': 'Skills',
    'lobby.hintTouch': '👆 Drag',
    // ⚙️ Shortcuts: every key in one place, as the key's own face and a word or two; no screen shows a key
    'key.move': 'W A S D',
    'key.arrows': '↑ ↓ ← →',
    'key.enter': 'Enter',
    'key.esc': 'Esc',
    'key.pause': 'P',
    'key.skills': 'K',
    'key.bag': 'I',
    'key.cards': '1 2 3',
    'key.mute': 'M',
    'keys.move': 'Move',
    'keys.ok': 'OK / Start',
    'keys.pause': 'Pause / Close',
    'keys.cards': 'Pick card',
    'keys.mute': '🔊 / 🔇',
    'panel.close': '✕',
    'panel.closeLabel': 'Close',
    'btn.ok': 'OK',
    'btn.cancel': 'Cancel',
    // asked before a step that leaves something behind
    'ask.chars': 'Switch character?',
    'ask.apply': 'Apply?',
    'ask.load': 'Replace your save?',
    'hero.pioneer.name': 'Swordsman',
    'hero.lookout.name': 'Archer',
    'hero.stargazer.name': 'Mage',
    'hero.lamplighter.name': 'Priest',

    // The desk (one map per character) and the character maker. Only a character's level says "Lv".
    'char.lv': 'Lv {lv}',
    'desk.new': 'New character',
    'desk.del': 'Delete',
    'desk.delSure': 'Press again to delete',
    'gear.icon': '⚙️',
    'gear.label': 'Settings',
    'gear.chars': '🗺️ Characters',
    'gear.keys': '⌨️ Shortcuts',
    'gear.lang': '🌐 Language',
    // ⚙️'s sound switch: the speaker and a switch, no words; its name is read aloud
    'sound.on': '🔊',
    'sound.off': '🔇',
    'sound.label': 'Sound',
    'create.icon': '▶',
    'create.go': 'Start',
    // the maker's name field (read aloud); a new character starts with one of charNames, ready to use
    'make.name': 'Name',
    'open.line': 'Beat the boss to lift the fog.',
    'look.job': 'Job',
    'look.sex': 'Gender',
    'look.sex.m': 'Man',
    'look.sex.f': 'Woman',
    'look.face': 'Face',
    'look.hair': 'Hair',
    'look.hairColor': 'Hair color',
    'look.skin': 'Skin',

    'info.demo': '△ Demo build: for now the secret code is made in your browser to show how the check works, so it cannot stop the author from cheating yet. Later a server or a blockchain will make and keep it.',
    'seedWords': 'map,compass,campfire,footprint,backpack,rope,tent,spyglass,seashell,driftwood',
    'charNames': 'Wren,Skye,Rowan,Robin,Marin,Brook,Kit,Sol',


    'hud.hp': '♥ {hp} / {max}',
    'hud.hpLow': '△ ♥ {hp} / {max}',
    'hud.kills': '💀 {n}',
    'hud.pause': '⏸',
    'hud.pauseLabel': 'Pause',
    // the Island Fish's bar, read aloud (on screen the bar is its picture and how much is left)
    'enemy.islandfish': 'Island Fish',
    'enemy.eldertree': 'Elder Tree',

    'odds.toggle': 'ⓘ Odds table',
    'lvl.note': 'No repeats: once a card is drawn, its tickets come out and the next card is drawn from the tickets left.',
    'cat.weapon_new': 'New attack',
    'cat.weapon_up': 'Attack upgrade',
    'cat.passive': 'Boost',
    'prob': '{w}/{W} = {pct}%',
    'prob.unknown': 'unknown chance',
    'item.heal30': 'Heal {pct}% HP',

    'name.slash': 'Broadsword',
    'name.arrow': 'Longbow',
    'name.star': 'Star Staff',
    'name.lamp': 'Lantern',
    'name.stew': 'Fish Stew',
    'name.tailwind': 'Tailwind',
    'name.courage': 'Courage',
    'name.lodestone': 'Lodestone',
    'intro.slash': 'Slashes up close, pushes back',
    'intro.arrow': 'Shoots far, pierces 1',
    'intro.star': 'Stars fall on crowds',
    'intro.lamp': 'A ring of light pushes and heals',
    'stat.change': '{stat} {from}→{to}',
    'pdesc.stew': 'Health +{hp}',
    'pdesc.tailwind': 'Run speed +{pct}%',
    'pdesc.courage': 'Damage +{pct}%',
    'pdesc.lodestone': 'Pickup range +{pct}%',

    'chest.col.prize': 'Prize',
    'chest.col.weight': 'Tickets',
    'chest.col.chance': 'Chance',
    'chest.heal': 'Heal half',
    'chest.vacuum': 'Pull in all XP',
    'chest.bomb': 'Screen-wide blast',
    'chest.legend': 'All attacks +1 level',
    'chest.legendNote': 'If every attack is maxed, All attacks +1 level heals half instead.',
    'chest.claim': 'Claim',

    'pause.poolTitle': 'What a level-up can draw now',
    'pause.col.option': 'Option',
    'pause.col.category': 'Type',
    'pause.col.weight': 'Tickets',
    'pause.col.first': 'Chance as card 1',
    'pause.rules': 'How it draws: {wNew} tickets for each attack you lack, {wUp} for each upgrade to one you own, {wPassive} for each boost. Each level-up draws {k} different cards; when everything is maxed you get Heal {heal}% HP.',
    'pause.empty': 'Everything is maxed, so level-ups heal instead.',
    'pause.chestTitle': 'Chest prize table',
    'pause.total': 'Total',
    'pause.resume': '▶ Resume',
    'pause.giveUp': '↩ Retreat',

    // The end screen: how it ended in big words over its own picture, the night's two numbers, and
    // what the character got (experience, a level).
    'end.win': 'Victory',
    'end.lose': 'Defeated',
    'end.surrender': 'Retreated',
    'end.time': '⏱ {time}',
    'end.exp': '+{n} XP',
    'end.lvUp': 'Level up!',
    'end.again': '▶ Play again',
    'end.lobby': '🏠 Back to town',

    // Gear (items.md): the window that opens a run's sacks, a piece's rarity on its frame, and the
    // pieces (temporary names, cute and plain: the nearest place has the most everyday things).
    'loot.label': 'Loot',
    'loot.wear': 'Wear',
    'loot.worn': '✓ Worn',
    'loot.ok': 'Take',
    'bag.label': 'Bag',
    'bag.off': 'Take off',
    'part.head': 'Hat',
    'part.body': 'Clothes',
    'part.hand': 'Weapon',
    'bag.aria': '{rare} {name}, {v}',
    'rare.1': 'Common',
    'rare.2': 'Fine',
    'rare.3': 'Rare',
    'rare.4': 'Legendary',
    'eq.beach.sword': 'Sea Glass Sword',
    'eq.beach.bow': 'Driftwood Bow',
    'eq.beach.staff': 'Coral Staff',
    'eq.beach.lamp': 'Shell Lamp',
    'eq.beach.vest': 'Striped Vest',
    'eq.beach.hat': 'Straw Hat',
    'eq.serpent.crest': 'Fin Crest',
    'eq.islandfish.cape': 'Seaweed Cape',
    'eq.islandfish.hat': 'Sapling Hat',
    'share.copied': '◆ Copied',
    'share.copyFail': '△ Copy it by hand',

    'verify.commit': '🔒 Seal (before the run)',
    'verify.seed': '🔓 Secret code (opened now)',
    'verify.player': 'Lucky word',
    'verify.recompute': 'Recompute & verify',
    'verify.tamper': 'Try tampering',
    'verify.details': 'ⓘ Every draw this run',
    'verify.copyProof': '📋 Copy check data',
    'verify.ok': '◆ Everything matches ({n} draws)',
    'verify.ok.one': '◆ Everything matches ({n} draw)',
    'verify.fail': '✕ Mismatch: {msg}',
    'verify.tampered': '△ Tampered',
    'verify.noDraws': 'No draws to tamper with in this run',
    'verify.rowLevel': 'Level-up #{k}, draw {step}: {item} (chance {prob})',
    'verify.rowChest': 'Chest #{k}: {item} (chance {prob})',
    'verify.chosen': '← your pick',
    'info.verify': 'How it checks: SHA-256 of the secret code must equal the seal shown before the run; every draw is recomputed with HMAC-SHA256(secret code, "lucky word|n|a"), where n counts draws and a counts retries, both from 0 (a number that would make the odds uneven is thrown away and drawn again); every option’s tickets must match the public numbers; then the run is replayed from the job’s starting attack, and every level-up must offer exactly what it could offer at that point. Copy check data copies the record as JSON, for anyone who wants to check it with their own code.',
    'verify.err.seed-format': 'the secret code is malformed',
    'verify.err.player-seed': 'the lucky word is malformed',
    'verify.err.commitment': 'the opened secret code does not match the seal {expected} shown before the run (it gives {actual})',
    'verify.err.log-format': 'the log is malformed',
    'verify.err.entry-format': 'record {entry} is malformed',
    'verify.err.category': 'record {entry} uses a type that is not in the odds table: {category}',
    'verify.err.weight': 'record {entry}: {item} has {actual} tickets, the public number is {expected}',
    'verify.err.duplicate': 'record {entry}: {item} appears twice',
    'verify.err.chest-table': 'record {entry}: the chest prize table differs from the public one',
    'verify.err.draw-number': 'record {entry}: this should be draw {expected}, the log says draw {actual}',
    'verify.err.count': 'record {entry}: expected {expected} draws, the log has {actual}',
    'verify.err.pick': 'draw {n}: recomputed {expected}, the log says {actual}',
    'verify.err.draw-total': 'this run should have {expected} draws, the log has {actual}',
    'verify.err.hero': 'the job in the log is not valid',
    'verify.err.pool': 'record {entry}: what the level-up could draw differs from what this job had at that point (items added, removed or reordered)',
    'verify.err.chosen': 'record {entry}: the chosen card is not one of the cards drawn',
    'verify.err.loot-table': 'record {entry}: the loot table differs from the public one',
    'verify.err.tool': 'record {entry}: a reroll, banish or pin does not add up',
    'verify.err.tool-count': 'record {entry}: {tool} used {actual} times, a run has {expected}',

    // Skill tree: names from jobs.md; {v} is the amount (+4%, -4%, +8).
    'skill.pioneer.whirl': 'Whirlwind',
    'skill.pioneer.power': 'Whetstone',
    'skill.pioneer.area': 'Wide Swath',
    'skill.pioneer.speed': 'Gordian Cut',
    'skill.lookout.multi': 'Multishot',
    'skill.lookout.power': 'Full Draw',
    'skill.lookout.area': 'Crow’s Nest',
    'skill.lookout.speed': 'Quick Nock',
    'skill.stargazer.freeze': 'Freeze',
    'skill.stargazer.power': 'First Magnitude',
    'skill.stargazer.area': 'Nebula',
    'skill.stargazer.speed': 'Meteor Shower',
    'skill.lamplighter.pillar': 'Light Pillar',
    'skill.lamplighter.power': 'Trimmed Wick',
    'skill.lamplighter.area': 'Reflector',
    'skill.lamplighter.speed': 'Fresh Oil',
    'skill.hp': 'Heavy Cloak',
    'skill.move': 'Travel Light',
    'skill.pickup': 'Cast Net',
    'skillfx.whirl': 'Every {v} s, cut all around',
    'skillfx.multi': 'Extra arrows each shot: {v}',
    'skillfx.freeze': 'Every {v} s, freeze those near you',
    'skillfx.pillar': 'Every {v} s, a pillar hits the strongest',
    'skillfx.power': 'Attack damage {v}',
    'skillfx.area': 'Attack range {v}',
    'skillfx.speed': 'Time between attacks {v}',
    'skillfx.hp': 'Health {v}',
    'skillfx.move': 'Run speed {v}',
    'skillfx.pickup': 'Pickup range {v}',
    'skills.points': '{n} skill points',
    'attr.points': '{n} stat points',
    'attr.str': 'Strength',
    'attr.agi': 'Agility',
    'attr.int': 'Intellect',
    'attr.spi': 'Spirit',
    'skills.points.one': '{n} skill point',
    'skills.auto': 'Recommend',
    'skills.reset': 'Reset',
    'skills.tier1': '1st job',
    'skills.tierTitle': '{name} {a}/{b}',
    'pips.aria': '{name}, {lv}/{max}',
    'tool.reroll': 'Draw these three again, {n} left',
    'tool.banish': 'Leave a card out of this run: press this, then pick it, {n} left',
    'tool.pin': 'Have a card come first from now on: press this, then pick it, {n} left',
    'skills.change': '{a} → {b}',
    'skills.minus': '−',
    'skills.plus': '+',
    'skills.undoFirst': '🔒 {names}',
    'skills.readOnly': '△ Reload',
    'end.sp': '+{n} skill points',
    'end.sp.one': '+{n} skill point',
    'end.spOne': '(⏱ +{a})',
    'end.spBoth': '(⏱ +{a}  {boss} +{b})',

    // ⚙️ Save data: Save downloads the save as a file, Load loads one back
    'save.title': '💾 Save data',
    'save.backup': '⬇ Save',
    'save.restore': '⬆ Load',
    'save.restored': '◆ Loaded',
    'save.bad.format': '✕ Not a save file',
    'save.bad.check': '✕ The file is cut off',
    'save.bad.content': '✕ Cannot be read',
    'save.bad.newer': '✕ Reload the page',

    // ⚙️ Record: four numbers, each under its picture
    'stats.title': '📊 Record',
    'stats.runs': 'Runs',
    'stats.wins': 'Wins',
    'stats.best': 'Longest run',
    'stats.most': 'Most defeated in a run',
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
   * When params.n is 1 and "<key>.one" exists, that singular form is used ("1 run").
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
