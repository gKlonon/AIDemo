# AIDemo

## 卡通登录界面（静态演示页）

`web/` 目录提供一个零构建、零运行时依赖的静态登录页面，可离线直接打开，也可通过本地静态服务器访问。当前登录处理为**演示占位逻辑**，不包含真实认证、会话或后端接口，页面已固定展示“演示模式 · 本地占位登录”标识。

### 运行

- 直接打开：浏览器打开 `web/index.html`。
- 本地静态服务：

  ```bash
  python3 -m http.server 8000 --directory web
  ```

  然后访问 `http://localhost:8000/`。

### 演示模式

通过 URL 查询参数 `demo` 切换占位登录结果（不内置任何真实账号密码）：

- 缺省或 `?demo=success`：延迟后返回成功，页面展示成功状态。
- `?demo=fail`：返回失败，页面展示通用失败提示、清空密码并保留账号。
- `?demo=error`：模拟适配器异常，页面仍展示统一失败提示。

真实认证接入时，仅需替换 `web/js/auth-adapter.js` 的适配实现，保持 `window.AIDemoAuth.login(credentials)` Promise 契约，界面与状态机无需改动。

### 测试

在仓库根目录运行（需要 Node.js 18+，无额外依赖）：

```bash
node --check web/js/login-core.js && node --check web/js/auth-adapter.js && node --check web/js/login-ui.js
node --test web/tests/*.test.js
```

### 目录

- `web/index.html`：页面结构、表单与内联原创卡通 SVG。
- `web/styles/login.css`：主题变量、布局、组件、响应式与减少动效降级。
- `web/js/login-core.js`：纯校验与登录流程状态机。
- `web/js/auth-adapter.js`：演示登录适配器（可替换）。
- `web/js/login-ui.js`：DOM 绑定、交互与无障碍状态渲染。
- `web/tests/`：使用 Node 内置测试运行器的单元测试与零依赖 UI 交互测试。
