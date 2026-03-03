/**
 * render-chat-input.js - 输入区域渲染与交互
 *
 * 功能：
 *   - 文本输入框（Enter 发送、Shift+Enter 换行）
 *   - L1 / L2 模式切换（仅新对话可见）
 *   - 发送 / 取消按钮状态管理
 */

/** 当前模式：'l1' | 'l2' */
let currentMode = 'l1'

/** 发送回调 */
let _onSend = null
/** 取消回调 */
let _onCancel = null

/**
 * 初始化输入区域
 * @param {{ onSend: (message: string, mode: 'l1'|'l2') => void, onCancel: () => void }} callbacks
 */
export function initChatInput ({ onSend, onCancel }) {
  _onSend = onSend
  _onCancel = onCancel

  const input = document.getElementById('message-input')
  const btnSend = document.getElementById('btn-send')
  const btnCancel = document.getElementById('btn-cancel')
  const btnL1 = document.getElementById('btn-mode-l1')
  const btnL2 = document.getElementById('btn-mode-l2')

  // 发送按钮
  btnSend?.addEventListener('click', () => {
    const msg = input?.value?.trim()
    if (msg) {
      _onSend?.(msg, currentMode)
      input.value = ''
      autoResizeInput()
    }
  })

  // 取消按钮
  btnCancel?.addEventListener('click', () => {
    _onCancel?.()
  })

  // 快捷键
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      btnSend?.click()
    }
  })

  // 自动调整高度
  input?.addEventListener('input', autoResizeInput)

  // 模式切换（锁定时不生效）
  btnL1?.addEventListener('click', () => { if (!modeLocked) setMode('l1') })
  btnL2?.addEventListener('click', () => { if (!modeLocked) setMode('l2') })
}

/**
 * 设置输入区域启用/禁用
 */
export function setInputEnabled (enabled) {
  const input = document.getElementById('message-input')
  const btnSend = document.getElementById('btn-send')
  const btnL1 = document.getElementById('btn-mode-l1')
  const btnL2 = document.getElementById('btn-mode-l2')

  if (input) input.disabled = !enabled
  if (btnSend) btnSend.disabled = !enabled
  if (btnL1) btnL1.disabled = !enabled || modeLocked
  if (btnL2) btnL2.disabled = !enabled || modeLocked
}

/**
 * 设置加载状态（发送中 → 显示取消按钮，隐藏发送按钮）
 */
export function setLoadingState (loading) {
  const btnSend = document.getElementById('btn-send')
  const btnCancel = document.getElementById('btn-cancel')

  if (loading) {
    if (btnSend) btnSend.style.display = 'none'
    if (btnCancel) {
      btnCancel.classList.remove('hidden')
      btnCancel.disabled = false
    }
    setInputEnabled(false)
  } else {
    if (btnSend) btnSend.style.display = ''
    if (btnCancel) btnCancel.classList.add('hidden')
    setInputEnabled(true)
  }
}

/** 模式是否被锁定（已有会话不可切换） */
let modeLocked = false

/**
 * 设置当前模式
 */
export function setMode (mode) {
  currentMode = mode
  const btnL1 = document.getElementById('btn-mode-l1')
  const btnL2 = document.getElementById('btn-mode-l2')

  if (mode === 'l1') {
    btnL1?.classList.add('active')
    btnL2?.classList.remove('active')
  } else {
    btnL1?.classList.remove('active')
    btnL2?.classList.add('active')
  }
}

/**
 * 锁定模式切换（已有会话选中时调用）
 * 隐藏模式切换器
 */
export function lockMode () {
  modeLocked = true
  const switcher = document.getElementById('mode-switcher')
  if (switcher) switcher.classList.add('hidden')
}

/**
 * 解锁模式切换（新会话时调用）
 * 显示模式切换器
 */
export function unlockMode () {
  modeLocked = false
  const switcher = document.getElementById('mode-switcher')
  const btnL1 = document.getElementById('btn-mode-l1')
  const btnL2 = document.getElementById('btn-mode-l2')
  if (switcher) switcher.classList.remove('hidden')
  if (btnL1) btnL1.disabled = false
  if (btnL2) btnL2.disabled = false
}

/**
 * 获取当前模式
 */
export function getMode () {
  return currentMode
}

function autoResizeInput () {
  const input = document.getElementById('message-input')
  if (!input) return
  input.style.height = 'auto'
  input.style.height = Math.min(input.scrollHeight, 160) + 'px'
}
