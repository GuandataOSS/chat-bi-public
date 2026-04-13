/**
 * render-l2.js - L2 洞察分析消息渲染
 *
 * 负责：
 *   1. 解析 v4 单轮数据（assistant.status / assistant.process）
 *   2. 分析步骤卡片渲染（知识卡片 + 步骤项）
 *   3. 工具步骤渲染（query_data / search_web / search_knowledge / python_executor / think）
 *   4. 最终报告卡片渲染（报告标题卡 + 侧边栏）
 *   5. 报告内容渲染（Markdown + 内嵌 GuanViz 图表）
 */

import { renderMarkdown } from './markdown.js'
import { createGuanVizChart, createEchartsChart } from './viz-chart.js'
import dayjs from 'dayjs'

// ─── SVG 图标 ─────────────────────────────────────────
const ICONS = {
  loading: `<svg class="spin icon-loading" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
    <path d="M12 2a10 10 0 0 1 10 10" stroke-linecap="round"></path></svg>`,
  success: `<svg class="icon-success" viewBox="0 0 24 24" fill="currentColor">
    <path fill-rule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zm13.36-1.814a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" clip-rule="evenodd" /></svg>`,
  error: `<svg class="icon-error" viewBox="0 0 24 24" fill="currentColor">
    <path fill-rule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25zm-1.72 6.97a.75.75 0 10-1.06 1.06L10.94 12l-1.72 1.72a.75.75 0 101.06 1.06L12 13.06l1.72 1.72a.75.75 0 101.06-1.06L13.06 12l1.72-1.72a.75.75 0 10-1.06-1.06L12 10.94l-1.72-1.72z" clip-rule="evenodd" /></svg>`,
  stopped: `<svg class="icon-stopped" viewBox="0 0 24 24" fill="currentColor">
    <path fill-rule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zm6-2.438a.75.75 0 01.75-.75h6a.75.75 0 01.75.75v4.876a.75.75 0 01-.75.75H9a.75.75 0 01-.75-.75V9.562z" clip-rule="evenodd" /></svg>`,
  idea: `<svg class="idea-icon" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 .75a8.25 8.25 0 00-4.135 15.39c.686.398 1.115 1.008 1.134 1.623a.75.75 0 00.577.706c.352.083.71.148 1.074.195.323.041.6-.218.6-.544v-4.661a6.714 6.714 0 01-.937-.171.75.75 0 11.374-1.453 5.261 5.261 0 002.626 0 .75.75 0 11.374 1.452 6.712 6.712 0 01-.937.172v4.66c0 .327.277.586.6.545.364-.047.722-.112 1.074-.195a.75.75 0 00.577-.706c.02-.615.448-1.225 1.134-1.623A8.25 8.25 0 0012 .75z" />
    <path fill-rule="evenodd" d="M9.013 19.9a.75.75 0 01.877-.597 11.319 11.319 0 004.22 0 .75.75 0 11.28 1.473 12.819 12.819 0 01-4.78 0 .75.75 0 01-.597-.876zM9.754 22.344a.75.75 0 01.824-.668 13.682 13.682 0 002.844 0 .75.75 0 11.156 1.492 15.156 15.156 0 01-3.156 0 .75.75 0 01-.668-.824z" clip-rule="evenodd" /></svg>`,
  chevronDown: `<svg class="knowledge-toggle" viewBox="0 0 20 20" fill="currentColor">
    <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" /></svg>`,
  ai: `<svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/></svg>`,
  calculation: `<svg viewBox="0 0 20 20" fill="currentColor">
    <path fill-rule="evenodd" d="M.99 5.24A2.25 2.25 0 013.25 3h13.5A2.25 2.25 0 0119 5.25l.01 9.5A2.25 2.25 0 0116.76 17H3.26A2.267 2.267 0 011 14.74l-.01-9.5zm8.26 9.52v-3.5l-6.75.01v3.5c0 .414.336.75.75.75h6v-.76zm0-5.25v-3.5l-6.75.01v3.5l6.75-.01zm1.5 0l6.75-.01v-3.5l-6.75.01v3.5zm0 1.5v3.5l6.75-.01v-3.5l-6.75.01z" clip-rule="evenodd" /></svg>`,
  code: `<svg viewBox="0 0 20 20" fill="currentColor">
    <path fill-rule="evenodd" d="M6.28 5.22a.75.75 0 010 1.06L2.56 10l3.72 3.72a.75.75 0 01-1.06 1.06L.97 10.53a.75.75 0 010-1.06l4.25-4.25a.75.75 0 011.06 0zm7.44 0a.75.75 0 011.06 0l4.25 4.25a.75.75 0 010 1.06l-4.25 4.25a.75.75 0 01-1.06-1.06L17.44 10l-3.72-3.72a.75.75 0 010-1.06zM11.377 2.011a.75.75 0 01.612.867l-2.5 14.5a.75.75 0 01-1.478-.255l2.5-14.5a.75.75 0 01.866-.612z" clip-rule="evenodd" /></svg>`,
  report: `<svg viewBox="0 0 20 20" fill="currentColor">
    <path fill-rule="evenodd" d="M3 3.5A1.5 1.5 0 014.5 2h6.879a1.5 1.5 0 011.06.44l4.122 4.12A1.5 1.5 0 0117 7.622V16.5a1.5 1.5 0 01-1.5 1.5h-11A1.5 1.5 0 013 16.5v-13zm10.857 5.691a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 00-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clip-rule="evenodd" /></svg>`,
  plan: `<svg viewBox="0 0 20 20" fill="currentColor">
    <path fill-rule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clip-rule="evenodd" /></svg>`,
  web: `<svg viewBox="0 0 20 20" fill="currentColor">
    <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM4.332 8.027a6.012 6.012 0 011.912-2.706C6.512 5.73 6.974 6 7.5 6A1.5 1.5 0 019 7.5V8a2 2 0 004 0 2 2 0 011.523-1.943A5.977 5.977 0 0116 10c0 .34-.028.675-.083 1H15a2 2 0 00-2 2v2.197A5.973 5.973 0 0110 16v-2a2 2 0 00-2-2 2 2 0 01-2-2 2 2 0 00-1.668-1.973z" clip-rule="evenodd" /></svg>`,
  search: `<svg viewBox="0 0 20 20" fill="currentColor">
    <path fill-rule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clip-rule="evenodd" /></svg>`,
  chatReport: `<svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z"/>
    <polyline points="14 2 14 8 20 8" fill="none" stroke="white" stroke-width="1.5"/>
    <line x1="16" y1="13" x2="8" y2="13" stroke="white" stroke-width="1.5"/>
    <line x1="16" y1="17" x2="8" y2="17" stroke="white" stroke-width="1.5"/>
    <polyline points="10 9 9 9 8 9" stroke="white" stroke-width="1.5"/></svg>`,
}

