/**
 * session.js - 会话管理 Public API
 *
 * 接口：
 *   GET  /public-api/chat/list-session    - 获取会话列表
 *   POST /public-api/chat/rename-session  - 重命名会话
 *   POST /public-api/chat/delete-session  - 删除会话
 */

import http from '../http.js'
import { getConfig } from '../config.js'

/**
 * 获取会话列表
 * @param {{ page?: number, page_size?: number }} [options]
 * @returns {Promise<Array<{ session_id: string, session_name: string, latest_chat_at: string, is_insight: 0|1 }>>}
 */
export async function listSession (options = {}) {
  const { themeId } = getConfig()
  const res = await http.get('/public-api/chat/list-session', {
    params: {
      theme_id: themeId,
      page: 1,
      page_size: 200,
      ...options,
    },
  })
  return res || []
}

/**
 * 重命名会话
 * @param {string} sessionId
 * @param {string} newName
 */
export async function renameSession (sessionId, newName) {
  const { themeId } = getConfig()
  return http.post('/public-api/chat/rename-session', {
    theme_id: themeId,
    session_id: sessionId,
    session_name: newName,
  })
}

/**
 * 删除会话（支持批量）
 * @param {string[]} sessionIds
 */
export async function deleteSession (sessionId) {
  const { themeId } = getConfig()
  return http.post('/public-api/chat/delete-session', {
    theme_id: themeId,
    session_id: sessionId,
  })
}
