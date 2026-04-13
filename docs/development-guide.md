# ChatBI Public API 开发指南

## 1. 概述

ChatBI 提供了一套 Public API，允许客户在自己的前端中集成 ChatBI 的问数（L1）和洞察分析（L2）能力。本指南基于此项目，详细说明如何使用这些 API 构建一个完整的 ChatBI 前端。

**核心能力：**

- **L1 问数（Query）**：用户输入自然语言问题，系统自动理解意图、生成 SQL、查询数据，并以图表形式展示结果
- **L2 洞察分析（Insight）**：基于 Agent 的多步分析，支持数据查询、Python 计算、网络搜索等工具调用，最终生成包含图表的 Markdown 报告

---

## 2. 功能-文件-接口对照表

| 前台功能 | 对应文件 | 相关接口 / Workflow |
|---|---|---|
| 配置连接 | `src/config.js` | 无接口，本地配置管理 |
| 统一 HTTP 请求 | `src/http.js` | axios 拦截器注入 `/api/chat` 前缀 + 鉴权 header |
| 主题列表 | `src/api/theme.js`, `src/app.js` | [`POST /public-api/theme/list-theme`](https://api.guandata.com/apidoc/docs-site/6000016/3475543e0) |
| 主题配置 | `src/api/theme.js` | [`GET /public-api/config/get-theme-config`](https://api.guandata.com/apidoc/docs-site/6000016/3475709e0) |
| 会话列表 | `src/api/session.js`, `src/render-session-list.js` | [`GET /public-api/chat/list-session`](https://api.guandata.com/apidoc/docs-site/6000016/3475712e0) |
| 会话管理（重命名/删除） | `src/api/session.js`, `src/render-session-list.js` | [`POST /public-api/chat/rename-session`](https://api.guandata.com/apidoc/docs-site/6000016/3475717e0), [`POST /public-api/chat/delete-session`](https://api.guandata.com/apidoc/docs-site/6000016/3475716e0) |
| L1 问数 | `src/api/l1-message.js`, `src/chat-l1.js`, `src/render-l1.js` | [`POST /public-api/chat/send-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475710e0) → 轮询 [`GET /public-api/chat/get-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475771e0)（详见 L1 流程） |
| L2 洞察分析 | `src/api/l2-message.js`, `src/chat-l2.js`, `src/render-l2.js` | [`POST /public-api/chat/send-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475710e0) → 轮询 [`GET /public-api/chat/get-session-status`](https://api.guandata.com/apidoc/docs-site/6000016/3475720e0) + [`GET /public-api/chat/v4/get-agent-response`](https://api.guandata.com/apidoc/docs-site/6000016/3476173e0)（详见 L2 流程） |
| 取消问答 | `src/api/l1-message.js`, `src/chat-l2.js` | [`POST /public-api/chat/cancel-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475722e0)（L1 直接取消，L2 取消后继续轮询等 IDLE） |
| 空行查询解释 | `src/api/l1-message.js`, `src/app.js`, `src/render-l1.js` | [`POST /public-api/chat/explain-sql`](https://api.guandata.com/apidoc/docs-site/6000016/3475725e0)（查询结果为空时获取 SQL 解释） |
| L1 图表渲染 | `src/viz-chart.js`, `src/render-l1.js` | `GDVizSDK.setMessage()`（本地渲染，无接口调用） |
| L2 结果渲染 | `src/markdown.js`, `src/render-l2.js`, `src/viz-chart.js` | `marked` + `GDVizSDK.setGuanViz()` + `echarts`（本地渲染） |
| 点赞/点踩 | `src/api/feedback.js` | [`POST /public-api/feedback/vote-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475734e0) |
| 收藏消息 | `src/api/feedback.js` | [`POST /public-api/feedback/collect-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475731e0), [`POST /public-api/feedback/cancel-collect-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475733e0), [`GET /public-api/feedback/list-collected-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475726e0) |

---

## 3. 认证鉴权

### 3.1 鉴权方式

ChatBI Public API 使用 **Cookie + 请求头** 双重鉴权：

| 鉴权要素 | 说明 |
|---|---|
| `uIdToken` Cookie | 用户登录后由平台颁发的认证 token，随请求自动携带 |
| `domain-id` Header | 用户所属 Domain ID，需 **Base64 编码** |
| `user-id` Header | 用户登录 ID，需 **Base64 编码** |
| `device-id` Header | 设备标识 |
| `chat-frontend-version` Header | 前端版本标识，请使用对应的 `chat-bi-web` 的版本。后端会根据此版本号判断并启用特定功能。如果不确定版本号，可在浏览器中打开 ChatBI 并查看任一请求的 `chat-frontend-version` Header 获取 |

### 3.2 请求路径前缀

所有 ChatBI 接口都有统一的公共前缀 `/api/chat`，Public API 的完整路径格式为：

```
/api/chat/public-api/{module}/{action}
```

示例：
- 发送消息：`POST /api/chat/public-api/chat/send-message`
- 获取主题列表：`POST /api/chat/public-api/theme/list-theme`

### 3.3 代码实现

在 `src/http.js` 中，使用 axios 拦截器统一处理：

```javascript
import axios from 'axios'

const http = axios.create({
  timeout: 120000,
  withCredentials: true,  // 确保 cookie 自动携带
})

// 请求拦截器：拼接路径前缀 + 注入鉴权 header
http.interceptors.request.use((cfg) => {
  cfg.url = '/api/chat' + cfg.url    // 拼接公共前缀
  cfg.headers['device-id'] = 'device-id'
  cfg.headers['chat-frontend-version'] = 'chat-bi-web-version'
  return cfg
})

// 响应拦截器：解开 API 统一响应包装 { code, message, data }
http.interceptors.response.use((response) => {
  const body = response.data
  if (body && typeof body === 'object' && 'code' in body) {
    if (body.code !== 0 && body.code !== 200) {
      return Promise.reject(new Error(body.message || `API error: ${body.code}`))
    }
    return body.data  // 直接返回内层业务数据
  }
  return body
})
```

> **注意**：响应拦截器会自动解包 `{ code, message, data }` 结构并检查错误码，API 函数直接拿到的就是内层 `data` 字段的值，无需再手动 `res.data`。

### 3.4 开发环境代理

开发时通过 Vite 内置 proxy 解决跨域：

```javascript
// vite.config.js
server: {
  proxy: {
    '/api/chat': {
      target: 'https://your-bi-platform.com',
      changeOrigin: true,
      cookieDomainRewrite: 'localhost',
    }
  }
}
```

---

## 4. API 参考

> 完整的接口请求参数与响应结构请查阅 [ChatBI Public API 文档](https://api.guandata.com/apidoc/docs-site/6000016)。
>
> 所有接口返回 JSON，统一包装为 `{ "code": 0, "message": "SUCCESS", "data": { ... } }`。

### 4.1 主题管理

| 接口 | 说明 |
|---|---|
| [`POST /public-api/theme/list-theme`](https://api.guandata.com/apidoc/docs-site/6000016/3475543e0) | 获取当前用户可访问的主题列表 |
| [`GET /public-api/config/get-theme-config`](https://api.guandata.com/apidoc/docs-site/6000016/3475709e0) | 获取主题功能配置 |

> `insight.is_enabled` 为 `true` 时，前端应开启 L2 洞察分析功能。

---

### 4.2 会话管理

| 接口 | 说明 |
|---|---|
| [`GET /public-api/chat/list-session`](https://api.guandata.com/apidoc/docs-site/6000016/3475712e0) | 获取会话列表。`is_insight`: `0` = L1 会话，`1` = L2 会话 |
| [`POST /public-api/chat/rename-session`](https://api.guandata.com/apidoc/docs-site/6000016/3475717e0) | 重命名会话 |
| [`POST /public-api/chat/delete-session`](https://api.guandata.com/apidoc/docs-site/6000016/3475716e0) | 删除会话 |

---

### 4.3 L1 问数接口

| 接口 | 说明 |
|---|---|
| [`POST /public-api/chat/send-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475710e0) | 发送消息（L1 和 L2 共用，通过 `is_insight` 区分）。`session_id` 为 `null` 时自动创建新会话 |
| [`GET /public-api/chat/get-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475771e0) | 获取单条消息详情（轮询核心接口） |
| [`GET /public-api/chat/list-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475714e0) | 获取会话的 L1 消息列表 |
| [`POST /public-api/chat/cancel-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475722e0) | 取消正在进行的消息 |
| [`POST /public-api/chat/explain-sql`](https://api.guandata.com/apidoc/docs-site/6000016/3475725e0) | 获取 SQL 解释。参数：`theme_id`, `message_id`, `is_zero_rows`。返回：`{ explanation: string }` |

---

### 4.4 L2 洞察接口

| 接口 | 说明 |
|---|---|
| [`POST /public-api/chat/send-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475710e0) | 同 L1，但 `is_insight` 设为 `1` |
| [`GET /public-api/chat/get-session-status`](https://api.guandata.com/apidoc/docs-site/6000016/3475720e0) | 获取 L2 session 当前状态。状态值：`RESPONDING`（回答中）、`IDLE`（完成） |
| [`GET /public-api/chat/v4/list-agent-message`](https://api.guandata.com/apidoc/docs-site/6000016/3476174e0) | 获取 L2 会话消息列表，按 `rounds` 返回用户问题与对应 assistant 结果 |
| [`GET /public-api/chat/v4/get-agent-response`](https://api.guandata.com/apidoc/docs-site/6000016/3476173e0) | 获取单组回复详情，返回 `assistant.status`、`assistant.content` 与 `assistant.process` |

---

### 4.5 反馈接口

| 接口 | 说明 |
|---|---|
| [`POST /public-api/feedback/vote-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475734e0) | 对消息点赞/点踩。`vote_type`: `"up"` 点赞, `"down"` 点踩 |
| [`POST /public-api/feedback/collect-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475731e0) | 收藏消息 |
| [`POST /public-api/feedback/cancel-collect-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475733e0) | 取消收藏 |
| [`GET /public-api/feedback/list-collected-message`](https://api.guandata.com/apidoc/docs-site/6000016/3475726e0) | 获取收藏列表 |

---

## 5. 核心流程详解

### 5.1 L1 问数流程

```mermaid
flowchart LR
    FE["前端"] -->|"POST send-message"| BE["后端"]
    BE -->|"返回 message_id, session_id"| FE

    FE -->|"轮询 GET get-message (2s)"| BE
    BE -->|"final_status: waiting"| FE

    BE --> CORE["意图识别<br>知识搜索<br>选表<br>生成 SQL<br>执行查询"]

    FE -->|"轮询 GET get-message (2s)"| BE
    BE -->|"final_status: success"| FE

    FE --> RENDER["根据 answer_status 与 query_status 渲染结果"]
```

**轮询与渲染分离：**

轮询逻辑只关注 `final_status`：`waiting` 继续轮询，`success` / `failure` / `stopped` 均视为完成。

渲染逻辑根据消息的具体字段决定展示方式：

```
final_status:
  waiting ──────────> 继续轮询（onProgress 展示中间过程）
  success/failure/stopped ──> onComplete，由渲染层处理：
      │
      ├── answer_status = failure → 显示 answer_context 错误信息
      ├── answer_status = stopped → 显示已取消
      ├── action = reply/reject  → 渲染 answer.explain
      └── action = query
              ├── query_status = success
              │       ├── maybe_empty = true  → 查询结果为空（获取 SQL 解释）
              │       └── maybe_empty = false → 渲染可视化图表
              ├── query_status = failure → 显示 query_context.err_msg
              └── query_status = stopped → 显示查询已取消
```

**L1 状态渲染对照表：**

| 条件 | 处理方式 |
|---|---|
| `answer_status = waiting` | 显示 loading |
| `answer_status = failure` | 显示 `answer_context.msg` 或 `answer_context.detail` 错误信息 |
| `answer_status = stopped` | 显示已取消提示 |
| `query_status = waiting` | 显示查询中 loading |
| `query_status = success, maybe_empty = false` | 渲染图表 + 数据解读 |
| `query_status = success, maybe_empty = true` | 不渲染图表，显示空行提示并异步获取 SQL 解释 |
| `query_status = failure` | 显示 `query_context.err_msg` 错误信息 |
| `query_status = stopped` | 显示查询已取消提示 |
| `action = reply` | 渲染 `answer.explain` 文本 |
| `action = reject` | 渲染 `answer.explain` 拒绝说明 |

**空行查询结果处理：**

当 `query_status = success` 且 `query_stats.maybe_empty = true` 时，表示 SQL 执行成功但返回 0 行数据：

1. 不渲染图表
2. 若 `answer.explain` 非空，直接显示（已有的 SQL 解释）
3. 若 `answer.explain` 为空，显示"查询结果为空"，并异步调用 [`POST /public-api/chat/explain-sql`](https://api.guandata.com/apidoc/docs-site/6000016/3475725e0) 获取解释
4. 获取到解释后更新 DOM 文本；获取过一次后，后续 `get-message` 返回的 `answer.explain` 会自动包含该解释

**关键字段说明：**

| 字段 | 说明 |
|---|---|
| `answer_status` | 大模型生成状态：`waiting` / `success` / `failure` / `stopped` |
| `query_status` | SQL 查询状态：`waiting` / `success` / `failure` / `stopped`（仅 `action=query` 时存在） |
| `final_status` | 消息最终状态，`success` 时 `answer_status` 和 `query_status`（若有）均为 `success` |
| `answer.action` | 回答类型：`query`（需要查询数据）、`reply`（直接回复）、`reject`（拒绝回答） |
| `answer.explain` | 文字回答内容（`action=reply/reject` 时），或空行查询的 SQL 解释（`action=query, maybe_empty=true` 时） |
| `answer_context` | 错误上下文：`msg`（错误名称）、`detail`（错误详情），`answer_status=failure` 时可用 |
| `query_context` | 查询错误上下文：`err_msg`（错误信息），`query_status=failure` 时可用 |
| `query_stats` | 查询结果统计：`maybe_empty`（是否空行）、`row_count`、`column_count` |
| `task_context.history` | 分析步骤历史记录（intent_recognition → knowledge_search → choose_table → reply_generation） |
| `card` | 图表配置（图表类型、维度指标、格式化等） |
| `query_result` | 查询结果数据（columns 列定义 + preview 行数据） |
| `visual_insight` | AI 数据解读 |

### 5.2 L2 洞察分析流程

```mermaid
flowchart LR
    FE["前端"] -->|"POST send-message (is_insight=1)"| BE["后端"]
    BE -->|"返回 message_id, session_id"| FE

    FE -->|"轮询 GET get-session-status (2s)"| BE
    BE -->|"status: RESPONDING"| FE
    BE --> AGENT["Agent 执行步骤<br>assistant.process[]"]

    FE -->|"拉取 GET v4/get-agent-response"| BE
    BE -->|"返回 assistant.status / assistant.process"| FE
    FE --> MID_RENDER["渲染分析过程"]

    FE -->|"轮询 GET get-session-status (2s)"| BE
    BE -->|"status: IDLE"| FE
    BE --> REPORT["生成报告"]

    FE -->|"拉取 GET v4/get-agent-response"| BE
    BE -->|"返回最终 assistant.content"| FE
    FE --> FINAL_RENDER["split + marked + GuanViz / ECharts 渲染结果"]
```

**L2 单轮数据结构：**

| 字段 | 说明 |
|---|---|
| `user` | 用户问题及时间信息 |
| `assistant.status` | 当前轮状态：`waiting` / `success` / `failure` / `stopped` |
| `assistant.content` | 最终回答或报告正文 |
| `assistant.process[]` | 中间分析步骤，包含 `name / arguments / content / created_at / finished_at` |

**L2 多轮消息处理：**

`list-agent-message` v4 接口直接返回 `rounds` 数组，每一项就是一轮消息，无需再按 `role=user` 手动分轮。

```
rounds:
  [
    { user: {...}, assistant: {...} },
    { user: {...}, assistant: {...} }
  ]
```

**历史 waiting round 处理：**

如果从会话列表切入某个仍在生成中的 L2 会话，前端不能把该轮直接视为已完成。应保留 `assistant.status === "waiting"` 的进行中状态，并继续轮询 `v4/get-agent-response`，直到状态离开 `waiting`。

**过程节点展示规则：**

| 工具名称 | 说明 |
|---|---|
| `query_data` | 查询数据库 |
| `python_executor` | 执行 Python 代码进行数据计算 |
| `search_web` | 搜索网络信息 |
| `search_knowledge` | 搜索知识库 |
| `think` | 思考过程，正文取 `arguments.thought` |
| `update_plan` | 更新分析计划，计划内容取 `arguments.plan` |
| `create_visualization` | 生成可视化图表 |
| `generate_report` | 生成最终报告 |

**最终结论判定：**

`assistant.content` 有值时即视为最终结论。如果其内容以 `# `（Markdown H1）开头，则判定为报告，显示可点击的报告卡片并支持侧边栏查看；否则直接渲染内容（可能包含 `GuanViz.json` 或 `ECharts.js` 图表）。

**停止/失败状态：**

| 状态 | 判定方式 | 展示 |
|---|---|---|
| 用户停止 | `assistant.status === "stopped"` 或某个 `process.content` 标记 `stopped` | 知识卡片标题"已停止分析"，步骤图标灰色停止，提示"已停止生成" |
| 回答失败 | `assistant.status === "failure"` | 优先解析 `assistant.content` 中的 JSON `msg/detail`，否则回退到通用失败提示 |
| 兜底失败 | 完成但无最终结论内容，且无可展示结果 | 提示"问题回答失败，请尝试重新提问" |
| 轮询超时 | 超过最大轮询次数 | 错误提示 |

**L2 停止流程：**

```
用户点击取消
    ↓
POST cancel-message(message_id)
    ↓
继续轮询 get-session-status（不中断）
    ↓
后端状态变为 IDLE
    ↓
GET v4/get-agent-response（获取最终 assistant）
    ↓
渲染结果（带 stopped 标记）
  ├─ assistant.status === "stopped" 或步骤结果标记 stopped → 灰色停止图标
  ├─ 有最终内容 → 正常渲染
  └─ 无最终内容 → 显示"已停止生成"
```

---

## 6. 数据结构参考

### 6.1 L1 消息结构

```typescript
interface IMessage {
  message_id: string
  session_id: string
  question: string                    // 用户原始问题
  rewritten_question: string          // 改写后的问题
  answer_status: 'waiting' | 'success' | 'failure' | 'stopped'
  final_status: 'waiting' | 'success' | 'failure' | 'stopped'  // 消息最终状态
  answer: {
    action: 'query' | 'reply' | 'reject'
    thoughts: string                  // AI 思考过程
    explain?: string                  // 文字回答（action=reply/reject），或空行查询的 SQL 解释
  }
  answer_context?: {                  // answer_status=failure 时的错误信息
    msg?: string                      // 错误名称
    detail?: string                   // 错误详情
  }
  query_status?: 'waiting' | 'success' | 'failure' | 'stopped'
  query_context?: {                   // query_status=failure 时的错误信息
    err_msg?: string                  // 查询错误信息
  }
  query_stats?: {                     // query_status=success 时的统计信息
    maybe_empty: boolean              // 查询结果是否为空（0 行）
    row_count: number
    column_count: number
  }
  card?: {
    card_version: number
    card_meta: {
      chartType: string               // 图表类型
      chartName: string               // 图表标题
      chartMeta: object               // 维度/指标配置
    }
  }
  query_result?: {
    columns: Array<{ name: string, fdType: string, seqNo: number }>
    preview: Array<Array<string>>     // 二维数组，每行为一条数据
  }
  table?: Array<{ table_id: string, table_name: string, db_type: string }>
  visual_insight?: {
    has_insight: boolean
    reply: string                     // 数据解读文本
  }
  task_context?: {
    history: Array<{
      stage: string                   // intent_recognition | knowledge_search | choose_table | reply_generation
      content: object
    }>
  }
  created_at: string
  finished_at: string
}
```

### 6.2 L2 单轮消息结构

```typescript
interface IAgentProcess {
  name:
    | 'query_data'
    | 'search_web'
    | 'search_knowledge'
    | 'python_executor'
    | 'think'
    | 'create_visualization'
    | 'generate_report'
    | 'plan'
    | 'generate_plan'
    | 'update_plan'
  content: string | object | null
  extra: object | array | null
  arguments: object | null
  created_at: string
  finished_at: string | null
}

interface IAgentRoundV4 {
  user?: {
    message_id: string
    content: string
    created_at: string
    finished_at: string
  }
  assistant?: {
    message_id: string
    status: 'waiting' | 'success' | 'failure' | 'stopped'
    content: string | null
    process: IAgentProcess[]
    extra: object | null
    feedback: {
      is_collected: boolean
      vote: { vote_type: 'up' | 'down' | null }
    } | null
    created_at: string
    finished_at: string | null
    is_synthetic: boolean
  }
}
```

### 6.3 图表配置（card + query_result）

图表渲染需要两部分数据：

1. **`card`**：图表配置，定义图表类型、维度/指标映射、格式化规则
2. **`query_result`**：查询结果数据，提供 columns 列定义和 preview 行数据

```javascript
// 传给 GDVizSDK.setMessage() 的消息结构
{
  message_id: "uuid",
  card: { /* 图表配置 */ },
  query_result: {
    columns: [
      { name: "品类", fdType: "STRING", seqNo: 0 },
      { name: "销售额", fdType: "DOUBLE", seqNo: 1 }
    ],
    preview: [
      ["护肤", "145805270.37"],
      ["面膜", "9361322.93"]
    ]
  }
}
```

---

## 7. 图表渲染指南

### 7.1 GDVizSDK 简介

GDVizSDK 是观远数据提供的可视化 SDK，支持渲染多种图表类型。详细用法和示例请参考 [sdk-demo](https://github.com/GuandataOSS/sdk-demo)。

通过 `<script>` 引入，最新版本可从 [JS-SDK](https://github.com/GuandataOSS/sdk-demo/tree/master/JS-SDK) 下载

或通过 CDN 引入：
```html
<script src="https://guandata-libs.oss-cn-hangzhou.aliyuncs.com/js-sdk.1.1.5.js"></script>
```

### 7.2 L1 图表渲染

```javascript
// 1. 初始化 SDK
const sdk = new GDVizSDK(containerElement, {
  BIAddress: {
    baseUrl: 'https://your-bi.guandata.com',
    publicPath: '',
  },
  theme: 'LIGHT',  // 或 'DARK'
})

// 2. 监听事件
sdk.setEventCallback((event) => {
  if (event.detail?.name === 'TableHeightChange') {
    // 表格类型需要动态调整容器高度
    container.style.height = event.detail.tableHeight + 'px'
  }
})

// 3. 渲染图表（传入完整消息数据）
sdk.setMessage(messageData)

// 4. 切换图表类型
const availableTypes = GDVizSDK.getAvailableChartTypes(messageData)
sdk.setMessage(messageData, 'PIE')  // 切换为饼图

// 5. 销毁
sdk.destroy()
```

### 7.3 图表类型列表

| 类型 | 说明 |
|---|---|
| `BASIC_COLUMN` | 单柱图 |
| `GROUPED_COLUMN` | 簇状图 |
| `STACKED_COLUMN` | 堆积图 |
| `STACKED_SPLIT_COLUMN` | 分组堆积图 |
| `PERCENT_STACKED_COLUMN` | 百分比堆积图 |
| `GROUPED_COLUMN_WITH_LINE` | 簇状 + 折线图 |
| `STACKED_COLUMN_WITH_LINE` | 堆积 + 折线图 |
| `GROUPED_COLUMN_WITH_SYMBOL` | 簇状 + 符号图 |
| `STACKED_COLUMN_WITH_SYMBOL` | 堆积 + 符号图 |
| `BASIC_BAR` | 单条图 |
| `BASIC_LINE` | 单线图 |
| `MULTI_LINE` | 多线图 |
| `PIE` | 饼图 |
| `SINGLE_VALUE` | 指标卡 |
| `KPI_CARD` | 对比指标卡 |
| `PIVOT_TABLE` | 表格 |
| `DETAIL_TABLE` | 明细表 |
| `BASIC_BUBBLE` | 气泡图 |
| `PROGRESS_BAR` | 进度条 |

### 7.4 L2 结果内嵌图表

L2 最终结论可能包含两种图表代码块：

**GuanViz.json**（观远可视化配置）：

````markdown
```GuanViz.json
{
  "viz_config": { "chartType": "GROUPED_COLUMN", "chartMeta": {...} },
  "data_info": { "columns": [...], "preview": [...] }
}
```
````

**ECharts.js**（ECharts 原始代码，需定义 `option` 变量）：

````markdown
```ECharts.js
const option = {
  xAxis: { type: 'category', data: ['Mon', 'Tue', 'Wed'] },
  yAxis: { type: 'value' },
  series: [{ data: [150, 230, 224], type: 'line' }]
};
```
````

**处理流程（split 模式）：**

1. 按图表代码块正则 split 内容为多个段
2. 遍历每个段：
   - Markdown 文本段 → `renderMarkdown()` 渲染为 HTML
   - `GuanViz.json` 段 → 创建容器 + `createGuanVizChart()` 渲染
   - `ECharts.js` 段 → 创建容器 + `createEchartsChart()` 渲染
3. 所有段按顺序拼装，Markdown 和图表同步输出

```javascript
// render-l2.js 中的 renderResultContent
import { renderMarkdown } from './markdown.js'
import { createGuanVizChart, createEchartsChart } from './viz-chart.js'

// 按图表代码块 split
const CHART_BLOCK_SPLIT_RE = /(```(?:GuanViz\.json|ECharts\.js)\s*[\s\S]*?\s*```)/g
const segments = content.split(CHART_BLOCK_SPLIT_RE)

segments.forEach(segment => {
  if (segment.match(/^```GuanViz\.json/)) {
    // 解析 JSON → createGuanVizChart(container, config)
  } else if (segment.match(/^```ECharts\.js/)) {
    // 提取代码 → createEchartsChart(container, code)
  } else {
    // renderMarkdown(segment) → 插入 HTML
  }
})
```

```javascript
// viz-chart.js 中的 createEchartsChart
import * as echarts from 'echarts'

export function createEchartsChart(container, code) {
  // 代码块内定义 option 变量，通过 new Function 执行并提取
  const fn = new Function(`${code}; return option;`)
  const option = fn()
  const chart = echarts.init(container, null, { renderer: 'canvas' })
  chart.setOption(option)
  // ResizeObserver 自适应容器尺寸
}
```

## 8. FAQ

**Q: L2 洞察功能为什么不可用？**

A: 检查主题配置中 `insight.is_enabled` 是否为 `true`。需要管理员在主题管理中开启洞察功能。

**Q: 图表渲染空白？**

A: 1. 确保 GDVizSDK CDN 脚本已正确加载；2. 检查 `query_result.preview` 是否有数据；3. 确认 `BIAddress.baseUrl` 配置正确。

**Q: 使用 Vite 代理时请求被拦截？**

A: 确保 `vite.config.js` 中 `proxy` 配置正确，且 `target` 指向有效的 BI 平台地址。代理只在开发模式 (`npm run dev`) 下生效。
