# AudioDoc AI 开发备忘

> 更新日期：2026-06-23  
> 当前分支：`main`  
> 用途：记录今日开发进度、未完成事项与已知问题，便于后续继续。

---

## 2026-06-23 Codex 修改记录

### 本次已完成

| 能力 | 说明 | 相关文件 |
|------|------|----------|
| 自动保存状态反馈 | 工作区底部右侧显示「正在自动保存…」「已自动保存」或保存失败原因，便于判断刷新前数据是否落盘 | `src/components/workspace/TripleColumnWorkspace.tsx` |
| 局部 Word 原地替换保存一致性 | `applyWordAnchor` 原地替换成功后，立即导出当前编辑器内容，更新 `outputFile` 并将最新 `outputBuffer` 写入 IndexedDB，减少刷新/恢复拿到旧处理后文档的风险 | `src/components/workspace/TripleColumnWorkspace.tsx` |
| 工程告警清理 | 移除未使用类型导入，并将 `setProcessing` 改为稳定 callback，清掉 lint warning | `src/components/workspace/TripleColumnWorkspace.tsx` |
| 版本号对齐 | `package-lock.json` 版本号与 `package.json` 的 `0.2.0-dev` 对齐 | `package-lock.json` |

### 已验证

- GitHub `origin/main` 与本地 `main` 对比过，修改前两边提交一致。
- `npm run lint`：通过，无 warning。
- `npm run build`：通过。
- 本地首页浏览器打开成功，`AudioDoc AI` 工作台正常渲染，控制台无 error。

### 本地启动注意

macOS 当前环境直接 `npm run dev` 可能出现：

```bash
Watchpack Error (watcher): Error: EMFILE: too many open files, watch
```

可临时使用轮询模式启动：

```bash
WATCHPACK_POLLING=true WATCHPACK_POLLING_INTERVAL=1000 npm run dev
```

Windows 明天测试时如无文件监听问题，优先使用常规命令：

```bash
npm run dev
```

### Windows 回归测试重点

1. 普通 Word 段落：局部翻译后观察右下角是否出现「已自动保存」，刷新后处理后文档是否保留最新内容。
2. Word 表格内文本：局部翻译/润色后检查是否替换到正确位置，是否出现整栏 loading 或位置错乱。
3. 加粗/混排/跨 run 文本：连续多次局部翻译，检查是否出现叠字、漏替换或格式异常。
4. 翻译后立即刷新：等待「已自动保存」出现后刷新；也可测试极快刷新，确认最坏情况下是否有丢最后一笔修改。
5. 一键翻译/润色：完成后确认自动保存提示出现，刷新恢复是否正常。
6. 术语库跳转：处理后文档有改动时进入 `/terminology` 再返回，确认文档没有丢失。

### 仍需继续观察

- XML 回退路径仍会 remount 第三栏编辑器，局部翻译偶发 loading 的根因没有彻底消除。
- `pagehide` / `visibilitychange` 仍是异步 IndexedDB 保存，强杀进程或极快关闭浏览器仍不能 100% 保证最后一次修改写入。
- Excel 原格式导出仍是占位，未在本次处理。

---

## 一、今日已完成

### 1. 本地术语库

| 能力 | 说明 | 相关文件 |
|------|------|----------|
| 持久化存储 | `localStorage`（`audiodoc-terminology`） | `src/stores/useTerminologyStore.ts` |
| 管理页 | `/terminology`：增删改、搜索、JSON/CSV 导入导出 | `src/app/terminology/page.tsx`、`src/components/terminology/TerminologyManager.tsx` |
| 侧边栏 | 快捷添加 + 术语总数 + 「管理术语库」入口（**不展示术语列表**，避免占空间） | `src/components/sidebar/TerminologyPanel.tsx` |
| 悬浮窗 | 处理后文档选词 → **加入术语库** | `src/components/ai/FloatingAiMenu.tsx` |
| AI 注入 | 一键翻译/润色、局部 AI、结构化批量处理均读取同一份术语库 | `TripleColumnWorkspace`、`build-system-prompt.ts` 等 |

