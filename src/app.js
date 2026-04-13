/**
 * app.js - 主入口，串联各模块
 *
 * 职责：
 *   1. 导入样式
 *   2. 页面加载后自动连接（配置从 .env 读取，无需前台填写）
 *   3. 加载主题列表 → 选择主题 → 加载会话列表
 *   4. 串联输入区域 → chat-l1 / chat-l2 → 渲染模块
 */

import '../styles/index.css'
import { loadConfig, saveConfig, updateConfig, getConfig } from './config.js'
import { listTheme, getThemeConfig } from './api/theme.js'
import { listMessage, explainSql, getMessage } from './api/l1-message.js'
import { sendAndPollL1 } from './chat-l1.js'
import { sendAndPollL2 } from './chat-l2.js'
import { listAgentMessage, getAgentResponse } from './api/l2-message.js'
import { renderL1Message, createL1Renderer, renderUserMessage, renderTimeDivider } from './render-l1.js'
import { renderL2Messages, closeSidePanel } from './render-l2.js'
import { initSessionList, refreshSessionList, setActiveSession, getActiveSessionId } from './render-session-list.js'
import { initChatInput, setInputEnabled, setLoadingState, setMode, lockMode, unlockMode } from './render-chat-input.js'
import dayjs from 'dayjs'

// ─── 全局状态 ──────────────────────────────────────────
let currentPollHandle = null   // 当前轮询句柄 { cancel(), stop?() }
let currentMode = 'l1'         // 当前发送模式
let currentAnswerContainer = null // L1 当前回答容器（取消时用于更新 UI）
let themeConfig = null         // 当前主题配置
let l2Enabled = false          // 是否开启 L2

const L2_HISTORY_POLL_INTERVAL = 2000
const L2_HISTORY_MAX_RETRIES = 10

// ─── 初始化 ────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // 1. 恢复配置（themeId）
  loadConfig()

  // 1.5 报告侧边栏关闭事件
  document.getElementById('closeSidePanelBtn')?.addEventListener('click', closeSidePanel)
  document.getElementById('sideOverlay')?.addEventListener('click', closeSidePanel)

  // 1.6 会话列表折叠
  document.getElementById('btn-toggle-sidebar')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.toggle('collapsed')
  })

  // 2. 新建会话
  document.getElementById('btn-new-session')?.addEventListener('click', () => {
    cancelCurrentPoll()
    setLoadingState(false)
    setActiveSession(null)
    clearMessages()
    showWelcome()
    // 新会话：解锁模式切换，恢复默认 L1
    setMode('l1')
    unlockMode()
  })

  // 3. 初始化会话列表
  initSessionList({ onSelect: handleSessionSelect })

  // 4. 初始化输入区域
  initChatInput({ onSend: handleSend, onCancel: handleCancel })

  // 5. 自动连接
  autoConnect()
})

// ─── 自动连接 ─────────────────────────────────────────
async function autoConnect () {
  try {
    // 加载主题列表
    const themes = await listTheme()
    if (!themes.length) {
      console.warn('[autoConnect] 未找到可用主题')
      return
    }

    // 填充主题下拉
    const select = document.getElementById('cfg-theme-select')
    select.innerHTML = themes.map(t =>
      `<option value="${t.theme_id}" ${t.theme_id === getConfig().themeId ? 'selected' : ''}>${t.theme_name}</option>`
    ).join('')

    // 如果没有预选，选第一个
    const config = getConfig()
    if (!config.themeId || !themes.find(t => t.theme_id === config.themeId)) {
      updateConfig({ themeId: themes[0].theme_id })
    } else {
      select.value = config.themeId
    }

    // 监听主题切换
    select.addEventListener('change', async (e) => {
      updateConfig({ themeId: e.target.value })
      saveConfig()
      await onThemeChanged()
    })

    // 应用选中主题
    updateConfig({ themeId: select.value })
    saveConfig()
    await onThemeChanged()
  } catch (err) {
    console.error('[autoConnect] 连接失败:', err)
  }
}

