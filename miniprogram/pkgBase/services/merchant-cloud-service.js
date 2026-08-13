const MERCHANT_COLLECTION = "fc_merchants"
const MERCHANT_ENTITY_COLLECTION = "fc_merchant_entities"
const MERCHANT_PROMOTION_APPLICATION_COLLECTION = "fc_merchant_promotion_applications"
const MERCHANT_ENTITY_SERVICE = "merchant_entity_service"
const CURRENT_MERCHANT_KEY = "pkgbase_current_merchant_id"
const IDENTITY_REQUIRED_MESSAGE = "创建店铺前，需要先完成个人 FC-ID 绑定。"
const IDENTITY_MODEL_VERSION = "personal_store_entity_v1"
const IDENTITY_TRANSITION_NOTE = "当前 merchant_id/store_id 兼容过渡，未来拆分企业主体和独立店铺 ID"
const userStateService = require("../../shared/services/user-state-service")
const activeSubjectService = require("../../shared/services/active-subject-service")

const db = wx.cloud.database()
const LICENSED_MEMBER_STORE_TYPE = "有营业执照的会员店"
const MERCHANT_TYPE_OPTIONS = [LICENSED_MEMBER_STORE_TYPE]
const QUALIFICATION_REQUIRED_MESSAGE = "当前阶段仅支持有营业执照的会员店经营。请完成当前店铺的主体认证并审核通过后，再发布或上架商品。"

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value) {
  const num = Number(value || 0)
  return Number.isFinite(num) ? num : 0
}

function normalizeQualificationStatus(value) {
  const status = normalizeText(value).toLowerCase()
  if (status === "approved") return "approved"
  if (status === "pending") return "pending"
  if (status === "rejected") return "rejected"
  return "none"
}

function checkMerchantQualification(merchant) {
  const profile = merchant || {}
  const merchantStatus = normalizeQualificationStatus(profile.merchant_qualification_status || profile.merchantQualificationStatus)
  const licenseStatus = normalizeQualificationStatus(profile.business_license_status || profile.businessLicenseStatus)
  const status = merchantStatus !== "none" ? merchantStatus : licenseStatus
  const ok = merchantStatus === "approved" || licenseStatus === "approved"

  return {
    ok,
    status: ok ? "approved" : status,
    message: ok ? "" : QUALIFICATION_REQUIRED_MESSAGE
  }
}

function isCloudFileId(value) {
  return normalizeText(value).indexOf("cloud://") === 0
}

function normalizeMerchantType(value) {
  const text = normalizeText(value).toLowerCase()

  if (!text) return LICENSED_MEMBER_STORE_TYPE
  if (
    text === "个人店" ||
    text === "个人卖家" ||
    text === "无执照店" ||
    text === "hunter" ||
    text === "personal" ||
    text === "individual"
  ) return LICENSED_MEMBER_STORE_TYPE
  if (
    text === "单店" ||
    text === "企业商家" ||
    text === "有执照的店" ||
    text === "有营业执照的会员店" ||
    text === "licensed" ||
    text === "single" ||
    text === "shop"
  ) return LICENSED_MEMBER_STORE_TYPE
  if (
    text === "连锁店/分店" ||
    text === "连锁/分店商家" ||
    text === "连锁店" ||
    text === "分店" ||
    text === "chain" ||
    text === "branch"
  ) return LICENSED_MEMBER_STORE_TYPE
  if (text === "按品类拆分的店") return LICENSED_MEMBER_STORE_TYPE
  return LICENSED_MEMBER_STORE_TYPE
}

function normalizeArray(value) {
  return Array.isArray(value) ? value : []
}

function normalizeActionModules(value) {
  const knownKeys = ["favorite", "contact", "share"]
  return normalizeArray(value).map(key => normalizeText(key)).filter(key => knownKeys.indexOf(key) !== -1)
}

function normalizeImageList(value) {
  return normalizeArray(value).map(image => normalizeText(image)).filter(Boolean)
}

const PRODUCT_MODULE_TYPES = [
  "goods_strip",
  "goods_two_col",
  "goods_two",
  "goods_three",
  "goods_large",
  "goods_list",
  "goods_multi_image",
  "goods_nine_grid",
  "goods_masonry",
  "goods_three_col",
  "goods_slide",
  "goods_category_tabs",
  "goods_ranking",
  "goods_list_album",
  "goods_slide_album",
  "goods_two_col_album"
]

const WIDGET_MODULE_TYPES = [
  "widget_spacer",
  "widget_line_solid",
  "widget_line_dashed"
]

function isProductModuleType(type) {
  return PRODUCT_MODULE_TYPES.indexOf(type) !== -1
}

function isWidgetModuleType(type) {
  return WIDGET_MODULE_TYPES.indexOf(type) !== -1
}

function getProductModuleTitle(type, title) {
  const safeTitle = normalizeText(title)
  if (safeTitle) return safeTitle
  const titleMap = {
    goods_strip: "店铺精选",
    goods_two_col: "四宫格",
    goods_two: "双品推荐",
    goods_three: "三品一排",
    goods_large: "大图商品",
    goods_list: "列表商品",
    goods_multi_image: "多图商品",
    goods_nine_grid: "九宫格",
    goods_masonry: "商品混排",
    goods_three_col: "三列商品",
    goods_slide: "左滑商品",
    goods_category_tabs: "分类切换商品",
    goods_ranking: "推荐排行",
    goods_list_album: "列表商品专辑",
    goods_slide_album: "左滑商品专辑",
    goods_two_col_album: "两列商品专辑"
  }
  return titleMap[type] || "商品模块"
}

