/**
 * render-l1.js - L1 问数消息渲染
 *
 * 负责：
 *   1. 分析步骤逐步展示（task_context.history）
 *   2. 图表渲染（调用 viz-chart.js）
 *   3. 数据解读渲染（visual_insight.reply）
 *   4. 错误 / 拒绝场景处理
 */

import { createChart, isMessageHasViz, CHART_TYPE_NAMES } from './viz-chart.js'

// ─── SVG 图标 ─────────────────────────────────────────
const ICONS = {
  loading: `<svg class="spin icon-loading" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
    <path d="M12 2a10 10 0 0 1 10 10" stroke-linecap="round"></path></svg>`,
  success: `<svg class="icon-success" viewBox="0 0 24 24" fill="currentColor">
    <path fill-rule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zm13.36-1.814a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" clip-rule="evenodd" /></svg>`,
  error: `<svg class="icon-error" viewBox="0 0 24 24" fill="currentColor">
    <path fill-rule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25zm-1.72 6.97a.75.75 0 10-1.06 1.06L10.94 12l-1.72 1.72a.75.75 0 101.06 1.06L12 13.06l1.72 1.72a.75.75 0 101.06-1.06L13.06 12l1.72-1.72a.75.75 0 10-1.06-1.06L12 10.94l-1.72-1.72z" clip-rule="evenodd" /></svg>`,
  idea: `<svg class="idea-icon" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 .75a8.25 8.25 0 00-4.135 15.39c.686.398 1.115 1.008 1.134 1.623a.75.75 0 00.577.706c.352.083.71.148 1.074.195.323.041.6-.218.6-.544v-4.661a6.714 6.714 0 01-.937-.171.75.75 0 11.374-1.453 5.261 5.261 0 002.626 0 .75.75 0 11.374 1.452 6.712 6.712 0 01-.937.172v4.66c0 .327.277.586.6.545.364-.047.722-.112 1.074-.195a.75.75 0 00.577-.706c.02-.615.448-1.225 1.134-1.623A8.25 8.25 0 0012 .75z" />
    <path fill-rule="evenodd" d="M9.013 19.9a.75.75 0 01.877-.597 11.319 11.319 0 004.22 0 .75.75 0 11.28 1.473 12.819 12.819 0 01-4.78 0 .75.75 0 01-.597-.876zM9.754 22.344a.75.75 0 01.824-.668 13.682 13.682 0 002.844 0 .75.75 0 11.156 1.492 15.156 15.156 0 01-3.156 0 .75.75 0 01-.668-.824z" clip-rule="evenodd" /></svg>`,
  search: `<svg viewBox="0 0 20 20" fill="currentColor">
    <path fill-rule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clip-rule="evenodd" /></svg>`,
  table: `<svg viewBox="0 0 20 20" fill="currentColor">
    <path fill-rule="evenodd" d="M.99 5.24A2.25 2.25 0 013.25 3h13.5A2.25 2.25 0 0119 5.25l.01 9.5A2.25 2.25 0 0116.76 17H3.26A2.267 2.267 0 011 14.74l-.01-9.5zm8.26 9.52v-3.5l-6.75.01v3.5c0 .414.336.75.75.75h6v-.76zm0-5.25v-3.5l-6.75.01v3.5l6.75-.01zm1.5 0l6.75-.01v-3.5l-6.75.01v3.5zm0 1.5v3.5l6.75-.01v-3.5l-6.75.01z" clip-rule="evenodd" /></svg>`,
  chevronDown: `<svg class="knowledge-toggle" viewBox="0 0 20 20" fill="currentColor">
    <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" /></svg>`,
  ai: `<svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/></svg>`,
}

/** 阶段名称映射 */
const STAGE_NAMES = {
  intent_recognition: '理解问题',
  knowledge_search: '相关业务知识',
  choose_table: '相关表信息',
  reply_generation: '输出结果',
}

/**
 * 计算耗时
 */
function getTimeSpend (message) {
  if (!message.created_at || !message.finished_at) return null
  const start = new Date(message.created_at)
  const end = new Date(message.finished_at)
  const seconds = Math.floor((end - start) / 1000)
  return `${seconds}秒`
}

/**
 * 渲染 L1 消息（一次性完整渲染，用于历史消息加载）
 *
 * @param {HTMLElement} container - 消息容器
 * @param {object} message - L1 消息对象
 * @returns {{ chartInstance: object|null }}
 */
