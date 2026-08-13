const cloud = require("wx-server-sdk")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const NICKNAMES_COLLECTION = "fc_nicknames"

exports.main = async () => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID || ""
  const appid = wxContext.APPID || ""
  const unionid = wxContext.UNIONID || ""

  if (!openid) {
    return {
      ok: false,
      message: "未获取到 openid"
    }
  }

  const res = await db.collection(NICKNAMES_COLLECTION)
    .where({
      _openid: openid
    })
    .limit(20)
    .get()

  const list = Array.isArray(res.data) ? res.data : []
  const user = list.length === 1 ? list[0] : null

  return {
    ok: true,
    openid,
    appid,
    unionid,
    exists: !!user,
    multiple: list.length > 1,
    user: user
      ? {
          _id: user._id || "",
          fc_id: user.fc_id || "",
          guest_id: user.guest_id || "",
          identity_stage: user.identity_stage || (user.fc_id ? "opc" : "guest"),
          nickname: user.nickname || "",
          user_type: user.user_type || (user.fc_id ? "user" : "guest"),
          is_root: !!user.is_root,
          password_set: !!user.password_set,
          current_upline_id: user.current_upline_id || ""
        }
      : null
  }
}
