/**
 * config.js - ChatBI 运行时配置管理
 *
 * 仅管理运行时状态（当前选中的主题等）。
 * BI 连接信息（baseUrl、token）已迁移到 .env 环境变量，
 * 由 Vite 在构建/代理层处理。
 */

const LOCAL_STORAGE_KEY = 'chatbi_config'

/** 默认配置 */
const defaults = {
  themeId: '',       // 当前选中的主题 ID
}

/** 运行时配置 */
let _config = { ...defaults }

/**
 * 获取当前配置（只读副本）
 */
export function getConfig () {
  return { ..._config }
}

/**
 * 批量更新配置
 * @param {Partial<typeof defaults>} patch
 */
export function updateConfig (patch) {
  Object.assign(_config, patch)
}

/**
 * 将当前配置持久化到 localStorage
 */
export function saveConfig () {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({
      themeId: _config.themeId,
    }))
  } catch { /* ignore */ }
}

/**
 * 从 localStorage 恢复配置
 */
export function loadConfig () {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY)
    if (raw) {
      const saved = JSON.parse(raw)
      Object.assign(_config, saved)
    }
  } catch { /* ignore */ }
}
