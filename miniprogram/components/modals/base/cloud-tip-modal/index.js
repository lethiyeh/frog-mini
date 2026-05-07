const DEFAULT_CONFIG = {
  show: false,
  mode: "center",
  theme: "default",
  title: "",
  subtitle: "",
  content: "",
  lines: [],
  image: "",
  badge: "",
  showClose: true,
  showActions: true,
  showCancel: false,
  confirmText: "我知道了",
  cancelText: "取消",
  maskClosable: true,
  closeOnConfirm: true,
  closeOnCancel: true,
  characterMode: false
}

function deepClone(data) {
  return JSON.parse(JSON.stringify(data || {}))
}

Component({
  options: {
    multipleSlots: true
  },

  properties: {
    showTipProps: {
      type: Boolean,
      value: false
    },
    title: {
      type: String,
      value: ""
    },
    content: {
      type: String,
      value: ""
    },
    config: {
      type: Object,
      value: {}
    }
  },

  data: {
    showTip: false,
    mergedConfig: deepClone(DEFAULT_CONFIG)
  },

  lifetimes: {
    attached() {
      this.syncConfig()
    }
  },

  observers: {
    "showTipProps, config, title, content": function () {
      this.syncConfig()
    }
  },

  methods: {
    syncConfig() {
      const config = deepClone(this.properties.config || {})
      const mergedConfig = Object.assign({}, DEFAULT_CONFIG, config)

      if (!mergedConfig.title && this.properties.title) {
        mergedConfig.title = this.properties.title
      }

      if (!mergedConfig.content && this.properties.content) {
        mergedConfig.content = this.properties.content
      }

      if (!Array.isArray(mergedConfig.lines)) {
        mergedConfig.lines = []
      }

      const showTip =
        typeof config.show === "boolean"
          ? config.show
          : !!this.properties.showTipProps

      this.setData({
        showTip,
        mergedConfig
      })
    },

    closeModal(source = "close") {
      this.setData({
        showTip: false
      })

      this.triggerEvent("close", {
        source,
        config: this.data.mergedConfig
      })
    },

    onMaskTap() {
      if (!this.data.mergedConfig.maskClosable) {
        return
      }
      this.closeModal("mask")
    },

    onCloseTap() {
      this.closeModal("icon")
    },

    onCancelTap() {
      this.triggerEvent("cancel", {
        config: this.data.mergedConfig
      })

      if (this.data.mergedConfig.closeOnCancel !== false) {
        this.closeModal("cancel")
      }
    },

    onConfirmTap() {
      this.triggerEvent("confirm", {
        config: this.data.mergedConfig
      })

      if (this.data.mergedConfig.closeOnConfirm !== false) {
        this.closeModal("confirm")
      }
    }
  }
})