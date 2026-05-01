# Open Agent

本地 AI 编程助手，仿 Claude Code 风格，支持流式输出、工具调用、对话记忆和多模型切换。

## 架构概览

```
open-agent/
├── apps/
│   └── cli/              # 命令行界面 (Commander + ora + chalk)
├── packages/
│   ├── agent-core/       # Agent 核心 (LangGraph ReAct + 模型工厂 + Prompt仓库)
│   └── database/         # 数据库层 (Prisma + pgvector + PostgreSQL)
├── tools/
│   └── filesystem/       # 文件系统工具 (write_file, read_file, list_files)
└── download/             # 默认文件输出目录
```

## 核心特性

- **流式输出** — 思考过程、工具调用、AI 回复实时流式展示
- **工具系统** — 自动扫描注册，扩展新工具只需在 `tools/` 下新建包并导出 `tools` 数组
- **对话记忆** — PostgreSQL + pgvector 混合检索（近期消息 + 语义相似度）
- **模型工厂** — 统一抽象层，支持多 Provider（当前 Ollama，可扩展 OpenAI 等）
- **Prompt 仓库** — 三级模板（light / standard / heavy），按模型能力下发不同提示词
- **Reasoning 适配** — 自动提取不同模型的思考链（Qwen reasoning_content / DeepSeek-R1 / Llama3 think 标签）

## 快速开始

### 前置依赖

- Node.js >= 18
- pnpm >= 8
- [Ollama](https://ollama.ai) 本地运行
- PostgreSQL + pgvector 扩展

### 安装

```bash
pnpm install
```

### 数据库初始化

```bash
# 配置 .env
echo "DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/open_agent" > .env

# 生成 Prisma Client & 迁移
cd packages/database
pnpm db:generate
pnpm db:migrate
```

### 拉取模型

```bash
ollama pull qwen3.5:4b
ollama pull qwen3-vl:4b   # embedding 模型
```

### 运行

```bash
# 查看可用模型
pnpm --filter @taly/cli dev -- models

# 提问
pnpm --filter @taly/cli dev -- ask "写一首儿歌并保存到 download 文件夹"

# 指定模型
pnpm --filter @taly/cli dev -- ask -m deepseek-r1:7b "解释递归"

# 续聊（指定 session）
pnpm --filter @taly/cli dev -- ask -s <session-id> "继续上面的内容"

# 不记录历史
pnpm --filter @taly/cli dev -- ask --no-history "临时问题"
```

## CLI 命令

| 命令 | 说明 |
|------|------|
| `open-agent models` | 列出所有可用模型及其等级和推理能力 |
| `open-agent ask <question>` | 向 AI 提问 |

### ask 选项

| 选项 | 说明 | 默认值 |
|------|------|--------|
| `-m, --model <model>` | 使用的模型 | `qwen3.5:4b` |
| `-s, --session <id>` | 续聊的 session ID | 新建 |
| `--no-history` | 不记录对话历史 | false |

## 支持的模型

| 模型 | 等级 | 思考链 | Embedding |
|------|------|--------|-----------|
| `qwen3.5:4b` | light | ✅ | qwen3-vl:4b |
| `qwen3.5` | standard | ✅ | qwen3-vl:4b |
| `deepseek-r1:7b` | standard | ✅ | qwen3-vl:4b |
| `llama3` | light | ❌ | qwen3-vl:4b |

## 工具扩展

在 `tools/` 目录下新建包，导出 `tools` 数组即可被自动扫描注册：

```typescript
// tools/your-tool/index.ts
import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';

export const tools = [
  new DynamicStructuredTool({
    name: 'your_tool',
    description: '工具描述',
    schema: z.object({ param: z.string() }),
    func: async ({ param }) => `结果: ${param}`,
  }),
];
```

然后在 `packages/agent-core/index.ts` 的 `scanTools()` 中添加包名即可。

## 数据库 Schema

```
Session
  ├── id          UUID
  ├── modelConfig Json?     (provider, model, tier, temperature...)
  └── createdAt   DateTime

Message
  ├── id          UUID
  ├── sessionId   UUID
  ├── role        String     (user / assistant)
  ├── content     String
  ├── thought     String?    @db.Text    (推理过程)
  ├── toolCalls   Json?                  (工具调用链)
  ├── embedding   Unsupported("vector(1024)")
  └── createdAt   DateTime
```

## 技术栈

- **Agent 框架**: LangChain + LangGraph (ReAct 模式)
- **LLM Provider**: Ollama（可扩展）
- **ORM**: Prisma
- **向量检索**: pgvector (cosine distance)
- **CLI**: Commander + ora + chalk
- **工具定义**: @langchain/core DynamicStructuredTool + Zod

## License

ISC