function normalizeStoreModules(value) {
  const modules = normalizeArray(value).map(item => {
    if (!item || !item.type) return null

    const type = normalizeText(item.type)
    const id = normalizeText(item.id)
    if (type === "store_intro") {
      return {
        id: id || `store_intro_${Date.now()}`,
        type
      }
    }

    if (type === "text") {
      return {
        id,
        type,
        title: normalizeText(item.title),
        desc: normalizeText(item.desc || item.description)
      }
    }

    if (isWidgetModuleType(type)) {
      return {
        id: id || `${type}_${Date.now()}`,
        type,
        size: normalizeText(item.size) || "medium"
      }
    }

    if (isProductModuleType(type)) {
      const nextType = type === "goods_strip" ? "goods_two_col" : type
      return {
        id: id || `${nextType}_${Date.now()}`,
        type: nextType,
        title: getProductModuleTitle(nextType, item.title),
        groupCount: Number(item.groupCount || item.group_count || 0) || 0,
        goodsIds: normalizeArray(item.goodsIds || item.goods_ids).map(id => normalizeText(id))
      }
    }

    if (type === "banner") {
      return {
        id,
        type,
        images: normalizeImageList(item.images || item.image_urls)
      }
    }

    if (type === "ad_large") {
      const images = normalizeImageList(item.images || item.imageUrls || item.image_urls)
      const imageUrl = normalizeText(item.imageUrl || item.image_url || images[0])
      return imageUrl ? {
        id,
        type,
        imageUrl,
        images: [imageUrl]
      } : null
    }

    if (type === "ad_carousel") {
      const images = normalizeImageList(item.images || item.imageUrls || item.image_urls)
      return images.length ? {
        id,
        type,
        images
      } : null
    }

    if (type === "text_title" || type === "text_body") {
      const content = normalizeText(item.content || item.text || item.title || item.desc)
      return content ? {
        id,
        type,
        content,
        align: normalizeText(item.align) === "center" ? "center" : "left"
      } : null
    }

    return null
  }).filter(Boolean)

  return mergeGroupedProductModules(modules)
}

function isGroupedProductModuleType(type) {
  return type === "goods_ranking" || type === "goods_slide" || type === "goods_slide_album"
}

function getGroupedProductGroupSize(type) {
  if (type === "goods_ranking") return 6
  if (type === "goods_slide" || type === "goods_slide_album") return 3
  return 0
}

function mergeGroupedProductModules(modules) {
  const result = []
  const groupedMap = {}

  modules.forEach(module => {
    if (!module || !isGroupedProductModuleType(module.type)) {
      result.push(module)
      return
    }

    if (!groupedMap[module.type]) {
      groupedMap[module.type] = Object.assign({}, module, {
        groupCount: Math.max(1, Number(module.groupCount || 0) || 0),
        goodsIds: normalizeArray(module.goodsIds).map(id => normalizeText(id))
      })
      result.push(groupedMap[module.type])
      return
    }

    const groupedModule = groupedMap[module.type]
    groupedModule.goodsIds = groupedModule.goodsIds.concat(
      normalizeArray(module.goodsIds).map(id => normalizeText(id))
    )
    groupedModule.groupCount = Math.max(
      groupedModule.groupCount || 1,
      Math.ceil((groupedModule.goodsIds || []).length / getGroupedProductGroupSize(module.type)),
      (Number(module.groupCount || 0) || 0) + 1
    )
  })

  return result
}

function getNow() {
  return new Date().toISOString()
}

function getCurrentFcId() {
  if (userStateService.isForceVisitorMode()) return ""
  return normalizeText(wx.getStorageSync("fc_id"))
}

function buildMissingFcIdResult() {
  return {
    ok: false,
    success: false,
    code: "MISSING_FC_ID",
    message: IDENTITY_REQUIRED_MESSAGE,
    source: "identity",
    profile: null
  }
}

function buildMissingEntityOperatorResult() {
  return {
    ok: false,
    success: false,
    code: "MISSING_ENTITY_OPERATOR",
    message: "当前经营主体的操作人信息不完整，请重新进入合作伙伴身份后再创建会员店。",
    source: "entity",
    profile: null
  }
}

function buildIdentityTransitionFields(fcId) {
  const safeFcId = normalizeText(fcId)

  return {
    fc_id: safeFcId,
    owner_fc_id: safeFcId,
    operator_fc_id: safeFcId,
    merchant_entity_id: "",
    entity_id: "",
    company_id: "",
    identity_model_version: IDENTITY_MODEL_VERSION,
    identity_transition_note: IDENTITY_TRANSITION_NOTE
  }
}

function getCurrentEntitySubject() {
  const subject = activeSubjectService.readActiveSubject()
  return activeSubjectService.isEntitySubject(subject) ? subject : null
}

function hasEntityOperatorAnchor(subject) {
  const safeSubject = subject || {}
  return !!(
    normalizeText(safeSubject.operatorFcId) ||
    normalizeText(safeSubject.operatorGuestId) ||
    normalizeText(safeSubject.guestId)
  )
}

async function resolveCurrentEntitySubject() {
  const subject = getCurrentEntitySubject()
  if (!subject || (hasEntityOperatorAnchor(subject) && subject.operatorRole)) return subject

  try {
    const entityList = await listMyMerchantEntities()
    const entity = entityList.find(item => item.entId === subject.entId)
    if (!entity) return subject

    return Object.assign({}, subject, {
      operatorFcId: entity.fcId,
      operatorGuestId: entity.operatorGuestId || entity.guestId,
      guestId: entity.guestId || entity.operatorGuestId,
      operatorOpenid: entity.operatorOpenid,
      operatorRole: entity.role || subject.operatorRole
    })
  } catch (error) {
    console.error("补齐当前 ENT-ID 操作人信息失败：", error)
    return subject
  }
}