export function renderL1Message (container, message) {
  const renderer = createL1Renderer(container, { animate: false })
  renderer.update(message)
  return { chartInstance: renderer.chartInstance }
}

/**
 * 创建 L1 增量渲染器（用于轮询过程中的实时渲染）
 *
 * 首次调用 update() 创建 DOM 结构，后续调用增量更新：
 *   - 新步骤带动画出现
 *   - 已有步骤保持不变
 *   - 完成时步骤图标从 loading → success
 *   - 文本内容带打字效果
 *
 * @param {HTMLElement} container - 消息容器
 * @returns {{ update: (msg: object) => void, chartInstance: object|null }}
 */
export function createL1Renderer (container, { animate = true } = {}) {
  let chartInstance = null
  let renderedStepCount = 0
  let lastFinalStatus = null
  let lastQueryStatus = null
  let contentRendered = false
  let typingTimer = null

  // DOM 引用
  let answerContent = null
  let knowledgeBody = null
  let knowledgeTitleEl = null
  let knowledgeToggle = null
  let contentArea = null  // 内容区（图表/文字/loading，位于 knowledge 卡片之后）

  function ensureStructure () {
    if (answerContent) return

    const msgDiv = document.createElement('div')
    msgDiv.className = 'msg'

    const answerDiv = document.createElement('div')
    answerDiv.className = 'answer'
    answerDiv.innerHTML = `<div class="icon">${ICONS.ai}</div>`

    answerContent = document.createElement('div')
    answerContent.className = 'answerContent'
    answerDiv.appendChild(answerContent)
    msgDiv.appendChild(answerDiv)
    container.appendChild(msgDiv)

    const knowledgeCard = document.createElement('div')
    knowledgeCard.className = 'knowledge'
    knowledgeCard.innerHTML = `
      <div class="knowledge-header">
        ${ICONS.idea}
        <span class="knowledge-title">正在分析问题...</span>
        ${ICONS.chevronDown}
      </div>
      <div class="knowledge-body"></div>
    `
    answerContent.appendChild(knowledgeCard)

    knowledgeTitleEl = knowledgeCard.querySelector('.knowledge-title')
    knowledgeToggle = knowledgeCard.querySelector('.knowledge-toggle')
    knowledgeBody = knowledgeCard.querySelector('.knowledge-body')

    // 点击展开/收起
    knowledgeCard.querySelector('.knowledge-header').addEventListener('click', () => {
      knowledgeBody.classList.toggle('hidden')
      knowledgeToggle.classList.toggle('collapsed')
    })

    // 内容区占位
    contentArea = document.createElement('div')
    contentArea.className = 'l1-content-area'
    answerContent.appendChild(contentArea)
  }

  function updateSteps (history, message) {
    if (!history?.length) return

    const isFinalCompleted = message.final_status && message.final_status !== 'waiting'

    // 更新已渲染步骤的完成状态
    if (renderedStepCount > 0) {
      const stepItems = knowledgeBody.querySelectorAll('.step-item')
      stepItems.forEach((stepEl, idx) => {
        if (idx < history.length) {
          const h = history[idx]
          const icon = stepEl.querySelector('.step-icon')
          
          // 最后一个步骤（reply_generation）需要等 final_status 完成
          const isLastStep = h.stage === 'reply_generation'
          const shouldComplete = isLastStep ? isFinalCompleted : !!h.end_time
          
          // 如果该步骤应该完成且当前图标还是 loading，则更新为 success
          if (shouldComplete && icon && icon.querySelector('.spin')) {
            icon.innerHTML = ICONS.success
          }
        }
      })
    }

    // 新增步骤
    for (let i = renderedStepCount; i < history.length; i++) {
      const h = history[i]
      const step = document.createElement('div')
      step.className = animate ? 'step-item' : 'step-item visible'

      // 最后一个步骤（reply_generation）需要等 final_status 完成
      const isLastStep = h.stage === 'reply_generation'
      const isStepCompleted = isLastStep ? isFinalCompleted : !!h.end_time
      const iconHtml = isStepCompleted ? ICONS.success : ICONS.loading
      const stageName = STAGE_NAMES[h.stage] || h.stage

      step.innerHTML = `
        <div class="step-icon">${iconHtml}</div>
        <div class="step-content">
          <div class="step-title">${stageName}</div>
        </div>
      `

      const stepContent = step.querySelector('.step-content')

      if (h.stage === 'intent_recognition' && h.content?.rewritten_question) {
        const detail = document.createElement('p')
        detail.className = 'step-detail'
        stepContent.appendChild(detail)
        if (animate) {
          requestAnimationFrame(() => {
            step.classList.add('visible')
            typeWriter(detail, h.content.rewritten_question)
          })
        } else {
          detail.textContent = h.content.rewritten_question
        }
      } else {
        if (h.stage === 'knowledge_search' && h.content?.knowledge?.length) {
          const tag = document.createElement('div')
          tag.className = 'tag-item'
          tag.innerHTML = `${ICONS.search} 搜索知识库`
          stepContent.appendChild(tag)
        } else if (h.stage === 'choose_table' && h.content?.tables?.length) {
          h.content.tables.forEach(t => {
            const tag = document.createElement('div')
            tag.className = 'tag-item'
            tag.innerHTML = `${ICONS.table} ${escapeHtml(t.table_name)}`
            stepContent.appendChild(tag)
          })
        }
        if (animate) {
          requestAnimationFrame(() => step.classList.add('visible'))
        }
      }

      knowledgeBody.appendChild(step)
    }

    renderedStepCount = history.length
  }

  function updateKnowledgeTitle (message) {
    const finalStatus = message.final_status
    if (finalStatus === lastFinalStatus) return

    const timeSpend = getTimeSpend(message)
    let title
    if (finalStatus === 'stopped') {
      title = '已停止分析'
    } else if (finalStatus === 'failure') {
      title = '分析失败'
    } else if (finalStatus === 'success') {
      title = `已完成问数分析${timeSpend ? `（用时 ${timeSpend}）` : ''}`
    } else {
      title = '正在分析问题...'
    }
    knowledgeTitleEl.textContent = title

    // 完成时收起（实时轮询从 waiting 变为完成，或历史消息首次渲染即完成）
    const shouldCollapse = finalStatus && finalStatus !== 'waiting'
    if (shouldCollapse && lastFinalStatus !== finalStatus) {
      knowledgeBody.classList.add('hidden')
      knowledgeToggle.classList.add('collapsed')
    }

    lastFinalStatus = finalStatus
  }

  function updateContent (message) {
    const answerStatus = message.answer_status
    const queryStatus = message.query_status
    const action = message.answer?.action

    // 避免重复渲染最终内容
    if (contentRendered) return

    // 清空内容区
    contentArea.innerHTML = ''

    if (answerStatus === 'waiting') {
      contentArea.innerHTML = `
        <div class="msg-skeleton">
          <div class="line" style="width:75%"></div>
          <div class="line" style="width:50%"></div>
          <div class="line" style="width:66%"></div>
        </div>
      `
      return
    }

    if (answerStatus === 'stopped') {
      contentArea.innerHTML = '<div style="font-size:14px;margin-top:12px;color:var(--color-text-hint)">已取消</div>'
      contentRendered = true
      return
    }

    if (answerStatus === 'failure') {
      const errMsg = message.answer_context?.msg || message.answer_context?.detail || '回答失败'
      contentArea.innerHTML = `<div style="color:var(--color-error);font-size:14px;margin-top:12px">${escapeHtml(errMsg)}</div>`
      contentRendered = true
      return
    }

    // answer_status === 'success'
    if (action === 'query') {
      if (queryStatus === 'waiting') {
        if (lastQueryStatus !== 'waiting') {
          contentArea.innerHTML = `<div style="display:flex;align-items:center;gap:8px;font-size:14px;color:var(--color-text-hint);margin-top:12px">${ICONS.loading} <span>正在查询数据...</span></div>`
          lastQueryStatus = queryStatus
        }
        return
      }

      if (queryStatus === 'success') {
        const isMsgNoData = message.query_stats?.maybe_empty === true
        if (isMsgNoData) {
          const explainText = message.answer?.explain
          const noDataDiv = document.createElement('div')
          noDataDiv.className = 'answer-explain no-data-explain'
          noDataDiv.textContent = explainText || '查询结果为空'
          contentArea.innerHTML = ''
          contentArea.appendChild(noDataDiv)
        } else {
          contentArea.innerHTML = ''
          if (isMessageHasViz(message)) {
            chartInstance = renderChart(contentArea, message)
          }
          if (message.visual_insight?.reply) {
            const insightDiv = document.createElement('div')
            insightDiv.className = 'answer-explain'
            contentArea.appendChild(insightDiv)
            if (animate) {
              typeWriter(insightDiv, message.visual_insight.reply, 10)
            } else {
              insightDiv.textContent = message.visual_insight.reply
            }
          }
        }
        contentRendered = true
        return
      }

      if (queryStatus === 'stopped') {
        contentArea.innerHTML = '<div style="font-size:14px;margin-top:12px;color:var(--color-text-hint)">查询已取消</div>'
        contentRendered = true
        return
      }

      if (queryStatus === 'failure') {
        const errMsg = message.query_context?.err_msg || '查询失败'
        contentArea.innerHTML = `<div style="color:var(--color-error);font-size:14px;margin-top:12px">${escapeHtml(errMsg)}</div>`
        contentRendered = true
        return
      }
    } else if (action === 'reply' || action === 'reject') {
      if (message.answer?.explain) {
        const textDiv = document.createElement('div')
        textDiv.style.cssText = 'font-size:14px;line-height:22px;color:var(--color-text-body-default);margin-top:12px;'
        contentArea.innerHTML = ''
        contentArea.appendChild(textDiv)
        if (animate) {
          typeWriter(textDiv, message.answer.explain)
        } else {
          textDiv.textContent = message.answer.explain
        }
      }
      contentRendered = true
    }
  }

  return {
    get chartInstance () { return chartInstance },

    update (message) {
      ensureStructure()
      updateSteps(message.task_context?.history, message)
      updateKnowledgeTitle(message)
      updateContent(message)
    },

    destroy () {
      if (typingTimer) clearTimeout(typingTimer)
    },
  }
}

