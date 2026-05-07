const cloud = require("wx-server-sdk");
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

function mask(s) {
  if (!s) return "";
  return String(s).slice(0, 6) + "***";
}

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext();
  const nickname = (event.nickname || "").trim();

  console.log("[nicknameService] request:", { nickname, openid: mask(OPENID) });

  if (!nickname) return { ok: false, code: "INVALID" };

  // ✅ 强制写入新集合：fc_nicknames
  const ref = db.collection("fc_nicknames").doc(nickname);

  try {
    // 查是否存在
    let existed = null;
    try {
      const got = await ref.get();
      existed = got && got.data ? got.data : null;
    } catch (e) {
      existed = null;
    }

    if (existed) {
      console.log("[nicknameService] existed:", {
        nickname,
        ownerOpenId: mask(existed.ownerOpenId),
      });
      if (existed.ownerOpenId === OPENID) {
        return { ok: true, ownedBySelf: true };
      }
      return { ok: false, code: "DUPLICATE" };
    }

    // 创建占用记录
    await ref.set({
      data: {
        nickname,
        ownerOpenId: OPENID,
        createdAt: db.serverDate(),
        status: "reserved",
      },
    });

    console.log("[nicknameService] created:", { nickname, ownerOpenId: mask(OPENID) });
    return { ok: true, ownedBySelf: false };
  } catch (e) {
    console.log("[nicknameService] error:", e);
    return { ok: false, code: "DB_ERROR", message: e?.message || "unknown" };
  }
};