Page({
  data: {
    activeRuleKey: "realname",
    ruleCards: [
      {
        key: "realname",
        mark: "REALNAME",
        title: "实名规则",
        lines: [
          "平台只承认一个有效实名身份。",
          "实名认证信息必须真实、唯一、长期有效。",
          "重要资料填写错误，可能影响后续权限开通。"
        ]
      },
      {
        key: "bank",
        mark: "BANK CARD",
        title: "银行卡规则",
        lines: [
          "银行卡认证应与实名体系保持一致。",
          "首页只展示脱敏后的银行卡信息。",
          "后续若接正式校验，可能要求重新确认。"
        ]
      },
      {
        key: "payment",
        mark: "PAYMENT",
        title: "支付规则",
        lines: [
          "支付认证未完成前，部分重要权限不会开启。",
          "支付认证完成后，可作为后续结算条件之一。",
          "后续若接入正式支付能力，规则会继续补充。"
        ]
      },
      {
        key: "change",
        mark: "RECHECK",
        title: "变更与复核",
        lines: [
          "实名认证、银行卡、支付信息属于重要资料。",
          "重要资料被修改后，系统可能触发重新校验。",
          "部分状态可能在复核完成前临时关闭。"
        ]
      }
    ]
  },

  toggleRuleCard(e) {
    const key = String((e.currentTarget.dataset.key || "")).trim()

    this.setData({
      activeRuleKey: this.data.activeRuleKey === key ? "" : key
    })
  }
})