function buildEntityStoreTransitionFields(subject) {
  const safeSubject = subject || {}
  const entId = normalizeText(safeSubject.entId || safeSubject.subjectId)
  const guestId = normalizeText(safeSubject.operatorGuestId || safeSubject.guestId || wx.getStorageSync("guest_id"))
  const fcId = guestId ? "" : getCurrentFcId()

  return {
    fc_id: fcId,
    owner_fc_id: fcId,
    operator_fc_id: fcId,
    created_by_fc_id: fcId,
    operator_guest_id: guestId,
    guest_id: guestId,
    created_by_guest_id: guestId,
    ent_id: entId,
    merchant_entity_id: entId,
    entity_id: entId,
    company_id: entId,
    settlement_entity_id: entId,
    operator_openid: normalizeText(safeSubject.operatorOpenid),
    operator_role: normalizeText(safeSubject.operatorRole),
    identity_model_version: IDENTITY_MODEL_VERSION,
    identity_transition_note: IDENTITY_TRANSITION_NOTE
  }
}

function buildEntityMerchantProfile(subject) {
  const safeSubject = subject || {}
  const entId = normalizeText(safeSubject.entId || safeSubject.subjectId)
  if (!entId) return null

  const now = getNow()
  const subjectName = normalizeText(safeSubject.subjectName || safeSubject.enterpriseName) || "未命名企业"
  const logoUrl = normalizeText(
    safeSubject.logoUrl ||
      safeSubject.logo_url ||
      safeSubject.storeLogoUrl ||
      safeSubject.store_logo_url ||
      safeSubject.shopLogoUrl ||
      safeSubject.shop_logo_url
  )
  const qualificationStatus = normalizeText(
    safeSubject.partnerQualificationStatus ||
      safeSubject.merchantQualificationStatus ||
      safeSubject.qualificationStatus ||
      safeSubject.status
  ) || "approved"

  return normalizeMerchantRecord({
    _id: entId,
    merchant_id: entId,
    store_id: entId,
    ent_id: entId,
    merchant_entity_id: entId,
    entity_id: entId,
    company_id: entId,
    settlement_entity_id: entId,
    fc_id: normalizeText(safeSubject.operatorFcId || safeSubject.ownerFcId),
    owner_fc_id: normalizeText(safeSubject.ownerFcId || safeSubject.operatorFcId),
    operator_fc_id: normalizeText(safeSubject.operatorFcId || safeSubject.ownerFcId),
    operator_guest_id: normalizeText(safeSubject.operatorGuestId || safeSubject.guestId),
    guest_id: normalizeText(safeSubject.guestId || safeSubject.operatorGuestId),
    operator_openid: normalizeText(safeSubject.operatorOpenid),
    operator_role: normalizeText(safeSubject.operatorRole),
    shop_name: subjectName,
    business_entity_name: subjectName,
    logo_url: logoUrl,
    merchant_type: LICENSED_MEMBER_STORE_TYPE,
    merchant_status: "active",
    merchant_qualification_status: qualificationStatus === "rejected" ? "rejected" : "approved",
    business_license_status: qualificationStatus === "rejected" ? "rejected" : "approved",
    identity_model_version: IDENTITY_MODEL_VERSION,
    identity_transition_note: "当前企业主体直接作为经营入口，未创建旧会员店记录",
    is_active: true,
    created_at: normalizeText(safeSubject.createdAt) || now,
    updated_at: normalizeText(safeSubject.updatedAt) || now
  })
}

function getLocalMerchantId() {
  const subject = activeSubjectService.readActiveSubject()
  if (activeSubjectService.isEntitySubject(subject)) {
    return normalizeText(subject.entId || subject.subjectId)
  }
  if (!activeSubjectService.isStoreSubject(subject)) return ""
  return normalizeText(subject.merchantId || subject.storeId || subject.subjectId)
}

function setCurrentMerchantId(merchantId) {
  const safeId = normalizeText(merchantId)
  if (!safeId) return ""
  try {
    wx.removeStorageSync(CURRENT_MERCHANT_KEY)
    wx.removeStorageSync("fc_current_store_id")
  } catch (error) {
    // Legacy store id keys are no longer identity sources.
  }
  return safeId
}

function normalizeMerchantRecord(record) {
  const item = record || {}
  const merchantId = normalizeText(item.merchant_id || item.store_id || item.merchantId)
  const currentGuestId = normalizeText(wx.getStorageSync("guest_id"))
  const fallbackFcId = currentGuestId ? "" : getCurrentFcId()

  return {
    _id: normalizeText(item._id),
    merchantId,
    entId: normalizeText(item.ent_id || item.merchant_entity_id || item.entity_id || item.company_id || item.entId),
    fcId: normalizeText(item.fc_id || item.fcId) || fallbackFcId,
    operatorFcId: normalizeText(item.operator_fc_id || item.operatorFcId || item.fc_id || item.fcId),
    operatorGuestId: normalizeText(item.operator_guest_id || item.operatorGuestId || item.guest_id || item.guestId),
    guestId: normalizeText(item.guest_id || item.guestId || item.operator_guest_id || item.operatorGuestId),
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
    actionModules: normalizeActionModules(item.action_modules || item.actionModules),
    storeModules: normalizeStoreModules(item.store_modules || item.storeModules),
    storeModulesBeforeActions: !!(item.store_modules_before_actions || item.storeModulesBeforeActions),
    businessLicenseType: normalizeText(item.business_license_type || item.businessLicenseType),
    businessSubjectType: normalizeText(item.business_subject_type || item.businessSubjectType),
    businessLicenseUrl: normalizeText(item.business_license_url || item.businessLicenseUrl),
    businessLicenseFileId: normalizeText(item.business_license_file_id || item.businessLicenseFileId),
    unifiedSocialCreditCode: normalizeText(item.unified_social_credit_code || item.unifiedSocialCreditCode),
    businessEntityName: normalizeText(item.business_entity_name || item.businessEntityName),
    legalPersonName: normalizeText(item.legal_person_name || item.legalPersonName),
    businessRegisteredCity: normalizeText(item.business_registered_city || item.businessRegisteredCity),
    businessRegisteredAddress: normalizeText(item.business_registered_address || item.businessRegisteredAddress),
    businessEstablishedDate: normalizeText(item.business_established_date || item.businessEstablishedDate),
    businessScope: normalizeText(item.business_scope || item.businessScope),
    businessLicenseTermType: normalizeText(item.business_license_term_type || item.businessLicenseTermType),
    businessLicenseValidFrom: normalizeText(item.business_license_valid_from || item.businessLicenseValidFrom),
    businessLicenseValidTo: normalizeText(item.business_license_valid_to || item.businessLicenseValidTo),
    businessLicenseValidUntil: normalizeText(item.business_license_valid_until || item.businessLicenseValidUntil),
    qualificationContactName: normalizeText(item.qualification_contact_name || item.qualificationContactName),
    qualificationContactPhone: normalizeText(item.qualification_contact_phone || item.qualificationContactPhone),
    qualificationContactWechat: normalizeText(item.qualification_contact_wechat || item.qualificationContactWechat),
    qualificationSubmitterFcId: normalizeText(item.qualification_submitter_fc_id || item.qualificationSubmitterFcId),
    businessLicenseOcrRaw: item.business_license_ocr_raw || item.businessLicenseOcrRaw || null,
    businessLicenseOcrFields: item.business_license_ocr_fields || item.businessLicenseOcrFields || {},
    qualificationSource: normalizeText(item.qualification_source || item.qualificationSource) || "manual",
    merchantQualificationStatus: normalizeText(item.merchant_qualification_status || item.merchantQualificationStatus),
    businessLicenseStatus: normalizeText(item.business_license_status || item.businessLicenseStatus),
    qualificationSubmittedAt: item.qualification_submitted_at || item.qualificationSubmittedAt || "",
    qualificationApprovedAt: item.qualification_approved_at || item.qualificationApprovedAt || item.business_license_approved_at || "",
    qualificationRejectReason: normalizeText(item.qualification_reject_reason || item.qualificationRejectReason),
    isActive: item.is_active === true || item.isActive === true,
    status: normalizeText(item.merchant_status || item.status) || "active",
    createdAt: item.created_at || "",
    updatedAt: item.updated_at || ""
  }
}

