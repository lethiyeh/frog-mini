const REVIEW_STATUS = {
  DRAFT: "draft",
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected"
}

const REVIEW_STATUS_TEXT = {
  draft: {
    label: "草稿",
    desc: "商品仍在编辑中，尚未提交审核。"
  },
  pending: {
    label: "待审核",
    desc: "商品已提交审核，测试期需审核通过后才允许展示。"
  },
  approved: {
    label: "已通过",
    desc: "商品审核已通过，可作为可展示商品存在。"
  },
  rejected: {
    label: "已驳回",
    desc: "商品审核未通过，请修改后重新提交审核。"
  }
}

function normalizeReviewStatus(status) {
  const text = String(status || "").trim().toLowerCase()
  if (text === "pending_review" || text === "reviewing" || text === "submitted") return REVIEW_STATUS.PENDING
  if (text === "review_failed" || text === "failed" || text === "reject" || text === "rejected") return REVIEW_STATUS.REJECTED
  return REVIEW_STATUS_TEXT[text] ? text : REVIEW_STATUS.DRAFT
}

function getReviewStatusMeta(status) {
  const safeStatus = normalizeReviewStatus(status)
  return REVIEW_STATUS_TEXT[safeStatus]
}

module.exports = {
  REVIEW_STATUS,
  REVIEW_STATUS_TEXT,
  normalizeReviewStatus,
  getReviewStatusMeta
}
