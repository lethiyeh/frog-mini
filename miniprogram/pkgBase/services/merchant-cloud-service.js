const MERCHANT_COLLECTION = "fc_merchants"
const CURRENT_MERCHANT_KEY = "pkgbase_current_merchant_id"

const db = wx.cloud.database()
const MERCHANT_TYPE_OPTIONS = ["个人店", "单店", "连锁店/分店"]

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value) {
  const num = Number(value || 0)
  return Number.isFinite(num) ? num : 0
}

function isCloudFileId(value) {
  return normalizeText(value).indexOf("cloud://") === 0
}

function normalizeMerchantType(value) {
  const text = normalizeText(value).toLowerCase()

  if (!text) return "个人店"
  if (text === "个人店" || text === "hunter" || text === "personal" || text === "individual") return "个人店"
  if (text === "单店" || text === "有执照的店" || text === "licensed" || text === "single" || text === "shop") return "单店"
  if (text === "连锁店/分店" || text === "连锁店" || text === "分店" || text === "chain" || text === "branch") return "连锁店/分店"
  if (text === "按品类拆分的店") return "单店"
  return "个人店"
}

function normalizeArray(value) {
  return Array.isArray(value) ? value : []
}

function getNow() {
  return new Date().toISOString()
}

function getCurrentFcId() {
  return normalizeText(wx.getStorageSync("fc_id"))
}

function getLocalMerchantId() {
  return normalizeText(wx.getStorageSync(CURRENT_MERCHANT_KEY))
}

function setCurrentMerchantId(merchantId) {
  const safeId = normalizeText(merchantId)
  if (!safeId) return ""
  wx.setStorageSync(CURRENT_MERCHANT_KEY, safeId)
  return safeId
}

function normalizeMerchantRecord(record) {
  const item = record || {}
  const merchantId = normalizeText(item.merchant_id || item.store_id || item.merchantId)

  return {
    _id: normalizeText(item._id),
    merchantId,
    fcId: normalizeText(item.fc_id || item.fcId) || getCurrentFcId(),
    shopName: normalizeText(item.shop_name || item.shopName),
    logoUrl: normalizeText(item.logo_url || item.logo),
    coverUrl: normalizeText(item.cover_url || item.coverUrl || item.store_cover_url || item.storeCoverUrl || item.banner_url || item.bannerUrl),
    bannerUrl: normalizeText(item.banner_url || item.bannerUrl),
    merchantType: normalizeMerchantType(item.merchant_type || item.merchantType),
    contact: normalizeText(item.contact),
    wechat: normalizeText(item.wechat || item.contact_wechat || item.contactWechat),
    city: normalizeText(item.city),
    category: normalizeText(item.category),
    intro: normalizeText(item.intro),
    introHtml: normalizeText(item.intro_html || item.introHtml),
    introImages: normalizeArray(item.intro_images || item.introImages).map(image => normalizeText(image)).filter(Boolean),
    followCount: normalizeNumber(item.follow_count || item.followCount || item.fans_count || item.fansCount),
    decorationModules: normalizeArray(item.decoration_modules || item.decorationModules),
    status: normalizeText(item.merchant_status || item.status) || "active",
    createdAt: item.created_at || "",
    updatedAt: item.updated_at || ""
  }
}

function toCloudMerchant(form, oldRecord) {
  const now = getNow()
  const old = oldRecord || {}
  const merchantId = getLocalMerchantId()

  return {
    merchant_id: merchantId,
    store_id: merchantId,
    fc_id: getCurrentFcId(),
    shop_name: normalizeText(form.shopName),
    logo_url: normalizeText(form.logoUrl),
    cover_url: normalizeText(form.coverUrl),
    store_cover_url: normalizeText(form.coverUrl),
    merchant_type: normalizeMerchantType(form.merchantType),
    contact: normalizeText(form.contact),
    wechat: normalizeText(form.wechat),
    contact_wechat: normalizeText(form.wechat),
    city: normalizeText(form.city),
    category: normalizeText(form.category),
    intro: normalizeText(form.intro),
    intro_html: normalizeText(form.introHtml),
    intro_images: normalizeArray(form.introImages).map(image => normalizeText(image)).filter(Boolean),
    decoration_modules: normalizeArray(form.decorationModules),
    merchant_status: normalizeText(form.status) || "active",
    updated_at: now,
    created_at: old.createdAt || old.created_at || now
  }
}

