/**
 * chat-l1.js - L1 问数聊天核心逻辑
 *
 * 编排「发送消息 → 轮询结果」的完整状态机。
 *
 * 流程：
 *   sendMessage(is_insight=0) → message_id
 *     ↓  轮询（2s 间隔）
 *   getMessage(message_id)
 *     ├─ final_status=waiting              → 继续轮询，onProgress
 *     └─ final_status=success/failure/stopped → onComplete
 *
 * 具体渲染逻辑由 render-l1.js 根据 answer_status / query_status 等字段处理。
 */

import { sendMessage, getMessage, cancelMessage } from './api/l1-message.js'

/** 轮询间隔 ms */
const POLL_INTERVAL = 2000
/** 最大轮询次数（2s * 120 = 4 分钟） */
const MAX_POLL_ATTEMPTS = 120

/**
 * 发送 L1 消息并轮询直到结果完成
 *
 * @param {string|null} sessionId - 会话 ID，null 则新建会话
 * @param {string} question - 用户问题
 * @param {object} callbacks
 * @param {(msg: object) => void}  callbacks.onProgress  - 每次轮询中间结果回调
 * @param {(msg: object) => void}  callbacks.onComplete  - 最终结果回调
 * @param {(err: Error) => void}   callbacks.onError     - 错误回调
 * @returns {{ cancel: () => void }} - 返回 cancel 函数可中止轮询
 */
export function sendAndPollL1 (sessionId, question, { onProgress, onComplete, onError }) {
  let cancelled = false
  let pollTimer = null
  let currentMessageId = null

  const run = async () => {
    try {
      // 1. 发送消息
      const sent = await sendMessage(sessionId, question)
      const messageId = sent.message_id
      currentMessageId = messageId
      const newSessionId = sent.session_id

      // 通知 session_id 给外部（可能是新建的）
      onProgress?.({ message_id: messageId, session_id: newSessionId, _stage: 'sent' })

      // 2. 开始轮询
      let attempts = 0

      const poll = async () => {
        if (cancelled) return
        if (attempts >= MAX_POLL_ATTEMPTS) {
          onError?.(new Error('轮询超时，未能获取到完整结果'))
          return
        }
        attempts++

        try {
          const msg = await getMessage(messageId)
          if (cancelled) return

          // 通知中间进度
          onProgress?.(msg)

          // final_status 汇总了 answer_status 和 query_status
          if (msg.final_status === 'waiting') {
            pollTimer = setTimeout(poll, POLL_INTERVAL)
            return
          }

          // success / failure / stopped → 完成
          onComplete?.(msg)
        } catch (err) {
          if (cancelled) return
          // 网络错误继续重试（不超过上限）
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
    get messageId () { return currentMessageId },
    cancel () {
      cancelled = true
      if (pollTimer) {
        clearTimeout(pollTimer)
        pollTimer = null
      }
      if (currentMessageId) {
        cancelMessage(currentMessageId).catch(err => {
          console.warn('[chat-l1] 取消消息失败:', err)
        })
      }
    },
  }
}