/** 工具名称映射 */
const TOOL_NAMES = {
  query_data: '数据查询',
  python_executor: '代码执行',
  create_visualization: '生成图表',
  generate_report: '生成报告',
  search_web: '联网搜索',
  search_knowledge: '知识检索',
  think: '深度思考',
  update_plan: '更新计划',
}

/** 工具图标映射 */
const TOOL_ICON_MAP = {
  query_data: 'calculation',
  python_executor: 'code',
  create_visualization: 'report',
  generate_report: 'report',
  search_web: 'web',
  search_knowledge: 'search',
  think: 'idea',
  update_plan: 'plan',
}

/** 计划类步骤 */
const PLAN_PROCESS_NAMES = ['update_plan']

/** 支持的步骤白名单（不在名单内的步骤将被隐藏） */
const SUPPORTED_PROCESS_NAMES = new Set([
  ...Object.keys(TOOL_NAMES),
  ...PLAN_PROCESS_NAMES,
])

/**
 * 获取本轮 assistant
 */
function getAssistant (round) {
  return round?.assistant || null
}

/**
 * 获取 process 列表
 */
function getProcessItems (round) {
  const assistant = getAssistant(round)
  return Array.isArray(assistant?.process) ? assistant.process : []
}

/**
 * 获取最终结论
 */
