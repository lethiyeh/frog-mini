const activeSubjectService = require("./active-subject-service")

function normalizeText(value) {
  return String(value || "").trim()
}

function getCurrentMerchantId() {
  const subject = activeSubjectService.readActiveSubject()
  if (activeSubjectService.isEntitySubject(subject)) {
    return normalizeText(subject.entId || subject.subjectId)
  }
  if (!activeSubjectService.isStoreSubject(subject)) return ""
  return normalizeText(subject.merchantId || subject.storeId || subject.subjectId)
}

function canShowDemoNotice() {
  try {
    const info = wx.getAccountInfoSync()
    return normalizeText(info && info.miniProgram && info.miniProgram.envVersion) !== "release"
  } catch (error) {
    return true
  }
}

async function loadReferrerApplicationTodo() {
  const merchantId = getCurrentMerchantId()
  if (!merchantId) return false
  // 推荐官申请目前仅有本地测试数据，正式集合接入前禁止主动查询云端。
  return canShowDemoNotice()
}

async function loadPartnerApplicationTodo() {
  const merchantId = getCurrentMerchantId()
  if (!merchantId) return false
  // 销售合作申请目前仅有本地测试数据，正式集合接入前禁止主动查询云端。
  return canShowDemoNotice()
}

async function loadMerchantTodoSummary() {
  const [referrerApplications, partnerApplications] = await Promise.all([
    loadReferrerApplicationTodo(),
    loadPartnerApplicationTodo()
  ])
  const customerManagement = referrerApplications || partnerApplications
  return {
    referrerApplications,
    partnerApplications,
    customerManagement,
    orderPendingShipment: false,
    goodsManagement: false,
    hasAny: customerManagement
  }
}

module.exports = {
  loadMerchantTodoSummary,
  loadReferrerApplicationTodo,
  loadPartnerApplicationTodo
}