function toCloudMerchant(form, oldRecord, entitySubject) {
  const now = getNow()
  const old = oldRecord || {}
  const merchantId = getLocalMerchantId()
  const identityFields = entitySubject
    ? buildEntityStoreTransitionFields(entitySubject)
    : buildIdentityTransitionFields(getCurrentFcId())

  return {
    merchant_id: merchantId,
    store_id: merchantId,
    ...identityFields,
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
    action_modules: normalizeActionModules(form.actionModules),
    store_modules: normalizeStoreModules(form.storeModules),
    store_modules_before_actions: !!form.storeModulesBeforeActions,
    merchant_status: normalizeText(form.status) || "active",
    updated_at: now,
    created_at: old.createdAt || old.created_at || now
  }
}

async function syncMerchantEntityProfile(form, entitySubject) {
  const safeSubject = entitySubject || {}
  const entId = normalizeText(safeSubject.entId || safeSubject.subjectId)
  if (!entId) return

  const now = getNow()
  const shopName = normalizeText(form.shopName)
  const logoUrl = normalizeText(form.logoUrl)
  const coverUrl = normalizeText(form.coverUrl)
  const data = {
    updated_at: now
  }

  if (shopName) {
    data.shop_name = shopName
    data.store_name = shopName
    data.display_name = shopName
  }
  if (logoUrl) {
    data.logo_url = logoUrl
    data.store_logo_url = logoUrl
    data.shop_logo_url = logoUrl
  }
  if (coverUrl) {
    data.cover_url = coverUrl
    data.store_cover_url = coverUrl
  }
  if (normalizeText(form.category)) data.business_category = normalizeText(form.category)
  if (normalizeText(form.contact)) data.contact_phone = normalizeText(form.contact)
  if (normalizeText(form.wechat)) data.contact_wechat = normalizeText(form.wechat)

  try {
    await db.collection(MERCHANT_ENTITY_COLLECTION).doc(entId).update({ data })
  } catch (docError) {
    try {
      const res = await db.collection(MERCHANT_ENTITY_COLLECTION)
        .where({ ent_id: entId })
        .limit(1)
        .get()
      const list = Array.isArray(res.data) ? res.data : []
      const entity = list[0]
      if (entity && entity._id) {
        await db.collection(MERCHANT_ENTITY_COLLECTION).doc(entity._id).update({ data })
      }
    } catch (queryError) {
      console.warn("同步企业主体展示资料失败：", entId, queryError || docError)
    }
  }
}

async function fetchCloudMerchantProfile() {
  const merchantId = getLocalMerchantId()
  const fcId = getCurrentFcId()
  const entitySubject = await resolveCurrentEntitySubject()
  const entId = normalizeText(entitySubject && (entitySubject.entId || entitySubject.subjectId))
  let list = []

  try {
    if (!merchantId || (!fcId && !entId)) return null

    const queries = fcId
      ? [
        { merchant_id: merchantId, fc_id: fcId },
        { store_id: merchantId, fc_id: fcId }
      ]
      : [
        { merchant_id: merchantId, ent_id: entId },
        { store_id: merchantId, ent_id: entId },
        { merchant_id: merchantId, merchant_entity_id: entId },
        { store_id: merchantId, merchant_entity_id: entId },
        { merchant_id: merchantId },
        { store_id: merchantId }
      ]

    for (let index = 0; index < queries.length; index += 1) {
      const res = await db.collection(MERCHANT_COLLECTION).where(queries[index]).limit(1).get()
      list = Array.isArray(res.data) ? res.data : []
      if (list.length) {
        break
      }
    }

    if (!list.length) return null

    const profile = normalizeMerchantRecord(list[0])
    return profile
  } catch (error) {
    console.error("读取 pkgBase 云端店铺失败：", error)
    return null
  }
}