// ─── 内部辅助函数 ────────────────────────────────────

/** 打字机效果 */
function typeWriter (element, text, speed = 20) {
  let i = 0
  element.textContent = ''
  element.classList.add('typing-cursor')
  function type () {
    if (i < text.length) {
      element.textContent += text.charAt(i)
      i++
      setTimeout(type, speed)
    } else {
      element.classList.remove('typing-cursor')
    }
  }
  type()
}

function renderChart (container, message) {
  const chartCard = document.createElement('div')
  chartCard.className = 'chart-card'

  const chartName = message.card?.card_meta?.chartName || '数据可视化'

  // 头部：标题 + 图表类型选择器
  chartCard.innerHTML = `
    <div class="chart-header">
      <span class="chart-title">${escapeHtml(chartName)}</span>
      <select class="chart-type-select"></select>
    </div>
    <div class="chart-container"></div>
  `
  container.appendChild(chartCard)

  const chartContainer = chartCard.querySelector('.chart-container')
  const select = chartCard.querySelector('.chart-type-select')

  // 根据图表类型设置容器样式
  const chartType = message.card?.card_meta?.chartType
  if (isTableChart(chartType)) {
    chartContainer.classList.add('chart-table')
  }

  // 初始化 SDK
  const instance = createChart(chartContainer, message)

  if (instance) {
    // 填充图表类型选择器
    const types = instance.getTypes()
    const currentType = chartType || ''
    select.innerHTML = types.map(t =>
      `<option value="${t}" ${t === currentType ? 'selected' : ''}>${CHART_TYPE_NAMES[t] || t}</option>`
    ).join('')

    select.addEventListener('change', (e) => {
      const newType = e.target.value
      // 重置高度
      chartContainer.style.height = ''
      chartContainer.classList.remove('chart-table')
      if (isTableChart(newType)) {
        chartContainer.classList.add('chart-table')
      }
      instance.switchType(newType)
    })

    if (types.length <= 1) {
      select.style.display = 'none'
    }
  } else {
    select.style.display = 'none'
  }

  return instance
}

function isTableChart (chartType) {
  return ['PIVOT_TABLE', 'DETAIL_TABLE'].includes(chartType)
}

/**
 * 渲染用户消息气泡
 */
export function renderUserMessage (container, question) {
  const div = document.createElement('div')
  div.className = 'msg'
  div.innerHTML = `
    <div class="question">
      <div class="questionDiv">
        <div class="questionContent">${escapeHtml(question)}</div>
      </div>
    </div>
  `
  container.appendChild(div)
}

/**
 * 渲染时间分割线
 */
export function renderTimeDivider (container, text) {
  const div = document.createElement('div')
  div.className = 'time-divider'
  div.innerHTML = `<span>${escapeHtml(text)}</span>`
  container.appendChild(div)
}

function escapeHtml (str) {
  const div = document.createElement('div')
  div.textContent = str
  return div.innerHTML
}
