export const reactions = ["😂", "❤️", "👍", "👎", "💩", "😡"];
export const topicTemplates = [
  { key: "の名言", pattern: "〇〇の名言", hint: "人物名・キャラクター名" },
  { key: "の本音", pattern: "〇〇の本音", hint: "例：目覚まし時計" },
  { key: "あるある", pattern: "〇〇あるある", hint: "例：給食" },
  { key: "はじめての", pattern: "はじめての〇〇", hint: "例：一人旅" },
];
export function fillTopic(template, value) {
  const word = value.trim();
  return word ? template.pattern.replace("〇〇", () => word) : "";
}
const basics =
  "朝 夕立 帰り道 冷蔵庫 月 夜更かし 春風 遠足 忘れ物 お祭り 猫 電車 縁側 波音 手紙 夏休み 初雪 放課後 星空 台所 出会い 卒業 お金 梅雨 秋 芸術 休日 初恋 片想い 花見 お芋 美術館 引っ越し 交通安全 給食 終電 銭湯 駄菓子屋 二度寝 運動会 席替え 商店街 反抗期 同窓会 夏祭り 迷子 授業参観 年越し 初売り 文化祭 推し活 新生活 早口言葉 通知音 水たまり 自由研究 結婚式 福引き 無人駅 衣替え".split(
    " ",
  );
export const topics = [
  ...basics,
  ..."家族 別れ 感謝 海 恋 食べ物 クリスマス 冬 春 夏 年末 東京 卒業式 桜 カレー スポーツ 仕事 映画 紅葉 夕焼け 公園 日曜日 お弁当 流れ星 旅 うたた寝 花火 こたつ 砂浜 手袋 鍋 雨宿り 親孝行 絵本 寝坊 散歩 銀杏 風鈴 青空 風船".split(
    " ",
  ),
];
export const pick = (items) => items[Math.floor(Math.random() * items.length)];
const basicSounds = [
  ..."あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん",
];
const joinedSounds = [..."きぎしじちにひびぴみり"].flatMap((k) =>
  [..."ゃゅょ"].map((y) => k + y),
);
export const randomSound = () =>
  pick(Math.random() < 1 / 7 ? joinedSounds : basicSounds);
export const deadline = (now, seconds) =>
  seconds ? now + seconds * 1000 : null;
export function validInk(ink) {
  return (
    Array.isArray(ink) &&
    ink.length > 0 &&
    ink.length <= 64 &&
    ink.every(
      (path) =>
        typeof path === "string" &&
        path.length >= 4 &&
        path.length <= 4096 &&
        path.length % 4 === 0 &&
        /^[0-9a-f]+$/.test(path),
    )
  );
}