async function fetchCloudMerchantProfile() {
  const merchantId = getLocalMerchantId()
  const fcId = getCurrentFcId()
  let list = []

  try {
    if (!merchantId || !fcId) return null

    const byMerchantId = await db.collection(MERCHANT_COLLECTION).where({
      merchant_id: merchantId,
      fc_id: fcId
    }).limit(1).get()
    list = Array.isArray(byMerchantId.data) ? byMerchantId.data : []

    if (!list.length) {
      const byStoreId = await db.collection(MERCHANT_COLLECTION).where({
        store_id: merchantId,
        fc_id: fcId
      }).limit(1).get()
      list = Array.isArray(byStoreId.data) ? byStoreId.data : []
    }

    if (!list.length) return null

    const profile = normalizeMerchantRecord(list[0])
    return profile
  } catch (error) {
    console.error("读取 pkgBase 云端店铺失败：", error)
    return null
  }
}

async function fetchCloudMerchantList() {
  const fcId = getCurrentFcId()
  if (!fcId) return []

  try {
    const res = await db.collection(MERCHANT_COLLECTION).where({
      fc_id: fcId
    }).limit(100).get()
    const list = Array.isArray(res.data) ? res.data.map(item => normalizeMerchantRecord(item)) : []
    return list
  } catch (error) {
    console.error("读取 pkgBase 云端店铺列表失败：", error)
    return []
  }
}

async function getMerchantList() {
  const fcId = getCurrentFcId()
  if (!fcId) return []

  const cloudList = await fetchCloudMerchantList()
  return cloudList
}

async function getMerchantProfile() {
  const fcId = getCurrentFcId()
  if (!fcId) return null

  const currentMerchantId = getLocalMerchantId()
  if (currentMerchantId) {
    const cloudProfile = await fetchCloudMerchantProfile()
    if (cloudProfile) return cloudProfile

    return null
  }

  const list = await getMerchantList()
  if (!list.length) return null
  if (list.length === 1 && list[0].merchantId) {
    setCurrentMerchantId(list[0].merchantId)
    return list[0]
  }

  return null
}

async function saveMerchantProfile(form) {
  const currentMerchantId = getLocalMerchantId()
  if (!currentMerchantId) {
    return {
      ok: false,
      source: "none",
      profile: null,
      error: new Error("Missing current merchant id")
    }
  }

  const oldProfile = await fetchCloudMerchantProfile()
  const cloudData = toCloudMerchant(form, oldProfile)

  try {
    if (oldProfile && oldProfile._id) {
      await db.collection(MERCHANT_COLLECTION).doc(oldProfile._id).update({
        data: cloudData
      })
    } else {
      await db.collection(MERCHANT_COLLECTION).add({
        data: cloudData
      })
    }

    return {
      ok: true,
      source: "cloud",
      profile: normalizeMerchantRecord(cloudData)
    }
  } catch (error) {
    console.error("保存 pkgBase 云端店铺失败：", error)
    throw error
  }
}

function createMerchantId() {
  return `store_${Date.now()}_${Math.floor(Math.random() * 1000)}`
}

