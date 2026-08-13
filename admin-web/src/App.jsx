import React, { useMemo, useState } from "react";

const DEFAULT_ADMIN_FC_ID = import.meta.env.VITE_ADMIN_DEFAULT_FC_ID || "FC-000001";
const TCB_ENV_ID = import.meta.env.VITE_TCB_ENV_ID || "";
let cachedCloudbaseApp = null;

const adminModules = [
  { key: "qualification", label: "主体认证", description: "主体认证待审核只读列表" },
  { key: "operationSlots", label: "运营位管理", description: "安排首页推荐、广告和活动展示" },
  { key: "goods", label: "商品审核", description: "商品审核工作台待接入" },
  { key: "orders", label: "订单查询", description: "订单查询工作台待接入" },
  { key: "refunds", label: "退款处理", description: "退款处理工作台待接入" },
  { key: "users", label: "商家 / 用户", description: "商家与用户查询待接入" }
];

const emptyCards = [
  {
    title: "待审核",
    count: "--",
    description: "加载后显示主体认证待审核数量",
    tone: "pending"
  },
  {
    title: "已通过",
    count: "--",
    description: "后续接入已通过主体统计",
    tone: "approved"
  },
  {
    title: "已拒绝",
    count: "--",
    description: "后续接入已拒绝主体统计",
    tone: "rejected"
  }
];

const homeCards = [
  {
    title: "推荐传播",
    text: "把商品、服务和活动整理成可分享的入口，记录每一次成交来源。",
    tone: "blue"
  },
  {
    title: "客户沉淀",
    text: "把店铺、活动、订单和评价连接起来，让一人公司不再反复从零开始。",
    tone: "green"
  },
  {
    title: "收益记录",
    text: "围绕推荐、成交和复购形成清楚账本，后续接入更完整的经营看板。",
    tone: "yellow"
  }
];

const slotTypeOptions = [
  { value: "treasure_home_banner", label: "Treasure 首页大图" },
  { value: "search_sponsor_ad", label: "搜索页广告" },
  { value: "coin_exchange_feature", label: "金币兑换推荐" },
  { value: "task_card_promotion", label: "任务卡推荐" }
];

const slotLabelOptions = ["赞助商广告", "平台精选", "挑战赛精选", "冠名合作"];
const slotTargetTypeOptions = [
  { value: "none", label: "不跳转" },
  { value: "goods", label: "打开商品" },
  { value: "store", label: "打开店铺" },
  { value: "activity", label: "打开活动" },
  { value: "topic", label: "打开专题" }
];
const slotStatusOptions = [
  { value: "draft", label: "先保存，不展示" },
  { value: "active", label: "保存后展示" },
  { value: "paused", label: "暂停展示" }
];

const defaultOperationSlotDraft = {
  slot_type: "treasure_home_banner",
  display_title: "",
  display_subtitle: "",
  label: "赞助商广告",
  image_url: "",
  target_type: "none",
  target_id: "",
  sponsor_merchant_id: "",
  status: "draft",
  priority: "1"
};

function normalizeText(value) {
  return String(value || "").trim();
}

