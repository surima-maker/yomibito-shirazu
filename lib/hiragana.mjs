export const soundHint = "ひらがな一音、または長音符「ー」を入力してください。";

export function hiraganaSound(value) {
  if (typeof value !== "string") return "";
  const normalized = value.normalize("NFC");
  const singleSound =
    /^(?:[ぁ-ゖー]|[きぎしじちぢにひびぴみりいゔくぐすずつふてでとど][ゃゅょぁぃぅぇぉゎ])$/u;
  return singleSound.test(normalized) ? normalized : "";
}
