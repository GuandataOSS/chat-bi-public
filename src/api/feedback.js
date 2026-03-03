/**
 * feedback.js - 反馈相关 Public API
 *
 * 接口：
 *   POST /public-api/feedback/vote-message            - 点赞/点踩
 *   POST /public-api/feedback/collect-message          - 收藏消息
 *   POST /public-api/feedback/cancel-collect-message   - 取消收藏
 *   POST /public-api/feedback/rename-collected-message - 重命名收藏标题
 *   GET  /public-api/feedback/list-collected-message   - 收藏消息列表
 */

import http from '../http.js'

/**
 * 对消息进行点赞或点踩
 * @param {{ theme_id: string, message_id: string, is_insight: 0|1, vote_type: 'up'|'down', comment?: string }} params
 */
export async function voteMessage (params) {
  return http.post('/public-api/feedback/vote-message', params)
}

/**
 * 收藏消息
 * @param {{ theme_id: string, message_id: string, is_insight: 0|1 }} params
 */
export async function collectMessage (params) {
  return http.post('/public-api/feedback/collect-message', params)
}

/**
 * 取消收藏消息（支持批量）
 * @param {Array<{ theme_id: string, message_id: string }>} messages
 */
export async function cancelCollectMessage (messages) {
  return http.post('/public-api/feedback/cancel-collect-message', { messages })
}

/**
 * 重命名收藏消息标题
 * @param {{ theme_id: string, message_id: string, title: string }} params
 */
export async function renameCollectedMessage (params) {
  return http.post('/public-api/feedback/rename-collected-message', params)
}

/**
 * 获取收藏消息列表
 * @param {{ theme_id: string, page?: number, page_size?: number, keyword?: string }} params
 * @returns {Promise<Array<{ message_id: string, theme_id: string, message_title: string, created_at: string }>>}
 */
export async function listCollectedMessage (params) {
  const res = await http.get('/public-api/feedback/list-collected-message', { params })
  return res || []
}
