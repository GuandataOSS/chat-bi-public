/**
 * render-session-list.js - 侧边栏会话列表渲染与交互
 *
 * 功能：
 *   - 按时间分组渲染会话列表（今天 / 7天内 / 30天内 / 更早）
 *   - 新建会话、选择会话、重命名、删除
 *   - L1 / L2 会话区分标识
 */

import dayjs from 'dayjs'
import { listSession, renameSession, deleteSession } from './api/session.js'

/** 当前选中的 session ID */
let activeSessionId = null

/** 会话选中回调 */
let _onSelect = null

/**
 * 初始化会话列表模块
 * @param {{ onSelect: (session: object|null) => void }} callbacks
 */
export function initSessionList ({ onSelect }) {
  _onSelect = onSelect
}

/**
 * 刷新会话列表
 */
export async function refreshSessionList () {
  const container = document.getElementById('session-list')
  if (!container) return

  try {
    const sessions = await listSession()

    if (!sessions.length) {
      container.innerHTML = '<div class="text-xs text-base-content/40 text-center py-8">暂无会话</div>'
      return
    }

    // 按时间分组
    const groups = groupByTime(sessions)

    container.innerHTML = ''
    groups.forEach(({ label, items }) => {
      // 分组标题
      const groupTitle = document.createElement('div')
      groupTitle.className = 'text-xs text-base-content/40 px-2 pt-3 pb-1'
      groupTitle.textContent = label
      container.appendChild(groupTitle)

      // 会话项
      items.forEach(session => {
        const item = createSessionItem(session)
        container.appendChild(item)
      })
    })
  } catch (err) {
    container.innerHTML = `<div class="text-xs text-error text-center py-4">加载失败: ${err.message}</div>`
  }
}

/**
 * 设置当前选中的 session
 */
export function setActiveSession (sessionId) {
  activeSessionId = sessionId
  // 更新 DOM 高亮
  document.querySelectorAll('.session-item').forEach(el => {
    el.classList.toggle('active', el.dataset.sessionId === sessionId)
  })
}

/**
 * 获取当前 session ID
 */
export function getActiveSessionId () {
  return activeSessionId
}

// ─── 内部辅助 ────────────────────────────────────────

function groupByTime (sessions) {
  const now = dayjs()
  const groups = {
    '今天': [],
    '7天内': [],
    '30天内': [],
    '更早': [],
  }

  sessions.forEach(s => {
    const t = dayjs(s.latest_chat_at)
    const diff = now.diff(t, 'day')
    if (diff < 1) groups['今天'].push(s)
    else if (diff < 7) groups['7天内'].push(s)
    else if (diff < 30) groups['30天内'].push(s)
    else groups['更早'].push(s)
  })

  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => ({
      label,
      items: items.sort((a, b) => new Date(b.latest_chat_at) - new Date(a.latest_chat_at)),
    }))
}

function createSessionItem (session) {
  const el = document.createElement('div')
  el.className = `session-item${session.session_id === activeSessionId ? ' active' : ''}`
  el.dataset.sessionId = session.session_id
  el.dataset.isInsight = session.is_insight

  const badge = session.is_insight
    ? '<span class="badge badge-xs badge-primary mr-1">洞察</span>'
    : ''

  el.innerHTML = `
    <span>${badge}${escapeHtml(session.session_name || '新会话')}</span>
    <div class="session-actions">
      <button class="btn btn-ghost btn-xs btn-square" title="重命名" data-action="rename">
        <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" /></svg>
      </button>
      <button class="btn btn-ghost btn-xs btn-square text-error" title="删除" data-action="delete">
        <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" /></svg>
      </button>
    </div>
  `

  // 点击选择
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-action]')) return
    setActiveSession(session.session_id)
    _onSelect?.(session)
  })

  // 重命名
  el.querySelector('[data-action="rename"]')?.addEventListener('click', async (e) => {
    e.stopPropagation()
    const newName = prompt('重命名会话：', session.session_name)
    if (newName && newName !== session.session_name) {
      await renameSession(session.session_id, newName)
      refreshSessionList()
    }
  })

  // 删除
  el.querySelector('[data-action="delete"]')?.addEventListener('click', async (e) => {
    e.stopPropagation()
    if (confirm(`确定删除会话「${session.session_name}」？`)) {
      await deleteSession(session.session_id)
      if (activeSessionId === session.session_id) {
        activeSessionId = null
        _onSelect?.(null)
      }
      refreshSessionList()
    }
  })

  return el
}

function escapeHtml (str) {
  const div = document.createElement('div')
  div.textContent = str
  return div.innerHTML
}
