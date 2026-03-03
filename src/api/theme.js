/**
 * theme.js - 主题相关 Public API
 *
 * 接口：
 *   POST /public-api/theme/list-theme     - 获取主题列表
 *   GET  /public-api/config/get-theme-config - 获取主题配置
 *   GET  /public-api/theme/theme-info     - 查询单个主题信息
 */

import http from '../http.js'

/**
 * 获取当前用户可访问的主题列表
 * @param {{ filter_enable?: boolean, list_type?: string }} [options]
 * @returns {Promise<Array<{ theme_id: string, theme_name: string, theme_desc: string, greeting: string, status: number }>>}
 */
export async function listTheme (options = {}) {
  const res = await http.post('/public-api/theme/list-theme', {
    filter_enable: true,
    list_type: 'CHAT',
    ...options,
  })
  return res?.themes || []
}

/**
 * 获取主题功能配置（是否启用 L2 洞察、推荐问题等）
 * @param {string} themeId
 * @returns {Promise<object>}
 */
export async function getThemeConfig (themeId) {
  return http.get('/public-api/config/get-theme-config', {
    params: { theme_id: themeId },
  })
}

/**
 * 查询单个主题详情
 * @param {string} themeId
 * @returns {Promise<object>}
 */
export async function getThemeInfo (themeId) {
  return http.get('/public-api/theme/theme-info', {
    params: { theme_id: themeId },
  })
}
