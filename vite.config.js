import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  // 加载所有环境变量（包括非 VITE_ 前缀）
  const env = loadEnv(mode, process.cwd(), '')

  const biBaseUrl = env.BI_BASE_URL || ''
  const biPublicPath = env.BI_PUBLIC_PATH || ''

  // Token：优先使用直接配置的，否则通过登录获取
  let resolvedToken = env.BI_UID_TOKEN || ''

  const hasLoginConfig = env.BI_LOGIN_DOMAIN && env.BI_LOGIN_ID && env.BI_LOGIN_PASSWORD

  // 开发时校验必填项
  if (mode === 'development') {
    if (!biBaseUrl) console.warn('\x1b[33m[warn] BI_BASE_URL 未配置，请检查 .env 文件\x1b[0m')
    if (!resolvedToken && !hasLoginConfig) {
      console.warn('\x1b[33m[warn] 未配置鉴权信息，请在 .env 中配置 BI_UID_TOKEN 或登录信息（BI_LOGIN_DOMAIN + BI_LOGIN_ID + BI_LOGIN_PASSWORD）\x1b[0m')
    }
  }

  return {
    plugins: [
      tailwindcss(),

      // 鉴权插件：服务启动时通过登录接口获取 Token（如果需要）
      {
        name: 'bi-auto-sign-in',
        async configureServer () {
          if (resolvedToken || !hasLoginConfig || !biBaseUrl) return

          console.log('\x1b[36m[auth] 正在通过登录接口获取 Token ...\x1b[0m')

          try {
            const signInUrl = `${biBaseUrl}${biPublicPath}/public-api/sign-in`
            const res = await fetch(signInUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                domain: env.BI_LOGIN_DOMAIN,
                loginId: env.BI_LOGIN_ID,
                password: Buffer.from(env.BI_LOGIN_PASSWORD).toString('base64'),
              }),
            })

            if (!res.ok) {
              const text = await res.text()
              throw new Error(`HTTP ${res.status}: ${text}`)
            }

            const data = await res.json()
            if (data.result !== 'ok' || !data.response?.token) {
              throw new Error(data.error?.message || '登录返回异常')
            }

            resolvedToken = data.response.token
            console.log(`\x1b[32m[auth] Token 获取成功，token: ${resolvedToken}，过期时间: ${data.response.expireAt}\x1b[0m`)
          } catch (err) {
            console.error(`\x1b[31m[auth] 登录失败: ${err.message}\x1b[0m`)
            console.error('\x1b[31m[auth] 请检查 .env 中的 BI_LOGIN_DOMAIN / BI_LOGIN_ID / BI_LOGIN_PASSWORD 是否正确\x1b[0m')
          }
        },
      },
    ],

    // 将 BI_BASE_URL / BI_PUBLIC_PATH 注入前端代码（构建时替换）
    // 注意：Token 和登录信息不注入前端，仅在代理层使用
    define: {
      '__BI_BASE_URL__': JSON.stringify(biBaseUrl),
      '__BI_PUBLIC_PATH__': JSON.stringify(biPublicPath),
    },

    server: {
      port: 5180,
      proxy: {
        // 代理 API 请求到 BI 平台
        [`${biPublicPath}/api`]: {
          target: biBaseUrl,
          changeOrigin: true,
          secure: false,
          // 注入 uIdToken Cookie（始终替换，避免浏览器残留旧 Cookie 干扰）
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq, req) => {
              if (!resolvedToken) return

              // 移除浏览器可能携带的旧 uIdToken，替换为最新的
              let cookies = (req.headers.cookie || '')
                .split(';')
                .map(c => c.trim())
                .filter(c => !c.startsWith('uIdToken=') && !c.startsWith('uIdToken.sig='))
                .join('; ')

              const tokenCookie = `uIdToken=${resolvedToken}`
              cookies = cookies ? `${cookies}; ${tokenCookie}` : tokenCookie
              proxyReq.setHeader('cookie', cookies)
            })
          },
        },
      },
    },

    build: {
      outDir: 'dist',
    },
  }
})