async function fetchCloudMerchantListByFcId(fcId) {
  const safeFcId = normalizeText(fcId)
  if (!safeFcId) return []

  try {
    const queries = [
      { fc_id: safeFcId },
      { owner_fc_id: safeFcId },
      { operator_fc_id: safeFcId }
    ]
    const resultMap = {}

    for (let index = 0; index < queries.length; index += 1) {
      const res = await db.collection(MERCHANT_COLLECTION).where(queries[index]).limit(100).get()
      const list = Array.isArray(res.data) ? res.data : []
      list.forEach(item => {
        const normalized = normalizeMerchantRecord(item)
        const key = normalized._id || normalized.merchantId
        if (key) resultMap[key] = normalized
      })
    }

    return Object.keys(resultMap).map(key => resultMap[key])
  } catch (error) {
    console.error("读取 pkgBase 云端店铺列表失败：", error)
    return []
  }
}

async function fetchCloudMerchantList() {
  return await fetchCloudMerchantListByFcId(getCurrentFcId())
}

async function fetchCloudMerchantListByEntity(entId) {
  const safeEntId = normalizeText(entId)
  if (!safeEntId) return []

  try {
    const queries = [
      { ent_id: safeEntId },
      { merchant_entity_id: safeEntId },
      { entity_id: safeEntId },
      { company_id: safeEntId }
    ]
    const resultMap = {}

    for (let index = 0; index < queries.length; index += 1) {
      const res = await db.collection(MERCHANT_COLLECTION).where(queries[index]).limit(100).get()
      const list = Array.isArray(res.data) ? res.data : []
      list.forEach(item => {
        const normalized = normalizeMerchantRecord(item)
        const key = normalized._id || normalized.merchantId
        if (key) resultMap[key] = normalized
      })
    }

    return Object.keys(resultMap).map(key => resultMap[key])
  } catch (error) {
    console.error("按 ENT-ID 读取 pkgBase 云端店铺列表失败：", error)
    return []
  }
}

async function getMerchantList(options = {}) {
  const entId = normalizeText(options.entId || options.ent_id)
  if (entId) {
    const entityList = await fetchCloudMerchantListByEntity(entId)
    const operatorFcId = normalizeText(options.operatorFcId || options.operator_fc_id)
    if (!options.includeLegacyFcStores || !operatorFcId) return entityList

    const legacyList = await fetchCloudMerchantListByFcId(operatorFcId)
    const resultMap = {}

    entityList.forEach(item => {
      const key = item._id || item.merchantId
      if (key) resultMap[key] = Object.assign({}, item, { legacyEntityPending: false })
    })

    legacyList.forEach(item => {
      const key = item._id || item.merchantId
      if (!key || item.entId || resultMap[key]) return
      resultMap[key] = Object.assign({}, item, { legacyEntityPending: true })
    })

    return Object.keys(resultMap).map(key => resultMap[key])
  }

  const fcId = getCurrentFcId()
  if (!fcId) return []

  const cloudList = await fetchCloudMerchantList()
  return cloudList
}