function getFinalResult (round) {
  const content = getAssistant(round)?.content
  return typeof content === 'string' && content.trim() ? content : null
}

/**
 * 提取报告标题
 */
function getReportTitle (content) {
  if (!content || typeof content !== 'string') return null
  const match = content.match(/^#\s+(.+)$/m)
  return match ? match[1].trim() : null
}

/**
 * 获取步骤执行状态
 */
function getProcessState (processItem) {
  if (!processItem?.finished_at) {
    return { completed: false, success: null, stopped: false }
  }

  const content = processItem.content
  let stopped = false
  let failed = false

  if (content && typeof content === 'object') {
    const status = content?.result?.status || content?.status
    if (status === 'stopped') {
      stopped = true
    } else if (status === 'failure') {
      failed = true
    }

    if (Array.isArray(content?.results)) {
      stopped = stopped || content.results.some(item => item?.status === 'stopped')
      failed = failed || content.results.some(item => item?.status === 'failure')
    }
  }

  return { completed: true, success: !failed && !stopped, stopped }
}

/**
 * 获取最新的计划内容
 */
function getLatestPlanContent (processItems, isComplete) {
  for (let i = processItems.length - 1; i >= 0; i--) {
    const processItem = processItems[i]
    if (processItem.name === 'update_plan') {
      const planContent = processItem.arguments?.plan
      if (planContent && Array.isArray(planContent)) {
        return { type: 'list', content: planContent, isComplete }
      }
    }
  }
  return null
}

/**
 * 渲染计划列表 HTML
 */
function renderPlanListHtml (planData) {
  if (!planData) return ''

  if (planData.type === 'markdown') {
    return `<div class="thinking-item">${renderMarkdown(planData.content || '')}</div>`
  }

  const items = planData.content.map(plan => {
    const isInProgress = plan.status === 'in_progress'
    const isCompleted = plan.status === 'completed'

    if (isInProgress && !planData.isComplete) {
      return `<li>
        <svg class="plan-loading spin icon-loading" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
          <path d="M12 2a10 10 0 0 1 10 10" stroke-linecap="round"></path>
        </svg>
        <span>${escapeHtml(plan.step)}</span>
      </li>`
    } else {
      return `<li>
        <input type="checkbox" disabled ${isCompleted ? 'checked' : ''}>
        <span>${escapeHtml(plan.step)}</span>
      </li>`
    }
  }).join('')

  return `<div class="plan-list"><ul>${items}</ul></div>`
}

/**
 * 渲染 think 步骤内容
 */
function renderThinkContentHtml (processItem) {
  const thought = typeof processItem?.arguments?.thought === 'string'
    ? processItem.arguments.thought
    : ''
  const content = thought || (typeof processItem?.content === 'string' ? processItem.content : '')
  if (!content) return ''
  return `<div class="thinking-item">${renderMarkdown(content)}</div>`
}

/**
 * 提取 failure 详情
 */
function getAssistantFailureInfo (assistant) {
  if (assistant?.status !== 'failure') return null

  const rawContent = typeof assistant?.content === 'string' ? assistant.content.trim() : ''
  if (!rawContent) {
    return {
      message: '问题回答失败，请尝试重新提问',
      detail: '',
    }
  }

  try {
    const parsed = JSON.parse(rawContent)
    return {
      message: parsed?.msg || parsed?.message || '问题回答失败，请尝试重新提问',
      detail: parsed?.detail || '',
    }
  } catch {
    return {
      message: '问题回答失败，请尝试重新提问',
      detail: rawContent,
    }
  }
}

/**
 * 计算耗时
 */
function getTimeSpend (round) {
  const assistant = getAssistant(round)
  const processItems = getProcessItems(round)
  const startTime = round?.user?.created_at || assistant?.created_at || processItems[0]?.created_at
  const latestFinishedProcess = [...processItems].reverse().find(item => item?.finished_at)
  const endTime = assistant?.finished_at
    || latestFinishedProcess?.finished_at
    || assistant?.created_at

  if (!startTime || !endTime) return null

  const start = new Date(startTime)
  const end = new Date(endTime)
  const seconds = Math.floor((end - start) / 1000)
  if (Number.isNaN(seconds) || seconds < 0) return null
  return `${seconds}秒`
}

/**
 * 渲染 L2 洞察消息
 *
 * @param {HTMLElement} container - 消息容器
 * @param {{ user?: object, assistant?: object }} round - 当前轮次
 * @param {object} [options]
 * @param {boolean} [options.isComplete=false] - 是否已完成
 * @param {boolean} [options.stopped=false] - 是否被用户停止
 * @param {string} [options.error] - 错误信息
 */
export function renderL2Messages (container, round = {}, options = {}) {
  const { isComplete = false, stopped = false, error = '' } = options

  // 清空之前的 L2 渲染内容
  const existingL2 = container.querySelector('.l2-response')
  if (existingL2) existingL2.remove()

  // 外层包裹：.msg > .answer > .icon + .answerContent
  const wrapper = document.createElement('div')
  wrapper.className = 'l2-response msg'

  const answerDiv = document.createElement('div')
  answerDiv.className = 'answer'
  answerDiv.innerHTML = `<div class="icon">${ICONS.ai}</div>`

  const answerContent = document.createElement('div')
  answerContent.className = 'answerContent'
  answerDiv.appendChild(answerContent)
  wrapper.appendChild(answerDiv)

  const assistant = getAssistant(round)
  const processItems = getProcessItems(round)
  const finalContent = getFinalResult(round)
  const reportTitle = getReportTitle(finalContent)
  const timeSpend = getTimeSpend(round)
  const hasStoppedStep = processItems.some(item => getProcessState(item).stopped)
  const assistantStatus = assistant?.status || ''

  const isStopped = stopped || assistantStatus === 'stopped' || hasStoppedStep

  // 1. 知识卡片（分析过程）
  let knowledgeTitle
  if (error) {
    knowledgeTitle = '洞察分析失败'
  } else if (isComplete && assistantStatus === 'failure') {
    knowledgeTitle = `洞察分析失败${timeSpend ? `（用时 ${timeSpend}）` : ''}`
  } else if (isStopped) {
    knowledgeTitle = `已停止分析${timeSpend ? `（用时 ${timeSpend}）` : ''}`
  } else if (isComplete) {
    knowledgeTitle = `已完成洞察分析${timeSpend ? `（用时 ${timeSpend}）` : ''}`
  } else {
    knowledgeTitle = '正在分析中...'
  }

  const knowledgeCard = document.createElement('div')
  knowledgeCard.className = 'knowledge'

  // 完成的消息默认收起分析过程
  const bodyHidden = isComplete ? ' hidden' : ''
  const toggleCollapsed = isComplete ? ' collapsed' : ''

  knowledgeCard.innerHTML = `
    <div class="knowledge-header">
      ${ICONS.idea}
      <span class="knowledge-title">${knowledgeTitle}</span>
      ${ICONS.chevronDown.replace('class="knowledge-toggle"', `class="knowledge-toggle${toggleCollapsed}"`)}
    </div>
    <div class="knowledge-body${bodyHidden}"></div>
  `
  answerContent.appendChild(knowledgeCard)

  // 点击展开/收起
  const knowledgeHeader = knowledgeCard.querySelector('.knowledge-header')
  const knowledgeBody = knowledgeCard.querySelector('.knowledge-body')
  knowledgeHeader.addEventListener('click', () => {
    knowledgeBody.classList.toggle('hidden')
    knowledgeCard.querySelector('.knowledge-toggle').classList.toggle('collapsed')
  })

  // 2. 渲染分析步骤

  // 2a. 计划步骤
  const hasPlanTool = processItems.some(item => PLAN_PROCESS_NAMES.includes(item.name))
  if (hasPlanTool) {
    const planData = getLatestPlanContent(processItems, isComplete)

    if (planData) {
      const planStep = createStepItem('分析计划', true)
      const planContent = document.createElement('div')
      planContent.innerHTML = renderPlanListHtml(planData)
      planStep.querySelector('.step-content').appendChild(planContent)
      markStepComplete(planStep, true)
      knowledgeBody.appendChild(planStep)
    }
  }

  // 2b. 工具调用步骤
  processItems.forEach((processItem) => {
    // 跳过计划类工具（已在上面处理）
    if (PLAN_PROCESS_NAMES.includes(processItem.name)) return

    // 不支持的工具：跳过并打印警告
    if (!SUPPORTED_PROCESS_NAMES.has(processItem.name)) {
      console.warn(`[render-l2] 未支持的步骤，已跳过: ${processItem.name}`)
      return
    }

    // think：内联渲染思考内容
    if (processItem.name === 'think') {
      const thinkStep = createStepItem(TOOL_NAMES[processItem.name] || '深度思考', true)
      const thinkContent = document.createElement('div')
      thinkContent.innerHTML = renderThinkContentHtml(processItem)
      thinkStep.querySelector('.step-content').appendChild(thinkContent)
      const state = getProcessState(processItem)
      if (state.completed) {
        markStepComplete(thinkStep, state.success !== false, state.stopped)
      }
      knowledgeBody.appendChild(thinkStep)
      return
    }

    // 普通工具调用（query_data、python_executor、generate_report、create_visualization 等统一渲染）
    const stepTitle = TOOL_NAMES[processItem.name] || processItem.name
    const step = createStepItem(stepTitle, true)

    // 添加工具调用详情项
    const toolItem = createToolCallItem(processItem)
    step.querySelector('.step-content').appendChild(toolItem)

    const state = getProcessState(processItem)
    if (state.completed) {
      markStepComplete(step, state.success !== false, state.stopped)
    }

    knowledgeBody.appendChild(step)
  })

  // 3. 最终结论
  if (error) {
    // 报错状态
    const errDiv = document.createElement('div')
    errDiv.className = 'l2-error-msg'
    errDiv.textContent = `洞察失败: ${error}`
    answerContent.appendChild(errDiv)
  } else if (isComplete && assistantStatus === 'failure') {
    const failureInfo = getAssistantFailureInfo(assistant)
    const failDiv = document.createElement('div')
    failDiv.className = 'l2-error-msg'
    failDiv.innerHTML = `
      <div>${escapeHtml(failureInfo?.message || '问题回答失败，请尝试重新提问')}</div>
      ${failureInfo?.detail ? `<div class="l2-error-detail">${renderMarkdown(failureInfo.detail)}</div>` : ''}
    `
    answerContent.appendChild(failDiv)
  } else if (isStopped && !finalContent) {
    // 被用户停止，无最终内容
    const stoppedDiv = document.createElement('div')
    stoppedDiv.className = 'l2-stopped-msg'
    stoppedDiv.textContent = '已停止生成，您可以继续提问'
    answerContent.appendChild(stoppedDiv)
  } else if (isComplete && finalContent) {
    const createdAt = assistant?.finished_at || assistant?.created_at || new Date().toISOString()

    if (reportTitle) {
      // 内容以 # 开头，判定为报告 → 显示报告标题卡片，点击打开侧边栏
      const titleCard = document.createElement('div')
      titleCard.className = 'report-title-card'
      titleCard.innerHTML = `
        <svg class="report-icon" viewBox="0 0 24 24" fill="currentColor">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z"/>
          <polyline points="14 2 14 8 20 8" fill="none" stroke="white" stroke-width="1.5"/>
          <line x1="16" y1="13" x2="8" y2="13" stroke="white" stroke-width="1.5"/>
          <line x1="16" y1="17" x2="8" y2="17" stroke="white" stroke-width="1.5"/>
        </svg>
        <div class="report-info">
          <div class="report-title">${escapeHtml(reportTitle)}</div>
          <div class="report-time">创建时间: ${formatTime(createdAt)}</div>
        </div>
      `
      titleCard.addEventListener('click', () => {
        openSidePanel(finalContent, createdAt)
      })
      answerContent.appendChild(titleCard)
    } else {
      // 非报告 → 直接渲染内容（Markdown + 图表）
      renderResultContent(answerContent, finalContent)
    }
  } else if (isComplete && !finalContent && (processItems.length > 0 || assistantStatus === 'failure' || assistant)) {
    // 完成但无最终内容（可能回答失败）
    const failDiv = document.createElement('div')
    failDiv.className = 'l2-error-msg'
    failDiv.textContent = '问题回答失败，请尝试重新提问'
    answerContent.appendChild(failDiv)
  } else if (!isComplete) {
    // 进行中，显示 loading
    const loadingDiv = document.createElement('div')
    loadingDiv.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:14px;color:var(--color-text-hint);margin-top:12px;'
    loadingDiv.innerHTML = `${ICONS.loading} <span>正在分析中...</span>`
    answerContent.appendChild(loadingDiv)
  }

  container.appendChild(wrapper)
}

// ─── 内部辅助 ────────────────────────────────────────

/**
 * 创建步骤项
 */
function createStepItem (title, visible = false) {
  const step = document.createElement('div')
  step.className = `step-item${visible ? ' visible' : ''}`
  step.innerHTML = `
    <div class="step-icon">${ICONS.loading}</div>
    <div class="step-content">
      <div class="step-title">${escapeHtml(title)}</div>
    </div>
  `
  return step
}

/**
 * 标记步骤完成
 * @param {HTMLElement} stepElement
 * @param {boolean} success
 * @param {boolean} [isStopped=false]
 */
function markStepComplete (stepElement, success = true, isStopped = false) {
  const iconEl = stepElement.querySelector('.step-icon')
  if (isStopped) {
    iconEl.innerHTML = ICONS.stopped
  } else {
    iconEl.innerHTML = success ? ICONS.success : ICONS.error
  }
}

/**
 * 创建工具调用项
 */
function createToolCallItem (processItem) {
  const toolName = TOOL_NAMES[processItem.name] || processItem.name
  const iconName = TOOL_ICON_MAP[processItem.name] || 'code'

  let content = ''
  if (processItem.name === 'query_data' && processItem.arguments?.questions) {
    content = processItem.arguments.questions[0] || ''
  } else if (processItem.name === 'python_executor' && processItem.arguments?.code) {
    content = processItem.arguments.code.split('\n')[0] + '...'
  } else if (processItem.name === 'search_web' && processItem.arguments?.query) {
    content = processItem.arguments.query
  } else if (processItem.name === 'search_knowledge' && processItem.arguments?.query) {
    content = processItem.arguments.query
  } else if (processItem.name === 'generate_report') {
    content = '生成最终报告'
  } else if (processItem.name === 'create_visualization') {
    content = '生成图表配置'
  } else if (typeof processItem.content === 'string') {
    content = processItem.content.slice(0, 60)
  }

  const item = document.createElement('div')
  item.className = 'tool-call-item'
  item.innerHTML = `
    ${ICONS[iconName] || ICONS.code}
    <span class="tool-name">${escapeHtml(toolName)}</span>
    <span class="tool-content">${escapeHtml(content)}</span>
  `
  return item
}

/** 图表代码块分割正则（匹配 GuanViz.json 和 ECharts.js） */
const CHART_BLOCK_SPLIT_RE = /(```(?:GuanViz\.json|ECharts\.js)\s*[\s\S]*?\s*```)/g
const GUANVIZ_EXTRACT_RE = /^```GuanViz\.json\s*([\s\S]*?)\s*```$/
const ECHARTS_EXTRACT_RE = /^```ECharts\.js\s*([\s\S]*?)\s*```$/

/**
 * 渲染最终内容到指定容器
 * 按图表代码块 split，markdown / GuanViz / ECharts 分段渲染，同步输出
 */
function renderResultContent (container, content) {
  const wrapper = document.createElement('div')
  wrapper.className = 'report-content'

  const segments = content.split(CHART_BLOCK_SPLIT_RE)

  segments.forEach(segment => {
    if (!segment.trim()) return

    // GuanViz.json 图表
    const vizMatch = segment.match(GUANVIZ_EXTRACT_RE)
    if (vizMatch) {
      try {
        const config = JSON.parse(vizMatch[1])
        const chartEl = document.createElement('div')
        chartEl.className = 'chart-wrapper'
        const chartContainer = document.createElement('div')
        chartContainer.className = 'chart-container'
        chartContainer.id = `guanviz-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        chartEl.appendChild(chartContainer)
        wrapper.appendChild(chartEl)
        requestAnimationFrame(() => {
          createGuanVizChart(chartContainer, config)
        })
      } catch (e) {
        console.error('GuanViz.json 解析失败:', e)
        const errDiv = document.createElement('div')
        errDiv.className = 'chart-wrapper'
        errDiv.innerHTML = '<div style="padding:20px;color:red;">图表配置解析失败</div>'
        wrapper.appendChild(errDiv)
      }
      return
    }

    // ECharts.js 图表
    const echartsMatch = segment.match(ECHARTS_EXTRACT_RE)
    if (echartsMatch) {
      const chartEl = document.createElement('div')
      chartEl.className = 'chart-wrapper'
      const chartContainer = document.createElement('div')
      chartContainer.className = 'chart-container'
      chartEl.appendChild(chartContainer)
      wrapper.appendChild(chartEl)
      requestAnimationFrame(() => {
        createEchartsChart(chartContainer, echartsMatch[1])
      })
      return
    }

    // Markdown 文本段
    const html = renderMarkdown(segment)
    if (html.trim()) {
      const mdDiv = document.createElement('div')
      mdDiv.innerHTML = html
      wrapper.appendChild(mdDiv)
    }
  })

  container.appendChild(wrapper)
}

function openSidePanel (reportContent, createdAt) {
  const sideContainer = document.getElementById('rightSideContainer')
  const overlay = document.getElementById('sideOverlay')
  const timeEl = document.getElementById('sidePanelTime')
  const wrapper = document.getElementById('sidePanelReportWrapper')

  if (!sideContainer || !overlay || !wrapper) return

  if (timeEl) {
    timeEl.textContent = `创建时间: ${formatTime(createdAt)}`
  }

  wrapper.innerHTML = ''

  // 先打开侧边栏，等动画结束后再渲染内容
  sideContainer.classList.add('open')
  overlay.classList.add('visible')

  sideContainer.addEventListener('transitionend', function onEnd () {
    sideContainer.removeEventListener('transitionend', onEnd)
    renderResultContent(wrapper, reportContent)
  }, { once: true })
}

/**
 * 关闭侧边栏（暴露给全局，供 HTML onclick 调用）
 */
export function closeSidePanel () {
  const sideContainer = document.getElementById('rightSideContainer')
  const overlay = document.getElementById('sideOverlay')
  if (sideContainer) sideContainer.classList.remove('open')
  if (overlay) overlay.classList.remove('visible')
}

/**
 * 格式化时间
 */
function formatTime (dateStr) {
  try {
    return dayjs(dateStr).format('YYYY-MM-DD HH:mm:ss')
  } catch {
    return dateStr || ''
  }
}

function escapeHtml (str) {
  if (!str) return ''
  const div = document.createElement('div')
  div.textContent = str
  return div.innerHTML
}