function formatDateTime(value) {
  if (!value) return "未记录";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function getStatusText(value) {
  if (value === "pending") return "待审核";
  if (value === "approved") return "已通过";
  if (value === "rejected") return "已拒绝";
  return "未提交";
}

function displayText(value) {
  return normalizeText(value) || "未填写";
}

function getSubjectTypeText(value) {
  const type = normalizeText(value);
  if (type === "company") return "公司";
  if (type === "individual_business") return "个体工商户";
  if (type === "branch") return "分支机构";
  if (type === "other") return "其他";
  return "未填写";
}

function getLicenseTermText(item) {
  const termType = normalizeText(item && item.businessLicenseTermType);
  if (termType === "long_term") return "长期";
  if (termType === "fixed") {
    const from = normalizeText(item && item.businessLicenseValidFrom);
    const to = normalizeText(item && item.businessLicenseValidTo);
    if (from && to) return `${from} 至 ${to}`;
    if (from) return `${from} 至 未填写`;
    if (to) return `未填写 至 ${to}`;
    return "固定期限";
  }
  return "未填写";
}

function getQualificationSubmitterDisplay(item) {
  const record = item || {};
  const submitterFcId = normalizeText(record.qualificationSubmitterFcId);
  if (submitterFcId) {
    return {
      text: submitterFcId,
      isFallback: false
    };
  }

  const fallbackFcId = normalizeText(record.operatorFcId) ||
    normalizeText(record.ownerFcId) ||
    normalizeText(record.fcId);

  if (fallbackFcId) {
    return {
      text: fallbackFcId,
      isFallback: true
    };
  }

  return {
    text: "未记录",
    isFallback: false
  };
}

function getSlotStatusText(value) {
  if (value === "active") return "正在展示";
  if (value === "paused") return "已暂停";
  if (value === "draft") return "未发布";
  if (value === "expired") return "已过期";
  return "未记录";
}

function getSlotTypeText(value) {
  const option = slotTypeOptions.find((item) => item.value === value);
  return option ? option.label : value || "未记录";
}

function getSlotTargetTypeText(value) {
  const option = slotTargetTypeOptions.find((item) => item.value === value);
  return option ? option.label : value || "不跳转";
}

function isNetworkOrServiceError(error) {
  const text = `${error && (error.code || error.errorCode || error.errCode || "")} ${
    error && (error.message || error.errMsg || error.msg || "")
  }`.toLowerCase();

  return text.includes("network") ||
    text.includes("timeout") ||
    text.includes("fetch") ||
    text.includes("failed to fetch") ||
    text.includes("service unavailable") ||
    text.includes("server") ||
    text.includes("econn") ||
    text.includes("request failed");
}

function readRequestId(error) {
  return error && (
    error.requestId ||
    error.requestID ||
    error.reqId ||
    error.traceId ||
    (error.detail && (error.detail.requestId || error.detail.requestID || error.detail.reqId || error.detail.traceId)) ||
    (error.response && (error.response.requestId || error.response.requestID || error.response.reqId || error.response.traceId))
  );
}

function stringifyErrorSafely(error) {
  try {
    if (!error) return "";

    if (error instanceof Error) {
      const plainError = {};
      Object.getOwnPropertyNames(error).forEach((key) => {
        plainError[key] = error[key];
      });
      return JSON.stringify(plainError, null, 2);
    }

    return JSON.stringify(error, null, 2);
  } catch (stringifyError) {
    return String(error);
  }
}

function createQualificationDebugDetail(error) {
  if (!error) return null;

  return {
    code: error.code || error.errorCode || error.errCode || "",
    message: error.message || error.errMsg || error.msg || "",
    name: error.name || "",
    requestId: readRequestId(error) || "",
    jsonText: stringifyErrorSafely(error)
  };
}

function readCloudFunctionResult(res) {
  if (!res) return {};
  if (res.result) return res.result;
  if (res.ok || res.success || res.code || res.action || res.list) return res;
  if (res.data) return res.data;
  return res;
}

function createCloudFunctionResultError(res, fallbackMessage) {
  const result = readCloudFunctionResult(res);
  const resultError = new Error(
    result.message ||
    result.errMsg ||
    result.msg ||
    (res && (res.message || res.errMsg || res.msg)) ||
    fallbackMessage
  );

  resultError.code =
    result.code ||
    result.errorCode ||
    result.errCode ||
    (res && (res.code || res.errorCode || res.errCode)) ||
    "FUNCTION_RESULT_ERROR";
  resultError.requestId = result.requestId || result.requestID || (res && (res.requestId || res.requestID));
  resultError.detail = {
    result,
    rawResponse: res
  };

  return resultError;
}

async function createCloudbaseApp() {
  if (!TCB_ENV_ID) {
    return {
      app: null,
      error: "请先配置 VITE_TCB_ENV_ID"
    };
  }

  if (cachedCloudbaseApp) {
    return {
      app: cachedCloudbaseApp,
      error: ""
    };
  }

  try {
    const cloudbaseModule = await import("@cloudbase/js-sdk");
    const cloudbase = cloudbaseModule.default || cloudbaseModule;
    cachedCloudbaseApp = cloudbase.init({ env: TCB_ENV_ID });

    return {
      app: cachedCloudbaseApp,
      error: ""
    };
  } catch (error) {
    return {
      app: null,
      error: error && error.message ? `CloudBase 初始化失败：${error.message}` : "CloudBase 初始化失败"
    };
  }
}

async function signInCloudbaseOwner(cloudbaseClient, account, password) {
  if (!cloudbaseClient || typeof cloudbaseClient.auth !== "function") {
    throw new Error("CloudBase auth API 不可用");
  }

  const auth = cloudbaseClient.auth();
  const safeAccount = normalizeText(account);
  const loginPayload = { username: safeAccount, password };

  if (auth && typeof auth.signInWithPassword === "function") {
    const res = await auth.signInWithPassword(loginPayload);
    if (res && res.error) throw res.error;
    return res;
  }

  if (auth && typeof auth.signInWithUsernameAndPassword === "function") {
    return auth.signInWithUsernameAndPassword(safeAccount, password);
  }

  throw new Error("CloudBase 用户名密码登录 API 不可用");
}

async function fetchPendingQualifications(adminFcId, cloudbaseClient) {
  if (!cloudbaseClient) {
    throw new Error("CloudBase 初始化失败");
  }

  const res = await cloudbaseClient.callFunction({
    name: "admin_merchant_qualification",
    data: {
      action: "listPending",
      adminFcId,
      limit: 50
    }
  });

  console.log("[admin qualification raw callFunction res]", res);

  const result = readCloudFunctionResult(res);
  if (!result.ok && !result.success) {
    throw createCloudFunctionResultError(res, "云函数返回失败");
  }

  const data = result.data || {};
  return Array.isArray(data.items) ? data.items : [];
}

async function fetchLicenseTempUrl(adminFcId, fileId, cloudbaseClient) {
  if (!cloudbaseClient) {
    throw new Error("CloudBase 初始化失败");
  }

  const res = await cloudbaseClient.callFunction({
    name: "admin_merchant_qualification",
    data: {
      action: "getLicenseTempUrl",
      adminFcId,
      fileId
    }
  });

  console.log("[admin qualification license raw callFunction res]", res);

  const result = readCloudFunctionResult(res);
  if (!result.ok && !result.success) {
    throw createCloudFunctionResultError(res, "获取执照链接失败");
  }

  const data = result.data || {};
  const tempUrl = result.tempUrl || data.tempUrl;
  if (!tempUrl) {
    throw createCloudFunctionResultError(
      {
        ok: false,
        success: false,
        code: "MISSING_TEMP_URL",
        message: "云函数未返回执照临时链接",
        detail: {
          result,
          rawResponse: res
        }
      },
      "云函数未返回执照临时链接"
    );
  }

  return tempUrl;
}

async function submitQualificationReview(adminFcId, payload, cloudbaseClient) {
  if (!cloudbaseClient) {
    throw new Error("CloudBase 初始化失败");
  }

  const res = await cloudbaseClient.callFunction({
    name: "admin_merchant_qualification",
    data: {
      action: payload.action,
      adminFcId,
      merchantDocId: payload.merchantDocId,
      rejectReason: payload.rejectReason || ""
    }
  });

  console.log("[admin qualification review raw callFunction res]", res);

  const result = readCloudFunctionResult(res);
  if (!result.ok && !result.success) {
    throw createCloudFunctionResultError(res, "主体认证审核失败");
  }

  return result;
}

async function callOperationSlotsFunction(action, payload, cloudbaseClient) {
  if (!cloudbaseClient) {
    throw new Error("CloudBase 初始化失败");
  }

  const res = await cloudbaseClient.callFunction({
    name: "admin_operation_slots",
    data: {
      action,
      ...payload
    }
  });

  console.log("[admin operation slots raw callFunction res]", res);

  const result = readCloudFunctionResult(res);
  if (!result.ok && !result.success) {
    throw createCloudFunctionResultError(res, "运营位云函数返回失败");
  }

  return result;
}

async function healthCheckOperationSlots(cloudbaseClient) {
  return callOperationSlotsFunction("healthCheck", {}, cloudbaseClient);
}

async function fetchOperationSlots(adminFcId, cloudbaseClient) {
  const result = await callOperationSlotsFunction(
    "listSlots",
    {
      adminFcId,
      limit: 100
    },
    cloudbaseClient
  );

  const data = result.data || {};
  if (Array.isArray(data.items)) return data.items;
  if (Array.isArray(result.list)) return result.list;
  return [];
}

async function createOperationSlot(adminFcId, slot, cloudbaseClient) {
  return callOperationSlotsFunction(
    "createSlot",
    {
      adminFcId,
      slot
    },
    cloudbaseClient
  );
}

async function updateOperationSlotStatus(adminFcId, slotDocId, status, cloudbaseClient) {
  return callOperationSlotsFunction(
    "updateSlotStatus",
    {
      adminFcId,
      slotDocId,
      status
    },
    cloudbaseClient
  );
}

function App() {
  const [page, setPage] = useState("home");
  const [activeModule, setActiveModule] = useState("qualification");
  const [adminFcId, setAdminFcId] = useState(DEFAULT_ADMIN_FC_ID);
  const [loginAccount, setLoginAccount] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [authModalMode, setAuthModalMode] = useState("");
  const [registerMode, setRegisterMode] = useState("username");
  const [registerDraft, setRegisterDraft] = useState({
    username: "",
    fcId: "",
    password: "",
    bindingFcId: ""
  });
  const [registerSubmitted, setRegisterSubmitted] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(TCB_ENV_ID ? "当前阶段：CloudBase 只读列表" : "请先配置 VITE_TCB_ENV_ID");
  const [error, setError] = useState(TCB_ENV_ID ? "" : "请先配置 VITE_TCB_ENV_ID");
  const [qualificationDebug, setQualificationDebug] = useState(null);
  const [isQualificationDebugOpen, setIsQualificationDebugOpen] = useState(false);
  const [licenseLoadingKey, setLicenseLoadingKey] = useState("");
  const [licensePreview, setLicensePreview] = useState(null);
  const [reviewLoadingKey, setReviewLoadingKey] = useState("");
  const [approveDraft, setApproveDraft] = useState(null);
  const [rejectDraft, setRejectDraft] = useState(null);
  const [loadedAt, setLoadedAt] = useState("");
  const [operationSlots, setOperationSlots] = useState([]);
  const [operationSlotDraft, setOperationSlotDraft] = useState(defaultOperationSlotDraft);
  const [operationSlotsLoadedAt, setOperationSlotsLoadedAt] = useState("");
  const [operationSlotsLoading, setOperationSlotsLoading] = useState(false);
  const [operationSlotsSaving, setOperationSlotsSaving] = useState(false);
  const [operationSlotsActionKey, setOperationSlotsActionKey] = useState("");
  const [operationSlotsMessage, setOperationSlotsMessage] = useState("在这里安排首页推荐、广告和活动展示");
  const [operationSlotsError, setOperationSlotsError] = useState("");

  const reviewCards = useMemo(() => {
    return emptyCards.map((card) => {
      if (card.tone !== "pending") return card;
      return {
        ...card,
        count: loadedAt ? String(items.length) : "--",
        description: loadedAt ? `最近加载：${formatDateTime(loadedAt)}` : card.description
      };
    });
  }, [items.length, loadedAt]);

  const operationSlotCards = useMemo(() => {
    const activeCount = operationSlots.filter((item) => item.status === "active").length;
    const pausedCount = operationSlots.filter((item) => item.status === "paused").length;
    const draftCount = operationSlots.filter((item) => item.status === "draft").length;

    return [
      {
        title: "全部位置",
        count: operationSlotsLoadedAt ? String(operationSlots.length) : "--",
        description: operationSlotsLoadedAt ? `最近刷新：${formatDateTime(operationSlotsLoadedAt)}` : "已创建的展示内容数量",
        tone: "approved"
      },
      {
        title: "正在展示",
        count: operationSlotsLoadedAt ? String(activeCount) : "--",
        description: "用户现在可能看到的内容",
        tone: "approved"
      },
      {
        title: "已暂停",
        count: operationSlotsLoadedAt ? String(pausedCount) : "--",
        description: "暂时不展示的内容",
        tone: "rejected"
      },
      {
        title: "未发布",
        count: operationSlotsLoadedAt ? String(draftCount) : "--",
        description: "还没上线的配置",
        tone: "pending"
      }
    ];
  }, [operationSlots, operationSlotsLoadedAt]);

  function goHome() {
    setPage("home");
    setAuthModalMode("");
    setRegisterSubmitted(false);
    setError("");
    setQualificationDebug(null);
    setIsQualificationDebugOpen(false);
    setLicenseLoadingKey("");
    setLicensePreview(null);
    setReviewLoadingKey("");
    setApproveDraft(null);
    setRejectDraft(null);
    setOperationSlotsError("");
    setMessage(TCB_ENV_ID ? "当前阶段：CloudBase 只读列表" : "请先配置 VITE_TCB_ENV_ID");
  }

  function goLogin() {
    setAuthModalMode("login");
    setError("");
    setQualificationDebug(null);
    setIsQualificationDebugOpen(false);
    setLicenseLoadingKey("");
    setLicensePreview(null);
    setReviewLoadingKey("");
    setApproveDraft(null);
    setRejectDraft(null);
    setOperationSlotsError("");
  }

  function goRegister() {
    setAuthModalMode("register");
    setRegisterMode("username");
    setRegisterSubmitted(false);
    setError("");
  }

  function closeAuthModal() {
    setAuthModalMode("");
    setRegisterSubmitted(false);
    setError("");
  }

  function switchAuthModal(mode) {
    setAuthModalMode(mode);
    setRegisterSubmitted(false);
    setError("");
  }

  function switchRegisterMode(mode) {
    setRegisterMode(mode);
    setRegisterSubmitted(false);
    setError("");
  }

  function updateRegisterDraft(field, value) {
    setRegisterDraft((current) => ({
      ...current,
      [field]: value
    }));
  }

  function handleRegisterSubmit(event) {
    event.preventDefault();

    if (registerMode === "username" && (!normalizeText(registerDraft.username) || !registerDraft.password)) {
      setError("请先填写用户名和密码");
      return;
    }

    if (registerMode === "fcId" && (!normalizeText(registerDraft.fcId) || !registerDraft.password)) {
      setError("请先填写 FC-ID 和密码");
      return;
    }

    setError("");
    setRegisterSubmitted(true);
  }

  async function handleOwnerLogin(event) {
    event.preventDefault();

    if (!normalizeText(loginAccount) || !loginPassword) {
      setError("请先填写用户名 / FC-ID 和密码");
      return;
    }

    setLoginLoading(true);
    setError("");
    setMessage("正在登录开发者后台...");

    const cloudbaseState = await createCloudbaseApp();
    if (!cloudbaseState.app) {
      const nextError = cloudbaseState.error || "CloudBase 初始化失败";
      setIsLoggedIn(false);
      console.error("[admin login failed]", new Error(nextError));
      setError("登录失败，请检查网络后重试。");
      setMessage("开发者后台登录失败");
      setLoginLoading(false);
      return;
    }

    try {
      await signInCloudbaseOwner(cloudbaseState.app, loginAccount, loginPassword);
      setIsLoggedIn(true);
      setPage("admin");
      setAuthModalMode("");
      setActiveModule("qualification");
      setMessage("后台已登录，可以加载待审核列表");
      setError("");
    } catch (loginError) {
      console.error("[admin login failed]", loginError);
      setIsLoggedIn(false);
      setItems([]);
      setLoadedAt("");
      setError(isNetworkOrServiceError(loginError) ? "登录失败，请检查网络后重试。" : "账号或密码错误，请重新输入。");
      setMessage("开发者后台登录失败");
    } finally {
      setLoginLoading(false);
    }
  }

  function handleLogout() {
    setIsLoggedIn(false);
    setPage("home");
    setItems([]);
    setLoadedAt("");
    setError("");
    setQualificationDebug(null);
    setIsQualificationDebugOpen(false);
    setLicenseLoadingKey("");
    setLicensePreview(null);
    setReviewLoadingKey("");
    setApproveDraft(null);
    setRejectDraft(null);
    setOperationSlots([]);
    setOperationSlotsLoadedAt("");
    setOperationSlotDraft(defaultOperationSlotDraft);
    setOperationSlotsError("");
    setOperationSlotsMessage("在这里安排首页推荐、广告和活动展示");
    setMessage(TCB_ENV_ID ? "当前阶段：CloudBase 只读列表" : "请先配置 VITE_TCB_ENV_ID");
  }

  function updateOperationSlotDraft(field, value) {
    setOperationSlotDraft((current) => ({
      ...current,
      [field]: value
    }));
  }

  async function withOperationSlotsCloudbase(task) {
    const safeAdminFcId = normalizeText(adminFcId);

    if (!isLoggedIn) {
      setOperationSlotsError("请先登录后台。");
      setOperationSlotsMessage("请先登录后台");
      setAuthModalMode("login");
      return null;
    }

    if (!safeAdminFcId) {
      setOperationSlotsError("请先填写管理员 FC-ID");
      return null;
    }

    const cloudbaseState = await createCloudbaseApp();
    if (!cloudbaseState.app) {
      const nextError = cloudbaseState.error || "CloudBase 初始化失败";
      const initError = new Error(nextError);
      console.error("[admin operation slots failed]", initError);
      setOperationSlotsError("操作失败，请稍后重试或联系管理员。");
      setOperationSlotsMessage("连接后台失败");
      return null;
    }

    return task(safeAdminFcId, cloudbaseState.app);
  }

  async function handleOperationSlotsHealthCheck() {
    setOperationSlotsLoading(true);
    setOperationSlotsError("");
    setOperationSlotsMessage("正在测试后台连接...");

    try {
      const cloudbaseState = await createCloudbaseApp();
      if (!cloudbaseState.app) {
        throw new Error(cloudbaseState.error || "CloudBase 初始化失败");
      }

      const result = await healthCheckOperationSlots(cloudbaseState.app);
      setOperationSlotsMessage("后台连接正常，可以继续操作");
    } catch (err) {
      console.error("[admin operation slots healthCheck failed]", err);
      setOperationSlotsError("后台连接失败，请稍后重试或联系管理员。");
      setOperationSlotsMessage("后台连接失败");
    } finally {
      setOperationSlotsLoading(false);
    }
  }

  async function handleLoadOperationSlots() {
    setOperationSlotsLoading(true);
    setOperationSlotsError("");
    setOperationSlotsMessage("正在刷新列表...");

    try {
      const list = await withOperationSlotsCloudbase((safeAdminFcId, cloudbaseClient) => {
        return fetchOperationSlots(safeAdminFcId, cloudbaseClient);
      });

      if (!list) return;

      const now = new Date().toISOString();
      setOperationSlots(list);
      setOperationSlotsLoadedAt(now);
      setOperationSlotsMessage(list.length ? `已刷新 ${list.length} 条展示内容` : "当前还没有展示内容");
    } catch (err) {
      console.error("[admin operation slots list failed]", err);
      setOperationSlots([]);
      setOperationSlotsLoadedAt("");
      setOperationSlotsError("列表刷新失败，请稍后重试或联系管理员。");
      setOperationSlotsMessage("列表刷新失败");
    } finally {
      setOperationSlotsLoading(false);
    }
  }

  async function handleCreateOperationSlot(event) {
    event.preventDefault();

    const safeTitle = normalizeText(operationSlotDraft.display_title);
    if (!safeTitle) {
      setOperationSlotsError("请先填写用户看到的标题");
      return;
    }

    setOperationSlotsSaving(true);
    setOperationSlotsError("");
    setOperationSlotsMessage("正在保存...");

    const slotPayload = {
      ...operationSlotDraft,
      slot_title: safeTitle,
      display_title: safeTitle,
      display_subtitle: normalizeText(operationSlotDraft.display_subtitle),
      image_url: normalizeText(operationSlotDraft.image_url),
      target_id: normalizeText(operationSlotDraft.target_id),
      sponsor_merchant_id: normalizeText(operationSlotDraft.sponsor_merchant_id),
      priority: Number(operationSlotDraft.priority || 1)
    };

    try {
      const result = await withOperationSlotsCloudbase((safeAdminFcId, cloudbaseClient) => {
        return createOperationSlot(safeAdminFcId, slotPayload, cloudbaseClient);
      });

      if (!result) return;

      setOperationSlotDraft(defaultOperationSlotDraft);
      setOperationSlotsMessage("已保存，正在刷新列表...");
      await handleLoadOperationSlots();
    } catch (err) {
      console.error("[admin operation slots create failed]", err);
      setOperationSlotsError("保存失败，请稍后重试或联系管理员。");
      setOperationSlotsMessage("保存失败");
    } finally {
      setOperationSlotsSaving(false);
    }
  }

  async function handleUpdateOperationSlotStatus(item, status) {
    const slotDocId = normalizeText(item && item.slotDocId);
    if (!slotDocId) {
      setOperationSlotsError("操作失败，缺少这条内容的记录 ID。");
      return;
    }

    if (status !== "active" && status !== "paused") {
      setOperationSlotsError("这里只能把内容设为展示中或暂停。");
      return;
    }

    const actionKey = `${status}:${slotDocId}`;
    setOperationSlotsActionKey(actionKey);
    setOperationSlotsError("");
    setOperationSlotsMessage(status === "active" ? "正在设为展示中..." : "正在暂停展示...");

    try {
      const result = await withOperationSlotsCloudbase((safeAdminFcId, cloudbaseClient) => {
        return updateOperationSlotStatus(safeAdminFcId, slotDocId, status, cloudbaseClient);
      });

      if (!result) return;

      setOperationSlotsMessage("状态已更新，正在刷新列表...");
      await handleLoadOperationSlots();
    } catch (err) {
      console.error("[admin operation slots status failed]", err);
      setOperationSlotsError("状态更新失败，请稍后重试或联系管理员。");
      setOperationSlotsMessage("状态更新失败");
    } finally {
      setOperationSlotsActionKey("");
    }
  }

  async function handleLoadPending() {
    const safeAdminFcId = normalizeText(adminFcId);
    if (!safeAdminFcId) {
      setError("请先填写管理员 FC-ID");
      setQualificationDebug(null);
      setIsQualificationDebugOpen(false);
      return;
    }

    if (!isLoggedIn) {
      setError("请先登录后台。");
      setQualificationDebug(null);
      setIsQualificationDebugOpen(false);
      setMessage("请先登录后台");
      setAuthModalMode("login");
      return;
    }

    setLoading(true);
    setError("");
    setQualificationDebug(null);
    setIsQualificationDebugOpen(false);
    setMessage("正在连接 CloudBase...");

    const cloudbaseState = await createCloudbaseApp();
    if (!cloudbaseState.app) {
      const nextError = cloudbaseState.error || "CloudBase 初始化失败";
      const initError = new Error(nextError);
      console.error("[admin qualification load failed]", initError);
      setItems([]);
      setLoadedAt("");
      setError("加载失败，请稍后重试或联系管理员。");
      setQualificationDebug(createQualificationDebugDetail(initError));
      setMessage("读取失败");
      setLoading(false);
      return;
    }

    setMessage("正在读取待审核主体认证...");

    try {
      const list = await fetchPendingQualifications(safeAdminFcId, cloudbaseState.app);
      const now = new Date().toISOString();

      setItems(list);
      setLoadedAt(now);
      setQualificationDebug(null);
      setIsQualificationDebugOpen(false);
      setMessage(list.length ? `已加载 ${list.length} 条待审核记录` : "当前没有待审核主体认证");
    } catch (err) {
      console.error("[admin qualification load failed]", err);
      setItems([]);
      setLoadedAt("");
      setError("加载失败，请稍后重试或联系管理员。");
      setQualificationDebug(createQualificationDebugDetail(err));
      setMessage("读取失败");
    } finally {
      setLoading(false);
    }
  }

  async function handleViewLicense(item) {
    const fileId = normalizeText(item && (item.businessLicenseFileId || item.businessLicenseUrl));
    const safeAdminFcId = normalizeText(adminFcId);
    const licenseKey = normalizeText(item && (item.merchantDocId || item.merchantId || item.storeId || fileId));

    if (!isLoggedIn) {
      setError("请先登录后台。");
      setQualificationDebug(null);
      setIsQualificationDebugOpen(false);
      setMessage("请先登录后台");
      setAuthModalMode("login");
      return;
    }

    if (!safeAdminFcId) {
      setError("请先填写管理员 FC-ID");
      setQualificationDebug(null);
      setIsQualificationDebugOpen(false);
      return;
    }

    if (!fileId || !fileId.startsWith("cloud://")) {
      setError("查看执照失败，请稍后重试或联系管理员。");
      setQualificationDebug(createQualificationDebugDetail(new Error("执照文件地址无效或暂不支持打开")));
      setIsQualificationDebugOpen(false);
      return;
    }

    setLicenseLoadingKey(licenseKey || fileId);
    setError("");
    setQualificationDebug(null);
    setIsQualificationDebugOpen(false);
    setMessage("正在获取执照临时链接...");

    const cloudbaseState = await createCloudbaseApp();
    if (!cloudbaseState.app) {
      const nextError = cloudbaseState.error || "CloudBase 初始化失败";
      const initError = new Error(nextError);
      console.error("[admin qualification license open failed]", initError);
      setError("查看执照失败，请稍后重试或联系管理员。");
      setQualificationDebug(createQualificationDebugDetail(initError));
      setMessage("查看执照失败");
      setLicenseLoadingKey("");
      return;
    }

    try {
      const tempUrl = await fetchLicenseTempUrl(safeAdminFcId, fileId, cloudbaseState.app);

      setLicensePreview({
        url: tempUrl,
        title: (item && (item.businessEntityName || item.shopName)) || "营业执照"
      });
      setMessage("已打开营业执照预览");
    } catch (err) {
      console.error("[admin qualification license open failed]", err);
      setError("查看执照失败，请稍后重试或联系管理员。");
      setQualificationDebug(createQualificationDebugDetail(err));
      setMessage("查看执照失败");
    } finally {
      setLicenseLoadingKey("");
    }
  }

  function closeLicensePreview() {
    setLicensePreview(null);
  }

  async function handleReviewQualification(item, action, rejectReason = "") {
    const merchantDocId = normalizeText(item && item.merchantDocId);
    const safeAdminFcId = normalizeText(adminFcId);
    const loadingKey = `${action}:${merchantDocId}`;

    if (!merchantDocId) {
      setError("审核失败，缺少主体认证记录 ID。");
      return;
    }

    if (!isLoggedIn) {
      setError("请先登录后台。");
      setMessage("请先登录后台");
      setAuthModalMode("login");
      return;
    }

    if (!safeAdminFcId) {
      setError("请先填写管理员 FC-ID");
      return;
    }

    if (action === "reject" && !normalizeText(rejectReason)) {
      setError("请先填写拒绝原因。");
      return;
    }

    setReviewLoadingKey(loadingKey);
    setError("");
    setQualificationDebug(null);
    setIsQualificationDebugOpen(false);
    setMessage(action === "approve" ? "正在通过主体认证..." : "正在拒绝主体认证...");

    const cloudbaseState = await createCloudbaseApp();
    if (!cloudbaseState.app) {
      const nextError = cloudbaseState.error || "CloudBase 初始化失败";
      const initError = new Error(nextError);
      console.error("[admin qualification review failed]", initError);
      setError("审核失败，请稍后重试或联系管理员。");
      setQualificationDebug(createQualificationDebugDetail(initError));
      setMessage("审核失败");
      setReviewLoadingKey("");
      return;
    }

    try {
      await submitQualificationReview(
        safeAdminFcId,
        {
          action,
          merchantDocId,
          rejectReason
        },
        cloudbaseState.app
      );
      setApproveDraft(null);
      setRejectDraft(null);
      setMessage(action === "approve" ? "主体认证已通过，正在刷新列表..." : "主体认证已拒绝，正在刷新列表...");
      await handleLoadPending();
    } catch (err) {
      console.error("[admin qualification review failed]", err);
      setError("审核失败，请稍后重试或联系管理员。");
      setQualificationDebug(createQualificationDebugDetail(err));
      setMessage("审核失败");
    } finally {
      setReviewLoadingKey("");
    }
  }

  function openApproveDraft(item) {
    setApproveDraft({ item });
    setError("");
    setQualificationDebug(null);
    setIsQualificationDebugOpen(false);
  }

  function closeApproveDraft() {
    setApproveDraft(null);
  }

  function openRejectDraft(item) {
    setRejectDraft({
      item,
      reason: ""
    });
    setError("");
    setQualificationDebug(null);
    setIsQualificationDebugOpen(false);
  }

  function closeRejectDraft() {
    setRejectDraft(null);
  }

  function renderLoginModal() {
    return (
      <form className="auth-card auth-card--login" onSubmit={handleOwnerLogin}>
        <button className="auth-close" type="button" onClick={closeAuthModal} aria-label="关闭登录弹窗">
          ×
        </button>
        <div className="auth-logo">Frog Comm</div>
        <h2>欢迎回来</h2>

        <label className="auth-field">
          <input
            value={loginAccount}
            onChange={(event) => setLoginAccount(event.target.value)}
            placeholder="用户名 / FC-ID"
            autoComplete="username"
          />
        </label>
        <label className="auth-field auth-field--password">
          <input
            value={loginPassword}
            onChange={(event) => setLoginPassword(event.target.value)}
            placeholder="密码"
            type="password"
            autoComplete="current-password"
          />
        </label>

        {error ? <div className="alert alert--error">{error}</div> : null}

        <button className="auth-submit" type="submit" disabled={loginLoading}>
          {loginLoading ? "登录中..." : "登录"}
        </button>
        <button className="auth-link" type="button">
          忘记密码了吗？
        </button>
        <p className="auth-switch">
          还没有账号？
          <button type="button" onClick={() => switchAuthModal("register")}>
            注册
          </button>
        </p>
      </form>
    );
  }

  function renderRegisterModal() {
    return (
      <section className="auth-split-card" aria-label="注册加入 Frog Comm">
        <button className="auth-close auth-close--split" type="button" onClick={closeAuthModal} aria-label="关闭注册弹窗">
          ×
        </button>
        <form className="auth-split-card__form" onSubmit={handleRegisterSubmit}>
          <div className="auth-logo">Frog Comm</div>
          <h2>创建账号</h2>

          <div className="auth-social-row" aria-label="注册方式">
            <button
              className={`auth-social ${registerMode === "username" ? "auth-social--active" : ""}`}
              type="button"
              onClick={() => switchRegisterMode("username")}
            >
              用户名注册
            </button>
            <button
              className={`auth-social ${registerMode === "fcId" ? "auth-social--active" : ""}`}
              type="button"
              onClick={() => switchRegisterMode("fcId")}
            >
              FC-ID 注册
            </button>
          </div>

          {registerMode === "username" ? (
            <label className="auth-field">
              <input
                value={registerDraft.username}
                onChange={(event) => updateRegisterDraft("username", event.target.value)}
                placeholder="用户名"
                autoComplete="username"
              />
            </label>
          ) : (
            <label className="auth-field">
              <input
                value={registerDraft.fcId}
                onChange={(event) => updateRegisterDraft("fcId", event.target.value)}
                placeholder="FC-ID"
                autoComplete="username"
              />
            </label>
          )}
          <label className="auth-field">
            <input
              value={registerDraft.password}
              onChange={(event) => updateRegisterDraft("password", event.target.value)}
              placeholder="密码"
              type="password"
              autoComplete="new-password"
            />
          </label>
          {registerMode === "username" ? (
            <label className="auth-field">
              <input
                value={registerDraft.bindingFcId}
                onChange={(event) => updateRegisterDraft("bindingFcId", event.target.value)}
                placeholder="绑定 FC-ID（选填）"
                autoComplete="off"
              />
            </label>
          ) : null}

          {error ? <div className="alert alert--error">{error}</div> : null}
          {registerSubmitted ? (
            <div className="alert alert--success">
              {registerMode === "username" ? "用户名账号已提交注册。" : "FC-ID 账号已提交注册。"}
            </div>
          ) : null}

          <button className="auth-submit" type="submit">
            注册
          </button>
          <p className="auth-terms">
            点击“注册”，即表示你同意我们的使用条款和账号规则。我们的隐私政策解释了我们如何处理你的个人数据以及你享有的权利。
          </p>
          <p className="auth-switch">
            已有账号？
            <button type="button" onClick={() => switchAuthModal("login")}>
              登录
            </button>
          </p>
        </form>
      </section>
    );
  }

  function renderAuthModal() {
    if (!authModalMode) return null;

    return (
      <div className="auth-modal" role="dialog" aria-modal="true" aria-label={authModalMode === "login" ? "登录" : "注册"}>
        <button className="auth-backdrop" type="button" onClick={closeAuthModal} aria-label="关闭弹窗" />
        <div className="auth-modal__panel">
          {authModalMode === "login" ? renderLoginModal() : renderRegisterModal()}
        </div>
      </div>
    );
  }

  function renderHomePage() {
    return (
      <main className="site-shell">
        <header className="site-nav">
          <button className="brand-lockup" type="button" onClick={goHome}>
            <span>Frog Comm</span>
          </button>
          <nav className="site-menu" aria-label="公开页面导航">
            <a href="#challenge">挑战赛</a>
            <a href="#cocreate">合作共创</a>
            <button className="site-menu-button" type="button" onClick={goLogin}>
              后台管理
            </button>
          </nav>
          <div className="site-actions">
            <button className="ghost-action" type="button" onClick={goLogin}>
              登录
            </button>
            <button className="primary-action" type="button" onClick={goRegister}>
              注册
            </button>
          </div>
        </header>

        <section className="hero-section" id="challenge">
          <p className="eyebrow">Frog Mini</p>
          <h1>
            一人公司挑战赛，帮你把<span className="title-accent">推荐</span>变成生意闭环
          </h1>
          <p className="hero-lede">
            帮助一人公司、自由职业者和小团队完成推荐、成交、客户和收益闭环。
          </p>
          <div className="hero-actions">
            <button className="primary-action primary-action--large" type="button">
              了解挑战赛
            </button>
            <button className="secondary-action" type="button">
              合作共创
            </button>
          </div>
        </section>

        <section className="product-stage" aria-label="Frog Mini 运营闭环示意">
          <div className="stage-board">
            <div className="stage-column stage-column--left">
              <span>发现商品</span>
              <span>发布活动</span>
              <span>内容推荐</span>
            </div>
            <div className="stage-flow">
              <div className="flow-card flow-card--wide">一人公司挑战赛</div>
              <div className="flow-grid">
                <span>推荐</span>
                <span>成交</span>
                <span>客户</span>
                <span>收益</span>
              </div>
              <div className="flow-command">
                <span>把一次分享，变成可追踪的经营记录。</span>
                <button className="stage-button" type="button" onClick={goLogin}>
                  进入后台
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="proof-strip" aria-label="适用对象">
          <span>一人公司</span>
          <span>自由职业者</span>
          <span>AI 创业者</span>
          <span>本地合作商家</span>
          <span>小团队</span>
        </section>

        <section className="quote-section" id="workflow">
          <p>
            “最好的后台不是让人感觉功能很多，而是把推荐、成交和客户关系整理成一条清楚的路。”
          </p>
        </section>

        <section className="feature-section" id="cocreate">
          <div>
            <p className="eyebrow">Co-create</p>
            <h2>连接商家、运营伙伴和共创者，一起把推荐变成生意闭环。</h2>
          </div>
          <div className="home-card-grid" aria-label="Frog Mini 说明">
            {homeCards.map((card) => (
              <article className={`home-card home-card--${card.tone}`} key={card.title}>
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="admin-entry" id="join">
          <div>
            <p className="eyebrow">Join Frog Comm</p>
            <h2>后台管理统一入口，登录后按身份进入对应后台。</h2>
          </div>
          <div className="admin-entry__actions">
            <button className="primary-action primary-action--large" type="button" onClick={goLogin}>
              登录
            </button>
            <button className="secondary-action secondary-action--large" type="button" onClick={goRegister}>
              注册加入
            </button>
          </div>
        </section>
        {renderAuthModal()}
      </main>
    );
  }

  function renderLoginPage() {
    return (
      <main className="login-page">
        <header className="site-nav site-nav--login">
          <button className="brand-lockup" type="button" onClick={goHome}>
            <span>Frog Comm</span>
          </button>
          <button className="ghost-action" type="button" onClick={goHome}>
            返回首页
          </button>
        </header>

        <section className="login-panel" aria-label="后台登录">
          <p className="eyebrow">Admin Portal</p>
          <h1>
            开发者后台<span className="title-accent title-accent--admin">登录</span>
          </h1>
          <p className="login-note">仅限 Frog Mini 平台 Owner 和授权管理员使用。</p>

          <form className="stack-form" onSubmit={handleOwnerLogin}>
            <label className="field">
              <span>用户名 / FC-ID</span>
              <input
                value={loginAccount}
                onChange={(event) => setLoginAccount(event.target.value)}
                placeholder="lethin 或 FC-000001"
                autoComplete="username"
              />
            </label>
            <label className="field">
              <span>密码</span>
              <input
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
                placeholder="请输入后台密码"
                type="password"
                autoComplete="current-password"
              />
            </label>

            {error ? <div className="alert alert--error">{error}</div> : null}

            <div className="form-actions">
              <button className="primary-action primary-action--large" type="submit" disabled={loginLoading}>
                {loginLoading ? "登录中..." : "登录后台"}
              </button>
              <button className="secondary-action" type="button" onClick={goHome}>
                返回首页
              </button>
            </div>
          </form>
        </section>
      </main>
    );
  }

  function renderPendingList() {
    return items.length ? (
      <div className="review-list" aria-label="待审核主体认证列表">
        {items.map((item) => (
          <article className="review-card" key={item._id || item.merchantId || item.storeId}>
            <div className="review-card__main">
              <div className="review-card__title-row">
                <h3>{item.businessEntityName || item.shopName || "未命名主体"}</h3>
                <span className="status-badge">{getStatusText(item.merchantQualificationStatus)}</span>
              </div>
              <dl className="review-meta">
                <div>
                  <dt>店铺</dt>
                  <dd>{item.shopName || "未填写"}</dd>
                </div>
                <div>
                  <dt>店铺 ID</dt>
                  <dd>{item.storeId || item.merchantId || "未记录"}</dd>
                </div>
                <div>
                  <dt>操作者</dt>
                  <dd>{item.operatorFcId || item.ownerFcId || "未记录"}</dd>
                </div>
                <div>
                  <dt>主体类型</dt>
                  <dd>{getSubjectTypeText(item.businessSubjectType)}</dd>
                </div>
                <div>
                  <dt>统一社会信用代码</dt>
                  <dd>{displayText(item.unifiedSocialCreditCode)}</dd>
                </div>
                <div>
                  <dt>法人 / 经营者</dt>
                  <dd>{displayText(item.legalPersonName)}</dd>
                </div>
                <div>
                  <dt>提交时间</dt>
                  <dd>{formatDateTime(item.qualificationSubmittedAt)}</dd>
                </div>
              </dl>

              <div className="qualification-detail-grid" aria-label="主体认证完整材料">
                <section className="qualification-detail-group">
                  <h4>主体信息</h4>
                  <dl>
                    <div>
                      <dt>主体名称</dt>
                      <dd>{displayText(item.businessEntityName)}</dd>
                    </div>
                    <div>
                      <dt>标准主体类型</dt>
                      <dd>{getSubjectTypeText(item.businessSubjectType)}</dd>
                    </div>
                    <div>
                      <dt>注册地址 / 经营场所</dt>
                      <dd>
                        {[item.businessRegisteredCity, item.businessRegisteredAddress]
                          .map(displayText)
                          .filter((value) => value !== "未填写")
                          .join(" ") || "未填写"}
                      </dd>
                    </div>
                    <div>
                      <dt>成立 / 注册日期</dt>
                      <dd>{displayText(item.businessEstablishedDate)}</dd>
                    </div>
                  </dl>
                </section>

                <section className="qualification-detail-group qualification-detail-group--wide">
                  <h4>经营信息</h4>
                  <dl>
                    <div>
                      <dt>经营范围</dt>
                      <dd>{displayText(item.businessScope)}</dd>
                    </div>
                    <div>
                      <dt>营业期限</dt>
                      <dd>{getLicenseTermText(item)}</dd>
                    </div>
                  </dl>
                </section>

                <section className="qualification-detail-group">
                  <h4>联系人信息</h4>
                  <dl>
                    <div>
                      <dt>联系人姓名</dt>
                      <dd>{displayText(item.qualificationContactName)}</dd>
                    </div>
                    <div>
                      <dt>联系人手机号</dt>
                      <dd>{displayText(item.qualificationContactPhone)}</dd>
                    </div>
                    <div>
                      <dt>联系人微信</dt>
                      <dd>{displayText(item.qualificationContactWechat)}</dd>
                    </div>
                  </dl>
                </section>

                <section className="qualification-detail-group">
                  <h4>提交记录</h4>
                  <dl>
                    <div>
                      <dt>提交人 FC-ID</dt>
                      <dd>
                        {getQualificationSubmitterDisplay(item).text}
                        {getQualificationSubmitterDisplay(item).isFallback ? "（历史记录参考）" : ""}
                      </dd>
                    </div>
                    <div>
                      <dt>提交时间</dt>
                      <dd>{formatDateTime(item.qualificationSubmittedAt)}</dd>
                    </div>
                  </dl>
                </section>
              </div>
            </div>
            <div className="review-actions">
              <button
                className={`license-link ${item.businessLicenseUrl ? "" : "license-link--disabled"}`}
                type="button"
                onClick={() => handleViewLicense(item)}
                disabled={!item.businessLicenseUrl || licenseLoadingKey === (item.merchantDocId || item.merchantId || item.storeId || item.businessLicenseUrl)}
              >
                {licenseLoadingKey === (item.merchantDocId || item.merchantId || item.storeId || item.businessLicenseUrl)
                  ? "打开中..."
                  : "查看执照"}
              </button>
              <button
                className="review-action review-action--approve"
                type="button"
                onClick={() => openApproveDraft(item)}
                disabled={Boolean(reviewLoadingKey)}
              >
                {reviewLoadingKey === `approve:${item.merchantDocId}` ? "处理中..." : "通过"}
              </button>
              <button
                className="review-action review-action--reject"
                type="button"
                onClick={() => openRejectDraft(item)}
                disabled={Boolean(reviewLoadingKey)}
              >
                拒绝
              </button>
            </div>
          </article>
        ))}
      </div>
    ) : (
      <div className="empty-state">
        <span className="empty-icon">FC</span>
        <h3>{loadedAt ? "暂无待审核记录" : "等待加载审核数据"}</h3>
        <p>加载后可查看营业执照，并对待审核主体执行通过或拒绝。</p>
      </div>
    );
  }

  function renderQualificationModule() {
    return (
      <>
        <section className="status-grid" aria-label="主体认证审核状态">
          {reviewCards.map((card) => (
            <article className={`status-card status-card--${card.tone}`} key={card.title}>
              <span className="status-label">{card.title}</span>
              <strong>{card.count}</strong>
              <p>{card.description}</p>
            </article>
          ))}
        </section>

        <section className="panel" id="qualification">
          <div className="panel-header">
            <div>
              <h2>主体认证审核</h2>
              <p>只读查看 `fc_merchants` 中的主体认证待审核记录。</p>
            </div>
          </div>

          <div className="toolbar" aria-label="主体认证审核查询">
            <label className="field">
              <span>管理员 FC-ID</span>
              <input
                value={adminFcId}
                onChange={(event) => setAdminFcId(event.target.value)}
                placeholder="FC-000001"
                autoComplete="off"
              />
            </label>
            <button className="primary-action" type="button" onClick={handleLoadPending} disabled={loading}>
              {loading ? "加载中..." : "加载待审核列表"}
            </button>
          </div>

          {error ? (
            <div className="qualification-error">
              <div className="alert alert--error">{error}</div>
              {qualificationDebug ? (
                <div className="dev-debug">
                  <button
                    className="dev-debug__toggle"
                    type="button"
                    onClick={() => setIsQualificationDebugOpen((current) => !current)}
                  >
                    {isQualificationDebugOpen ? "收起开发错误详情" : "查看开发错误详情"}
                  </button>
                  {isQualificationDebugOpen ? (
                    <div className="dev-debug__panel" aria-label="主体认证加载失败开发错误详情">
                      <dl className="dev-debug__fields">
                        <div>
                          <dt>error.code</dt>
                          <dd>{qualificationDebug.code || "未提供"}</dd>
                        </div>
                        <div>
                          <dt>error.message</dt>
                          <dd>{qualificationDebug.message || "未提供"}</dd>
                        </div>
                        <div>
                          <dt>error.name</dt>
                          <dd>{qualificationDebug.name || "未提供"}</dd>
                        </div>
                        <div>
                          <dt>requestId</dt>
                          <dd>{qualificationDebug.requestId || "未提供"}</dd>
                        </div>
                      </dl>
                      <pre>{qualificationDebug.jsonText || "无法序列化错误对象"}</pre>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
          {renderPendingList()}
          {licensePreview ? (
            <div className="license-preview" role="dialog" aria-modal="true" aria-label="营业执照预览">
              <div className="license-preview__backdrop" onClick={closeLicensePreview} />
              <div className="license-preview__panel">
                <div className="license-preview__header">
                  <div>
                    <span>营业执照预览</span>
                    <strong>{licensePreview.title}</strong>
                  </div>
                  <button className="license-preview__close" type="button" onClick={closeLicensePreview}>
                    关闭
                  </button>
                </div>
                <div className="license-preview__body">
                  <img
                    src={licensePreview.url}
                    alt={`${licensePreview.title}营业执照`}
                    onError={() => setError("执照图片加载失败，请稍后重试或联系管理员。")}
                  />
                </div>
              </div>
            </div>
          ) : null}
          {approveDraft ? (
            <div className="review-dialog" role="dialog" aria-modal="true" aria-label="通过主体认证">
              <div className="review-dialog__backdrop" onClick={closeApproveDraft} />
              <form
                className="review-dialog__panel review-dialog__panel--approve"
                onSubmit={(event) => {
                  event.preventDefault();
                  handleReviewQualification(approveDraft.item, "approve");
                }}
              >
                <span className="review-dialog__badge review-dialog__badge--approve">通过审核</span>
                <h3>确认通过主体认证</h3>
                <p className="review-dialog__name">
                  {approveDraft.item.businessEntityName || approveDraft.item.shopName || "未命名主体"}
                </p>
                <dl className="review-dialog__summary">
                  <div>
                    <dt>店铺</dt>
                    <dd>{approveDraft.item.shopName || "未填写"}</dd>
                  </div>
                  <div>
                    <dt>统一社会信用代码</dt>
                    <dd>{approveDraft.item.unifiedSocialCreditCode || "未填写"}</dd>
                  </div>
                  <div>
                    <dt>法人 / 经营者</dt>
                    <dd>{approveDraft.item.legalPersonName || "未填写"}</dd>
                  </div>
                </dl>
                <p className="review-dialog__hint">
                  通过后，该主体将从待审核列表移出，并写入已通过状态。
                </p>
                <div className="review-dialog__actions">
                  <button className="secondary-action" type="button" onClick={closeApproveDraft}>
                    再看一下
                  </button>
                  <button
                    className="review-action review-action--approve"
                    type="submit"
                    disabled={Boolean(reviewLoadingKey)}
                  >
                    {reviewLoadingKey === `approve:${approveDraft.item.merchantDocId}` ? "处理中..." : "确认通过"}
                  </button>
                </div>
              </form>
            </div>
          ) : null}
          {rejectDraft ? (
            <div className="review-dialog" role="dialog" aria-modal="true" aria-label="拒绝主体认证">
              <div className="review-dialog__backdrop" onClick={closeRejectDraft} />
              <form
                className="review-dialog__panel review-dialog__panel--reject"
                onSubmit={(event) => {
                  event.preventDefault();
                  handleReviewQualification(rejectDraft.item, "reject", rejectDraft.reason);
                }}
              >
                <span className="review-dialog__badge review-dialog__badge--reject">拒绝审核</span>
                <h3>拒绝主体认证</h3>
                <p className="review-dialog__name">
                  {rejectDraft.item.businessEntityName || rejectDraft.item.shopName || "未命名主体"}
                </p>
                <label className="field">
                  <span>拒绝原因</span>
                  <textarea
                    value={rejectDraft.reason}
                    onChange={(event) => setRejectDraft((current) => ({ ...current, reason: event.target.value }))}
                    placeholder="请填写给运营留档的拒绝原因"
                    rows={4}
                  />
                </label>
                <p className="review-dialog__hint">
                  拒绝原因会作为运营留档保存，请写清楚需要商家补充或修改的内容。
                </p>
                <div className="review-dialog__actions">
                  <button className="secondary-action" type="button" onClick={closeRejectDraft}>
                    取消
                  </button>
                  <button
                    className="review-action review-action--reject"
                    type="submit"
                    disabled={Boolean(reviewLoadingKey)}
                  >
                    {reviewLoadingKey === `reject:${rejectDraft.item.merchantDocId}` ? "处理中..." : "确认拒绝"}
                  </button>
                </div>
              </form>
            </div>
          ) : null}
        </section>
      </>
    );
  }

  function renderOperationSlotsList() {
    return operationSlots.length ? (
      <div className="operation-slot-list" aria-label="运营位列表">
        {operationSlots.map((item) => (
          <article className="operation-slot-card" key={item.slotDocId || item._id || item.display_title}>
            <div className="operation-slot-card__main">
              <div className="operation-slot-card__title-row">
                <div>
                  <h3>{item.display_title || item.slot_title || "未命名展示内容"}</h3>
                  <p>{item.display_subtitle || "未填写说明"}</p>
                </div>
                <span className={`slot-status slot-status--${item.status || "draft"}`}>
                  {getSlotStatusText(item.status)}
                </span>
              </div>
              <dl className="operation-slot-meta">
                <div>
                  <dt>标签</dt>
                  <dd>{item.label || "未填写"}</dd>
                </div>
                <div>
                  <dt>放在哪里</dt>
                  <dd>{getSlotTypeText(item.slot_type)}</dd>
                </div>
                <div>
                  <dt>排序数字</dt>
                  <dd>{item.priority ?? "未记录"}</dd>
                </div>
                <div>
                  <dt>点了以后</dt>
                  <dd>{getSlotTargetTypeText(item.target_type)}</dd>
                </div>
                <div>
                  <dt>打开哪个内容</dt>
                  <dd>{item.target_id || "未设置"}</dd>
                </div>
                <div>
                  <dt>更新时间</dt>
                  <dd>{formatDateTime(item.updated_at)}</dd>
                </div>
              </dl>
            </div>
            <div className="operation-slot-actions">
              <button
                className="review-action review-action--approve"
                type="button"
                onClick={() => handleUpdateOperationSlotStatus(item, "active")}
                disabled={operationSlotsActionKey === `active:${item.slotDocId}` || item.status === "active"}
              >
                {operationSlotsActionKey === `active:${item.slotDocId}` ? "设置中..." : "设为展示中"}
              </button>
              <button
                className="review-action review-action--reject"
                type="button"
                onClick={() => handleUpdateOperationSlotStatus(item, "paused")}
                disabled={operationSlotsActionKey === `paused:${item.slotDocId}` || item.status === "paused"}
              >
                {operationSlotsActionKey === `paused:${item.slotDocId}` ? "暂停中..." : "暂停展示"}
              </button>
            </div>
          </article>
        ))}
      </div>
    ) : (
      <div className="empty-state">
        <span className="empty-icon">位</span>
        <h3>{operationSlotsLoadedAt ? "还没有展示内容" : "先刷新列表"}</h3>
        <p>刷新后可以看到已经安排好的首页推荐、广告和活动展示。</p>
      </div>
    );
  }

  function renderOperationSlotsModule() {
    return (
      <>
        <section className="status-grid status-grid--four" aria-label="运营位统计">
          {operationSlotCards.map((card) => (
            <article className={`status-card status-card--${card.tone}`} key={card.title}>
              <span className="status-label">{card.title}</span>
              <strong>{card.count}</strong>
              <p>{card.description}</p>
            </article>
          ))}
        </section>

        <section className="operation-guardrail" aria-label="运营位规则提示">
          <strong>先看这几条</strong>
          <ul>
            <li>这里是平台安排推荐内容和广告的地方。</li>
            <li>商家不会自动出现在首页，必须由平台手动安排。</li>
            <li>如果是广告，必须标注“赞助商广告”。</li>
            <li>保存后只是后台记录，Treasure 首页接入后才会真正展示。</li>
          </ul>
        </section>

        <section className="panel operation-panel" id="operation-slots">
          <div className="panel-header">
            <div>
              <h2>运营位管理</h2>
              <p>用来安排小程序首页、搜索页、任务卡里的推荐内容和广告内容。</p>
            </div>
            <div className="operation-panel__actions">
              <button
                className="secondary-action"
                type="button"
                onClick={handleOperationSlotsHealthCheck}
                disabled={operationSlotsLoading}
              >
                测试连接
              </button>
              <button
                className="primary-action"
                type="button"
                onClick={handleLoadOperationSlots}
                disabled={operationSlotsLoading}
              >
                {operationSlotsLoading ? "刷新中..." : "刷新列表"}
              </button>
            </div>
          </div>

          {operationSlotsMessage ? <div className="alert alert--success">{operationSlotsMessage}</div> : null}
          {operationSlotsError ? <div className="alert alert--error">{operationSlotsError}</div> : null}

          <div className="operation-layout">
            <form className="operation-form" onSubmit={handleCreateOperationSlot}>
              <div>
                <span className="form-kicker">新增</span>
                <h3>新增展示内容</h3>
              </div>
              <div className="operation-form__grid">
                <label className="field">
                  <span>放在哪里</span>
                  <select
                    value={operationSlotDraft.slot_type}
                    onChange={(event) => updateOperationSlotDraft("slot_type", event.target.value)}
                  >
                    {slotTypeOptions.map((option) => (
                      <option value={option.value} key={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>标签</span>
                  <select
                    value={operationSlotDraft.label}
                    onChange={(event) => updateOperationSlotDraft("label", event.target.value)}
                  >
                    {slotLabelOptions.map((label) => (
                      <option value={label} key={label}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>用户看到的标题</span>
                  <input
                    value={operationSlotDraft.display_title}
                    onChange={(event) => updateOperationSlotDraft("display_title", event.target.value)}
                    placeholder="例如：一人公司挑战赛合作位"
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  <span>用户看到的一句话说明</span>
                  <input
                    value={operationSlotDraft.display_subtitle}
                    onChange={(event) => updateOperationSlotDraft("display_subtitle", event.target.value)}
                    placeholder="一句运营说明"
                    autoComplete="off"
                  />
                </label>
                <label className="field operation-form__wide">
                  <span>图片链接</span>
                  <input
                    value={operationSlotDraft.image_url}
                    onChange={(event) => updateOperationSlotDraft("image_url", event.target.value)}
                    placeholder="粘贴图片链接"
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  <span>点了以后去哪</span>
                  <select
                    value={operationSlotDraft.target_type}
                    onChange={(event) => updateOperationSlotDraft("target_type", event.target.value)}
                  >
                    {slotTargetTypeOptions.map((targetType) => (
                      <option value={targetType.value} key={targetType.value}>
                        {targetType.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>要打开的内容 ID</span>
                  <input
                    value={operationSlotDraft.target_id}
                    onChange={(event) => updateOperationSlotDraft("target_id", event.target.value)}
                    placeholder="可留空"
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  <span>关联的赞助商店铺</span>
                  <input
                    value={operationSlotDraft.sponsor_merchant_id}
                    onChange={(event) => updateOperationSlotDraft("sponsor_merchant_id", event.target.value)}
                    placeholder="可选"
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  <span>是否展示</span>
                  <select
                    value={operationSlotDraft.status}
                    onChange={(event) => updateOperationSlotDraft("status", event.target.value)}
                  >
                    {slotStatusOptions.map((status) => (
                      <option value={status.value} key={status.value}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>排序数字</span>
                  <input
                    value={operationSlotDraft.priority}
                    onChange={(event) => updateOperationSlotDraft("priority", event.target.value)}
                    type="number"
                    min="0"
                    step="1"
                    autoComplete="off"
                  />
                </label>
              </div>
              <button className="primary-action primary-action--large" type="submit" disabled={operationSlotsSaving}>
                {operationSlotsSaving ? "保存中..." : "保存展示内容"}
              </button>
            </form>

            <div className="operation-preview">
              <span>{operationSlotDraft.label || "运营位"}</span>
              <h3>{operationSlotDraft.display_title || "用户看到的标题"}</h3>
              <p>{operationSlotDraft.display_subtitle || "用户看到的一句话说明会显示在这里"}</p>
              <dl>
                <div>
                  <dt>位置</dt>
                  <dd>{getSlotTypeText(operationSlotDraft.slot_type)}</dd>
                </div>
                <div>
                  <dt>点了以后</dt>
                  <dd>{getSlotTargetTypeText(operationSlotDraft.target_type)}</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>已创建的展示内容</h2>
              <p>这里显示已经创建过的推荐内容和广告内容，可以设为展示中或暂停展示。</p>
            </div>
          </div>
          {renderOperationSlotsList()}
        </section>
      </>
    );
  }

  function renderTodoModule() {
    const current = adminModules.find((item) => item.key === activeModule);

    return (
      <section className="panel todo-panel">
        <span className="empty-icon">FC</span>
        <h2>{current ? current.label : "模块"}</h2>
        <p>{current ? current.description : "该模块待接入。"}</p>
        <strong>待接入</strong>
      </section>
    );
  }

  function renderAdminPage() {
    if (!isLoggedIn) return renderLoginPage();

    const current = adminModules.find((item) => item.key === activeModule) || adminModules[0];

    return (
      <main className="admin-shell">
        <aside className="sidebar" aria-label="后台导航">
          <button className="brand-lockup brand-lockup--sidebar" type="button" onClick={goHome}>
            <span>Frog Comm Admin</span>
          </button>
          <nav className="nav-list">
            {adminModules.map((item) => (
              <button
                className={`nav-item ${activeModule === item.key ? "nav-item--active" : ""}`}
                type="button"
                key={item.key}
                onClick={() => setActiveModule(item.key)}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <button className="ghost-action ghost-action--full" type="button" onClick={handleLogout}>
            退出后台
          </button>
        </aside>

        <section className="workspace">
          <header className="page-header">
            <div>
              <p className="eyebrow">Frog Comm Admin</p>
              <h1>{current.label}</h1>
              <p className="subtitle">
                {activeModule === "qualification"
                  ? message
                  : activeModule === "operationSlots"
                    ? operationSlotsMessage
                    : "当前模块待接入"}
              </p>
            </div>
            <span className="stage-pill">0.1 管理后台</span>
          </header>

          {activeModule === "qualification"
            ? renderQualificationModule()
            : activeModule === "operationSlots"
              ? renderOperationSlotsModule()
              : renderTodoModule()}
        </section>
      </main>
    );
  }

  if (page === "login") return renderLoginPage();
  if (page === "admin") return renderAdminPage();
  return renderHomePage();
}

export default App;
