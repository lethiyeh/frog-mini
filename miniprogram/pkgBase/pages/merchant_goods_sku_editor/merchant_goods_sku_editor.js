const imageUploadUtils = require("../../../shared/utils/image-upload-utils")

function haptic() {
  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    try { wx.vibrateShort() } catch (ignore) {}
  }
}

Page({
  data: {
    ready: false,
    skuStructure: "single_level",
    specGroups: [],
    skuList: [],
    weightUnitOptions: ["g", "kg"]
  },

  onLoad() {
    this.getOpenerEventChannel().on("initSkuEditor", payload => {
      const data = payload || {}
      const sourceGroups = Array.isArray(data.specGroups) ? data.specGroups : []
      const sourceList = Array.isArray(data.skuList) ? data.skuList : []
      const flattened = this.flattenLegacyCombined(sourceGroups, sourceList)
      this.setData({
        ready: true,
        specGroups: flattened.groups,
        skuList: flattened.list
      }, () => {
        if (!this.data.skuList.length) this.addSingleLevelModel()
      })
    })
  },

  createId(prefix) {
    return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}`
  },

  positive(value) {
    const number = Number(value)
    return Number.isFinite(number) && number > 0
  },

  flattenLegacyCombined(groups, list) {
    if (groups.length <= 1) {
      const group = groups[0] || { specId: this.createId("spec"), name: "规格", values: [] }
      return {
        groups: [Object.assign({}, group, { name: "规格" })],
        list: list.map(item => Object.assign({}, item))
      }
    }
    const values = list.map((item, index) => {
      const name = item.label || (item.optionLabels || []).join(" / ") || `规格${index + 1}`
      return {
        valueId: `legacy_${item.skuId || index}`,
        name,
        imageUrl: item.imageUrl || ""
      }
    })
    return {
      groups: [{ specId: this.createId("spec"), name: "规格", values }],
      list: list.map((item, index) => Object.assign({}, item, {
        optionValueIds: [values[index].valueId],
        optionLabels: [values[index].name],
        label: values[index].name,
        imageUrl: values[index].imageUrl || item.imageUrl || ""
      }))
    }
  },

  addSingleLevelModel() {
    haptic()
    const groups = this.data.specGroups.slice(0, 1)
    const group = groups[0] || { specId: this.createId("spec"), name: "规格", values: [] }
    const values = Array.isArray(group.values) ? group.values.slice() : []
    if (values.length >= 100) {
      wx.showToast({ title: "规格最多 100 个", icon: "none" })
      return
    }
    values.push({ valueId: this.createId("value"), name: "", imageUrl: "" })
    groups[0] = Object.assign({}, group, { name: "规格", values })
    this.setData({ specGroups: groups })
    this.rebuildSkuList(groups)
  },

  handleSingleLevelNameInput(e) {
    const index = Number(e.currentTarget.dataset.index)
    const name = String(e.detail.value || "").slice(0, 24)
    const groups = this.data.specGroups.slice(0, 1)
    const group = groups[0]
    if (!group || !group.values || !group.values[index]) return
    const values = group.values.slice()
    values[index] = Object.assign({}, values[index], { name })
    groups[0] = Object.assign({}, group, { values })
    const skuList = this.data.skuList.slice()
    if (skuList[index]) {
      skuList[index] = Object.assign({}, skuList[index], { optionLabels: [name], label: name })
    }
    this.setData({ specGroups: groups, skuList })
  },

  removeSpecValue(e) {
    haptic()
    const valueIndex = Number(e.currentTarget.dataset.valueIndex)
    const groups = this.data.specGroups.slice(0, 1)
    const group = groups[0]
    if (!group) return
    groups[0] = Object.assign({}, group, {
      values: (group.values || []).filter((_, index) => index !== valueIndex)
    })
    this.setData({ specGroups: groups })
    this.rebuildSkuList(groups)
  },

  chooseSpecValueImage(e) {
    const valueIndex = Number(e.currentTarget.dataset.valueIndex)
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async res => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file || !file.tempFilePath) return
        wx.showLoading({ title: "上传中..." })
        try {
          const path = await imageUploadUtils.optimizeImageForDisplay(file.tempFilePath, {
            maxLongEdge: 1200,
            quality: 0.82
          })
          const suffix = path.split(".").pop() || "jpg"
          const uploaded = await wx.cloud.uploadFile({
            cloudPath: `pkgbase/goods/${Date.now()}-${Math.floor(Math.random() * 1000)}.${suffix}`,
            filePath: path
          })
          const groups = this.data.specGroups.slice(0, 1)
          const group = groups[0]
          if (!group || !group.values[valueIndex]) return
          const values = group.values.slice()
          values[valueIndex] = Object.assign({}, values[valueIndex], { imageUrl: uploaded.fileID || "" })
          groups[0] = Object.assign({}, group, { values })
          this.setData({ specGroups: groups })
          this.rebuildSkuList(groups)
        } catch (error) {
          wx.showToast({ title: "图片上传失败", icon: "none" })
        } finally {
          wx.hideLoading()
        }
      }
    })
  },

  rebuildSkuList(groups) {
    const group = groups[0]
    const values = group && Array.isArray(group.values) ? group.values : []
    const oldMap = {}
    this.data.skuList.forEach(item => {
      oldMap[(item.optionValueIds || []).join("|")] = item
    })
    const skuList = values.map(value => {
      const old = oldMap[value.valueId] || {}
      const item = Object.assign({
        skuId: old.skuId || this.createId("sku"),
        price: "",
        stock: "",
        specNote: "",
        weight: "",
        weightUnit: "kg",
        status: "onshelf"
      }, old, {
        optionValueIds: [value.valueId],
        optionLabels: [value.name],
        label: value.name,
        imageUrl: value.imageUrl || old.imageUrl || ""
      })
      delete item.rewardOverrideEnabled
      delete item.rewardType
      delete item.bonusAmount
      delete item.estimatedReward
      return item
    })
    this.setData({ skuList })
  },

  handleSkuFieldInput(e) {
    const index = Number(e.currentTarget.dataset.index)
    const field = e.currentTarget.dataset.field
    const skuList = this.data.skuList.slice()
    if (!skuList[index] || !field) return
    skuList[index] = Object.assign({}, skuList[index], { [field]: e.detail.value })
    this.setData({ skuList })
  },

  handleSkuWeightUnitChange(e) {
    const index = Number(e.currentTarget.dataset.index)
    const skuList = this.data.skuList.slice()
    if (!skuList[index]) return
    skuList[index] = Object.assign({}, skuList[index], {
      weightUnit: Number(e.detail.value || 0) === 0 ? "g" : "kg"
    })
    this.setData({ skuList })
  },

  saveSkuEditor() {
    const group = this.data.specGroups[0]
    const list = this.data.skuList
    if (!group || !group.values || !group.values.length || !list.length) {
      wx.showToast({ title: "请至少添加一个规格", icon: "none" })
      return
    }
    const names = group.values.map(item => String(item.name || "").trim())
    if (names.some(name => !name) || new Set(names).size !== names.length) {
      wx.showToast({ title: "请填写不重复的规格", icon: "none" })
      return
    }
    const invalid = list.some(item => (
      !this.positive(item.price) ||
      !Number.isInteger(Number(item.stock)) ||
      Number(item.stock) < 0
    ))
    if (invalid) {
      wx.showToast({ title: "请补全价格和库存", icon: "none" })
      return
    }
    const cleanList = list.map(source => {
      const item = Object.assign({}, source)
      delete item.rewardOverrideEnabled
      delete item.rewardType
      delete item.bonusAmount
      delete item.estimatedReward
      return item
    })
    const prices = list.map(item => Number(item.price))
    const min = Math.min.apply(null, prices)
    const max = Math.max.apply(null, prices)
    const stock = list.reduce((sum, item) => sum + Number(item.stock || 0), 0)
    this.getOpenerEventChannel().emit("skuSaved", {
      skuMode: "multi",
      skuStructure: "single_level",
      specGroups: [Object.assign({}, group, { name: "规格" })],
      skuList: cleanList,
      price: String(min),
      stock: String(stock),
      specText: `规格：${names.join("、")}`,
      skuSummary: `多规格 · ${list.length}项 · RMB ${min}${min === max ? "" : `-${max}`} · 库存${stock}`
    })
    wx.navigateBack()
  }
})
