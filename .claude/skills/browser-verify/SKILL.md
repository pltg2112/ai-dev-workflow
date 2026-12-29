---
name: browser-verify
description: 需要用真实浏览器验证前端页面改动时使用。覆盖无头 Chrome 启动、接口拦截与 mock、断言与截图、生产构建产物验证的注意点。触发词：浏览器验证、真实浏览器测试、e2e 验证、页面验证。
---

# 真实浏览器验证

单元测试通过不等于页面正确。涉及渲染、交互、样式的改动，用无头 Chrome 跑一遍真实页面再下结论。

## 准备

- 用 `puppeteer-core` 或 `playwright` 驱动本机已安装的 Chrome，不下载浏览器：
  `chromium.launch({ executablePath: '<Chrome 路径>', headless: true })`。
- 脚本放在仓库外或 `scripts/` 下临时目录；跑完关闭浏览器，避免残留进程。
- 被测页面地址先用 `127.0.0.1` 而不是 `localhost`，避免 IPv4 / IPv6 解析差异导致连接失败。

## 后端不可用时

页面依赖的接口没起或返回登录超时浮层，会吃掉所有点击。此时在页面层拦截接口并返回 mock：

```js
await page.setRequestInterception(true)
page.on('request', (req) => {
  if (req.url().includes('/api/')) {
    req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(mockBody) })
  } else {
    req.continue()
  }
})
```

- mock 数据必须带齐页面实际读取的字段（如列表的 id、状态、时间），否则页面静默走空态，断言会误判。
- 拦截范围写成最小前缀，不要误伤静态资源与本地 dev server 的 HMR 请求。

## 断言方式

- 等目标元素出现再断言：`await page.waitForSelector('.noDataTips', { timeout: 5000 })`。
- 用 `page.evaluate` 读取真实 DOM 状态，而不是只截屏肉眼看：
  - 可见性：`el.offsetParent !== null`
  - 溢出：`scrollWidth === clientWidth`
  - 属性：`el.dataset.*`、`el.className`、`getComputedStyle(el).color`
- 涉及交互的改动，按用户路径驱动：点击 → 等网络空闲或目标出现 → 断言。
- 每个检查输出一行 `ok - 描述` / `FAIL - 描述`，最后汇总 `N checks`，失败时退出码非 0。
- 关键状态同时截图到临时目录，便于人工复核。

## 验证产物时的注意点

- **生产构建常移除 `console`**，不要把 `console` 文案当断言锚点；用 DOM 文本、属性或网络请求作为锚点。
- 构建后的 chunk 名带 hash，对比新旧产物时按 chunk 内容或入口文件匹配，不按文件名。
- 做了懒加载 / 拆包改动的，验证首屏没有多余请求：记录 `page.on('request')` 看到的脚本列表并断言。
- dev 与构建产物的行为不一致时，以构建产物为准再下结论，dev 可能有 HMR 或未压缩代码带来的差异。

## 收尾

- 报告：跑了哪些检查、总数、失败项与截图路径。
- 没跑过的场景明确写"未验证"，不要用推断代替证据。
- 关闭浏览器与本地起的临时服务。
