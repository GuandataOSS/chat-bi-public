/**
 * l1-message.js - L1 问数消息 Public API
 *
 * 接口：
 *   POST /public-api/chat/send-message    - 发送消息（is_insight=0）
 *   GET  /public-api/chat/get-message     - 获取单条消息详情
 *   GET  /public-api/chat/list-message    - 获取会话消息列表
 *   POST /public-api/chat/cancel-message  - 取消消息
 */

import http from '../http.js'
import { getConfig } from '../config.js'

/**
 * 发送 L1 问数消息
 * @param {string|null} sessionId - 会话 ID，null 表示新建会话
 * @param {string} message - 用户问题
 * @returns {Promise<{ message_id: string, session_id: string }>}
 */
export async function sendMessage (sessionId, message) {
  const { themeId } = getConfig()
  return http.post('/public-api/chat/send-message', {
    theme_id: themeId,
    session_id: sessionId,
    message,
    is_insight: 0,
    config: { fast_mode: false },
  })
}

/**
 * 获取单条 L1 消息详情（轮询用）
 * @param {string} messageId
 * @returns {Promise<object>} 完整的消息对象
 */
export async function getMessage (messageId) {
  const { themeId } = getConfig()
  return http.get('/public-api/chat/get-message', {
    params: {
      theme_id: themeId,
      message_id: messageId,
    },
  })
}

/**
 * 获取会话的 L1 消息列表
 * @param {string} sessionId
 * @returns {Promise<Array<object>>}
 */
export async function listMessage (sessionId) {
  const { themeId } = getConfig()
  const res = await http.get('/public-api/chat/list-message', {
    params: {
      theme_id: themeId,
      session_id: sessionId,
    },
  })
  return res || []
}

/**
 * 取消正在进行的消息
 * @param {string} messageId
 */
export async function cancelMessage (messageId) {
  const { themeId } = getConfig()
  return http.post('/public-api/chat/cancel-message', {
    theme_id: themeId,
    message_id: messageId,
  })
}

/**
 * 获取 SQL 解释（用于空行结果解释）
 * @param {string} messageId
 * @param {boolean} isZeroRows - 是否为零行结果
 * @returns {Promise<{ explanation: string }>}
 */
export async function explainSql (messageId, isZeroRows = true) {
  const { themeId } = getConfig()
  return http.post('/public-api/chat/explain-sql', {
    theme_id: themeId,
    message_id: messageId,
    is_zero_rows: isZeroRows,
  })
}
