# 版本备份记录

| 字段 | 值 |
| --- | --- |
| 功能基线版本 | `0.1.0` |
| Git Tag | `v0.1.0-backup-20250617` |
| 备份提交 | `e82e256` — Rebuild AudioDoc AI workbench with structured docx injection and direct text replacement. |
| 备份日期 | 2025-06-17 |
| 备份原因 | 开发「局部划词翻译 / 右键菜单原位替换」功能前的稳定快照 |

## 回退方式

```bash
# 查看备份标签
git tag -l "v0.1.0-backup-*"

# 仅查看该版本代码（ detached HEAD ）
git checkout v0.1.0-backup-20250617

# 或从备份标签新建分支继续旧版开发
git checkout -b restore/pre-local-ai v0.1.0-backup-20250617

# 回到当前 main 继续新功能开发
git checkout main
```

> 当前开发分支在 `main` 上继续；新功能完成后可将 `package.json` 版本号升至 `0.2.0`。
