const merchantCloudService = require("./merchant-cloud-service")
const userStateService = require("../../shared/services/user-state-service")
const activeSubjectService = require("../../shared/services/active-subject-service")

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  const activeSubject = activeSubjectService.readActiveSubject()
  const isPartnerSubject = activeSubjectService.isEntitySubject(activeSubject) ||
    activeSubjectService.isStoreSubject(activeSubject)
  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: (!!fcId || isPartnerSubject) && !forceVisitorMode
  }
}

function showIdentityGuide(page, identity, message) {
  if (page && page.guardModalVisible) return
  if (page) page.guardModalVisible = true

  userStateService.showRegisterGuide({
    content: ""
  })

  setTimeout(() => {
    if (page) page.guardModalVisible = false
  }, 500)
}

function showMerchantRequiredGuide(page, message) {
  if (page && page.guardModalVisible) return
  if (page) page.guardModalVisible = true

  wx.showModal({
    title: "需要商户身份",
    content: message || "开通商户身份后，才能继续使用这个功能。",
    showCancel: true,
    cancelText: "先返回",
    confirmText: "去开通",
    success: res => {
      if (res.confirm) {
        wx.navigateTo({ url: "/pkgBase/pages/merchant_store_create/merchant_store_create" })
        return
      }
      wx.navigateBack()
    },
    complete: () => {
      if (page) page.guardModalVisible = false
    }
  })
}

async function ensureMerchantAccess(page, options = {}) {
  const identity = getPrivateIdentity()
  if (!identity.canUseFcIdentity) {
    if (!options.silent) showIdentityGuide(page, identity, options.identityMessage)
    return false
  }

  const profile = await merchantCloudService.getMerchantProfile()
  if (!profile) {
    if (!options.silent) showMerchantRequiredGuide(page, options.merchantMessage)
    return false
  }

  return true
}

module.exports = {
  getPrivateIdentity,
  ensureMerchantAccess
}
