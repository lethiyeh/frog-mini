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
    .limit(1)
    .get()

  const user = Array.isArray(res.data) && res.data.length > 0
    ? res.data[0]
    : null

  return {
    ok: true,
    openid,
    appid,
    unionid,
    exists: !!user,
    user: user
      ? {
          _id: user._id || "",
          fc_id: user.fc_id || "",
          nickname: user.nickname || "",
          user_type: user.user_type || "user",
          current_upline_id: user.current_upline_id || ""
        }
      : null
  }
}