### 2. 工作区临时会话（防丢失）

| 能力 | 说明 | 相关文件 |
|------|------|----------|
| 内存 Store | 页面跳转间保留文档状态 | `src/stores/useDocumentWorkspaceStore.ts` |
| IndexedDB | 刷新后可恢复原始 + 处理后文档 | `src/lib/document/workspace-session.ts` |
| 跳转术语库 | 先 **保存工作区** 再导航 | `TerminologyPanel.tsx` → `requestSnapshot()` |
| 静默保存 | 局部/批量翻译完成后写入 IDB，**不 remount 编辑器** | `TripleColumnWorkspace.tsx` → `persistWorkspaceQuietly()` |
| 表格选区 | 表格内局部翻译的选区归一化（进行中优化） | `src/lib/editor/table-selection-utils.ts` |

### 3. 局部翻译体验优化（部分）

- 优先使用 **ProseMirror 原地替换**（`applyWordAnchor`），避免每次翻译整页 reload。
- 复杂格式失败时回退 **XML 注入 + 编辑器 remount**（仍会闪一下）。

---

## 二、未完成事项（待办）

### P0 — 影响核心使用

- [ ] **局部翻译稳定性**（commit `c29a136` 备注「局部功能目前有缺陷」仍部分成立）
  - 表格内选区、跨 run 文本、复杂 Word 结构下的替换成功率需系统测试。
  - XML 回退路径仍会 remount 第三栏编辑器，体验与一键翻译后的 loading 类似。
- [ ] **刷新/关页数据安全**
  - 已实现「翻译完成后 await 静默保存」，但 **极快 F5**（保存未完成）或 **强杀进程** 仍可能丢最后一笔修改。
  - `pagehide` / `visibilitychange` 为异步 IDB，无法 100% 保证写入完成。
  - 建议：保存成功/失败 UI 提示；必要时 `beforeunload` 警告「有未保存修改」。
- [ ] **局部翻译与持久化一致性**
  - 原地替换（PM）路径下，内存 Store 里的 `outputFile` 可能落后于编辑器真值，依赖 IDB 快照；需确认所有恢复路径读的是最新 `outputBuffer`。

### P1 — 功能缺口

- [ ] **Excel 原格式导出**  
  代码中仍为占位：「Excel 原格式导出即将上线」（`TripleColumnWorkspace.tsx` → `handleExport`）。
- [ ] **Excel 一键翻译 / 局部 AI**  
  Word 流程较完整（XML 结构化注入）；Excel 批量与局部路径成熟度低，需端到端验证。
- [ ] **术语库**
  - 导入仅 **merge**，UI 无「全量替换」模式。
  - 无术语分组/标签/项目维度。
  - 「加入术语库」需手填译文，未利用 AI 刚译出的结果一键填入。
  - 无「清空术语库」入口（Store 有 `clearTerms` 未暴露 UI）。
- [ ] **工作区会话管理**
  - 无「清除临时会话 / 重新开始」按钮。
  - 无会话过期策略（服务端 `session-store.ts` 有 1h TTL，客户端 IDB **无 TTL**）。
  - 大文档 IDB 体积无上限与错误提示（QuotaExceeded 未处理）。

### P2 — 体验与工程

- [ ] **模式状态**：设计/反馈模式（`DocMode`）跳转术语库再返回会重置，未持久化。
- [ ] **恢复 loading**：冷启动从 IDB 恢复时显示「正在恢复上次工作区…」，可优化为 skeleton 或后台恢复。
- [ ] **Legacy 组件清理**：`DocumentWorkspace`、`LocalEditPanel`、`InputPanel`、`OutputPanel` 等疑似旧版，与当前 `Workbench` 并存，可评估删除。
- [ ] **双 session 体系**：服务端 `src/lib/document/session-store.ts`（API 导出用）与客户端 `workspace-session.ts`（浏览器 IDB）职责重叠，文档化或合并策略。
- [ ] **测试**：术语库 utils、workspace-session、局部替换逻辑缺少自动化测试。