async function onThemeChanged () {
  cancelCurrentPoll()

  const { themeId } = getConfig()

  // 加载主题配置（检查 L2 是否启用）
  try {
    themeConfig = await getThemeConfig(themeId)
    l2Enabled = themeConfig?.insight?.is_enabled === true
  } catch {
    l2Enabled = false
  }

  // L2 模式切换可见性
  const modeSwitcher = document.getElementById('mode-switcher')
  if (modeSwitcher) {
    // 未启用 L2 时隐藏整个切换器
    if (!l2Enabled) {
      modeSwitcher.style.display = 'none'
      setMode('l1')
    } else {
      modeSwitcher.style.display = ''
    }
  }

  // 解锁模式切换并启用输入
  unlockMode()
  setInputEnabled(true)
  setLoadingState(false)

  // 刷新会话列表
  await refreshSessionList()

  // 清空聊天区
  clearMessages()
  showWelcome()
}

// ─── 会话选择 ───────────────────────────────────────────
async function handleSessionSelect (session) {
  cancelCurrentPoll()

  if (!session) {
    setLoadingState(false)
    clearMessages()
    showWelcome()
    return
  }

  // 已有会话：根据会话类型设置模式并锁定，不允许切换
  setMode(session.is_insight ? 'l2' : 'l1')
  lockMode()

  clearMessages()
  const messagesArea = document.getElementById('messages-area')

  try {
    if (session.is_insight) {
      // L2 会话 - 加载历史消息（v4 rounds 结构）
      const rounds = await listAgentMessage(session.session_id)
      if (!rounds.length) {
        setLoadingState(false)
        messagesArea.innerHTML = '<div class="text-center text-base-content/40 py-8 text-sm">暂无消息</div>'
        return
      }

      let waitingRoundContext = null

      rounds.forEach(round => {
        const userMsg = round.user
        if (userMsg) {
          if (userMsg.created_at) {
            renderTimeDivider(messagesArea, dayjs(userMsg.created_at).format('YYYY-MM-DD HH:mm'))
          }
          if (userMsg.content) {
            renderUserMessage(messagesArea, userMsg.content)
          }
        }

        const msgContainer = document.createElement('div')
        messagesArea.appendChild(msgContainer)
        const isWaiting = round?.assistant?.status === 'waiting'
        renderL2Messages(msgContainer, round, {
          isComplete: !isWaiting,
          stopped: round?.assistant?.status === 'stopped',
        })

        if (isWaiting && round?.user?.message_id) {
          waitingRoundContext = {
            container: msgContainer,
            round,
            sessionId: session.session_id,
          }
        }
      })

      if (waitingRoundContext) {
        setLoadingState(true)
        currentPollHandle = createHistoryL2Poll(waitingRoundContext)
      } else {
        setLoadingState(false)
      }

      scrollToBottom()
    } else {
      setLoadingState(false)
      // L1 会话 - 加载历史消息
      const messages = await listMessage(session.session_id)
      if (!messages.length) {
        messagesArea.innerHTML = '<div class="text-center text-base-content/40 py-8 text-sm">暂无消息</div>'
        return
      }

      messages.forEach(msg => {
        // 时间分割
        renderTimeDivider(messagesArea, dayjs(msg.created_at).format('YYYY-MM-DD HH:mm'))
        // 用户问题
        if (msg.question) {
          renderUserMessage(messagesArea, msg.question)
        }
        // AI 回复
        renderL1Message(messagesArea, msg)
      })

      scrollToBottom()
    }
  } catch (err) {
    setLoadingState(false)
    messagesArea.innerHTML = `<div class="text-center text-error py-4 text-sm">加载失败: ${err.message}</div>`
  }
}

// ─── 发送消息 ───────────────────────────────────────────
function handleSend (message, mode) {
  cancelCurrentPoll()

  const messagesArea = document.getElementById('messages-area')
  removeWelcome()

  // 渲染用户消息
  renderTimeDivider(messagesArea, dayjs().format('YYYY-MM-DD HH:mm'))
  renderUserMessage(messagesArea, message)
  scrollToBottom()

  // 切换到 loading 状态
  setLoadingState(true)

  const sessionId = getActiveSessionId()
  currentMode = mode

  if (mode === 'l2') {
    handleSendL2(sessionId, message)
  } else {
    handleSendL1(sessionId, message)
  }
}

