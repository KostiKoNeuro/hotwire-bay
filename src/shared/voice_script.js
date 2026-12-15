// Voice script (Part 2, round 8): every spoken line of the game as data. Opus wrote the script. Astra cast it and revised the Russian.
// Keep the original English lookup keys. One source of truth for:
//   - the RU subtitles (logic looks a line up by its exact EN text, see i18n.js trLine),
//   - the voice file ids (audio plays vo/<lang>/<id>),
//   - team/AUDIO_REQUESTS.json (node tools/vo-requests.mjs regenerates the voice part from this file).
//
// Fields: id (file id, never reuse a generated id for new words: add _v2), who (speaker key), via (delivery),
//   en (EXACTLY the text the logic shows, it is the lookup key), ru (natural spoken Russian, also the RU subtitle),
//   tag (ElevenLabs audio tag spoken as delivery, never shown), stab (stability 0-1, lower = more emotional).
// via: 'live' (in the scene) · 'phone' (phone EQ in audio.js) · 'radio' (broadcast EQ + slight comp) ·
//   'tape' (cassette: lowpass, wow, hiss) · 'scanner' (police radio, squelch before/after).
// Filters are applied at runtime in audio.js, so the files are generated clean (no `filter` in the requests).
// RU names as they should sound: Вега, Лотус, Вэнс, Хейл, Люкс, «Аурум», «Комета», «Лаки Дрэгон», Хотвайр-Бэй.

/** One actor per role across both languages. Keep the caller on Hale's voice, even in retakes. */
export const SPEAKERS = {
  VEGA: { name: 'Vega', ru: 'Вега', voice: 'Matilda', note: 'the driver, late 20s, dry humour, few words, never panics' },
  LOTUS: { name: 'Lotus', ru: 'Лотус', voice: 'Sarah', note: 'garage boss in plum, velvet voice, says "darling", guilty later' },
  HALE: { name: 'Detective Hale', ru: 'Хейл', voice: 'Lily', note: 'Internal Affairs, tired and precise; ALSO the whispering unknown caller in m03' },
  UNKNOWN: { name: 'Unknown caller', ru: 'Скрытый номер', voice: 'Lily', note: 'is Hale, whispering, so the m04 reveal pays off' },
  VANCE: { name: 'Councilman Vance', ru: 'Вэнс', voice: 'Bill', note: 'smooth, smug politician, cracks when cornered' },
  LUX: { name: 'Lux', ru: 'Люкс', voice: 'Liam', note: 'pirate-radio DJ, headphones, fast and warm, the voice of 97.6' },
  NOVA: { name: '104.7 host', ru: 'Ведущий 104.7', voice: 'Brian', note: 'Night Drive synthwave host, deep and slow' },
  JUNE: { name: '88.1 host', ru: 'Ведущая 88.1', voice: 'River', note: 'Bayside Lo-Fi host, sleepy and kind' },
  COP_A: { name: 'Officer', ru: 'Полицейский', voice: 'Eric', note: 'patrol cop' },
  COP_B: { name: 'Officer', ru: 'Полицейский', voice: 'Harry', note: 'second cop voice for variety' },
  DISPATCH: { name: 'Dispatch', ru: 'Диспетчер', voice: 'Alice', note: 'police dispatcher, flat, over the scanner' },
  GUARD: { name: 'Guard', ru: 'Охранник', voice: 'Callum', note: "Vance's guards at the crane yard" },
  PED_M: { name: 'Passer-by', ru: 'Прохожий', voice: 'Roger', note: 'male civilian' },
  PED_F: { name: 'Passer-by', ru: 'Прохожая', voice: 'Jessica', note: 'female civilian' },
};

const L = (id, who, via, en, ru, tag = '', stab) => ({ id, who, via, en, ru, tag, ...(stab != null ? { stab } : {}) });

