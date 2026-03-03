/**
 * chat-l2.js - L2 洞察分析聊天核心逻辑
 *
 * 编排「发送消息 → 轮询 session 状态 → 增量拉取 agent 消息」的流程。
 *
 * 流程：
 *   sendMessage(is_insight=1) → message_id, session_id
 *     ↓  轮询（2s 间隔）
 *   getSessionStatus(session_id)
 *     ├─ RESPONDING → getAgentResponse(message_id) 渲染中间过程，回调 onProgress
 *     ├─ IDLE       → 完成，拉取最终消息详情，回调 onComplete
 *     └─ 其他       → 继续轮询
 *
 * 停止流程：
 *   调用 stop() → cancelMessage API → 继续轮询
 *     → 后端状态变为 IDLE → onComplete({ stopped: true })
 */

import { sendInsightMessage, getSessionStatus, getAgentResponse } from './api/l2-message.js'
import { cancelMessage } from './api/l1-message.js'

/** 轮询间隔 ms */
const POLL_INTERVAL = 2000
/** 最大轮询次数（2s * 300 = 10 分钟，L2 可能较慢） */
const MAX_POLL_ATTEMPTS = 300

/**
 * 发送 L2 洞察消息并轮询直到完成
 *
 * @param {string|null} sessionId - 会话 ID，null 则新建会话
 * @param {string} question - 用户问题
 * @param {object} callbacks
 * @param {(data: { messages?: Array, session_id?: string, _stage?: string }) => void} callbacks.onProgress
 * @param {(data: { messages: Array, stopped?: boolean }) => void} callbacks.onComplete
 * @param {(err: Error) => void} callbacks.onError
 * @returns {{ cancel: () => void, stop: () => void }}
 */
export function sendAndPollL2 (sessionId, question, { onProgress, onComplete, onError }) {
  let cancelled = false
  let stopping = false
  let pollTimer = null
  let currentMessageId = null
  let currentSessionId = null

  const run = async () => {
    try {
      // 1. 发送洞察消息
      const sent = await sendInsightMessage(sessionId, question)
      currentMessageId = sent.message_id
      currentSessionId = sent.session_id

      onProgress?.({ message_id: currentMessageId, session_id: currentSessionId, _stage: 'sent' })

      // 2. 轮询 session 状态
      let attempts = 0
      let lastMessageCount = 0

      const poll = async () => {
        if (cancelled) return
        if (attempts >= MAX_POLL_ATTEMPTS) {
          onError?.(new Error('轮询超时，L2 洞察未能完成'))
          return
        }
        attempts++

        try {
          const statusRes = await getSessionStatus(currentSessionId)
          if (cancelled) return

          const status = statusRes?.status || statusRes

          if (status === 'RESPONDING') {
            // 正在回答中，拉取当前消息列表展示中间过程
            try {
              const response = await getAgentResponse(currentMessageId)
              const messages = response.messages
              if (cancelled) return
              if (messages.length > lastMessageCount) {
                lastMessageCount = messages.length
                onProgress?.({ messages, session_id: currentSessionId, _stage: 'responding' })
              }
            } catch {
              // 拉取中间消息失败不影响轮询
            }
            pollTimer = setTimeout(poll, POLL_INTERVAL)
            return
          }

          if (status === 'IDLE') {
            // 回答完成（或停止后变为 IDLE），拉取最终消息列表
            try {
              const response = await getAgentResponse(currentMessageId)
              const messages = response.messages
              onComplete?.({ messages, session_id: currentSessionId, stopped: stopping })
            } catch (err) {
              onError?.(err)
            }
            return
          }

          // 其他状态（如未开始），继续等待
          pollTimer = setTimeout(poll, POLL_INTERVAL)
        } catch (err) {
          if (cancelled) return
          if (attempts < MAX_POLL_ATTEMPTS) {
            pollTimer = setTimeout(poll, POLL_INTERVAL)
          } else {
            onError?.(err)
          }
        }
      }

      // 首次等待后开始轮询
      pollTimer = setTimeout(poll, POLL_INTERVAL)
    } catch (err) {
      if (!cancelled) {
        onError?.(err)
      }
    }
  }

  run()

  return {
    /** 硬取消：停止轮询，不做后续处理 */
    cancel () {
      cancelled = true
      if (pollTimer) {
        clearTimeout(pollTimer)
        pollTimer = null
      }
    },

    /** 停止生成：调用取消 API，继续轮询等待 IDLE 后回调 onComplete */
    async stop () {
      if (!currentMessageId || stopping) return
      stopping = true
      try {
        await cancelMessage(currentMessageId)
      } catch (err) {
        console.error('[chat-l2] 取消消息失败:', err)
      }
      // 不停止轮询，等待后端状态变为 IDLE
    },
  }
}
