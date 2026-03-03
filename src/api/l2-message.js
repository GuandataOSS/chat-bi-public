/**
 * l2-message.js - L2 洞察分析消息 Public API
 *
 * 接口：
 *   POST /public-api/chat/send-message            - 发送消息（is_insight=1）
 *   GET  /public-api/chat/get-session-status       - 获取 L2 session 状态
 *   GET  /public-api/chat/v3/list-agent-message    - 获取 L2 agent 消息列表
 *   GET  /public-api/chat/v3/get-agent-response    - 获取单组 L2 agent 消息详情
 */

import http from '../http.js'
import { getConfig } from '../config.js'

/**
 * 发送 L2 洞察消息
 * @param {string|null} sessionId - 会话 ID，null 表示新建会话
 * @param {string} message - 用户问题
 * @returns {Promise<{ message_id: string, session_id: string }>}
 */
export async function sendInsightMessage (sessionId, message) {
  const { themeId } = getConfig()
  return http.post('/public-api/chat/send-message', {
    theme_id: themeId,
    session_id: sessionId,
    message,
    is_insight: 1,
    config: {},
  })
}

/**
 * 获取 L2 session 状态（轮询用）
 * 状态值：RESPONDING（AI 正在回答）、IDLE（回答完成）
 * @param {string} sessionId
 * @returns {Promise<{ status: string }>}
 */
export async function getSessionStatus (sessionId) {
  const { themeId } = getConfig()
  return http.get('/public-api/chat/get-session-status', {
    params: {
      theme_id: themeId,
      session_id: sessionId,
    },
  })
}

/**
 * 获取 L2 agent 消息列表
 * @param {string} sessionId
 * @param {'all'|'last_assistant'} [responseMode='all'] - all: 返回全部消息, last_assistant: 仅返回最后一条 assistant 消息
 * @returns {Promise<Array<{ role: string, content: string, tool_calls?: Array, tool_call_id?: string, created_at: string }>>}
 */
export async function listAgentMessage (sessionId, responseMode) {
  const { themeId } = getConfig()
  const params = {
    theme_id: themeId,
    session_id: sessionId,
  }
  if (responseMode) {
    params.response_mode = responseMode
  }
  const res = await http.get('/public-api/chat/v3/list-agent-message', { params })
  return res?.messages || []
}

/**
 * 获取单条 L2 agent 消息详情
 * @param {string} messageId
 * @returns {Promise<object>}
 */
export async function getAgentResponse (messageId) {
  const { themeId } = getConfig()
  return http.get('/public-api/chat/v3/get-agent-response', {
    params: {
      theme_id: themeId,
      message_id: messageId,
    },
  })
}
