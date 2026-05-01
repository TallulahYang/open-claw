import { createReactAgent } from '@langchain/langgraph/prebuilt';
import { DynamicStructuredTool } from '@langchain/core/tools';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { HistoryManager } from './history.ts';
import { createLLM, getModelDefinition } from './model-factory.ts';
import { getSystemPrompt, injectHistory } from './prompts.ts';
import { extractReasoning } from './reasoning.ts';
import type { ModelConfig, ToolCallRecord } from '@taly/database';

export { HistoryManager } from './history.ts';
export { createLLM, getModelDefinition, listModels, getEmbeddingModel } from './model-factory.ts';
export { getSystemPrompt, injectHistory } from './prompts.ts';
export { extractReasoning, supportsNativeReasoning } from './reasoning.ts';
export type { ModelConfig, ModelTier, ToolCallRecord } from '@taly/database';

/** Agent 流式事件类型 */
export interface AgentEvent {
  type: 'thinking' | 'tool_start' | 'tool_end' | 'text' | 'done';
  content: string;
  toolName?: string;
  toolInput?: string;
}

/** Agent 运行配置 */
export interface AgentRunConfig {
  model: ModelConfig;
}

export async function scanTools(): Promise<DynamicStructuredTool[]> {
  const tools: DynamicStructuredTool[] = [];
  const toolPackages = ['@taly/filesystem'];

  for (const pkg of toolPackages) {
    try {
      const mod = await import(pkg);
      if (mod.tools && Array.isArray(mod.tools)) {
        tools.push(...mod.tools);
      }
    } catch (e) {
      console.warn(`[agent-core] 加载工具包 ${pkg} 失败:`, e);
    }
  }
  return tools;
}

// ─── Agent 缓存（按 modelConfig 区分） ────────────────────

interface AgentCacheEntry {
  agent: Awaited<ReturnType<typeof createAgent>>;
  tools: DynamicStructuredTool[];
  modelKey: string;
}

let agentCache: AgentCacheEntry | null = null;

function modelKey(config: ModelConfig): string {
  return `${config.provider}:${config.model}`;
}

async function getAgent(config: ModelConfig): Promise<AgentCacheEntry> {
  const key = modelKey(config);
  if (agentCache && agentCache.modelKey === key) {
    return agentCache;
  }

  const tools = await scanTools();
  const agent = await createAgent(config, tools);
  agentCache = { agent, tools, modelKey: key };
  return agentCache;
}

async function createAgent(config: ModelConfig, tools: DynamicStructuredTool[]) {
  const def = getModelDefinition(config.model);
  const llm = createLLM(config);
  const systemPrompt = getSystemPrompt(def.tier);

  return createReactAgent({
    llm,
    tools,
    messageModifier: new SystemMessage(systemPrompt),
  });
}

// ─── 核心：运行 Agent ────────────────────────────────────

/**
 * 运行 Agent，返回事件流
 * 流程：读取历史 → 构造 Prompt → 执行 Agent → Reasoning 适配 → 存入数据库
 */
export async function* runAgentWithHistory(
  input: string,
  history: HistoryManager,
  runConfig: AgentRunConfig,
): AsyncGenerator<AgentEvent> {
  const { model } = runConfig;
  const def = getModelDefinition(model.model);
  const { agent } = await getAgent(model);

  // 1. 读取历史上下文
  let historyContext = '';
  try {
    historyContext = await history.getContextMessages(input);
  } catch (e) {
    console.warn('[agent-core] 读取历史失败，跳过:', e);
  }

  // 2. 保存用户消息
  try {
    await history.saveUserMessage(input);
  } catch (e) {
    console.warn('[agent-core] 保存用户消息失败:', e);
  }

  // 3. 根据模型等级构造 Prompt
  const basePrompt = getSystemPrompt(def.tier);
  const systemPrompt = injectHistory(basePrompt, historyContext || '（暂无历史）');

  // 4. 流式执行 Agent
  const eventStream = agent.streamEvents(
    { messages: [new SystemMessage(systemPrompt), new HumanMessage(input)] },
    { version: 'v2' },
  );

  let fullResponse = '';
  let fullThought = '';
  const toolCalls: ToolCallRecord[] = [];
  let pendingToolInput = '';
  let pendingToolName = '';

  for await (const { event, data, name } of eventStream) {
    if (event === 'on_chat_model_stream') {
      // 使用 Reasoning 适配器提取思考 + 内容
      const { thought, content } = extractReasoning(data.chunk, model.model);

      if (thought) {
        fullThought += thought;
        yield { type: 'thinking', content: thought };
      }
      if (content) {
        fullResponse += content;
        yield { type: 'text', content };
      }
    }

    // 工具开始执行
    if (event === 'on_tool_start') {
      const toolName = name || 'unknown';
      const toolInput = typeof data?.input === 'string' ? data.input : JSON.stringify(data?.input ?? {});
      pendingToolName = toolName;
      pendingToolInput = toolInput;
      yield { type: 'tool_start', content: `调用工具: ${toolName}`, toolName, toolInput };
    }

    // 工具执行完成
    if (event === 'on_tool_end') {
      const toolName = pendingToolName || name || 'unknown';
      const output = typeof data?.output === 'string' ? data.output : JSON.stringify(data?.output ?? '');
      toolCalls.push({ tool: toolName, input: pendingToolInput, output });
      pendingToolInput = '';
      pendingToolName = '';
      yield { type: 'tool_end', content: output, toolName };
    }
  }

  // 5. 保存助手消息（含思考过程 + 工具调用链）
  try {
    await history.saveAssistantMessage(
      fullResponse,
      fullThought || undefined,
      toolCalls.length > 0 ? toolCalls : undefined,
    );
  } catch (e) {
    console.warn('[agent-core] 保存助手消息失败:', e);
  }

  yield { type: 'done', content: '' };
}