/** Story lines, in play order. `en` must match the mission code character for character. */
export const STORY_LINES = [
  // m01 First Ride (Lotus on the phone)
  L('m01_lotus_01', 'LOTUS', 'phone', "Yellow Comet at the curb. Keys are in it. Don't make me wait, Vega.", 'У тротуара жёлтая «Комета». Ключи в замке. Не заставляй меня ждать, Вега.'),
  L('m01_lotus_02', 'LOTUS', 'phone', 'Good. Now bring it to the Lucky Dragon on Silver Street. Under the bulbs.', 'Умница. Теперь к «Лаки Дрэгон» на Сильвер-стрит. Ставь под вывеской.'),
  L('m01_lotus_03', 'LOTUS', 'phone', "Not a scratch... almost. You're hired.", 'Ни царапины... Ну, почти. Беру тебя.', '[laughs softly]'),
  // m02 Golden Goose
  { ...L('m02_lotus_01', 'LOTUS', 'live', "See the gold one under my bulbs? Councilman Vance's Aurum V12.", 'Видишь золотую под вывеской? «Аурум V12» советника Вэнса.'), ruSay: 'Видишь золотую под вывеской? «Аурум Ви двенадцать» советника Вэнса.' },
  L('m02_lotus_02', 'LOTUS', 'live', "He parks it here every night and loses other people's money upstairs.", 'Каждый вечер ставит её тут. А сам наверху спускает чужие деньги.'),
  L('m02_lotus_03', 'LOTUS', 'live', 'He owes me. Tonight he pays in gold.', 'Он мне должен. Сегодня расплатится золотом.', '[playfully]', 0.44),
  L('m02_vega_01', 'VEGA', 'live', 'And the alarm?', 'А сигнализация?'),
  L('m02_lotus_04', 'LOTUS', 'live', 'Oh, it will scream. Lose the cops, then bring it to my lock-up on Vega Avenue.', 'О, завоет ещё как! Сбрось хвост и гони её ко мне в гараж на Вега-авеню.', '[laughs]'),
  L('m02_lotus_05', 'LOTUS', 'live', 'Not a scratch this time, Vega.', 'На этот раз без царапин, Вега.'),
  L('m02_lotus_06', 'LOTUS', 'live', "That's my Vega! The cops will love you. Lose them first.", 'Вот это я понимаю! Копы от тебя без ума. Оторвись от них!', '[excitedly]'),
  L('m02_lotus_07', 'LOTUS', 'phone', 'Clean getaway. Now the lock-up on Vega Avenue. Park it in the bay.', 'Ловко ушла. Теперь в гараж на Вега-авеню. Ставь прямо в бокс.'),
  L('m02_lotus_08', 'LOTUS', 'phone', 'Leave it there. I will call you when the buyer is ready.', 'Оставь её там. Позвоню, когда покупатель будет готов.'),
  // m03 Sink or Swim (the unknown caller is Hale, whispering)
  L('m03_lotus_01', 'LOTUS', 'phone', 'Vega, darling. The buyer is ready, down at the ferry terminal.', 'Вега, дорогая. Покупатель ждёт у парома.'),
  L('m03_lotus_02', 'LOTUS', 'phone', 'Pick up the Aurum at the lock-up and drive it there. Gently.', 'Забери «Аурум» из гаража и отгони к нему. Только аккуратно.'),
  L('m03_unknown_01', 'UNKNOWN', 'phone', "Don't stop, Vega. Don't even slow down.", 'Не останавливайся, Вега. Даже не притормаживай.', '[whispers]', 0.35),
  L('m03_unknown_02', 'UNKNOWN', 'phone', 'Vance wired his own car. Drop under fifty and it blows.', 'Вэнс заминировал свой «Аурум». Ниже пятидесяти - взорвёшься.', '[whispers]', 0.35),
  L('m03_vega_01', 'VEGA', 'live', 'Who is this?', 'Кто это?', '[nervously]'),
  L('m03_unknown_03', 'UNKNOWN', 'phone', 'Someone who needs you alive. Get it into the sea. The old pier has a ramp. Jump it.', 'Мне ты нужна живой. Машину в море. На старом пирсе трамплин. Прыгай!', '[whispers]', 0.35),
  L('m03_vega_02', 'VEGA', 'live', 'A briefcase full of numbers. Somebody wanted this at the bottom of the sea.', 'Целый чемодан бумаг. Одни цифры. Кто-то очень хотел их утопить.'),
  // m04 The Ledger
  L('m04_hale_01', 'HALE', 'phone', "Vega. Don't hang up. You're holding something that belongs to Councilman Vance.", 'Вега, не вешай трубку. Кейс у тебя? Он принадлежит советнику Вэнсу.'),
  L('m04_hale_02', 'HALE', 'phone', "I'm parked at the pier entrance. Come and talk. Alone.", 'Я у въезда на пирс. Подъезжай, поговорим. Только одна.'),
  L('m04_hale_03', 'HALE', 'live', "Detective Mara Hale, Internal Affairs. I'm the one who called you.", 'Детектив Мара Хейл. Внутренние расследования. Это я звонила.'),
  L('m04_hale_04', 'HALE', 'live', "That briefcase is Vance's ledger. Every bribe in Hotwire Bay.", 'В кейсе чёрная бухгалтерия Вэнса. Тут все взятки в Хотвайр-Бэй.'),
  L('m04_vega_01', 'VEGA', 'live', 'Then why did Vance want it at the bottom of the sea, with me on top?', 'И зачем Вэнсу топить её в море? Да ещё и вместе со мной?'),
  L('m04_hale_05', 'HALE', 'live', 'Read page one. Lotus. She sold you to Vance. You were meant to sink with the evidence.', 'Смотри, первая страница. Лотус. Она продала тебя Вэнсу. Ты должна была пойти на дно вместе с уликами.'),
  L('m04_hale_06', 'HALE', 'live', "Now he knows you didn't.", 'А теперь он знает, что ты выплыла.'),
  L('m04_vance_01', 'VANCE', 'live', 'The car is gone and so is the girl. Get the boat ready. We sail tonight.', 'Машины нет, девчонки тоже. Готовьте яхту. Отплываем сегодня.'),
  L('m04_hale_07', 'HALE', 'live', 'His armored limo just left the Lucky Dragon. Take my car. Bring me Vance, alive.', 'Бронелимузин Вэнса отъехал от «Лаки Дрэгон». Бери мою машину. Доставь его сюда. Живым.'),
  L('m04_vance_02', 'VANCE', 'live', "Is that Lotus's little driver? Call my friends at the precinct!", 'Это что, та девчонка от Лотус? Звоните моим друзьям в участок!', '[angrily]', 0.35),
  L('m04_vance_03', 'VANCE', 'live', "You have no idea who you're dealing with!", 'Ты даже не представляешь, с кем связалась!', '[shouts]', 0.3),
  L('m04_vance_04', 'VANCE', 'live', 'Okay! Okay. I want my lawyer.', 'Ладно! Ладно. Я требую адвоката.', '[nervously]', 0.35),
  L('m04_vega_02', 'VEGA', 'live', "Tell him to bring a swimsuit. The pier's closed.", 'Пусть захватит плавки. Пирс закрыт.', '[dryly]', 0.46),
  L('m04_hale_08', 'HALE', 'live', "Councilman Vance, you're under arrest. The ledger goes to the feds tonight.", 'Советник Вэнс, вы арестованы. Сегодня же передам записи федералам.'),
  L('m04_vance_05', 'VANCE', 'live', "I'll be out by breakfast, Detective. And on Sunday I still win.", 'К завтраку выйду, детектив. А в воскресенье всё равно выиграю.', '[smugly]', 0.43),
  L('m04_hale_09', 'HALE', 'live', "He's right. He owns every paper and every channel in this bay.", 'Он прав. В городе все газеты, все каналы у него в кармане.', '[sighs]'),
  L('m04_vega_03', 'VEGA', 'live', "Then we find one he doesn't own.", 'Значит, найдём канал, который он не купил.'),
  L('m04_vance_06', 'VANCE', 'live', 'Cast off! Now!', 'Отдать швартовы! Живо!', '[shouts]', 0.3),
  // m05 Dead Air (Lux on the phone from the studio)
  L('m05_lux_01', 'LUX', 'phone', "Vega? Hale gave me this number. I'm Lux. I run Radio Free Bay, ninety-seven six.", 'Вега? Хейл дала твой номер. Я Люкс, с «Радио Фри Бэй». Девяносто семь и шесть.'),
  L('m05_lux_02', 'LUX', 'phone', 'Vance owns every channel in this bay. Mine he can only jam. From the yellow crane in Iron Flats.', 'Вэнс скупил все каналы. А мой может только глушить. С жёлтого крана в Айрон-Флэтс.'),
  L('m05_lux_03', 'LUX', 'phone', 'Kill the jammer and the whole bay can hear us. Bring a gun. He pays his guards well.', 'Выруби глушилку, и нас услышит весь залив. Захвати ствол. Вэнс на охране не экономит.'),
  L('m05_lux_04', 'LUX', 'phone', "See the dish on the jib? That's what turns my station into static.", 'Видишь тарелку на стреле крана? Вот из-за чего в эфире один треск.'),
  L('m05_lux_05', 'LUX', 'phone', 'The generator truck feeds it. Blow the truck and the dish goes dark.', 'Питание идёт от грузовика с генератором. Взорвёшь его - тарелка отключится.'),
  L('m05_vega_01', 'VEGA', 'live', 'Four guards. Vance pays overtime.', 'Четверо. Вэнс и за сверхурочные платит.'),
  L('m05_vega_02', 'VEGA', 'live', 'Evening, gentlemen.', 'Добрый вечер, господа.', '[dryly]', 0.46),
  // Master starts mid-word. Use just the complete warning after the breath, keep the historical request.
  { ...L('m05_lux_06', 'LUX', 'phone', "It's moving! Don't let the jammer leave Iron Flats!", 'Не дай ему вырваться из Айрон-Флэтс!', '[shouts]', 0.35),
    ruSay: 'Уезжает! Не дай ему вырваться из Айрон-Флэтс!' },
  L('m05_lux_07', 'LUX', 'phone', "Static's gone! Ninety-seven six is back on the air!", 'Помех нет! Девяносто семь и шесть снова в эфире!', '[excitedly]', 0.35),
  L('m05_lux_08', 'LUX', 'phone', "And Vance's guards just called his friends at the precinct. Lose them.", 'Охрана уже вызвала дружков Вэнса из участка. Сбрось хвост.'),
  L('m05_lux_09', 'LUX', 'radio', "You hear that, Hotwire Bay? That's the sound of nobody jamming us.", 'Слышишь, Хотвайр-Бэй? Вот так звучит чистый эфир.'),
  // m06 The Tape
  L('m06_hale_01', 'HALE', 'phone', 'Vance walked out at breakfast, like he said. The ledger is just numbers to a judge he owns.', 'Вэнс вышел к завтраку. Как и обещал. Для его ручного судьи это просто цифры.', '[sighs]'),
  L('m06_hale_02', 'HALE', 'phone', 'But Lotus called me, scared to death. She has a tape. Vance, ordering the bomb.', 'Звонила Лотус. Напугана до смерти. У неё запись, на которой Вэнс заказывает бомбу.'),
  L('m06_hale_03', 'HALE', 'phone', "She's at her garage on Vega Avenue. Get there before his people do.", 'Она в гараже на Вега-авеню. Доберись до неё раньше, чем люди Вэнса.'),
  L('m06_lotus_01', 'LOTUS', 'live', 'Vega. I know. I sold you. He swore nobody would get hurt.', 'Вега... Знаю. Я тебя продала. Он клялся, что никто не пострадает.', '[nervously]', 0.35),
  L('m06_vega_01', 'VEGA', 'live', 'I was in the car, Lotus.', 'Я в той машине сидела, Лотус.', '[quietly]', 0.45),
  L('m06_lotus_02', 'LOTUS', 'live', 'So here is my apology. A tape. Vance in his own voice, ordering the bomb.', 'Хочу загладить вину. Вот кассета. Слышно, как Вэнс лично заказывает бомбу.'),
  L('m06_lotus_03', 'LOTUS', 'live', "His men are already looking for me. Get me to the ferry and it's yours.", 'Его люди уже меня ищут. Довезёшь до парома - кассета твоя.'),
  L('m06_vega_02', 'VEGA', 'live', 'Too late. Black SUVs. Get in the car!', 'Поздно. Чёрные внедорожники. В машину!', '[shouts]', 0.4),
  L('m06_lotus_04', 'LOTUS', 'live', "Go, go, go! They're right behind us!", 'Гони, гони, гони! Они прямо за нами!', '[shouts]', 0.3),
  L('m06_lotus_05', 'LOTUS', 'live', 'Here. Vance, on tape, ordering the bomb. Play it loud, darling.', 'Держи. Тут Вэнс заказывает бомбу. Сделай погромче, дорогая.', '[quietly]', 0.45),
  L('m06_vega_03', 'VEGA', 'live', 'Lux will. Loud enough for the whole bay.', 'Люкс сделает. На весь залив.'),
  L('m06_lotus_06', 'LOTUS', 'live', "Don't look for me, Vega. I'm not worth it.", 'Не ищи меня, Вега. Я того не стою.', '[sighs]', 0.4),
  L('m06_lotus_07', 'LOTUS', 'live', 'Drive!', 'Гони!', '[shouts]', 0.3),
  // m07 Radio Free Bay
  L('m07_lux_01', 'LUX', 'phone', 'You got the tape? Then we go live tonight. One problem: Vance raised the causeway deck.', 'Кассета у тебя? Сегодня выходим в эфир. Только вот Вэнс развёл мост на дамбе.'),
  L('m07_lux_02', 'LUX', 'phone', 'The only way onto Radio Pier is the jump. Through his own billboard.', 'На Радио-пирс теперь только с трамплина. Прямо сквозь его рекламный щит.'),
  L('m07_lux_03', 'LUX', 'phone', 'My Comet is outside Bullseye. Buy armor, buy guns. Every cop he owns will come.', 'Моя «Комета» у магазина «Буллзай». Купи броню и оружие. Вэнс пришлёт всех своих копов.'),
  L('m07_lux_04', 'LUX', 'live', "Vance shut the deck. Says it's for repairs. It's for us.", 'Вэнс перекрыл мост. Якобы на ремонт. А на деле - из-за нас.'),
  L('m07_lux_05', 'LUX', 'live', 'His face, nineteen meters wide, right over the gap.', 'Прямо над проливом его физиономия. Девятнадцать метров в ширину.'),
  L('m07_lux_06', 'LUX', 'live', 'The tape is in the deck. The mast is up. I need sixty seconds of air.', 'Кассета в магнитофоне. Антенна поднята. Мне нужна минута в эфире.'),
  L('m07_vega_01', 'VEGA', 'live', 'Through the board?', 'Сквозь щит?'),
  L('m07_lux_07', 'LUX', 'live', 'Through his big smiling face. Floor it.', 'Прямо сквозь его улыбочку. Газ в пол!', '[laughs]'),
  L('m07_lux_08', 'LUX', 'live', "Vega! They're lowering the deck! The whole precinct is coming across!", 'Вега! Они опускают мост! Сюда едет весь участок!', '[shouts]', 0.3),
  L('m07_lux_09', 'LUX', 'live', 'Crate by the door: armor and ammo. Keep them off the studio for sixty seconds.', 'У двери ящик с бронёй и патронами. Продержись минуту. Не подпускай их к студии.'),
  L('m07_vega_02', 'VEGA', 'live', 'Start the tape.', 'Включай запись.'),
  L('m07_lux_10', 'LUX', 'live', "Transmitter's warm. The tape is rolling.", 'Передатчик готов. Плёнка пошла!', '[shouts]', 0.4),
  L('m07_lux_11', 'LUX', 'live', 'Halfway! The whole bay is tuning in!', 'Полминуты! Нас уже весь залив слушает!', '[excitedly]', 0.3),
  L('m07_lux_12', 'LUX', 'live', 'Almost there, hold on!', 'Почти всё, держись!', '[shouts]', 0.3),
  L('m07_lux_13', 'LUX', 'live', 'Fresh armor and rockets in the crate by the door! Grab it!', 'В ящике у двери ещё броня и ракеты! Хватай!', '[shouts]', 0.3),
  L('m07_lux_14', 'LUX', 'radio', 'This is Radio Free Bay, ninety-seven six. Councilman Vance has something to tell you.', 'В эфире «Радио Фри Бэй», девяносто семь и шесть. Слово советнику Вэнсу.', '[seriously]', 0.56),
  L('m07_vance_01', 'VANCE', 'tape', '(on tape) Wire the Aurum. The driver goes into the sea with my ledger. No witnesses.', '(запись) Заминируйте «Аурум». Девчонка пойдёт на дно вместе с моей бухгалтерией. Никаких свидетелей.', '[coldly]'),
  L('m07_lux_15', 'LUX', 'radio', 'Every radio in the bay just heard it. Every billboard is ours.', 'Это прозвучало из каждого приёмника в городе. И все щиты теперь наши!'),
  L('m07_hale_01', 'HALE', 'live', 'Councilman. The whole bay heard you. This time it sticks.', 'Советник. Вас слышал весь залив. На этот раз не отвертитесь.'),
  L('m07_vance_02', 'VANCE', 'live', 'Somebody turn that radio off.', 'Кто-нибудь, выключите это радио.', '[sighs]'),
  L('m07_vega_03', 'VEGA', 'live', "Dead air's over.", 'Всё. Тишина кончилась.', '[softly]', 0.48),
  L('m07_lux_16', 'LUX', 'radio', 'Radio Free Bay. Ninety-seven six. We never sign off.', '«Радио Фри Бэй». Девяносто семь и шесть. Мы всегда в эфире.'),
];