async function getMerchantProfile() {
  const entitySubject = await resolveCurrentEntitySubject()
  const entityProfile = buildEntityMerchantProfile(entitySubject)
  if (entityProfile) {
    const entId = normalizeText(entityProfile.entId || entityProfile.ent_id || entitySubject.entId || entitySubject.subjectId)
    const [cloudProfile, entityList] = await Promise.all([
      fetchCloudMerchantProfile(),
      listMyMerchantEntities().catch(() => [])
    ])
    const entityRecord = (Array.isArray(entityList) ? entityList : []).find(item => normalizeText(item.entId) === entId) || null
    if (!cloudProfile) {
      return Object.assign({}, entityProfile, {
        merchantQualificationStatus: normalizeText(entityRecord && entityRecord.merchantQualificationStatus) || entityProfile.merchantQualificationStatus,
        businessLicenseStatus: normalizeText(entityRecord && entityRecord.businessLicenseStatus) || entityProfile.businessLicenseStatus
      })
    }

    return Object.assign({}, entityProfile, cloudProfile, {
      merchantId: cloudProfile.merchantId || entityProfile.merchantId,
      entId: cloudProfile.entId || entityProfile.entId,
      shopName: cloudProfile.shopName || entityProfile.shopName,
      logoUrl: cloudProfile.logoUrl || entityProfile.logoUrl,
      coverUrl: cloudProfile.coverUrl || entityProfile.coverUrl,
      businessEntityName: cloudProfile.businessEntityName || entityProfile.businessEntityName,
      merchantQualificationStatus: normalizeText(entityRecord && entityRecord.merchantQualificationStatus) || entityProfile.merchantQualificationStatus,
      businessLicenseStatus: normalizeText(entityRecord && entityRecord.businessLicenseStatus) || entityProfile.businessLicenseStatus
    })
  }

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

async function getMerchantProfileByStoreId(storeId) {
  const safeStoreId = normalizeText(storeId)
  const entitySubject = await resolveCurrentEntitySubject()
  const entityId = normalizeText(entitySubject && (entitySubject.entId || entitySubject.subjectId))
  if (safeStoreId && entityId && safeStoreId === entityId) {
    return buildEntityMerchantProfile(entitySubject)
  }

  const fcId = getCurrentFcId()
  if (!safeStoreId || !fcId) return null

  try {
    const queries = [
      { merchant_id: safeStoreId, fc_id: fcId },
      { store_id: safeStoreId, fc_id: fcId },
      { merchantId: safeStoreId, fcId: fcId },
      { storeId: safeStoreId, fcId: fcId },
      { merchant_id: safeStoreId, owner_fc_id: fcId },
      { store_id: safeStoreId, owner_fc_id: fcId }
    ]
    let list = []

    for (let index = 0; index < queries.length; index += 1) {
      const res = await db.collection(MERCHANT_COLLECTION).where(queries[index]).limit(1).get()
      list = Array.isArray(res.data) ? res.data : []
      if (list.length) break
    }

    return list.length ? normalizeMerchantRecord(list[0]) : null
  } catch (error) {
    console.error("按店铺读取 pkgBase 云端店铺失败：", error)
    return null
  }
}

async function getPublicMerchantProfile(storeId) {
  const safeStoreId = normalizeText(storeId)
  if (!safeStoreId) return null

  try {
    const fields = ["merchant_id", "store_id", "merchantId", "storeId", "fc_id", "fcId", "shop_name", "shopName"]
    let list = []

    for (let index = 0; index < fields.length; index += 1) {
      const res = await db.collection(MERCHANT_COLLECTION).where({
        [fields[index]]: safeStoreId
      }).limit(1).get()
      list = Array.isArray(res.data) ? res.data : []
      if (list.length) break
    }

    if (!list.length) {
      const byDocId = await db.collection(MERCHANT_COLLECTION).doc(safeStoreId).get()
      if (byDocId && byDocId.data) list = [byDocId.data]
    }

    return list.length ? normalizeMerchantRecord(list[0]) : null
  } catch (error) {
    console.error("读取公开店铺资料失败：", error)
    return null
  }
}

async function saveMerchantProfile(form) {
  const currentMerchantId = getLocalMerchantId()
  const fcId = getCurrentFcId()
  const entitySubject = await resolveCurrentEntitySubject()
  if (!currentMerchantId || (!fcId && !entitySubject)) {
    return {
      ok: false,
      source: "none",
      profile: null,
      error: new Error(!fcId && !entitySubject ? "Missing current merchant identity" : "Missing current merchant id")
    }
  }

  const oldProfile = await fetchCloudMerchantProfile()
  const cloudData = toCloudMerchant(form, oldProfile, entitySubject)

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

    if (entitySubject) {
      await syncMerchantEntityProfile(form, entitySubject)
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

function toCloudMerchantQualification(form) {
  const licenseFileId = normalizeText(form.businessLicenseFileId || form.businessLicenseUrl)
  const licenseUrl = normalizeText(form.businessLicenseUrl || licenseFileId)

  return {
    business_license_type: normalizeText(form.businessLicenseType),
    business_subject_type: normalizeText(form.businessSubjectType),
    business_license_url: licenseUrl,
    business_license_file_id: licenseFileId,
    unified_social_credit_code: normalizeText(form.unifiedSocialCreditCode).toUpperCase(),
    business_entity_name: normalizeText(form.businessEntityName),
    legal_person_name: normalizeText(form.legalPersonName),
    business_registered_city: normalizeText(form.businessRegisteredCity),
    business_registered_address: normalizeText(form.businessRegisteredAddress),
    business_established_date: normalizeText(form.businessEstablishedDate),
    business_scope: normalizeText(form.businessScope),
    business_license_term_type: normalizeText(form.businessLicenseTermType),
    business_license_valid_from: normalizeText(form.businessLicenseValidFrom),
    business_license_valid_to: normalizeText(form.businessLicenseValidTo),
    qualification_contact_name: normalizeText(form.qualificationContactName),
    qualification_contact_phone: normalizeText(form.qualificationContactPhone),
    qualification_contact_wechat: normalizeText(form.qualificationContactWechat),
    qualification_submitter_fc_id: normalizeText(form.qualificationSubmitterFcId) || getCurrentFcId(),
    business_license_ocr_raw: form.businessLicenseOcrRaw || null,
    business_license_ocr_fields: form.businessLicenseOcrFields || {},
    qualification_source: normalizeText(form.qualificationSource) || (form.businessLicenseOcrRaw ? "ocr" : "manual"),
    merchant_qualification_status: "pending",
    business_license_status: "pending",
    qualification_submitted_at: getNow(),
    qualification_reject_reason: "",
    updated_at: getNow()
  }
}

async function saveMerchantQualification(form) {
  const currentMerchantId = getLocalMerchantId()
  const fcId = getCurrentFcId()
  if (!currentMerchantId || !fcId) {
    return {
      ok: false,
      source: "none",
      profile: null,
      error: new Error(!fcId ? "Missing current FC-ID" : "Missing current merchant id")
    }
  }

  const oldProfile = await fetchCloudMerchantProfile()
  const cloudData = toCloudMerchantQualification(form)

  try {
    if (oldProfile && oldProfile._id) {
      await db.collection(MERCHANT_COLLECTION).doc(oldProfile._id).update({
        data: cloudData
      })
    } else {
      await db.collection(MERCHANT_COLLECTION).add({
        data: Object.assign({
          merchant_id: currentMerchantId,
          store_id: currentMerchantId,
          ...buildIdentityTransitionFields(fcId),
          merchant_status: "active",
          created_at: getNow()
        }, cloudData)
      })
    }

    const nextProfile = Object.assign({}, oldProfile || {}, normalizeMerchantRecord(Object.assign({}, oldProfile || {}, cloudData)))
    return {
      ok: true,
      source: "cloud",
      profile: nextProfile
    }
  } catch (error) {
    console.error("保存店铺主体认证失败：", error)
    throw error
  }
}

function createMerchantId() {
  return `store_${Date.now()}_${Math.floor(Math.random() * 1000)}`
}

async function createMerchantStore(form) {
  const fcId = getCurrentFcId()
  const entitySubject = await resolveCurrentEntitySubject()
  if (!fcId && !entitySubject) return buildMissingFcIdResult()
  if (entitySubject && (!hasEntityOperatorAnchor(entitySubject) || !entitySubject.operatorRole)) {
    return buildMissingEntityOperatorResult()
  }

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
    ...(entitySubject ? buildEntityStoreTransitionFields(entitySubject) : buildIdentityTransitionFields(fcId)),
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
  const fcId = getCurrentFcId()
  if (!fcId) return buildMissingFcIdResult()

  const now = getNow()
  const merchantId = createMerchantId()
  const cloudData = {
    merchant_id: merchantId,
    store_id: merchantId,
    ...buildIdentityTransitionFields(fcId),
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

function callMerchantEntityService(data = {}) {
  if (!wx.cloud || typeof wx.cloud.callFunction !== "function") {
    return Promise.reject(new Error("wx.cloud.callFunction is not available"))
  }

  const guestId = normalizeText(wx.getStorageSync("guest_id"))
  const fcId = guestId ? "" : normalizeText(wx.getStorageSync("fc_id"))

  return wx.cloud.callFunction({
    name: MERCHANT_ENTITY_SERVICE,
    data: Object.assign({
      fcId,
      guestId
    }, data)
  }).then(response => {
    const result = response && response.result
    if (!result || !result.ok) {
      const error = new Error((result && result.message) || "企业身份服务暂不可用")
      error.code = result && result.code
      throw error
    }
    return result
  })
}

async function createMerchantEntity(form = {}) {
  const qualificationFile = form.qualificationFile || {}

  return await callMerchantEntityService({
    action: "create",
    businessSubjectType: normalizeText(form.businessSubjectType),
    subjectTypeRaw: normalizeText(form.subjectTypeRaw || form.businessSubjectType),
    partnerSubjectType: normalizeText(form.subjectTypeRaw || form.businessSubjectType),
    qualificationType: normalizeText(form.qualificationType),
    qualificationFileId: normalizeText(qualificationFile.fileID || form.qualificationFileId),
    qualificationFileName: normalizeText(qualificationFile.name || form.qualificationFileName),
    qualificationFileType: normalizeText(qualificationFile.type || form.qualificationFileType),
    qualificationFileCloudPath: normalizeText(qualificationFile.cloudPath || form.qualificationFileCloudPath),
    qualificationUploadedAt: normalizeText(qualificationFile.uploadedAt || form.qualificationUploadedAt),
    authorizationNote: normalizeText(form.authorizationNote),
    cooperationDirection: normalizeText(form.businessDirection || form.cooperationDirection),
    enterpriseName: normalizeText(form.enterpriseName),
    unifiedSocialCreditCode: normalizeText(form.unifiedSocialCreditCode).toUpperCase(),
    legalRepresentativeName: normalizeText(form.legalRepresentativeName),
    legalRepresentativeIdNumber: normalizeText(form.legalRepresentativeIdNumber).toUpperCase(),
    legalRepresentativePhone: normalizeText(form.legalRepresentativePhone),
    legalAuthorizationPassword: String(form.legalAuthorizationPassword || ""),
    newLegalAuthorizationPassword: String(form.newLegalAuthorizationPassword || ""),
    contactName: normalizeText(form.contactName),
    contactNickname: normalizeText(form.contactName),
    contactPhone: normalizeText(form.contactPhone),
    role: normalizeText(form.role),
    roleRaw: normalizeText(form.roleRaw || form.role),
    enterpriseLoginPassword: String(form.enterpriseLoginPassword || ""),
    businessDirection: normalizeText(form.businessDirection),
    relationshipInviteToken: normalizeText(form.relationshipInviteToken)
  })
}

async function getLatestMerchantEntity() {
  try {
    const result = await callMerchantEntityService({
      action: "getLatest"
    })
    return result.entity || null
  } catch (error) {
    console.error("读取企业身份失败：", error)
    return null
  }
}

async function listMyMerchantEntities() {
  const result = await callMerchantEntityService({
    action: "listMine"
  })
  const list = Array.isArray(result.entities) ? result.entities : []

  return list.map(item => ({
    entId: normalizeText(item.ent_id || item.entId),
    enterpriseName: normalizeText(item.enterprise_name || item.enterpriseName),
    unifiedSocialCreditCode: normalizeText(item.unified_social_credit_code || item.unifiedSocialCreditCode),
    role: normalizeText(item.role),
    merchantQualificationStatus: normalizeText(item.merchant_qualification_status || item.merchantQualificationStatus),
    businessLicenseStatus: normalizeText(item.business_license_status || item.businessLicenseStatus),
    qualificationSubmittedAt: item.qualification_submitted_at || item.qualificationSubmittedAt || "",
    qualificationApprovedAt: item.qualification_approved_at || item.qualificationApprovedAt || item.business_license_approved_at || "",
    qualificationRejectReason: normalizeText(item.qualification_reject_reason || item.qualificationRejectReason),
    status: normalizeText(item.status) || "active",
    operatorOpenid: normalizeText(item.operator_openid || item.operatorOpenid),
    fcId: normalizeText(item.fc_id || item.fcId),
    guestId: normalizeText(item.guest_id || item.guestId || item.operator_guest_id || item.operatorGuestId || item.created_by_guest_id || item.createdByGuestId),
    operatorGuestId: normalizeText(item.operator_guest_id || item.operatorGuestId || item.guest_id || item.guestId || item.created_by_guest_id || item.createdByGuestId),
    createdByGuestId: normalizeText(item.created_by_guest_id || item.createdByGuestId),
    createdAt: item.created_at || item.createdAt || "",
    updatedAt: item.updated_at || item.updatedAt || ""
  })).filter(item => item.entId && item.enterpriseName)
}

async function listMerchantEntityOperators(entId) {
  const result = await callMerchantEntityService({ action: "listOperators", entId: normalizeText(entId) })
  return Array.isArray(result.operators) ? result.operators : []
}

async function addMerchantEntityOperator(form = {}) {
  return await callMerchantEntityService({
    action: "addOperator",
    entId: normalizeText(form.entId),
    nickname: normalizeText(form.nickname),
    operatorName: normalizeText(form.operatorName),
    operatorPhone: normalizeText(form.operatorPhone),
    role: normalizeText(form.role),
    legalAuthorizationPassword: String(form.legalAuthorizationPassword || "")
  })
}

async function deactivateMerchantEntityOperator(form = {}) {
  return await callMerchantEntityService({
    action: "deactivateOperator",
    entId: normalizeText(form.entId),
    operatorId: normalizeText(form.operatorId),
    legalAuthorizationPassword: String(form.legalAuthorizationPassword || "")
  })
}

async function loginMerchantEntityByCreditCode(form = {}) {
  const result = await callMerchantEntityService({
    action: "loginByCreditCode",
    unifiedSocialCreditCode: normalizeText(form.unifiedSocialCreditCode).toUpperCase(),
    enterpriseLoginPassword: String(form.enterpriseLoginPassword || "")
  })
  const item = result.entity || {}

  return {
    entId: normalizeText(item.ent_id || item.entId),
    enterpriseName: normalizeText(item.enterprise_name || item.enterpriseName),
    unifiedSocialCreditCode: normalizeText(item.unified_social_credit_code || item.unifiedSocialCreditCode),
    role: normalizeText(item.role),
    status: normalizeText(item.status) || "active",
    operatorOpenid: normalizeText(item.operator_openid || item.operatorOpenid),
    fcId: normalizeText(item.fc_id || item.fcId),
    guestId: normalizeText(item.guest_id || item.guestId || item.operator_guest_id || item.operatorGuestId || item.created_by_guest_id || item.createdByGuestId),
    operatorGuestId: normalizeText(item.operator_guest_id || item.operatorGuestId || item.guest_id || item.guestId || item.created_by_guest_id || item.createdByGuestId),
    createdByGuestId: normalizeText(item.created_by_guest_id || item.createdByGuestId)
  }
}

async function saveMerchantEntityQualification(form = {}) {
  return await callMerchantEntityService({
    action: "saveQualification",
    businessLicenseType: normalizeText(form.businessLicenseType),
    businessSubjectType: normalizeText(form.businessSubjectType),
    businessLicenseUrl: normalizeText(form.businessLicenseUrl),
    businessLicenseFileId: normalizeText(form.businessLicenseFileId),
    unifiedSocialCreditCode: normalizeText(form.unifiedSocialCreditCode).toUpperCase(),
    businessEntityName: normalizeText(form.businessEntityName),
    legalPersonName: normalizeText(form.legalPersonName),
    businessRegisteredCity: normalizeText(form.businessRegisteredCity),
    businessRegisteredAddress: normalizeText(form.businessRegisteredAddress),
    businessEstablishedDate: normalizeText(form.businessEstablishedDate),
    businessScope: normalizeText(form.businessScope),
    businessLicenseTermType: normalizeText(form.businessLicenseTermType),
    businessLicenseValidFrom: normalizeText(form.businessLicenseValidFrom),
    businessLicenseValidTo: normalizeText(form.businessLicenseValidTo),
    qualificationContactName: normalizeText(form.qualificationContactName),
    qualificationContactPhone: normalizeText(form.qualificationContactPhone),
    qualificationContactWechat: normalizeText(form.qualificationContactWechat),
    businessLicenseOcrRaw: form.businessLicenseOcrRaw || null,
    businessLicenseOcrFields: form.businessLicenseOcrFields || {},
    qualificationSource: normalizeText(form.qualificationSource) || "manual"
  })
}

async function submitMerchantPromotionApplication(data = {}) {
  const fcId = getCurrentFcId()
  if (!fcId) return buildMissingFcIdResult()

  const profile = await getMerchantProfile()
  const merchantId = normalizeText(
    data.merchant_id ||
    data.merchantId ||
    (profile && profile.merchantId) ||
    getLocalMerchantId()
  )
  const storeId = normalizeText(data.store_id || data.storeId || merchantId)
  const promotionType = normalizeText(data.promotion_type || data.promotionType)
  const promotionTitle = normalizeText(data.promotion_title || data.promotionTitle)

  if (!merchantId || !storeId) {
    return {
      ok: false,
      success: false,
      code: "MISSING_MERCHANT_ID",
      message: "需要先选择或创建会员店。",
      source: "merchant",
      profile: null
    }
  }

  if (!promotionType) {
    return {
      ok: false,
      success: false,
      code: "MISSING_PROMOTION_TYPE",
      message: "请选择合作方式。",
      source: "promotion",
      profile: null
    }
  }

  const now = getNow()
  const cloudData = {
    merchant_id: merchantId,
    store_id: storeId,
    shop_name: normalizeText(data.shop_name || data.shopName || (profile && profile.shopName)),
    fc_id: fcId,
    promotion_type: promotionType,
    promotion_title: promotionTitle,
    contact_name: normalizeText(data.contact_name || data.contactName),
    contact_phone: normalizeText(data.contact_phone || data.contactPhone),
    cooperation_goal: normalizeText(data.cooperation_goal || data.cooperationGoal),
    cooperation_note: normalizeText(data.cooperation_note || data.cooperationNote),
    custom_field_label: normalizeText(data.custom_field_label || data.customFieldLabel),
    custom_field_value: normalizeText(data.custom_field_value || data.customFieldValue),
    status: "pending",
    source: "merchant_platform_cooperation",
    created_at: now,
    updated_at: now
  }

  try {
    const res = await db.collection(MERCHANT_PROMOTION_APPLICATION_COLLECTION).add({
      data: cloudData
    })

    return {
      ok: true,
      success: true,
      source: "cloud",
      id: normalizeText(res && res._id),
      data: cloudData
    }
  } catch (error) {
    console.error("提交会员店平台合作申请失败：", error)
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
  LICENSED_MEMBER_STORE_TYPE,
  QUALIFICATION_REQUIRED_MESSAGE,
  normalizeMerchantType,
  checkMerchantQualification,
  getCurrentFcId,
  getLocalMerchantId,
  setCurrentMerchantId,
  getMerchantList,
  getMerchantProfile,
  getMerchantProfileByStoreId,
  getPublicMerchantProfile,
  saveMerchantProfile,
  saveMerchantQualification,
  createMerchantStore,
  createMerchantEntity,
  getLatestMerchantEntity,
  listMyMerchantEntities,
  listMerchantEntityOperators,
  addMerchantEntityOperator,
  deactivateMerchantEntityOperator,
  loginMerchantEntityByCreditCode,
  saveMerchantEntityQualification,
  submitMerchantApplication,
  submitMerchantPromotionApplication,
  getLatestMerchantApplication,
  updateMerchantApplicationStatus
}
