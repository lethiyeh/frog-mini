const cloud = require("wx-server-sdk")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const BUBBLE_COLLECTION = "fc_bubbles"
const CONTENT_LIMIT = 144

function normalizeText(value) {
  return String(value || "").trim()
}

function fail(code, message) {
  return {
    ok: false,
    code,
    message
  }
}

function getTodayDateKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function normalizeColor(value, fallback) {
  const color = normalizeText(value)
  return /^#[0-9a-f]{6}$/i.test(color) ? color : fallback
}

function normalizeDisplayLines(value) {
  let lines = value
  if (typeof lines === "string") {
    try {
      lines = JSON.parse(lines)
    } catch (error) {
      lines = []
    }
  }
  if (!Array.isArray(lines)) return []

  return lines.slice(0, 9).map((line, index) => {
    const text = normalizeText(line && line.text)
    const fontSize = Number(line && line.fontSize)
    const lineHeight = Number(line && line.lineHeight)
    return {
      id: normalizeText(line && line.id) || `line_${index}`,
      text,
      fontSize: Number.isFinite(fontSize) ? fontSize : 51,
      lineHeight: Number.isFinite(lineHeight) ? lineHeight : 66
    }
  }).filter((line) => line.text)
}

function getInputCharWeight(char) {
  if (!char) return 0
  return /^[\x00-\x7F]$/.test(char) ? 1 : 2
}

function getWeightedContentLength(content) {
  return Array.from(String(content || "")).reduce((total, char) => {
    return total + getInputCharWeight(char)
  }, 0)
}

function normalizeCategory(value) {
  const category = normalizeText(value)
  if (
    category === "idea" ||
    category === "need" ||
    category === "result" ||
    category === "cooperation"
  ) return category
  return "idea"
}

function normalizeType(value, category) {
  const type = normalizeText(value)
  if (
    type === "sticker" ||
    type === "need" ||
    type === "result" ||
    type === "cooperation"
  ) return type
  return category === "idea" ? "sticker" : category
}

function normalizeBubbleType(value, type, category) {
  const bubbleType = normalizeText(value)
  if (bubbleType === "sticker" || bubbleType === "content_card") return bubbleType
  if (
    type === "need" ||
    type === "result" ||
    type === "cooperation" ||
    category === "need" ||
    category === "result" ||
    category === "cooperation"
  ) return "content_card"
  return "sticker"
}

function getEventText(event, key) {
  if (!Object.prototype.hasOwnProperty.call(event, key)) return ""
  return normalizeText(event[key])
}

function pickExtraPayload(event) {
  const keys = [
    "coverImage",
    "cover_image",
    "title",
    "needWhat",
    "needWho",
    "budgetOrExchange",
    "timeRequirement",
    "need_what",
    "need_who",
    "budget_or_exchange",
    "time_requirement",
    "finishedWhat",
    "timeUsed",
    "resultValue",
    "nextStep",
    "finished_what",
    "time_used",
    "result_value",
    "next_step",
    "doingWhat",
    "lookingFor",
    "iCanOffer",
    "needPartnerOffer",
    "cooperationWay",
    "doing_what",
    "looking_for",
    "i_can_offer",
    "need_partner_offer",
    "cooperation_way"
  ]
  return keys.reduce((payload, key) => {
    const value = getEventText(event, key)
    if (value) payload[key] = value
    return payload
  }, {})
}

function isContentRisky(result = {}) {
  const errCode = Number(result.errCode || result.errcode || 0)
  if (errCode === 87014) return true

  const payload = result.result || result
  const suggest = normalizeText(payload.suggest).toLowerCase()
  return suggest && suggest !== "pass"
}

async function checkContentSafe(content, openid) {
  if (!cloud.openapi || !cloud.openapi.security || !cloud.openapi.security.msgSecCheck) {
    return fail("CONTENT_CHECK_UNAVAILABLE", "内容安全检查暂时不可用")
  }

  try {
    const result = await cloud.openapi.security.msgSecCheck({
      content,
      version: 2,
      scene: 3,
      openid
    })

    if (isContentRisky(result)) {
      return fail("CONTENT_RISKY", "内容包含敏感信息，请调整后再发布")
    }

    return {
      ok: true
    }
  } catch (error) {
    console.error("[bubble_publish_service] content check failed:", error)
    if (isContentRisky(error)) {
      return fail("CONTENT_RISKY", "内容包含敏感信息，请调整后再发布")
    }
    return fail("CONTENT_CHECK_FAILED", "内容安全检查失败，请稍后再试")
  }
}

exports.main = async (event = {}) => {
  const openid = normalizeText(cloud.getWXContext().OPENID)
  const content = normalizeText(event.content)
  const publisherId = normalizeText(event.publisherId || event.publisher_id)
  const publisherIdType = normalizeText(event.publisherIdType || event.publisher_id_type)
  const publisherNickname = normalizeText(event.publisherNickname || event.publisher_nickname)
  const publishDateKey = normalizeText(event.publishDateKey || event.publish_date_key) || getTodayDateKey()
  const category = normalizeCategory(event.category || event.type || event.bubbleType || event.bubble_type)
  const type = normalizeType(event.type, category)
  const bubbleType = normalizeBubbleType(event.bubbleType || event.bubble_type, type, category)
  const displayLines = normalizeDisplayLines(event.displayLines || event.display_lines)

  if (!openid) return fail("NO_OPENID", "未获取到微信身份")
  if (!publisherId || !publisherIdType) return fail("NO_PUBLISHER", "缺少发布身份")
  if (!content) return fail("EMPTY_CONTENT", "先写下你的贴纸内容")
  if (getWeightedContentLength(content) > CONTENT_LIMIT) {
    return fail("CONTENT_TOO_LONG", `贴纸内容不能超过 ${CONTENT_LIMIT} 个字符`)
  }

  const safeCheck = await checkContentSafe(content, openid)
  if (!safeCheck.ok) return safeCheck

  try {
    const now = db.serverDate()
    const basePayload = {
      content,
      displayContent: normalizeText(event.displayContent || event.display_content) || content,
      displayLines,
      display_lines: displayLines,
      colorKey: normalizeColor(event.colorKey || event.color_key, "#FFF176"),
      color_key: normalizeColor(event.colorKey || event.color_key, "#FFF176"),
      textColor: normalizeColor(event.textColor || event.text_color, "#2E2E34"),
      text_color: normalizeColor(event.textColor || event.text_color, "#2E2E34"),
      pinColor: normalizeColor(event.pinColor || event.pin_color, "#25B95A"),
      pin_color: normalizeColor(event.pinColor || event.pin_color, "#25B95A"),
      publisherId,
      publisherIdType,
      publishDateKey,
      publisherNickname,
      category,
      type,
      bubbleType,
      powerCount: 0,
      viewCount: 0,
      status: "active",
      createdAt: now,
      updatedAt: now
    }
    const payload = Object.assign({}, basePayload, pickExtraPayload(event))
    const result = await db.collection(BUBBLE_COLLECTION).add({
      data: payload
    })

    return {
      ok: true,
      id: normalizeText(result._id || result.id),
      _id: normalizeText(result._id || result.id)
    }
  } catch (error) {
    console.error("[bubble_publish_service] failed:", error)
    return fail("DB_ERROR", error && error.message ? error.message : String(error))
  }
}