/** Radio hosts between tracks (radio:dj). LUX = 97.6 after the finale (life.js DJ pools); NOVA = 104.7; JUNE = 88.1.
 *  `pool` is the context the logic picks from (any / wanted / rain / night). */
export const DJ_LINES = [
  { ...L('dj_lux_any_1', 'LUX', 'radio', 'This is Radio Free Bay, ninety-seven six. Still on the air, still not sorry.', 'Это «Радио Фри Бэй», девяносто семь и шесть. Всё ещё в эфире и ни о чём не жалеем.'), station: 3, pool: 'any' },
  { ...L('dj_lux_any_2', 'LUX', 'radio', 'Hotwire Bay, the posters are ours now. Keep your windows down.', 'Хотвайр-Бэй, все щиты теперь наши! Окна пошире!'), station: 3, pool: 'any' },
  { ...L('dj_lux_any_3', 'LUX', 'radio', 'If you are hearing this, the jammer is still dead. Shout-out to the crane yard.', 'Раз вы меня слышите, глушилка всё ещё в отключке. Ребятам с крана привет!'), station: 3, pool: 'any' },
  { ...L('dj_lux_any_4', 'LUX', 'radio', 'Lux here. No ads, no Vance, no curfew. Just the bay.', 'С вами Люкс. Без рекламы, без Вэнса, без комендантского часа. Только мы с вами.'), station: 3, pool: 'any' },
  { ...L('dj_lux_wanted_1', 'LUX', 'radio', 'Scanner says somebody is tearing through town with the cops on their tail. Drive safe, legend.', 'Судя по рации, кто-то гоняет по городу с копами на хвосте. Полегче там, легенда!', '[laughs]'), station: 3, pool: 'wanted' },
  { ...L('dj_lux_wanted_2', 'LUX', 'radio', 'Five units on Grand Avenue? Whoever you are, turn this up.', 'Пять патрулей на Гранд-авеню? Кто бы ты ни был, сделай погромче.', '[excitedly]'), station: 3, pool: 'wanted' },
  { ...L('dj_lux_rain_1', 'LUX', 'radio', "Rain on the causeway tonight. Roads are slick, so brake early, or don't. I'm a DJ, not your mom.", 'На дамбе дождь. Скользко, тормозите заранее. Хотя... я вам диджей, а не мама.'), station: 3, pool: 'rain' },
  { ...L('dj_lux_night_1', 'LUX', 'radio', 'Night shift in the bay. Neon, sirens and this next one.', 'Ночная смена в заливе. Неон, сирены и следующий трек.'), station: 3, pool: 'night' },
  { ...L('dj_nova_1', 'NOVA', 'radio', 'One-oh-four-seven, Night Drive. Headlights on, worries off.', 'Сто четыре и семь. «Найт Драйв». Включаем фары. Отключаем заботы.'), station: 1, pool: 'any' },
  { ...L('dj_nova_2', 'NOVA', 'radio', "If you're cruising the Boardwalk right now, this one's for you.", 'Всем, кто сейчас едет по набережной, посвящается.'), station: 1, pool: 'any' },
  { ...L('dj_nova_3', 'NOVA', 'radio', 'Night Drive. The city never sleeps, and neither do we.', '«Найт Драйв». Город не спит, и мы тоже.'), station: 1, pool: 'night' },
  { ...L('dj_nova_4', 'NOVA', 'radio', 'More synths, fewer sirens. That is the Night Drive promise.', 'Больше синтезаторов, меньше сирен. «Найт Драйв» гарантирует.'), station: 1, pool: 'wanted' },
  { ...L('dj_nova_5', 'NOVA', 'radio', "Rain on the windshield, chrome on the bass. You're on Night Drive.", 'Капли на стекле. Блеск хрома. Глубокий бас. Вы слушаете «Найт Драйв».'), station: 1, pool: 'rain' },
  { ...L('dj_june_1', 'JUNE', 'radio', "Eighty-eight one, Bayside Lo-Fi. Slow down. The sea isn't going anywhere.", 'Восемьдесят восемь и один, «Бэйсайд Лоу-Фай». Не спешите. Море никуда не денется.'), station: 2, pool: 'any' },
  { ...L('dj_june_2', 'JUNE', 'radio', 'Beats for slow drives and long red lights.', 'Биты для тех, кто никуда не спешит. И для тех, кому опять красный.'), station: 2, pool: 'any' },
  { ...L('dj_june_3', 'JUNE', 'radio', 'Rain or shine, this is Bayside. Breathe in. Breathe out.', 'В любую погоду с вами «Бэйсайд». Вдох. Выдох.'), station: 2, pool: 'rain' },
  { ...L('dj_june_4', 'JUNE', 'radio', "To whoever just ran that red light: we saw that. We're not mad.", 'Эй, кто там только что на красный пролетел? Мы всё видели. Да ладно, не сердимся.', '[laughs softly]'), station: 2, pool: 'wanted' },
  { ...L('dj_june_5', 'JUNE', 'radio', "Coffee's cold, the tape's warm. Here's another one.", 'Кофе остыл, а плёнка ещё тёплая. Слушаем дальше.'), station: 2, pool: 'night' },
];

