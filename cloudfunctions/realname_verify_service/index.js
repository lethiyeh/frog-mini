const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const _ = db.command
const REALNAME_COLLECTION = "fc_realname_verifications"
const SYSTEM_COLLECTION = "fc_system"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const GUEST_PROFILES_COLLECTION = "fc_guest_profiles"
const BLOCKING_STATUSES = ["pending", "approved"]

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeIdNumber(value) {
  return normalizeText(value).replace(/\s+/g, "").toUpperCase()
}

function normalizeMobile(value) {
  return normalizeText(value).replace(/\s+/g, "")
}

function fail(code, message) {
  return {
    ok: false,
    code,
    message
  }
}

function getAccountIdentity(event = {}) {
  const fcId = normalizeText(event.fc_id || event.fcId)
  const guestId = normalizeText(event.guest_id || event.guestId)

  if (fcId) {
    return {
      accountType: "fc",
      accountId: fcId,
      accountKey: `fc:${fcId}`,
      fcId,
      guestId: ""
    }
  }

  if (guestId) {
    return {
      accountType: "guest",
      accountId: guestId,
      accountKey: `guest:${guestId}`,
      fcId: "",
      guestId
    }
  }

  return {
    accountType: "",
    accountId: "",
    accountKey: "",
    fcId: "",
    guestId: ""
  }
}

async function assertAccountOwner(identity, openid) {
  const safeOpenid = normalizeText(openid)
  if (!safeOpenid || !identity.accountKey) return false
  const collection = identity.fcId ? USER_PROFILES_COLLECTION : GUEST_PROFILES_COLLECTION
  const idField = identity.fcId ? "fc_id" : "guest_id"
  const idValue = identity.fcId || identity.guestId
  const result = await db.collection(collection)
    .where(_.and([
      { [idField]: idValue },
      _.or([{ openid: safeOpenid }, { _openid: safeOpenid }])
    ]))
    .limit(1)
    .get()
  return Array.isArray(result.data) && result.data.length > 0
}

function validateRealname(realname) {
  if (!realname) return "请输入真实姓名"
  if (realname.length < 2) return "真实姓名至少2个字"
  if (realname.length > 20) return "真实姓名最多20个字"
  return ""
}

function validateIdNumber(idNumber) {
  if (!idNumber) return "请输入身份证号"
  if (!/^\d{17}[\dX]$/.test(idNumber)) return "身份证号格式不正确"
  return ""
}

function validateMobile(mobile) {
  if (!mobile) return "请输入手机号"
  if (!/^1[3-9]\d{9}$/.test(mobile)) return "请输入正确的手机号"
  return ""
}

function buildIdNumberHash(idNumber) {
  return crypto
    .createHash("sha256")
    .update(`frogmini-realname-v1:${idNumber}`)
    .digest("hex")
}

function buildMobileHash(mobile) {
  return crypto
    .createHash("sha256")
    .update(`frogmini-mobile-v1:${mobile}`)
    .digest("hex")
}

function buildIdNumberMask(idNumber) {
  if (!idNumber || idNumber.length < 8) return idNumber
  return `${idNumber.slice(0, 4)}********${idNumber.slice(-4)}`
}

function buildMobileMask(mobile) {
  if (!mobile || mobile.length < 7) return mobile
  return `${mobile.slice(0, 3)}****${mobile.slice(-4)}`
}

function buildLockDocId(hash) {
  return `realname_id_${normalizeText(hash).slice(0, 48)}`.replace(/[^0-9a-zA-Z_-]/g, "_")
}

function getRecordOwnerKey(record = {}) {
  const fcId = normalizeText(record.fc_id || record.fcId)
  const guestId = normalizeText(record.guest_id || record.guestId)
  if (fcId) return `fc:${fcId}`
  if (guestId) return `guest:${guestId}`
  return ""
}

function isSameOwner(record = {}, identity = {}) {
  const ownerKey = getRecordOwnerKey(record)
  return !!ownerKey && ownerKey === identity.accountKey
}

function pickLatest(list) {
  return (list || []).slice().sort((a, b) => {
    const aTime = new Date(a.updated_at || a.created_at || 0).getTime()
    const bTime = new Date(b.updated_at || b.created_at || 0).getTime()
    return bTime - aTime
  })[0] || null
}