async function createMerchantStore(form) {
  const now = getNow()
  const merchantId = createMerchantId()
  const shopName = normalizeText(form.shopName)
  const logoUrl = normalizeText(form.logoUrl)
  const coverUrl = normalizeText(form.coverUrl)
  const merchantType = normalizeMerchantType(form.merchantType)

  if (!shopName) {
    throw new Error("Missing required shop name")
  }

  if (!merchantType) {
    throw new Error("Missing required merchant type")
  }

  if (!isCloudFileId(logoUrl)) {
    throw new Error("Missing required cloud logo")
  }

  const cloudData = {
    merchant_id: merchantId,
    store_id: merchantId,
    fc_id: getCurrentFcId(),
    shop_name: shopName,
    logo_url: logoUrl,
    cover_url: coverUrl,
    store_cover_url: coverUrl,
    merchant_type: merchantType,
    contact: normalizeText(form.contact),
    wechat: normalizeText(form.wechat),
    contact_wechat: normalizeText(form.wechat),
    merchant_status: "active",
    updated_at: now,
    created_at: now
  }

  try {
    await db.collection(MERCHANT_COLLECTION).add({
      data: cloudData
    })
    const next = normalizeMerchantRecord(cloudData)
    setCurrentMerchantId(next.merchantId)
    return {
      ok: true,
      source: "cloud",
      profile: next
    }
  } catch (error) {
    console.error("创建 pkgBase 云端店铺失败：", error)
    throw error
  }
}

async function submitMerchantApplication(form) {
  const now = getNow()
  const merchantId = createMerchantId()
  const cloudData = {
    merchant_id: merchantId,
    store_id: merchantId,
    fc_id: getCurrentFcId(),
    shop_name: normalizeText(form.shopName),
    logo_url: normalizeText(form.logoUrl),
    cover_url: normalizeText(form.coverUrl),
    store_cover_url: normalizeText(form.coverUrl),
    merchant_type: normalizeMerchantType(form.merchantType),
    contact: normalizeText(form.contact),
    wechat: normalizeText(form.wechat),
    contact_wechat: normalizeText(form.wechat),
    city: normalizeText(form.city),
    category: normalizeText(form.category),
    reason: normalizeText(form.reason),
    intro: normalizeText(form.intro),
    intro_html: normalizeText(form.introHtml),
    intro_images: normalizeArray(form.introImages).map(image => normalizeText(image)).filter(Boolean),
    merchant_status: "pending",
    application_status: "pending",
    updated_at: now,
    created_at: now
  }

  try {
    await db.collection(MERCHANT_COLLECTION).add({
      data: cloudData
    })
    const next = normalizeMerchantRecord(cloudData)
    return {
      ok: true,
      source: "cloud",
      profile: next
    }
  } catch (error) {
    console.error("提交 pkgBase 云端商户申请失败：", error)
    throw error
  }
}

async function getLatestMerchantApplication() {
  const fcId = getCurrentFcId()
  if (!fcId) return null

  try {
    const res = await db.collection(MERCHANT_COLLECTION)
      .where({ fc_id: fcId })
      .orderBy("updated_at", "desc")
      .limit(1)
      .get()
    const list = Array.isArray(res.data) ? res.data : []
    return list.length ? normalizeMerchantRecord(list[0]) : null
  } catch (error) {
    console.error("读取 pkgBase 云端商户申请失败：", error)
    return null
  }
}

async function updateMerchantApplicationStatus(status) {
  const safeStatus = normalizeText(status) || "pending"
  const application = await getLatestMerchantApplication()
  if (!application || !application._id) {
    return {
      ok: false,
      source: "none",
      profile: null
    }
  }

  const data = {
    merchant_status: safeStatus,
    application_status: safeStatus,
    updated_at: getNow()
  }

  await db.collection(MERCHANT_COLLECTION).doc(application._id).update({
    data
  })

  return {
    ok: true,
    source: "cloud",
    profile: Object.assign({}, application, { status: safeStatus })
  }
}

module.exports = {
  MERCHANT_TYPE_OPTIONS,
  normalizeMerchantType,
  getCurrentFcId,
  getLocalMerchantId,
  setCurrentMerchantId,
  getMerchantList,
  getMerchantProfile,
  saveMerchantProfile,
  createMerchantStore,
  submitMerchantApplication,
  getLatestMerchantApplication,
  updateMerchantApplicationStatus
}
