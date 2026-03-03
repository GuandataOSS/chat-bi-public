/**
 * markdown.js - Markdown 渲染封装
 *
 * 组合 marked + dompurify + katex + prismjs，提供统一的 Markdown → HTML 转换。
 * 参考 chat-bi 主工程 packages/root/src/utils/core.ts 的 transformToMarkdown。
 *
 * 特殊处理：
 *   - LaTeX 公式（\(...\) 和 \[...\]）→ katex 渲染
 *   - GuanViz.json 代码块 → 占位 div（后续由 viz-chart.js 渲染）
 *   - SQL 代码块 → prismjs 语法高亮
 *   - 表格 → 可滚动容器包裹
 *   - HTML 净化（防 XSS）
 */

import { marked } from 'marked'
import DOMPurify from 'dompurify'
import katex from 'katex'
import Prism from 'prismjs'
import 'prismjs/components/prism-sql'
import 'prismjs/components/prism-python'
import 'prismjs/components/prism-json'


/**
 * 移除零宽字符
 */
function removeZeroWidthChars (str) {
  return str.replace(/[\u200B-\u200D\uFEFF]/g, '')
}

/**
 * 预处理 LaTeX 公式 → katex HTML
 */
function preprocessKatex (text) {
  return text.replace(/\\\(.*?\\\)|\\\[([\s\S]*?)\\\]/g, (match) => {
    try {
      const formula = match.slice(2, -2)
      const displayMode = match.startsWith('\\[')
      return katex.renderToString(formula, { throwOnError: false, displayMode })
    } catch {
      return match
    }
  })
}

/**
 * 配置 marked renderer
 */
function createRenderer () {
  const renderer = new marked.Renderer()

  // 表格：可滚动容器
  renderer.table = function (tableToken) {
    // marked@15 的 table 渲染依赖 this.parser，上下文必须保留当前 this
    const html = marked.Renderer.prototype.table.call(this, tableToken)
    return `<div class="scroll-x">${html}</div>`
  }

  // 链接：新窗口打开
  renderer.link = function (linkToken) {
    return `<a href="${linkToken.href}" target="_blank" rel="noopener">${linkToken.text}</a>`
  }

  // 代码块：语法高亮 + GuanViz 占位
  renderer.code = function (codeToken) {
    const lang = (codeToken.lang || '').toLowerCase()

    // PrismJS 语法高亮
    const grammar = Prism.languages[lang]
    if (grammar) {
      const highlighted = Prism.highlight(codeToken.text, grammar, lang)
      return `<div class="scroll-x"><pre class="language-${lang}"><code class="language-${lang}">${highlighted}</code></pre></div>`
    }

    // 默认
    return `<div class="scroll-x"><pre><code>${codeToken.text}</code></pre></div>`
  }

  // 单波浪删除线保留原样
  renderer.del = function (delToken) {
    if (/^~[^~].*[^~]~$/.test(delToken.raw)) {
      return delToken.raw || delToken.text || ''
    }
    return `<del>${delToken.text}</del>`
  }

  return renderer
}

/**
 * 将 Markdown 文本渲染为安全的 HTML
 *
 * @param {string} text - Markdown 原始文本
 * @returns {string} 净化后的 HTML
 */
export function renderMarkdown (text) {
  if (!text) return ''

  // 1. 零宽字符清理
  let processed = removeZeroWidthChars(text)

  // 2. LaTeX 公式预处理
  processed = preprocessKatex(processed)

  // 3. marked 解析
  marked.use({ renderer: createRenderer() })
  const html = marked.parse(processed)

  // 4. DOMPurify 净化
  return DOMPurify.sanitize(html, {
    ADD_TAGS: ['iframe'],
    ADD_ATTR: ['srcdoc', 'sandbox', 'target'],
  })
}
