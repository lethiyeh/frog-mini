const assert = require("assert")
const cardModel = require("../../miniprogram/pkg/base/services/profile-card-model")

assert.deepStrictEqual(cardModel.buildCardCropPayload("partner", " C:/card.png "), {
  sourcePath: "C:/card.png",
  title: "裁剪卡片背面",
  desc: "建议使用银行卡比例",
  cropWidth: 159,
  cropHeight: 100,
  exportWidth: 1200,
  exportHeight: 755
})
assert.strictEqual(
  cardModel.buildCardCloudPath("opc", "FC-1", "C:/card.PNG", 1000, 0.1234),
  "opc_cards/FC-1/back/1000-1234.png"
)
assert.strictEqual(cardModel.buildCardCloudPath("partner", "", "card.png", 1000, 0.1), "")

assert.deepStrictEqual(cardModel.resolveCardRecord({
  back_image_file_id: "cloud://back.png",
  display_side: "back"
}), {
  backImageUrl: "cloud://back.png",
  displaySide: "back",
  flipped: true
})
assert.deepStrictEqual(cardModel.resolveCardRecord({ displaySide: "back" }), {
  backImageUrl: "",
  displaySide: "front",
  flipped: false
})
assert.deepStrictEqual(cardModel.buildCardStatePatch("partner", {
  backImageFileId: "cloud://partner.png",
  displaySide: "back"
}), {
  partnerPassportBackImageUrl: "cloud://partner.png",
  partnerPassportFlipped: true,
  partnerPassportDisplaySide: "back"
})
assert.deepStrictEqual(cardModel.buildCardResetPatch("opc"), {
  opcPassportFlipped: false,
  opcPassportDisplaySide: "front",
  opcPassportBackImageUrl: "",
  opcPassportBackUploading: false
})
assert.strictEqual(cardModel.resolveCardFlipPatch("opc", { flipped: false, backImageUrl: "" }), null)
assert.deepStrictEqual(cardModel.resolveCardFlipPatch("opc", {
  flipped: false,
  backImageUrl: "cloud://back.png"
}), {
  opcPassportFlipped: true,
  opcPassportDisplaySide: "back"
})
assert.deepStrictEqual(cardModel.resolveCardFlipPatch("partner", {
  flipped: true,
  backImageUrl: "cloud://back.png"
}), {
  partnerPassportFlipped: false,
  partnerPassportDisplaySide: "front"
})

assert.throws(() => cardModel.getCardConfig("unknown"), /unknown profile card kind/)

console.log("profile-card-model tests passed")