function normalizeRecord(record = {}) {
  const mobile = normalizeMobile(record.mobile || record.phone)
  const accountSecurityCompleted = record.account_security_completed === true || !!(
    normalizeText(record.realname) &&
    (
      normalizeText(record.id_number_raw) ||
      normalizeText(record.id_number_hash) ||
      normalizeText(record.id_number_masked)
    ) &&
    (
      mobile ||
      normalizeText(record.mobile_hash || record.phone_hash) ||
      normalizeText(record.mobile_masked || record.phone_masked)
    )
  )
  return {
    _id: normalizeText(record._id),
    fc_id: normalizeText(record.fc_id),
    guest_id: normalizeText(record.guest_id),
    nickname: normalizeText(record.nickname),
    realname: normalizeText(record.realname),
    id_number_raw: normalizeIdNumber(record.id_number_raw),
    id_number_masked: normalizeText(record.id_number_masked) || buildIdNumberMask(record.id_number_raw),
    mobile,
    mobile_masked: normalizeText(record.mobile_masked || record.phone_masked) || buildMobileMask(mobile),
    verify_status: normalizeText(record.verify_status),
    verify_mode: normalizeText(record.verify_mode),
    account_security_completed: accountSecurityCompleted,
    is_active: record.is_active === true,
    created_at: record.created_at || null,
    updated_at: record.updated_at || null
  }
}

function buildAccountQuery(identity) {
  if (identity.fcId) {
    return {
      fc_id: identity.fcId,
      is_active: true
    }
  }

  if (identity.guestId) {
    return {
      guest_id: identity.guestId,
      is_active: true
    }
  }

  return null
}

async function getMine(event = {}) {
  const identity = getAccountIdentity(event)
  const query = buildAccountQuery(identity)
  if (!query) return fail("MISSING_ACCOUNT_ID", "缺少当前账号身份")

  const result = await db.collection(REALNAME_COLLECTION)
    .where(query)
    .limit(20)
    .get()
  const record = pickLatest(Array.isArray(result.data) ? result.data : [])

  return {
    ok: true,
    record: record ? normalizeRecord(record) : null
  }
}

async function findDuplicateRecord({ idNumberHash, idNumber, identity, currentVerifyId }) {
  const result = await db.collection(REALNAME_COLLECTION)
    .where(_.or([
      {
        id_number_hash: idNumberHash,
        is_active: true,
        verify_status: _.in(BLOCKING_STATUSES)
      },
      {
        id_number_raw: idNumber,
        is_active: true,
        verify_status: _.in(BLOCKING_STATUSES)
      }
    ]))
    .limit(20)
    .get()

  const list = Array.isArray(result.data) ? result.data : []
  return list.find(record => {
    if (normalizeText(record._id) === currentVerifyId) return false
    return !isSameOwner(record, identity)
  }) || null
}

async function getOwnedRecord(identity, currentVerifyId) {
  if (currentVerifyId) {
    try {
      const docResult = await db.collection(REALNAME_COLLECTION).doc(currentVerifyId).get()
      const record = docResult && docResult.data
      if (record && isSameOwner(record, identity)) return record
    } catch (error) {
      // 继续按账号查询兜底。
    }
  }

  const query = buildAccountQuery(identity)
  if (!query) return null

  const result = await db.collection(REALNAME_COLLECTION)
    .where(query)
    .limit(20)
    .get()
  return pickLatest(Array.isArray(result.data) ? result.data : [])
}

function buildSafeDocId(identity) {
  return `realname_${identity.accountKey}`.replace(/[^0-9a-zA-Z_-]/g, "_")
}