function handleSendL1 (sessionId, message) {
  const messagesArea = document.getElementById('messages-area')
  const answerContainer = document.createElement('div')
  messagesArea.appendChild(answerContainer)
  currentAnswerContainer = answerContainer

  // 创建增量渲染器，立即显示 loading
  const renderer = createL1Renderer(answerContainer)
  renderer.update({ answer_status: 'waiting' })
  scrollToBottom()

  currentPollHandle = sendAndPollL1(sessionId, message, {
    onProgress (msg) {
      if (msg._stage === 'sent') {
        if (msg.session_id && msg.session_id !== sessionId) {
          setActiveSession(msg.session_id)
          refreshSessionList()
        }
        return
      }

      // 增量渲染：只更新变化的部分
      renderer.update(msg)
      scrollToBottom()
    },

    onComplete (msg) {
      currentPollHandle = null
      currentAnswerContainer = null
      setLoadingState(false)

      // 最终更新（同一个渲染器，保留已有 DOM）
      renderer.update(msg)
      scrollToBottom()

      refreshSessionList()

      // 空行查询结果 —— 异步获取 SQL 解释
      const isQueryNoData = msg.answer?.action === 'query'
        && msg.query_status === 'success'
        && msg.query_stats?.maybe_empty === true
      if (isQueryNoData && !msg.answer?.explain) {
        // 先显示 loading 提示
        const noDataEl = answerContainer.querySelector('.no-data-explain')
        if (noDataEl) noDataEl.textContent = '查询结果为空，正在生成解释...'

        explainSql(msg.message_id, true).then(res => {
          if (res?.explanation) {
            msg.answer.explain = res.explanation
            // 用解释内容更新 DOM
            const el = answerContainer.querySelector('.no-data-explain')
            if (el) el.textContent = res.explanation
          }
        }).catch(err => {
          console.warn('[app] 获取空行解释失败:', err)
          // 恢复默认文本
          const el = answerContainer.querySelector('.no-data-explain')
          if (el) el.textContent = '查询结果为空'
        })
      }
    },

    onError (err) {
      currentPollHandle = null
      setLoadingState(false)

      const errDiv = document.createElement('div')
      errDiv.className = 'msg'
      errDiv.innerHTML = `
        <div class="answer">
          <div class="icon" style="background:linear-gradient(135deg,#ef4444 0%,#dc2626 100%)">
            <svg viewBox="0 0 24 24" fill="currentColor" style="width:16px;height:16px;color:white">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
            </svg>
          </div>
          <div class="answerContent" style="color:var(--color-error);font-size:14px;">${err.message}</div>
        </div>
      `
      messagesArea.appendChild(errDiv)
      scrollToBottom()
    },
  })
}

function handleSendL2 (sessionId, message) {
  const messagesArea = document.getElementById('messages-area')

  // 为当前轮创建独立容器，避免影响历史消息
  const roundContainer = document.createElement('div')
  roundContainer.className = 'l2-round'
  messagesArea.appendChild(roundContainer)

  // 立即显示"正在分析中"
  renderL2Messages(roundContainer, {}, { isComplete: false })
  scrollToBottom()

  currentPollHandle = sendAndPollL2(sessionId, message, {
    onProgress (data) {
      if (data._stage === 'sent') {
        if (data.session_id && data.session_id !== sessionId) {
          setActiveSession(data.session_id)
          refreshSessionList()
        }
        return
      }

      if (data.assistant) {
        renderL2Messages(roundContainer, { assistant: data.assistant }, { isComplete: false })
        scrollToBottom()
      }
    },

    onComplete (data) {
      currentPollHandle = null
      setLoadingState(false)

      renderL2Messages(roundContainer, { assistant: data.assistant }, {
        isComplete: true,
        stopped: !!data.stopped || data.assistant?.status === 'stopped',
      })
      scrollToBottom()

      refreshSessionList()
    },

    onError (err) {
      currentPollHandle = null
      setLoadingState(false)

      const existing = roundContainer.querySelector('.l2-response')
      if (!existing) {
        renderL2Messages(roundContainer, {}, {
          isComplete: true,
          error: err.message,
        })
      } else {
        const answerContent = existing.querySelector('.answerContent')
        if (answerContent) {
          const errDiv = document.createElement('div')
          errDiv.className = 'l2-error-msg'
          errDiv.textContent = `洞察失败: ${err.message}`
          answerContent.appendChild(errDiv)
        }
      }
      scrollToBottom()
    },
  })
}

