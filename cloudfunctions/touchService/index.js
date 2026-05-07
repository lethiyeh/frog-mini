const cloud = require("wx-server-sdk");
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext();
  const mid = (event.mid || "").trim();
  const refNick = (event.refNick || "").trim();
  const from = (event.from || "share").trim();

  if (!mid || !refNick) {
    return { ok: false, code: "INVALID", message: "mid/refNick required" };
  }

  try {
    await db.collection("fc_touch_logs").add({
      data: {
        mid,
        refNick,
        from,
        visitorOpenId: OPENID,
        createdAt: db.serverDate()
      }
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, code: "DB_ERROR", message: e?.message || String(e) };
  }
};