async function submit(event = {}) {
  const identity = getAccountIdentity(event)
  if (!identity.accountKey) return fail("MISSING_ACCOUNT_ID", "缺少当前账号身份")

  const realname = normalizeText(event.realname)
  const idNumber = normalizeIdNumber(event.idNumber || event.id_number)
  const mobile = normalizeMobile(event.mobile || event.phone)
  const requireAccountSecurity = normalizeText(event.action) === "submitAccountSecurity" ||
    event.requireAccountSecurity === true
  const nickname = normalizeText(event.nickname)
  const currentVerifyId = normalizeText(event.currentVerifyId || event.current_verify_id)
  const wxContext = cloud.getWXContext()
  const openid = normalizeText(wxContext.OPENID)

  if (!await assertAccountOwner(identity, openid)) {
    return fail("ACCOUNT_OWNERSHIP_MISMATCH", "当前登录状态与账号不一致，请重新登录")
  }

  const realnameError = validateRealname(realname)
  if (realnameError) return fail("INVALID_REALNAME", realnameError)

  const idError = validateIdNumber(idNumber)
  if (idError) return fail("INVALID_ID_NUMBER", idError)

  if (requireAccountSecurity) {
    const mobileError = validateMobile(mobile)
    if (mobileError) return fail("INVALID_MOBILE", mobileError)
  }

  const idNumberHash = buildIdNumberHash(idNumber)
  const duplicate = await findDuplicateRecord({
    idNumberHash,
    idNumber,
    identity,
    currentVerifyId
  })
  if (duplicate) {
    return fail("ID_NUMBER_ALREADY_USED", "该身份证号已经提交实名认证，不能重复认证")
  }

  const ownedRecord = await getOwnedRecord(identity, currentVerifyId)
  const targetDocId = normalizeText(ownedRecord && ownedRecord._id) || buildSafeDocId(identity)
  const now = db.serverDate()
  const lockDocId = buildLockDocId(idNumberHash)
  const previousIdNumberHash = normalizeText(ownedRecord && ownedRecord.id_number_hash) ||
    (normalizeIdNumber(ownedRecord && ownedRecord.id_number_raw)
      ? buildIdNumberHash(normalizeIdNumber(ownedRecord.id_number_raw))
      : "")
  const previousLockDocId = previousIdNumberHash ? buildLockDocId(previousIdNumberHash) : ""
  const baseData = {
    realname,
    id_number_raw: idNumber,
    id_number_hash: idNumberHash,
    id_number_masked: buildIdNumberMask(idNumber),
    verify_status: "approved",
    verify_mode: "auto_pass_v1",
    is_active: true,
    nickname,
    account_type: identity.accountType,
    account_id: identity.accountId,
    updated_at: now
  }

  if (mobile) {
    baseData.mobile = mobile
    baseData.phone = mobile
    baseData.mobile_hash = buildMobileHash(mobile)
    baseData.phone_hash = baseData.mobile_hash
    baseData.mobile_masked = buildMobileMask(mobile)
    baseData.phone_masked = baseData.mobile_masked
  }

  if (requireAccountSecurity) {
    baseData.account_security_completed = true
    baseData.account_security_completed_at = now
  }

  if (identity.fcId) {
    baseData.fc_id = identity.fcId
    baseData.guest_id = ""
  } else {
    baseData.fc_id = ""
    baseData.guest_id = identity.guestId
  }

  const saved = await db.runTransaction(async transaction => {
    let lock = null
    try {
      const lockResult = await transaction.collection(SYSTEM_COLLECTION)
        .doc(lockDocId)
        .get()
      lock = lockResult && lockResult.data
    } catch (error) {
      lock = null
    }

    const lockOwnerKey = normalizeText(lock && lock.account_key)
    const lockVerifyId = normalizeText(lock && lock.verify_id)
    if (lockOwnerKey && lockOwnerKey !== identity.accountKey && lockVerifyId !== targetDocId) {
      const duplicateError = new Error("该身份证号已经提交实名认证，不能重复认证")
      duplicateError.code = "ID_NUMBER_ALREADY_USED"
      throw duplicateError
    }

    await transaction.collection(SYSTEM_COLLECTION)
      .doc(lockDocId)
      .set({
        data: {
          type: "realname_id_number_lock",
          account_key: identity.accountKey,
          account_type: identity.accountType,
          account_id: identity.accountId,
          fc_id: identity.fcId,
          guest_id: identity.guestId,
          verify_id: targetDocId,
          id_number_hash: idNumberHash,
          is_active: true,
          updated_at: now,
          created_at: lock && lock.created_at ? lock.created_at : now
        }
      })

    if (previousLockDocId && previousLockDocId !== lockDocId) {
      let previousLock = null
      try {
        const previousLockResult = await transaction.collection(SYSTEM_COLLECTION)
          .doc(previousLockDocId)
          .get()
        previousLock = previousLockResult && previousLockResult.data
      } catch (error) {
        previousLock = null
      }
      const isOwnedPreviousLock = normalizeText(previousLock && previousLock.account_key) === identity.accountKey &&
        normalizeText(previousLock && previousLock.verify_id) === targetDocId
      if (isOwnedPreviousLock) {
        await transaction.collection(SYSTEM_COLLECTION)
          .doc(previousLockDocId)
          .remove()
      }
    }

    const recordData = Object.assign({}, baseData, {
      _openid: openid
    })

    if (ownedRecord && normalizeText(ownedRecord._id)) {
      await transaction.collection(REALNAME_COLLECTION)
        .doc(targetDocId)
        .update({
          data: recordData
        })
    } else {
      await transaction.collection(REALNAME_COLLECTION)
        .doc(targetDocId)
        .set({
          data: Object.assign({}, recordData, {
            created_at: now
          })
        })
    }

    return Object.assign({}, ownedRecord || {}, recordData, {
      _id: targetDocId,
      created_at: ownedRecord && ownedRecord.created_at ? ownedRecord.created_at : now,
      updated_at: now
    })
  })

  return {
    ok: true,
    record: normalizeRecord(saved)
  }
}