// ─── 取消 ──────────────────────────────────────────────
function handleCancel () {
  if (!currentPollHandle) return

  if (currentMode === 'l2' && currentPollHandle.stop) {
    // L2：调用取消 API，继续轮询等待后端返回 IDLE
    currentPollHandle.stop()
  } else {
    // L1：调用取消 API + 停止本地轮询，再请求一次最终状态
    const handle = currentPollHandle
    const container = currentAnswerContainer
    currentPollHandle = null
    currentAnswerContainer = null
    setLoadingState(false)

    handle.cancel()

    // 最后请求一次 message 作为最终渲染结果
    if (container && handle.messageId) {
      getMessage(handle.messageId).then(msg => {
        container.innerHTML = ''
        renderL1Message(container, msg)
      }).catch(() => {
        // 请求失败时降级显示已取消
        container.innerHTML = ''
        renderL1Message(container, { answer_status: 'stopped' })
      })
    }
  }
}

// ─── 工具函数 ──────────────────────────────────────────

function cancelCurrentPoll () {
  if (currentPollHandle?.cancel) {
    currentPollHandle.cancel()
  }
  currentPollHandle = null
  currentAnswerContainer = null
}

function createHistoryL2Poll ({ container, round }) {
  let cancelled = false
  let stopping = false
  let timer = null
  let failureCount = 0
  const messageId = round?.user?.message_id

  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  const finish = () => {
    clearTimer()
    if (currentPollHandle === handle) {
      currentPollHandle = null
      setLoadingState(false)
    }
  }

  const poll = async () => {
    if (cancelled || !messageId) return

    try {
      const detail = await getAgentResponse(messageId)
      if (cancelled) return

      failureCount = 0
      const nextRound = {
        ...round,
        assistant: detail?.assistant || round?.assistant || null,
      }
      round = nextRound

      const assistantStatus = nextRound?.assistant?.status
      const isWaiting = assistantStatus === 'waiting'
      renderL2Messages(container, nextRound, {
        isComplete: !isWaiting,
        stopped: stopping || assistantStatus === 'stopped',
      })
      scrollToBottom()

      if (isWaiting) {
        timer = setTimeout(poll, L2_HISTORY_POLL_INTERVAL)
      } else {
        finish()
        refreshSessionList()
      }
    } catch (err) {
      if (cancelled) return

      failureCount += 1
      if (failureCount >= L2_HISTORY_MAX_RETRIES) {
        renderL2Messages(container, round, {
          isComplete: true,
          error: err.message || '拉取洞察结果失败',
        })
        scrollToBottom()
        finish()
        return
      }

      timer = setTimeout(poll, 1000)
    }
  }

  const handle = {
    cancel () {
      cancelled = true
      clearTimer()
    },
    async stop () {
      if (!messageId || stopping) return
      stopping = true
      try {
        await cancelMessage(messageId)
      } catch (err) {
        console.error('[app] 取消历史洞察消息失败:', err)
      }
    },
  }

  timer = setTimeout(poll, L2_HISTORY_POLL_INTERVAL)
  return handle
}

function clearMessages () {
  const el = document.getElementById('messages-area')
  if (el) el.innerHTML = ''
}

function showWelcome () {
  const el = document.getElementById('messages-area')
  if (el && !el.querySelector('.welcome-hint')) {
    el.innerHTML = `
      <div class="welcome-hint text-center text-base-content/40 py-20">
        <p class="text-lg mb-2">开始提问吧</p>
        <p class="text-sm">输入问题后点击「发送」，支持问数${l2Enabled ? '和洞察分析' : ''}</p>
      </div>
    `
  }
}

function removeWelcome () {
  document.querySelector('.welcome-hint')?.remove()
}

function scrollToBottom () {
  const el = document.getElementById('messages-area')
  if (el) {
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight
    })
  }
}