/** Barks: short positional lines, caption the selected take when the story lane is clear. key = what the logic emits in
 *  `bark { key, x, y, z }`; audio picks one of `voices` at random, never the same file twice in a row.
 *  Rate limits live in the logic (one bark per key per 6-12 s, max 1 bark at a time per source). */
export const BARKS = [
  // police on foot / in cars (positional, live)
  { key: 'cop_freeze', voices: ['COP_A', 'COP_B'], via: 'live', en: 'Freeze! Police!', ru: 'Стоять! Полиция!', tag: '[shouts]' },
  { key: 'cop_pullover', voices: ['COP_A', 'COP_B'], via: 'live', en: 'Pull over! Pull over now!', ru: 'К обочине! Живо к обочине!', tag: '[shouts]' },
  { key: 'cop_hands', voices: ['COP_A', 'COP_B'], via: 'live', en: 'Hands where I can see them!', ru: 'Руки! Чтобы я их видел!', tag: '[shouts]' },
  { key: 'cop_onfoot', voices: ['COP_A', 'COP_B'], via: 'live', en: "Suspect's on foot! Cut her off!", ru: 'Она пешком! Наперерез!', tag: '[shouts]' },
  { key: 'cop_shots', voices: ['COP_A', 'COP_B'], via: 'live', en: 'Shots fired! Shots fired!', ru: 'Стрельба! У нас стрельба!', tag: '[shouts]' },
  { key: 'cop_down', voices: ['COP_A', 'COP_B'], via: 'live', en: 'Officer down!', ru: 'Офицер ранен!', tag: '[shouts]' },
  { key: 'cop_busted', voices: ['COP_A'], via: 'live', en: "You're under arrest. Don't move.", ru: 'Ты арестована. Не двигайся.' },
  // police scanner (plays in any car while wanted; also on wanted:change)
  { key: 'disp_theft', voices: ['DISPATCH'], via: 'scanner', en: 'All units, car theft in progress. Suspect is female, reckless.', ru: 'Всем патрулям, угон. За рулём женщина. Ведёт машину опасно.' },
  { key: 'disp_roadblock', voices: ['DISPATCH'], via: 'scanner', en: 'All units, roadblocks are authorized.', ru: 'Всем патрулям, перекрытие дорог разрешаю.' },
  { key: 'disp_air', voices: ['DISPATCH'], via: 'scanner', en: 'Air unit is up. Somebody stop that driver.', ru: 'Вертолёт в воздухе. Да остановите же её!' },
  { key: 'disp_swat', voices: ['DISPATCH'], via: 'scanner', en: 'SWAT is rolling. Use any force necessary.', ru: 'Спецназ в пути. Действуйте по обстановке.' },
  { key: 'disp_lost', voices: ['DISPATCH'], via: 'scanner', en: 'All units, suspect lost. Return to patrol.', ru: 'Всем патрулям, потеряли её из виду. Возвращайтесь на маршрут.' },
  { key: 'disp_heli_down', voices: ['DISPATCH'], via: 'scanner', en: "We lost the air unit! Repeat, the chopper is down!", ru: 'Мы потеряли вертолёт! Повторяю, вертолёт сбит!', tag: '[shouts]' },
  // Vance's guards (m05)
  { key: 'guard_alert', voices: ['GUARD'], via: 'live', en: "Hey! Who's there?", ru: 'Эй! Кто там?', tag: '[shouts]' },
  { key: 'guard_intruder', voices: ['GUARD'], via: 'live', en: 'Intruder at the crane! Light her up!', ru: 'Чужие у крана! Огонь!', tag: '[shouts]' },
  { key: 'guard_truck', voices: ['GUARD'], via: 'live', en: 'Protect the truck!', ru: 'Прикрыть грузовик!', tag: '[shouts]' },
  // pedestrians
  { key: 'ped_mycar', voices: ['PED_M', 'PED_F'], via: 'live', en: "Hey! That's my car!", ru: 'Эй! Это моя машина!', tag: '[shouts]' },
  { key: 'ped_watch', voices: ['PED_M', 'PED_F'], via: 'live', en: 'Watch where you are going!', ru: 'Смотри, куда прёшь!', tag: '[angrily]' },
  { key: 'ped_crazy', voices: ['PED_M', 'PED_F'], via: 'live', en: 'Are you crazy?!', ru: 'Ты что, с ума сошла?!', tag: '[shouts]' },
  { key: 'ped_gun', voices: ['PED_M', 'PED_F'], via: 'live', en: "She's got a gun! Run!", ru: 'Она вооружена! Бегите!', tag: '[shouts]' },
  { key: 'ped_call', voices: ['PED_M', 'PED_F'], via: 'live', en: 'Police? Someone just stole a car on my street!', ru: 'Полиция? Тут прямо у меня на глазах угнали машину!', tag: '[nervously]' },
  { key: 'ped_scream', voices: ['PED_M', 'PED_F'], via: 'live', en: '[screams]', ru: '[крик]', shared: true },
  { key: 'ped_taxi', voices: ['PED_M', 'PED_F'], via: 'live', en: 'Taxi! Over here!', ru: 'Такси! Сюда!', tag: '[shouts]' },
  { key: 'ped_thanks', voices: ['PED_M', 'PED_F'], via: 'live', en: 'Thanks for the ride!', ru: 'Спасибо, что подвезли!' },
];

/** EN subtitle text → line (story + DJ). Built once. */
let byEn = null;
export function lineByEn(text) {
  if (!byEn) { byEn = new Map(); for (const l of STORY_LINES) byEn.set(l.en, l); for (const l of DJ_LINES) byEn.set(l.en, l); }
  return byEn.get(text) || null;
}
