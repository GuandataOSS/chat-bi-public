/**
 * viz-chart.js - GDVizSDK 图表渲染封装
 *
 * 封装观远可视化 SDK 的使用，对外提供简洁接口。
 * GDVizSDK 通过 CDN <script> 加载，挂载在 window.GDVizSDK。
 */

/* global GDVizSDK */

/* global __BI_BASE_URL__, __BI_PUBLIC_PATH__ */

import * as echarts from 'echarts'

/**
 * 创建 L1 图表
 *
 * @param {HTMLElement} container - 图表容器 DOM 元素
 * @param {object} messageData - 消息数据，需包含 message_id, card, query_result
 * @param {object} [options]
 * @param {string} [options.chartType] - 指定图表类型，不传则用消息自带类型
 * @param {'LIGHT'|'DARK'} [options.theme='LIGHT'] - 主题
 * @returns {{ sdk: object, destroy: () => void, switchType: (type: string) => void, getTypes: () => string[] } | null}
 */
export function createChart (container, messageData, options = {}) {
  if (!window.GDVizSDK) {
    console.error('[viz-chart] GDVizSDK 未加载，请确认 CDN script 已引入')
    return null
  }

  if (!messageData?.query_result?.preview?.length) {
    return null
  }

  const theme = options.theme || 'LIGHT'

  try {
    const sdk = new window.GDVizSDK(container, {
      BIAddress: {
        baseUrl: (typeof __BI_BASE_URL__ !== 'undefined' && __BI_BASE_URL__) || window.location.origin,
        publicPath: (typeof __BI_PUBLIC_PATH__ !== 'undefined' && __BI_PUBLIC_PATH__) || '',
      },
      theme: window.GDVizSDK.VizTheme?.[theme] || theme,
    })

    // 设置事件回调（如表格高度变化）
    sdk.setEventCallback((event) => {
      if (event.detail?.name === 'TableHeightChange') {
        const newHeight = event.detail.tableHeight
        container.style.height = `${Math.min(newHeight, 500)}px`
        container.classList.add('has-height')
      }
    })

    // 构造消息格式
    const vizMessage = {
      message_id: messageData.message_id,
      card: messageData.card || null,
      query_result: {
        columns: messageData.query_result?.columns || [],
        preview: messageData.query_result?.preview || [],
      },
    }

    // 渲染
    if (options.chartType) {
      sdk.setMessage(vizMessage, options.chartType)
    } else {
      sdk.setMessage(vizMessage)
    }

    return {
      sdk,
      destroy: () => {
        try { sdk.destroy() } catch { /* ignore */ }
      },
      switchType: (type) => {
        sdk.setMessage(vizMessage, type)
      },
      getTypes: () => {
        try {
          return window.GDVizSDK.getAvailableChartTypes(vizMessage) || []
        } catch { return [] }
      },
    }
  } catch (err) {
    console.error('[viz-chart] 创建图表失败:', err)
    return null
  }
}

/**
 * 创建 L2 报告内嵌的 GuanViz 图表
 *
 * @param {HTMLElement} container - 图表容器 DOM 元素
 * @param {object} vizConfig - GuanViz.json 配置对象
 * @returns {{ destroy: () => void } | null}
 */
export function createGuanVizChart (container, vizConfig) {
  if (!window.GDVizSDK) {
    console.error('[viz-chart] GDVizSDK 未加载')
    return null
  }

  try {
    const chartType = vizConfig?.viz_config?.chartType || ''
    const isTable = ['PIVOT_TABLE', 'DETAIL_TABLE'].includes(chartType)

    const sdk = new window.GDVizSDK(container, {
      BIAddress: {
        baseUrl: (typeof __BI_BASE_URL__ !== 'undefined' && __BI_BASE_URL__) || window.location.origin,
        publicPath: (typeof __BI_PUBLIC_PATH__ !== 'undefined' && __BI_PUBLIC_PATH__) || '',
      },
      theme: window.GDVizSDK.VizTheme?.LIGHT || 'LIGHT',
    })

    // 表格高度自适应
    if (sdk.setEventCallback) {
      sdk.setEventCallback((event) => {
        if (event.detail?.name === 'TableHeightChange') {
          const newHeight = event.detail.tableHeight
          if (newHeight > 0 && newHeight < 520) {
            container.style.height = `${newHeight}px`
          }
        }
      })
    }

    if (isTable) {
      container.classList.add('chart-table')
    }

    sdk.setGuanViz(vizConfig, container.id)

    return {
      sdk,
      destroy: () => {
        try { sdk.destroy() } catch { /* ignore */ }
        container.innerHTML = ''
      },
    }
  } catch (err) {
    console.error('[viz-chart] GuanViz 图表渲染失败:', err)
    container.innerHTML = '<div style="padding:20px;color:red;">图表渲染失败</div>'
    return null
  }
}

/**
 * 创建 ECharts 图表
 *
 * @param {HTMLElement} container - 图表容器 DOM 元素
 * @param {string} code - ECharts.js 代码块内容，需定义 option 变量
 * @returns {{ destroy: () => void } | null}
 */
export function createEchartsChart (container, code) {
  try {
    // 代码块内定义 option 变量，通过 Function 执行并提取
    const fn = new Function(`${code}; return typeof option !== 'undefined' ? option : undefined;`)
    const option = fn()
    if (!option) {
      console.error('[viz-chart] ECharts 代码块未定义 option 变量')
      container.innerHTML = '<div style="padding:20px;color:red;">ECharts 代码未定义 option</div>'
      return null
    }

    const chart = echarts.init(container, null, { renderer: 'canvas' })
    chart.setOption(option, true, false)

    // 容器尺寸变化时自动 resize
    const observer = new ResizeObserver(() => chart.resize())
    observer.observe(container)

    return {
      chart,
      destroy: () => {
        observer.disconnect()
        try { chart.dispose() } catch { /* ignore */ }
      },
    }
  } catch (err) {
    console.error('[viz-chart] ECharts 渲染失败:', err)
    container.innerHTML = '<div style="padding:20px;color:red;">ECharts 渲染失败</div>'
    return null
  }
}

/**
 * 检查消息是否包含可视化数据
 */
export function isMessageHasViz (messageData) {
  if (!window.GDVizSDK) return false
  try {
    return window.GDVizSDK.isMessageHasViz(messageData)
  } catch {
    return !!(messageData?.query_result?.preview?.length)
  }
}

/** 图表类型中文映射 */
export const CHART_TYPE_NAMES = {
  SINGLE_VALUE: '指标卡',
  KPI_CARD: '对比指标卡',
  PIVOT_TABLE: '表格',
  DETAIL_TABLE: '明细表',
  PROGRESS_BAR: '进度条',
  BASIC_COLUMN: '单柱图',
  BASIC_BAR: '单条图',
  BASIC_LINE: '单线图',
  PIE: '饼图',
  MULTI_LINE: '多线图',
  GROUPED_COLUMN: '簇状图',
  STACKED_COLUMN: '堆积图',
  STACKED_SPLIT_COLUMN: '分组堆积图',
  PERCENT_STACKED_COLUMN: '百分比堆积图',
  GROUPED_COLUMN_WITH_LINE: '簇状 + 折线图',
  STACKED_COLUMN_WITH_LINE: '堆积 + 折线图',
  GROUPED_COLUMN_WITH_SYMBOL: '簇状 + 符号图',
  STACKED_COLUMN_WITH_SYMBOL: '堆积 + 符号图',
  BASIC_BUBBLE: '气泡图',
}