async function submitMobile(event = {}) {
  const identity = getAccountIdentity(event)
  if (!identity.accountKey) return fail("MISSING_ACCOUNT_ID", "缺少当前账号身份")

  const wxContext = cloud.getWXContext()
  const openid = normalizeText(wxContext.OPENID)
  if (!await assertAccountOwner(identity, openid)) {
    return fail("ACCOUNT_OWNERSHIP_MISMATCH", "当前登录状态与账号不一致，请重新登录")
  }

  const mobile = normalizeMobile(event.mobile || event.phone)
  const mobileError = validateMobile(mobile)
  if (mobileError) return fail("INVALID_MOBILE", mobileError)

  const ownedRecord = await getOwnedRecord(identity, "")
  const targetDocId = normalizeText(ownedRecord && ownedRecord._id) || buildSafeDocId(identity)
  const now = db.serverDate()
  const hasRealname = !!(ownedRecord && normalizeText(ownedRecord.realname) && (
    normalizeText(ownedRecord.id_number_hash) ||
    normalizeText(ownedRecord.id_number_masked) ||
    normalizeText(ownedRecord.id_number_raw)
  ))
  const data = {
    mobile,
    phone: mobile,
    mobile_hash: buildMobileHash(mobile),
    phone_hash: buildMobileHash(mobile),
    mobile_masked: buildMobileMask(mobile),
    phone_masked: buildMobileMask(mobile),
    nickname: normalizeText(event.nickname || (ownedRecord && ownedRecord.nickname)),
    account_type: identity.accountType,
    account_id: identity.accountId,
    is_active: true,
    _openid: openid,
    account_security_completed: hasRealname,
    updated_at: now
  }
  if (hasRealname) data.account_security_completed_at = now
  if (identity.fcId) {
    data.fc_id = identity.fcId
    data.guest_id = ""
  } else {
    data.fc_id = ""
    data.guest_id = identity.guestId
  }

  if (ownedRecord && normalizeText(ownedRecord._id)) {
    await db.collection(REALNAME_COLLECTION).doc(targetDocId).update({ data })
  } else {
    await db.collection(REALNAME_COLLECTION).doc(targetDocId).set({
      data: Object.assign({}, data, { created_at: now })
    })
  }

  return {
    ok: true,
    record: normalizeRecord(Object.assign({}, ownedRecord || {}, data, { _id: targetDocId }))
  }
}

exports.main = async (event = {}) => {
  const action = normalizeText(event.action) || "getMine"

  try {
    if (action === "getMine") return await getMine(event)
    if (action === "submit" || action === "submitAccountSecurity") return await submit(event)
    if (action === "submitMobile") return await submitMobile(event)

    return fail("INVALID_ACTION", "不支持的账号安全操作")
  } catch (error) {
    console.error("[realname_verify_service] failed:", error)
    if (error && error.code === "ID_NUMBER_ALREADY_USED") {
      return fail("ID_NUMBER_ALREADY_USED", "该身份证号已经提交实名认证，不能重复认证")
    }
    return fail("SERVER_ERROR", "实名认证服务异常，请稍后再试")
  }
}
