/**
 * http.js - 统一 HTTP 请求层
 *
 * 基于 axios，通过拦截器实现：
 *   - 请求自动拼接 publicPath + /api/chat 公共前缀
 *   - 自动注入鉴权 header（device-id, chat-frontend-version）
 *   - 响应统一提取 data、统一错误处理
 *
 * 所有请求走 Vite 代理，由代理层注入 uIdToken Cookie。
 * domain-id / user-id 暂不设置，后续按需从 /api/user/profile 获取。
 */

import axios from 'axios'

/** ChatBI 所有接口的公共路径前缀 */
const CHAT_API_PREFIX = '/api/chat'

/** 公共路径前缀（构建时由 vite define 注入） */
/* global __BI_PUBLIC_PATH__ */
const PUBLIC_PATH = typeof __BI_PUBLIC_PATH__ !== 'undefined' ? __BI_PUBLIC_PATH__ : ''

/**
 * 创建并返回配置好拦截器的 axios 实例
 * 调用方直接使用此实例发请求，url 只需写 /public-api/... 部分
 */
const http = axios.create({
  timeout: 120_000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/plain, */*',
  },
})

// -------- 请求拦截器 --------
http.interceptors.request.use((cfg) => {
  // 拼接 publicPath + /api/chat 公共前缀
  cfg.url = PUBLIC_PATH + CHAT_API_PREFIX + cfg.url

  // 注入标识 header
  cfg.headers['device-id'] = 'by-public-api'
  cfg.headers['chat-frontend-version'] = 'dev_public_sample'

  return cfg
})

// -------- 响应拦截器 --------
http.interceptors.response.use(
  (response) => {
    // 1. 提取 axios 包装层：response.data = API 原始响应体
    const body = response.data

    // 2. 解开 API 统一响应包装 { code, message, data }
    //    所有 Public API 接口均返回此结构，成功码为 0 或 200
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code !== 0 && body.code !== 200) {
        const err = new Error(body.message || `API error: ${body.code}`)
        err.apiCode = body.code
        return Promise.reject(err)
      }
      // 返回内层 data，使调用方直接拿到业务数据
      return body.data
    }

    // 非标准响应（理论上不会出现），原样返回
    return body
  },
  (error) => {
    if (error.response) {
      const { status, data } = error.response
      if (status === 401) {
        console.error('[ChatBI] 认证失败 (401)，请检查 .env 中的 BI_UID_TOKEN')
      } else if (status === 403) {
        console.error('[ChatBI] 权限不足 (403)，请检查主题权限')
      } else {
        console.error(`[ChatBI] 请求失败 (${status})`, data)
      }
    } else {
      console.error('[ChatBI] 网络异常', error.message)
    }
    return Promise.reject(error)
  },
)

export default http
