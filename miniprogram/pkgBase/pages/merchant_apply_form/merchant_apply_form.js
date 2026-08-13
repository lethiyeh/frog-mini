const merchantCloudService = require("../../services/merchant-cloud-service")

const activeSubjectService = require("../../../shared/services/active-subject-service")

const MERCHANT_APPLY_FORM_DRAFT_KEY = "merchant_apply_form_draft_v1"
const RELATION_NOTE_REQUIRED_ROLE = "other"
const QUALIFICATION_IMAGE_TARGET_SIZE = 1024 * 1024
const QUALIFICATION_IMAGE_COMPRESS_QUALITIES = [80, 70, 60, 50, 40]
const ROLE_NOTICE_TEXTS = {
  operator: "该身份后续审核时可能需要补充授权证明。",
  agent: "该身份后续审核时可能需要补充授权证明。",
  contact: "该身份后续审核时可能需要补充授权证明。"
}
const EMPTY_QUALIFICATION_FILE = {
  fileID: "",
  cloudPath: "",
  name: "",
  size: 0,
  type: "",
  uploadedAt: ""
}
const EDITABLE_FIELD_LABELS = {
  businessSubjectType: "主体类型",
  qualificationType: "资质类型",
  enterpriseName: "主体名称",
  unifiedSocialCreditCode: "信用代码",
  legalRepresentativeName: "法人／经营者",
  legalRepresentativeIdNumber: "身份证号",
  legalRepresentativePhone: "手机号",
  legalAuthorizationPassword: "法人授权密码",
  confirmLegalAuthorizationPassword: "确认授权密码",
  enterpriseLoginPassword: "企业登录密码",
  confirmEnterpriseLoginPassword: "确认登录密码"
}

function normalizeText(value) {
  return String(value || "").trim()
}

function maskIdNumber(value) {
  const text = normalizeText(value)
  return text.length >= 8 ? `${text.slice(0, 4)}**********${text.slice(-4)}` : "已填写"
}

function maskPhoneNumber(value) {
  const text = normalizeText(value)
  return text.length >= 7 ? `${text.slice(0, 3)}****${text.slice(-4)}` : "已填写"
}

function normalizePickerIndex(value, options = [], fallbackValue = "") {
  const index = Number(value)
  const fallbackIndex = options.indexOf(fallbackValue)
  if (fallbackIndex >= 0) return fallbackIndex
  if (Number.isInteger(index) && index >= -1 && index < options.length) return index
  return fallbackIndex >= 0 ? fallbackIndex : -1
}

function isCloudFileId(value) {
  return normalizeText(value).indexOf("cloud://") === 0
}

function isHttpFileUrl(value) {
  return /^https?:\/\//i.test(normalizeText(value))
}

function hasPreviewableFile(value) {
  return isCloudFileId(value) || isHttpFileUrl(value)
}

function mapSubjectTypeForSubmit(value) {
  if (value === "company" || value === "individual_business") return value
  return "other"
}

function mapRoleForSubmit(value) {
  if (value === "principal") return "legal_person"
  if (value === "operator") return "operator"
  if (value === "agent") return "admin"
  return "operator"
}

function mapRoleForForm(value) {
  const role = normalizeText(value)
  if (["principal", "operator", "agent", "contact", "other"].indexOf(role) !== -1) return role
  if (role === "legal_person" || role === "owner") return "principal"
  if (role === "admin") return "agent"
  return role || ""
}

function pickText(source = {}, keys = []) {
  for (let i = 0; i < keys.length; i += 1) {
    const value = normalizeText(source[keys[i]])
    if (value) return value
  }
  return ""
}

function pickDraftText(draftValue, currentValue) {
  const draftText = normalizeText(draftValue)
  return draftText || normalizeText(currentValue)
}

function getFileExtension(path = "") {
  const cleanPath = normalizeText(path).split("?")[0]
  const parts = cleanPath.split(".")
  const ext = parts.length > 1 ? normalizeText(parts.pop()).toLowerCase() : "jpg"
  return ext.replace(/[^0-9a-z]/g, "") || "jpg"
}

function buildUploadOwnerId() {
  const fcId = normalizeText(wx.getStorageSync("fc_id")) || normalizeText(wx.getStorageSync("current_fc_id"))
  const openid = normalizeText(wx.getStorageSync("openid")) || normalizeText(wx.getStorageSync("openId"))
  // TODO: If neither fc_id nor openid is available, replace temp_user after login context is normalized.
  return (fcId || openid || "temp_user").replace(/[^0-9a-zA-Z_-]/g, "_")
}

function getLocalFileSize(tempFilePath) {
  const filePath = normalizeText(tempFilePath)
  if (!filePath || typeof wx.getFileInfo !== "function") return Promise.resolve(0)

  return new Promise(resolve => {
    wx.getFileInfo({
      filePath,
      success: res => resolve(Number(res.size) || 0),
      fail: () => resolve(0)
    })
  })
}

function compressImageByQuality(tempFilePath, quality) {
  const filePath = normalizeText(tempFilePath)
  if (!filePath || typeof wx.compressImage !== "function") return Promise.resolve("")

  return new Promise(resolve => {
    wx.compressImage({
      src: filePath,
      quality,
      success: res => resolve(normalizeText(res.tempFilePath)),
      fail: () => resolve("")
    })
  })
}