---

## 三、已知问题 / Bug

| 问题 | 现象 | 原因/备注 | 优先级 |
|------|------|-----------|--------|
| 局部翻译后偶发 loading | 第三栏 Word 编辑器整页重载 | XML 回退或 `refreshOutputDocxFromBuffer` + `bumpOutputEditorKey` | 高 |
| 刷新后修改丢失（已缓解） | F5 后回到旧版处理后文档 | 曾未写入 IDB；现已 `persistWorkspaceQuietly`，极端时机仍可能丢 | 高 |
| PM 原地替换质量 | 个别位置出现 run 叠字或替换失败 | 故保留 XML 回退；`applyWordAnchor` 与 `applyLocalWordSelection` 双路径需统一策略 | 中 |
| 跳转术语库丢文档（已缓解） | 返回工作台文档空白 | 已用 Store + 跳转前 snapshot；需回归 | 中 |
| 编辑器 key 与 File 元数据 | `DocxEigenpalEditor` 用 `file.lastModified` 作 key，Store 更新 File 可能意外 remount | 输出栏应用稳定 `mountKey`（仅 `outputEditorKey`） | 中 |
| IndexedDB 兼容性 | 极少数环境 IDB 不可用 | 无降级（如仅 sessionStorage 元数据 + 提示） | 低 |

---

## 四、关键架构速查

```
Workbench (/)
├── FunctionSidebar        — 批量翻译/润色、术语快捷入口
├── TripleColumnWorkspace  — 三栏文档 + 工作区快照 handler
└── SettingsDialog

/terminology               — TerminologyManager 全页管理

Stores
├── useSettingsStore       — API Key、prompt、目标语言 (localStorage)
├── useTerminologyStore    — 术语库 (localStorage)
└── useDocumentWorkspaceStore — 文档 File 状态 + 快照注册

Persistence
├── audiodoc-terminology   — localStorage
└── audiodoc-workspace     — IndexedDB（sourceBuffer + outputBuffer）
```

**局部翻译写入链（Word）：**

1. `FloatingAiMenu` → `handleApplyLocalAi`
2. 优先 `applyWordAnchor`（不 remount）→ 导出当前编辑器 buffer → 更新 `outputFile` + 写入 IDB
3. 失败 → `applyLocalWordSelection`（XML）→ `refreshOutputDocxFromBuffer`（remount）→ `persistWorkspaceQuietlyWithOutputBuffer`

---

## 五、建议下一步（按优先级）

1. **专项测试局部翻译**：普通段落 / 表格 / 加粗混排 / 连续多次局部翻译 / 翻译后立即 F5。
2. **统一局部替换策略**：评估能否扩大 PM 原地替换覆盖面，减少 XML remount；或 remount 时做无闪烁过渡。
3. **保存安全继续增强**：必要时增加 `beforeunload` 警告，以及更明确的未保存/保存失败状态。
4. **Excel 导出与批量流程**补齐。
5. **术语库增强**：从 AI 译文一键填入、导入 replace 模式、项目级术语库。
6. **工作区 UI**：「清除临时会话」、IDB 配额错误处理。

---

## 六、Git 状态（备忘）

| 提交 | 说明 |
|------|------|
| `374104c` | 局部/批量编辑后静默持久化到 IDB（今日最后 push） |
| `c29a136` | 术语库、工作区 Store、局部功能（备注仍有缺陷） |
| `e82e256` | 结构化 docx 注入与工作台重建 |

远程：`origin/main` @ https://github.com/jinnmingz/AIDocEditor.git

---

## 七、本地开发

```bash
npm run dev
# 默认 http://localhost:3000（端口占用时会自动换端口）
```

术语库管理：`/terminology`  
工作区临时数据：浏览器 IndexedDB → `audiodoc-workspace`  
术语数据：Application → Local Storage → `audiodoc-terminology`