Page({
  data: {
    pageView: "main",
    submitting: false,
    submitted: false,
    uploadingQualification: false,
    existingEntId: "",
    hasExistingApplication: false,
    subjectTypeOptions: [
      "企业 / 公司",
      "个体工商户",
      "政府机关",
      "事业单位",
      "学校 / 院校",
      "协会 / 商会",
      "园区 / 创业基地",
      "媒体 / MCN / 内容机构",
      "其他组织"
    ],
    subjectTypeValues: [
      "company",
      "individual_business",
      "government_agency",
      "public_institution",
      "school",
      "association_chamber",
      "park_incubator",
      "media_mcn_content",
      "other"
    ],
    subjectTypeIndex: -1,
    qualificationTypeOptions: [
      "营业执照",
      "统一社会信用代码证书",
      "事业单位法人证书",
      "社会组织法人登记证书",
      "学校 / 机构证明",
      "授权合作公函",
      "其他可核验证明"
    ],
    qualificationTypeIndex: -1,
    roleOptions: [
      "法人 / 经营者本人",
      "员工经办人",
      "授权代理人",
      "合作对接人",
      "其他"
    ],
    roleValues: ["principal", "operator", "agent", "contact", "other"],
    roleIndex: -1,
    roleNoticeText: "",
    pendingDeleteQualificationFileIDs: [],
    qualificationFile: Object.assign({}, EMPTY_QUALIFICATION_FILE),
    qualificationPreviewUrl: "",
    legalRepresentativeIdMasked: "",
    legalRepresentativePhoneMasked: "",
    legalAuthorizationPasswordSet: false,
    operatorRoleOptions: ["管理员", "操作人员"],
    operatorRoleValues: ["admin", "operator"],
    additionalOperators: [],
    maxOperatorCount: 5,
    editingFields: {},
    editField: "",
    editFieldLabel: "",
    editFieldValue: "",
    editFieldPickerOptions: [],
    editFieldPickerIndex: 0,
    editFieldIsPassword: false,
    editFieldNeedsConfirmation: false,
    editFieldConfirmValue: "",
    editFieldLegalAuthorizationValue: "",
    form: {
      businessSubjectType: "",
      qualificationType: "",
      enterpriseName: "",
      unifiedSocialCreditCode: "",
      legalRepresentativeName: "",
      legalRepresentativeIdNumber: "",
      legalRepresentativePhone: "",
      legalAuthorizationPassword: "",
      confirmLegalAuthorizationPassword: "",
      contactName: "",
      contactPhone: "",
      role: "",
      authorizationNote: "",
      enterpriseLoginPassword: "",
      confirmEnterpriseLoginPassword: "",
      businessDirection: ""
    }
  },

  onLoad(options = {}) {
    const requestedView = String(options.view || "").trim()
    const pageView = requestedView === "legal" ? "legal" : (requestedView === "field" ? "field" : "main")
    this.setData({ pageView })
    if (pageView === "legal") wx.setNavigationBarTitle({ title: "修改法人／经营者信息" })
    if (pageView === "field") {
      this.initializeFieldEditor(String(options.field || "").trim())
      return
    }
    this.relationshipInviteToken = String(options.inviteToken || "").trim()
    this.loadExistingApplication()
      .then(() => {
        if (pageView === "main" && this.data.hasExistingApplication) this.loadInlineOperators()
        this.restoreDraft()
        this.applyCurrentOperatorNickname()
        return null
      })
      .catch(() => {
        this.restoreDraft()
        this.applyCurrentOperatorNickname()
      })
  },

  initializeFieldEditor(field) {
    const label = EDITABLE_FIELD_LABELS[field]
    const pages = getCurrentPages()
    const sourcePage = pages.length > 1 ? pages[pages.length - 2] : null
    if (!label || !sourcePage || !sourcePage.data) {
      wx.showToast({ title: "无法读取待修改资料", icon: "none" })
      setTimeout(() => wx.navigateBack(), 300)
      return
    }

    const sourceForm = sourcePage.data.form || {}
    let pickerOptions = []
    let pickerIndex = 0
    if (field === "businessSubjectType") {
      pickerOptions = sourcePage.data.subjectTypeOptions || []
      pickerIndex = Math.max(0, Number(sourcePage.data.subjectTypeIndex || 0))
    } else if (field === "qualificationType") {
      pickerOptions = sourcePage.data.qualificationTypeOptions || []
      pickerIndex = Math.max(0, Number(sourcePage.data.qualificationTypeIndex || 0))
    }

    this.setData({
      editField: field,
      editFieldLabel: label,
      editFieldValue: field === "legalAuthorizationPassword"
        ? ""
        : (pickerOptions.length ? (pickerOptions[pickerIndex] || "") : normalizeText(sourceForm[field])),
      editFieldPickerOptions: pickerOptions,
      editFieldPickerIndex: pickerIndex,
      editFieldIsPassword: field.toLowerCase().indexOf("password") !== -1,
      editFieldNeedsConfirmation: field === "enterpriseLoginPassword" || field === "legalAuthorizationPassword",
      editFieldConfirmValue: field === "enterpriseLoginPassword" ? normalizeText(sourceForm.confirmEnterpriseLoginPassword) : "",
      editFieldLegalAuthorizationValue: (field === "enterpriseLoginPassword" || field === "legalAuthorizationPassword")
        ? normalizeText(sourceForm.legalAuthorizationPassword)
        : ""
    })
    wx.setNavigationBarTitle({ title: `修改${label}` })
  },

  onHide() {
    this.saveDraft()
  },

  onUnload() {
    this.saveDraft()
  },

  buildDraftPayload() {
    const form = this.data.form || {}

    return {
      savedAt: new Date().toISOString(),
      entId: normalizeText(this.data.existingEntId),
      subjectTypeIndex: this.data.subjectTypeIndex,
      qualificationTypeIndex: this.data.qualificationTypeIndex,
      roleIndex: this.data.roleIndex,
      qualificationFile: Object.assign({}, EMPTY_QUALIFICATION_FILE, this.data.qualificationFile || {}),
      form: {
        businessSubjectType: normalizeText(form.businessSubjectType),
        qualificationType: normalizeText(form.qualificationType),
        enterpriseName: normalizeText(form.enterpriseName),
        unifiedSocialCreditCode: normalizeText(form.unifiedSocialCreditCode),
        legalRepresentativeName: normalizeText(form.legalRepresentativeName),
        legalRepresentativeIdNumber: "",
        legalRepresentativePhone: "",
        legalAuthorizationPassword: "",
        confirmLegalAuthorizationPassword: "",
        contactName: normalizeText(form.contactName),
        contactPhone: normalizeText(form.contactPhone),
        role: normalizeText(form.role),
        authorizationNote: normalizeText(form.authorizationNote),
        enterpriseLoginPassword: "",
        confirmEnterpriseLoginPassword: "",
        businessDirection: normalizeText(form.businessDirection)
      }
    }
  },

  saveDraft() {
    if (this.data.submitted || this.data.pageView === "field") return

    try {
      wx.setStorageSync(MERCHANT_APPLY_FORM_DRAFT_KEY, this.buildDraftPayload())
    } catch (error) {
      console.warn("保存合作伙伴主体认证草稿失败：", error)
    }
  },

  restoreDraft() {
    let draft = null

    try {
      draft = wx.getStorageSync(MERCHANT_APPLY_FORM_DRAFT_KEY)
    } catch (error) {
      draft = null
    }

    if (!draft || !draft.form) return

    const existingEntId = normalizeText(this.data.existingEntId)
    const draftEntId = normalizeText(draft.entId)
    if (existingEntId && draftEntId && draftEntId !== existingEntId) return
    if (existingEntId && !draftEntId) return

    const draftForm = draft.form || {}
    const currentForm = this.data.form || {}
    const draftQualificationFile = this.normalizeQualificationFile(draft.qualificationFile || {})
    const currentQualificationFile = this.normalizeQualificationFile(this.data.qualificationFile || {})
    const nextQualificationFile = hasPreviewableFile(draftQualificationFile.fileID)
      ? draftQualificationFile
      : currentQualificationFile
    const restoredForm = Object.assign({}, this.data.form, {
      businessSubjectType: pickDraftText(draftForm.businessSubjectType, currentForm.businessSubjectType),
      qualificationType: pickDraftText(draftForm.qualificationType, currentForm.qualificationType),
      enterpriseName: pickDraftText(draftForm.enterpriseName, currentForm.enterpriseName),
      unifiedSocialCreditCode: pickDraftText(draftForm.unifiedSocialCreditCode, currentForm.unifiedSocialCreditCode),
      legalRepresentativeName: pickDraftText(draftForm.legalRepresentativeName, currentForm.legalRepresentativeName),
      legalRepresentativeIdNumber: "",
      legalRepresentativePhone: "",
      legalAuthorizationPassword: "",
      confirmLegalAuthorizationPassword: "",
      contactName: pickDraftText(draftForm.contactName, currentForm.contactName),
      contactPhone: pickDraftText(draftForm.contactPhone, currentForm.contactPhone),
      role: pickDraftText(draftForm.role, currentForm.role),
      authorizationNote: pickDraftText(draftForm.authorizationNote, currentForm.authorizationNote),
      enterpriseLoginPassword: "",
      confirmEnterpriseLoginPassword: "",
      businessDirection: pickDraftText(draftForm.businessDirection, currentForm.businessDirection)
    })

    this.setData({
      subjectTypeIndex: normalizePickerIndex(draft.subjectTypeIndex, this.data.subjectTypeValues, restoredForm.businessSubjectType),
      qualificationTypeIndex: normalizePickerIndex(draft.qualificationTypeIndex, this.data.qualificationTypeOptions, restoredForm.qualificationType),
      roleIndex: normalizePickerIndex(draft.roleIndex, this.data.roleValues, restoredForm.role),
      roleNoticeText: ROLE_NOTICE_TEXTS[restoredForm.role] || "",
      qualificationFile: nextQualificationFile,
      qualificationPreviewUrl: hasPreviewableFile(nextQualificationFile.fileID) ? this.data.qualificationPreviewUrl : "",
      form: restoredForm
    }, () => this.refreshQualificationPreviewUrl())
  },

  clearDraft() {
    try {
      wx.removeStorageSync(MERCHANT_APPLY_FORM_DRAFT_KEY)
    } catch (error) {
      console.warn("清理合作伙伴主体认证草稿失败：", error)
    }
  },

  async loadExistingApplication() {
    let entity = null

    try {
      entity = await merchantCloudService.getLatestMerchantEntity()
    } catch (error) {
      console.warn("读取已有合作伙伴主体认证资料失败：", error)
      entity = null
    }

    if (!entity || !normalizeText(entity.entId || entity.ent_id)) return

    const entId = normalizeText(entity.entId || entity.ent_id)
    let legacyMerchantProfile = null
    try {
      const legacyList = await merchantCloudService.getMerchantList({
        entId,
        includeLegacyFcStores: true,
        operatorFcId: pickText(entity, ["createdByFcId", "created_by_fc_id", "fcId", "fc_id"])
      })
      const currentCreditCode = pickText(entity, ["unifiedSocialCreditCode", "unified_social_credit_code"])
      legacyMerchantProfile = (Array.isArray(legacyList) ? legacyList : []).find(item => {
        const itemCreditCode = pickText(item, ["unifiedSocialCreditCode", "unified_social_credit_code"])
        return itemCreditCode && itemCreditCode === currentCreditCode
      }) || (Array.isArray(legacyList) ? legacyList : []).find(item => {
        return pickText(item, ["businessLicenseFileId", "business_license_file_id", "businessLicenseUrl", "business_license_url"])
      }) || null
    } catch (error) {
      legacyMerchantProfile = null
    }
    const viewEntity = Object.assign({}, legacyMerchantProfile || {}, entity || {})

    const subjectType = pickText(viewEntity, [
      "subjectTypeRaw",
      "subject_type_raw",
      "partnerSubjectType",
      "partner_subject_type",
      "businessSubjectType",
      "business_subject_type"
    ])
    const legacyLicenseFileId = pickText(viewEntity, [
      "businessLicenseFileId",
      "business_license_file_id",
      "businessLicenseUrl",
      "business_license_url"
    ])
    const rawQualificationType = pickText(viewEntity, [
      "qualificationType",
      "qualification_type",
      "businessLicenseType",
      "business_license_type"
    ])
    const qualificationType = this.data.qualificationTypeOptions.indexOf(rawQualificationType) !== -1
      ? rawQualificationType
      : (legacyLicenseFileId || pickText(viewEntity, ["businessLicenseType", "business_license_type"]) ? "营业执照" : "")
    const role = mapRoleForForm(pickText(viewEntity, ["roleRaw", "role_raw", "role"]))
    const qualificationFile = this.normalizeQualificationFile({
      fileID: pickText(viewEntity, [
        "qualificationFileId",
        "qualification_file_id",
        "businessLicenseFileId",
        "business_license_file_id",
        "businessLicenseUrl",
        "business_license_url"
      ]),
      cloudPath: pickText(viewEntity, ["qualificationFileCloudPath", "qualification_file_cloud_path"]),
      name: pickText(viewEntity, [
        "qualificationFileName",
        "qualification_file_name",
        "businessLicenseFileName",
        "business_license_file_name"
      ]) || "营业执照",
      size: 0,
      type: pickText(viewEntity, ["qualificationFileType", "qualification_file_type"]) || "image",
      uploadedAt: pickText(viewEntity, ["qualificationUploadedAt", "qualification_uploaded_at"])
    })
    const restoredForm = Object.assign({}, this.data.form, {
      businessSubjectType: subjectType,
      qualificationType,
      enterpriseName: pickText(viewEntity, ["enterpriseName", "enterprise_name", "businessEntityName", "business_entity_name", "shopName", "shop_name"]),
      unifiedSocialCreditCode: pickText(viewEntity, ["unifiedSocialCreditCode", "unified_social_credit_code"]),
      legalRepresentativeName: pickText(viewEntity, ["legalRepresentativeName", "legal_representative_name", "legalPersonName", "legal_person_name"]),
      legalRepresentativeIdNumber: "",
      legalRepresentativePhone: "",
      legalAuthorizationPassword: "",
      confirmLegalAuthorizationPassword: "",
      contactName: pickText(viewEntity, ["contactName", "contact_name", "qualificationContactName", "qualification_contact_name"]),
      contactPhone: pickText(viewEntity, ["contactPhone", "contact_phone", "qualificationContactPhone", "qualification_contact_phone"]),
      role,
      authorizationNote: pickText(viewEntity, ["authorizationNote", "authorization_note"]),
      enterpriseLoginPassword: "",
      confirmEnterpriseLoginPassword: "",
      businessDirection: pickText(viewEntity, [
        "cooperationDirection",
        "cooperation_direction",
        "businessDirection",
        "business_direction"
      ])
    })

    this.setData({
      existingEntId: entId,
      hasExistingApplication: true,
      subjectTypeIndex: this.data.subjectTypeValues.indexOf(restoredForm.businessSubjectType),
      qualificationTypeIndex: this.data.qualificationTypeOptions.indexOf(restoredForm.qualificationType),
      roleIndex: this.data.roleValues.indexOf(restoredForm.role),
      roleNoticeText: ROLE_NOTICE_TEXTS[restoredForm.role] || "",
      qualificationFile,
      qualificationPreviewUrl: "",
      legalRepresentativeIdMasked: pickText(viewEntity, ["legalRepresentativeIdMasked", "legal_representative_id_masked"]),
      legalRepresentativePhoneMasked: pickText(viewEntity, ["legalRepresentativePhoneMasked", "legal_representative_phone_masked"]),
      legalAuthorizationPasswordSet: !!(viewEntity.legalAuthorizationPasswordSet || viewEntity.legal_authorization_password_set),
      form: restoredForm
    }, () => this.refreshQualificationPreviewUrl())
  },

  normalizeQualificationFile(file = {}) {
    const fileID = pickText(file, [
      "fileID",
      "fileId",
      "file_id",
      "qualificationFileId",
      "qualification_file_id",
      "businessLicenseFileId",
      "business_license_file_id",
      "businessLicenseUrl",
      "business_license_url"
    ])

    return Object.assign({}, EMPTY_QUALIFICATION_FILE, {
      fileID,
      cloudPath: pickText(file, ["cloudPath", "cloud_path"]),
      name: pickText(file, ["name", "fileName", "file_name"]) || (fileID ? "资质证明" : ""),
      size: Number(file.size) || 0,
      type: pickText(file, ["type", "fileType", "file_type"]) || (fileID ? "image" : ""),
      uploadedAt: pickText(file, ["uploadedAt", "uploaded_at"])
    })
  },

  refreshQualificationPreviewUrl() {
    const fileID = normalizeText(this.data.qualificationFile && this.data.qualificationFile.fileID)
    if (isHttpFileUrl(fileID)) {
      this.setData({ qualificationPreviewUrl: fileID })
      return
    }
    if (!isCloudFileId(fileID) || !wx.cloud || typeof wx.cloud.getTempFileURL !== "function") return

    wx.cloud.getTempFileURL({
      fileList: [fileID],
      success: res => {
        const item = res && res.fileList && res.fileList[0]
        const tempFileURL = normalizeText(item && item.tempFileURL)
        if (!tempFileURL) return

        this.setData({
          qualificationPreviewUrl: tempFileURL
        })
      },
      fail: error => {
        console.warn("读取主体资质证明预览失败：", error)
      }
    })
  },

  handleRoleChange(e) {
    const roleIndex = Number(e.detail.value || 0)
    const role = this.data.roleValues[roleIndex] || ""
    const nextData = {
      roleIndex,
      roleNoticeText: ROLE_NOTICE_TEXTS[role] || "",
      "form.role": role
    }

    if (role !== RELATION_NOTE_REQUIRED_ROLE) {
      nextData["form.authorizationNote"] = ""
    }

    this.setData(nextData, () => this.saveDraft())
  },

  handleSubjectTypeChange(e) {
    const subjectTypeIndex = Number(e.detail.value || 0)
    const businessSubjectType = this.data.subjectTypeValues[subjectTypeIndex] || ""

    this.setData({
      subjectTypeIndex,
      "form.businessSubjectType": businessSubjectType
    }, () => this.saveDraft())
  },

  handleQualificationTypeChange(e) {
    const qualificationTypeIndex = Number(e.detail.value || 0)
    const qualificationType = this.data.qualificationTypeOptions[qualificationTypeIndex] || ""

    this.setData({
      qualificationTypeIndex,
      "form.qualificationType": qualificationType
    }, () => this.saveDraft())
  },

  handleQualificationUploadTap() {
    if (this.data.uploadingQualification) return

    if (wx.chooseMedia) {
      wx.chooseMedia({
        count: 1,
        mediaType: ["image"],
        sourceType: ["album", "camera"],
        sizeType: ["compressed"],
        success: res => {
          const file = (res.tempFiles && res.tempFiles[0]) || {}
          const tempFilePath = file.tempFilePath || ""
          if (!tempFilePath) return
          this.processSelectedQualificationFile({
            tempFilePath,
            name: tempFilePath.split("/").pop() || "资质证明",
            size: Number(file.size) || 0,
            type: "image"
          })
        }
      })
      return
    }

    wx.chooseImage({
      count: 1,
      sourceType: ["album", "camera"],
      sizeType: ["compressed"],
      success: res => {
        const tempFilePath = (res.tempFilePaths && res.tempFilePaths[0]) || ""
        if (!tempFilePath) return
        this.processSelectedQualificationFile({
          tempFilePath,
          name: tempFilePath.split("/").pop() || "资质证明",
          size: 0,
          type: "image"
        })
      }
    })
  },

  async processSelectedQualificationFile(file = {}) {
    if (this.data.uploadingQualification) return

    this.setData({ uploadingQualification: true })

    try {
      const preparedFile = await this.prepareQualificationImage(file)
      this.uploadQualificationFile(preparedFile)
    } catch (error) {
      console.error("处理主体资质证明图片失败：", error)
      this.setData({ uploadingQualification: false })
      wx.showToast({ title: "图片处理失败，请重试", icon: "none" })
    }
  },

  async prepareQualificationImage(file = {}) {
    const tempFilePath = normalizeText(file.tempFilePath)
    if (!tempFilePath) return file

    const originalSize = Number(file.size) || await getLocalFileSize(tempFilePath)
    if (!originalSize || originalSize <= QUALIFICATION_IMAGE_TARGET_SIZE || typeof wx.compressImage !== "function") {
      return Object.assign({}, file, { size: originalSize })
    }

    let bestFile = Object.assign({}, file, { size: originalSize })

    for (let i = 0; i < QUALIFICATION_IMAGE_COMPRESS_QUALITIES.length; i += 1) {
      const quality = QUALIFICATION_IMAGE_COMPRESS_QUALITIES[i]
      const compressedPath = await compressImageByQuality(tempFilePath, quality)
      if (!compressedPath) continue

      const compressedSize = await getLocalFileSize(compressedPath)
      if (!compressedSize) continue

      bestFile = Object.assign({}, file, {
        tempFilePath: compressedPath,
        size: compressedSize,
        compressed: true,
        compressQuality: quality
      })

      if (compressedSize <= QUALIFICATION_IMAGE_TARGET_SIZE) break
    }

    return bestFile
  },

  queueOldQualificationFileForCleanup(previousFileID, currentFileID) {
    const oldFileID = normalizeText(previousFileID)
    const newFileID = normalizeText(currentFileID)
    if (!isCloudFileId(oldFileID) || oldFileID === newFileID) return

    const list = Array.isArray(this.data.pendingDeleteQualificationFileIDs)
      ? this.data.pendingDeleteQualificationFileIDs.slice()
      : []
    if (list.indexOf(oldFileID) !== -1) return

    list.push(oldFileID)
    this.setData({ pendingDeleteQualificationFileIDs: list })
  },

  cleanupPendingQualificationFiles() {
    const rawList = Array.isArray(this.data.pendingDeleteQualificationFileIDs)
      ? this.data.pendingDeleteQualificationFileIDs
      : []
    const fileList = rawList
      .map(item => normalizeText(item))
      .filter(item => isCloudFileId(item))
      .filter((item, index, list) => list.indexOf(item) === index)

    if (!fileList.length || !wx.cloud || typeof wx.cloud.deleteFile !== "function") return

    this.setData({ pendingDeleteQualificationFileIDs: [] })
    wx.cloud.deleteFile({
      fileList,
      fail: error => {
        console.warn("清理旧主体资质证明失败：", error)
      }
    })
  },

  uploadQualificationFile(file = {}) {
    const tempFilePath = normalizeText(file.tempFilePath)
    if (!tempFilePath) return
    if (!wx.cloud || typeof wx.cloud.uploadFile !== "function") {
      this.setData({ uploadingQualification: false })
      wx.showToast({ title: "上传能力不可用", icon: "none" })
      return
    }

    const previousFileID = normalizeText(this.data.qualificationFile && this.data.qualificationFile.fileID)
    const ext = getFileExtension(tempFilePath)
    const random = Math.random().toString(36).slice(2, 8)
    const ownerId = buildUploadOwnerId()
    const cloudPath = `merchant_qualifications/${ownerId}/${Date.now()}_${random}.${ext}`

    this.setData({ uploadingQualification: true })

    wx.cloud.uploadFile({
      cloudPath,
      filePath: tempFilePath,
      success: res => {
        const fileID = normalizeText(res && res.fileID)
        if (!isCloudFileId(fileID)) {
          wx.showToast({ title: "上传失败，请重试", icon: "none" })
          return
        }

        this.setData({
          qualificationPreviewUrl: tempFilePath,
          qualificationFile: {
            fileID,
            cloudPath,
            name: normalizeText(file.name) || "资质证明",
            size: Number(file.size) || 0,
            type: normalizeText(file.type) || "image",
            uploadedAt: new Date().toISOString()
          }
        }, () => {
          this.saveDraft()
          this.queueOldQualificationFileForCleanup(previousFileID, fileID)
        })
        wx.showToast({ title: "资质证明已上传", icon: "success" })
      },
      fail: error => {
        console.error("上传主体资质证明失败：", error)
        wx.showToast({ title: "上传失败，请重试", icon: "none" })
      },
      complete: () => {
        this.setData({ uploadingQualification: false })
      }
    })
  },

  handlePreviewQualificationFile() {
    const fileID = normalizeText(this.data.qualificationFile && this.data.qualificationFile.fileID)
    if (!isCloudFileId(fileID)) return

    wx.previewImage({
      urls: [fileID],
      current: fileID
    })
  },

  handleInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return

    this.setData({
      [`form.${field}`]: e.detail.value
    }, () => this.saveDraft())
  },

  handleEditField(e) {
    const field = e.currentTarget.dataset.field
    if (!field || !EDITABLE_FIELD_LABELS[field]) return
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_apply_form/merchant_apply_form?view=field&field=${encodeURIComponent(field)}`
    })
  },

  handleFieldEditorInput(e) {
    this.setData({ editFieldValue: e.detail.value })
  },

  handleFieldEditorConfirmInput(e) {
    this.setData({ editFieldConfirmValue: e.detail.value })
  },

  handleFieldEditorLegalAuthorizationInput(e) {
    this.setData({ editFieldLegalAuthorizationValue: e.detail.value })
  },

  handleFieldEditorPickerChange(e) {
    const editFieldPickerIndex = Number(e.detail.value || 0)
    const editFieldValue = this.data.editFieldPickerOptions[editFieldPickerIndex] || ""
    this.setData({ editFieldPickerIndex, editFieldValue })
  },

  handleFieldEditorConfirm() {
    const field = this.data.editField
    let value = String(this.data.editFieldValue || "")
    if (!normalizeText(value)) {
      wx.showToast({ title: `请填写${this.data.editFieldLabel}`, icon: "none" })
      return
    }
    if (field === "enterpriseLoginPassword") {
      if (value.length < 6 || value.length > 24 || /\s/.test(value)) {
        wx.showToast({ title: "企业登录密码需为6-24位且不能包含空格", icon: "none" })
        return
      }
      if (value !== String(this.data.editFieldConfirmValue || "")) {
        wx.showToast({ title: "两次企业登录密码输入不一致", icon: "none" })
        return
      }
      const legalAuthorizationPassword = String(this.data.editFieldLegalAuthorizationValue || "")
      if (legalAuthorizationPassword.length < 6 || legalAuthorizationPassword.length > 24) {
        wx.showToast({ title: "请输入6-24位法人授权密码", icon: "none" })
        return
      }
      if (value === legalAuthorizationPassword) {
        wx.showToast({ title: "企业密码不能与法人授权密码相同", icon: "none" })
        return
      }
    }
    if (field === "legalAuthorizationPassword") {
      if (value.length < 6 || value.length > 24 || /\s/.test(value)) {
        wx.showToast({ title: "新法人授权密码需为6-24位且不能包含空格", icon: "none" })
        return
      }
      if (value !== String(this.data.editFieldConfirmValue || "")) {
        wx.showToast({ title: "两次法人授权密码输入不一致", icon: "none" })
        return
      }
      const currentPassword = String(this.data.editFieldLegalAuthorizationValue || "")
      if (currentPassword.length < 6 || currentPassword.length > 24) {
        wx.showToast({ title: "请输入当前法人授权密码", icon: "none" })
        return
      }
      if (value === currentPassword) {
        wx.showToast({ title: "新密码不能与当前密码相同", icon: "none" })
        return
      }
    }

    const pages = getCurrentPages()
    const sourcePage = pages.length > 1 ? pages[pages.length - 2] : null
    if (!sourcePage) return
    const nextData = {
      [`form.${field}`]: value,
      [`editingFields.${field}`]: false
    }
    if (field === "businessSubjectType") {
      const subjectTypeValues = sourcePage.data.subjectTypeValues || []
      value = subjectTypeValues[this.data.editFieldPickerIndex] || ""
      nextData[`form.${field}`] = value
      nextData.subjectTypeIndex = this.data.editFieldPickerIndex
    }
    if (field === "qualificationType") nextData.qualificationTypeIndex = this.data.editFieldPickerIndex
    if (field === "enterpriseLoginPassword") nextData["form.confirmEnterpriseLoginPassword"] = this.data.editFieldConfirmValue
    if (field === "enterpriseLoginPassword") nextData["form.legalAuthorizationPassword"] = this.data.editFieldLegalAuthorizationValue
    if (field === "legalAuthorizationPassword") {
      nextData["form.legalAuthorizationPassword"] = this.data.editFieldLegalAuthorizationValue
      nextData["form.newLegalAuthorizationPassword"] = value
      nextData["form.confirmLegalAuthorizationPassword"] = this.data.editFieldConfirmValue
    }
    if (field === "legalRepresentativeIdNumber") nextData.legalRepresentativeIdMasked = maskIdNumber(value)
    if (field === "legalRepresentativePhone") nextData.legalRepresentativePhoneMasked = maskPhoneNumber(value)
    sourcePage.setData(nextData, () => sourcePage.saveDraft())
    wx.navigateBack()
  },

  handleFieldBlur(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return
    if (normalizeText((this.data.form || {})[field])) {
      this.setData({ [`editingFields.${field}`]: false })
    }
  },

  handleLegalInfoTap() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_apply_form/merchant_apply_form?view=legal"
    })
  },

  applyCurrentOperatorNickname() {
    const nickname = normalizeText(
      wx.getStorageSync("guest_nickname") ||
      wx.getStorageSync("fc_nickname") ||
      wx.getStorageSync("last_personal_login_nickname")
    )
    if (nickname) this.setData({ "form.contactName": nickname })
  },

  async loadInlineOperators() {
    const entId = normalizeText(this.data.existingEntId)
    if (!entId) return
    try {
      const list = await merchantCloudService.listMerchantEntityOperators(entId)
      this.setData({
        additionalOperators: list.filter(item => item.isAdditional && item.status === "active").map(item => ({
          id: item.id,
          nickname: item.nickname,
          operatorPhone: item.phoneMasked,
          role: item.role,
          roleIndex: item.role === "admin" ? 0 : 1,
          saved: true
        }))
      })
    } catch (error) {
      console.warn("读取附加操作人失败：", error)
    }
  },

  handleAddOperatorRow() {
    const currentCount = (this.data.additionalOperators || []).length
    if (currentCount >= this.data.maxOperatorCount) {
      wx.showToast({ title: "最多添加5个操作人", icon: "none" })
      return
    }
    this.setData({
      additionalOperators: (this.data.additionalOperators || []).concat([{
        id: "",
        nickname: "",
        operatorPhone: "",
        role: "operator",
        roleIndex: 1,
        saved: false
      }])
    })
  },

  handleAdditionalOperatorInput(e) {
    const index = Number(e.currentTarget.dataset.index)
    const field = e.currentTarget.dataset.field
    if (!Number.isInteger(index) || !field) return
    this.setData({ [`additionalOperators[${index}].${field}`]: e.detail.value })
  },

  handleAdditionalOperatorRoleChange(e) {
    const index = Number(e.currentTarget.dataset.index)
    const roleIndex = Number(e.detail.value) || 0
    if (!Number.isInteger(index)) return
    this.setData({
      [`additionalOperators[${index}].roleIndex`]: roleIndex,
      [`additionalOperators[${index}].role`]: this.data.operatorRoleValues[roleIndex] || "operator"
    })
  },

  handleRemoveAdditionalOperator(e) {
    const index = Number(e.currentTarget.dataset.index)
    const list = (this.data.additionalOperators || []).slice()
    if (!Number.isInteger(index) || !list[index] || list[index].saved) return
    list.splice(index, 1)
    this.setData({ additionalOperators: list })
  },

  validateAdditionalOperators() {
    const list = this.data.additionalOperators || []
    if (list.length > this.data.maxOperatorCount) return "最多添加5个操作人"
    const pending = list.filter(item => !item.saved)
    for (let index = 0; index < pending.length; index += 1) {
      const item = pending[index]
      if (!normalizeText(item.nickname)) return `请填写第${index + 1}位操作人的个人昵称`
      if (!/^1[3-9]\d{9}$/.test(normalizeText(item.operatorPhone))) return `请填写第${index + 1}位操作人的正确手机号`
    }
    return ""
  },

  async savePendingAdditionalOperators(entId, legalAuthorizationPassword) {
    const list = this.data.additionalOperators || []
    for (let index = 0; index < list.length; index += 1) {
      const item = list[index]
      if (item.saved) continue
      const result = await merchantCloudService.addMerchantEntityOperator({
        entId,
        nickname: item.nickname,
        operatorName: item.nickname,
        operatorPhone: item.operatorPhone,
        role: item.role || "operator",
        legalAuthorizationPassword
      })
      this.setData({
        [`additionalOperators[${index}].saved`]: true,
        [`additionalOperators[${index}].id`]: normalizeText(result && result.operator && result.operator.id)
      })
    }
  },

  validateLegalInfo(form) {
    if (!String(form.legalRepresentativeName || "").trim()) return "请填写法人或经营者姓名"
    const legalRepresentativeIdNumber = String(form.legalRepresentativeIdNumber || "").trim().toUpperCase()
    if (!legalRepresentativeIdNumber && !this.data.legalRepresentativeIdMasked) return "请填写法人或经营者身份证号"
    if (legalRepresentativeIdNumber && !/^\d{17}[\dX]$/.test(legalRepresentativeIdNumber)) return "请填写正确的身份证号"
    const legalRepresentativePhone = String(form.legalRepresentativePhone || "").trim()
    if (!legalRepresentativePhone && !this.data.legalRepresentativePhoneMasked) return "请填写法人或经营者手机号"
    if (legalRepresentativePhone && !/^1[3-9]\d{9}$/.test(legalRepresentativePhone)) return "请填写正确的法人或经营者手机号"
    const shouldValidateLegalAuthorization = !this.data.hasExistingApplication || this.data.pageView === "legal"
    if (!shouldValidateLegalAuthorization) return ""
    const legalAuthorizationPassword = String(form.legalAuthorizationPassword || "")
    const confirmLegalAuthorizationPassword = String(form.confirmLegalAuthorizationPassword || "")
    if (!legalAuthorizationPassword) return this.data.legalAuthorizationPasswordSet ? "请输入法人授权密码" : "请设置法人授权密码"
    if (legalAuthorizationPassword.length < 6 || legalAuthorizationPassword.length > 24) return "法人授权密码需为6-24位"
    if (/\s/.test(legalAuthorizationPassword)) return "法人授权密码不能包含空格"
    if (!this.data.legalAuthorizationPasswordSet && legalAuthorizationPassword !== confirmLegalAuthorizationPassword) return "两次法人授权密码输入不一致"
    if (!this.data.legalAuthorizationPasswordSet && legalAuthorizationPassword === String(form.enterpriseLoginPassword || "")) return "法人授权密码不能与企业登录密码相同"
    const newLegalAuthorizationPassword = String(form.newLegalAuthorizationPassword || "")
    if (this.data.legalAuthorizationPasswordSet && newLegalAuthorizationPassword) {
      if (newLegalAuthorizationPassword.length < 6 || newLegalAuthorizationPassword.length > 24 || /\s/.test(newLegalAuthorizationPassword)) return "新法人授权密码需为6-24位且不能包含空格"
      if (newLegalAuthorizationPassword === legalAuthorizationPassword) return "新法人授权密码不能与当前密码相同"
    }
    return ""
  },

  async handleLegalInfoSave() {
    if (this.data.submitting) return
    const form = this.data.form || {}
    const errorMessage = this.validateLegalInfo(form)
    if (errorMessage) {
      wx.showToast({ title: errorMessage, icon: "none" })
      return
    }

    try {
      this.setData({ submitting: true })
      const submitForm = Object.assign({}, form, {
        subjectTypeRaw: form.businessSubjectType,
        businessSubjectType: mapSubjectTypeForSubmit(form.businessSubjectType),
        roleRaw: form.role,
        role: mapRoleForSubmit(form.role),
        qualificationFile: this.data.qualificationFile,
        relationshipInviteToken: this.relationshipInviteToken || ""
      })
      const result = await merchantCloudService.createMerchantEntity(submitForm)
      if (!result || !result.ok) throw new Error("save legal representative failed")
      this.clearDraft()
      this.setData({ submitting: false })
      wx.showToast({ title: "已保存", icon: "success" })
      setTimeout(() => wx.navigateBack({ delta: 1 }), 500)
    } catch (error) {
      this.setData({ submitting: false })
      console.error("保存法人／经营者信息失败：", error)
      wx.showToast({ title: error.message || "保存失败，请稍后重试", icon: "none" })
    }
  },

  validateForm(form) {
    if (!String(form.businessSubjectType || "").trim()) return "请选择主体类型"
    if (!String(form.qualificationType || "").trim()) return "请选择资质类型"
    if (!String(form.enterpriseName || "").trim()) return "请填写主体名称"
    const unifiedSocialCreditCode = String(form.unifiedSocialCreditCode || "").trim().toUpperCase()
    if (!unifiedSocialCreditCode) return "请填写统一社会信用代码"
    if (!/^[A-Z0-9]{18}$/.test(unifiedSocialCreditCode)) return "统一社会信用代码需为18位字母或数字"
    if (!isCloudFileId(this.data.qualificationFile && this.data.qualificationFile.fileID)) return "请先上传主体资质证明"
    const legalInfoError = this.validateLegalInfo(form)
    if (legalInfoError) return legalInfoError
    const additionalOperatorError = this.validateAdditionalOperators()
    if (additionalOperatorError) return additionalOperatorError

    const enterpriseLoginPassword = String(form.enterpriseLoginPassword || "")
    const confirmEnterpriseLoginPassword = String(form.confirmEnterpriseLoginPassword || "")
    const shouldValidatePassword = !this.data.hasExistingApplication || enterpriseLoginPassword || confirmEnterpriseLoginPassword
    if (shouldValidatePassword) {
      if (!enterpriseLoginPassword) return "请设置主体登录密码"
      if (!confirmEnterpriseLoginPassword) return "请再次输入主体登录密码"
      if (enterpriseLoginPassword.length < 6 || enterpriseLoginPassword.length > 24) return "主体登录密码需为6-24位"
      if (/\s/.test(enterpriseLoginPassword)) return "主体登录密码不能包含空格"
      if (enterpriseLoginPassword !== confirmEnterpriseLoginPassword) return "两次主体登录密码输入不一致"
    }

    return ""
  },

  async handleSubmit() {
    if (this.data.submitting || this.data.uploadingQualification) return

    const form = this.data.form || {}
    const errorMessage = this.validateForm(form)
    if (errorMessage) {
      wx.showToast({ title: errorMessage, icon: "none" })
      return
    }

    try {
      this.setData({ submitting: true })
      const submitForm = Object.assign({}, form, {
        subjectTypeRaw: form.businessSubjectType,
        businessSubjectType: mapSubjectTypeForSubmit(form.businessSubjectType),
        roleRaw: form.role,
        role: mapRoleForSubmit(form.role),
        qualificationFile: this.data.qualificationFile,
        relationshipInviteToken: this.relationshipInviteToken || ""
      })
      const result = await merchantCloudService.createMerchantEntity(submitForm)
      if (!result || !result.ok) throw new Error("create merchant entity failed")
      const resultEntId = normalizeText(result.entity && (result.entity.entId || result.entity.ent_id)) || normalizeText(this.data.existingEntId)
      await this.savePendingAdditionalOperators(resultEntId, form.legalAuthorizationPassword)

      const entitySubject = activeSubjectService.buildEntitySubject(result.entity || {})
      if (entitySubject) {
        activeSubjectService.writeActiveSubject(entitySubject)
        try {
          await activeSubjectService.writeCloudActiveSubject(entitySubject)
        } catch (cloudError) {
          console.warn("主体认证后同步企业版当前身份失败：", cloudError)
        }
        if (this.relationshipInviteToken) {
          try {
            const relationshipInviteService = require("../../../shared/services/relationship-invite-service")
            await relationshipInviteService.acceptInvite({
              token: this.relationshipInviteToken,
              targetType: "entity",
              targetId: entitySubject.entId || entitySubject.subjectId
            })
          } catch (inviteError) {
            console.warn("经营主体创建成功，但邀请关系写入失败：", inviteError)
            wx.showToast({ title: "主体已创建，请稍后重新接受邀请", icon: "none" })
          }
        }
      }
      this.cleanupPendingQualificationFiles()
      this.clearDraft()

      this.setData({
        submitted: true,
        submitting: false
      })

      wx.showModal({
        title: "您的资料已提交",
        content: "",
        showCancel: false,
        confirmText: "知道了",
        success: () => {
          wx.redirectTo({
            url: "/pkg/base/hunter_center/hunter_center?scene=self",
            fail: () => {
              wx.reLaunch({
                url: "/pkg/base/hunter_center/hunter_center?scene=self"
              })
            }
          })
        }
      })
    } catch (error) {
      this.setData({ submitting: false })
      console.error("提交合作伙伴主体资质认证失败：", error)
      wx.showToast({
        title: error.message || "提交失败，请稍后重试",
        icon: "none"
      })
    }
  },

  handleBackApply() {
    const pages = getCurrentPages()

    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      })
      return
    }

    wx.reLaunch({
      url: "/pages/register/register"
    })
  }
})
