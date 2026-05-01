import {
  saveMessage,
  getRecentMessages,
  searchRelevantMessages,
  createSession,
  type ToolCallRecord,
  type ModelConfig,
  type RelevantMessage,
} from '@taly/database';
import { OllamaEmbeddings } from '@langchain/ollama';
import { getEmbeddingModel, getModelDefinition } from './model-factory.ts';

/**
 * HistoryManager：负责对话历史的存储与检索
 *
 * 存储模型：
 *   - user 消息：content + embedding
 *   - assistant 消息：content + thought（思考过程）+ toolCalls（工具调用链）
 *
 * 检索策略：
 *   - <=10 条：直接取最近的消息
 *   - >10 条：pgvector 语义检索 top5 + 最近 3 条，合并去重
 */
export class HistoryManager {
  private sessionId: string;
  private modelConfig: ModelConfig;
  private embeddings: OllamaEmbeddings | null = null;
  private messageCount = 0;

  private constructor(sessionId: string, modelConfig: ModelConfig) {
    this.sessionId = sessionId;
    this.modelConfig = modelConfig;
  }

  /**
   * 创建新的 HistoryManager（含新 session + 模型元数据）
   */
  static async create(modelConfig: ModelConfig): Promise<HistoryManager> {
    const session = await createSession(undefined, modelConfig);
    return new HistoryManager(session.id, modelConfig);
  }

  /**
   * 用已有 sessionId 创建（续聊，需重新传入 modelConfig）
   */
  static fromSession(sessionId: string, modelConfig: ModelConfig): HistoryManager {
    return new HistoryManager(sessionId, modelConfig);
  }

  get session() {
    return this.sessionId;
  }

  get model() {
    return this.modelConfig;
  }

  private async getEmbeddings(): Promise<OllamaEmbeddings> {
    if (!this.embeddings) {
      const embeddingModel = getEmbeddingModel(this.modelConfig);
      this.embeddings = new OllamaEmbeddings({
        baseUrl: this.modelConfig.baseUrl || getModelDefinition(this.modelConfig.model).defaultBaseUrl,
        model: embeddingModel,
      });
    }
    return this.embeddings;
  }

  /**
   * 保存用户消息（带 embedding）
   */
  async saveUserMessage(content: string): Promise<void> {
    try {
      const embedding = await this.getEmbedding(content);
      await saveMessage({ sessionId: this.sessionId, role: 'user', content, embedding });
    } catch {
      console.warn('[HistoryManager] embedding 失败，消息不带向量存储');
      await saveMessage({ sessionId: this.sessionId, role: 'user', content });
    }
    this.messageCount++;
  }

  /**
   * 保存助手消息（含思考过程和工具调用链）
   */
  async saveAssistantMessage(
    content: string,
    thought?: string,
    toolCalls?: ToolCallRecord[],
  ): Promise<void> {
    await saveMessage({
      sessionId: this.sessionId,
      role: 'assistant',
      content,
      thought,
      toolCalls: toolCalls && toolCalls.length > 0 ? toolCalls : undefined,
    });
    this.messageCount++;
  }

  /**
   * 获取上下文消息（用于传给 Agent）
   */
  async getContextMessages(input: string): Promise<string> {
    const recent = await getRecentMessages(this.sessionId, 10);

    if (recent.length <= 10 && this.messageCount <= 10) {
      return this.formatMessages(recent as RelevantMessage[]);
    }

    // 消息多了，走向量检索
    try {
      const queryEmbedding = await this.getEmbedding(input);
      const relevant = await searchRelevantMessages(this.sessionId, queryEmbedding, 5);
      const latest = recent.slice(-3);

      // 合并去重
      const seen = new Set<string>();
      const merged: RelevantMessage[] = [];

      for (const msg of relevant) {
        if (!seen.has(msg.id)) { seen.add(msg.id); merged.push(msg); }
      }
      for (const msg of latest as RelevantMessage[]) {
        if (!seen.has(msg.id)) { seen.add(msg.id); merged.push(msg); }
      }

      merged.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      return this.formatMessages(merged);
    } catch (e) {
      console.warn('[HistoryManager] 向量检索失败，降级为最近消息:', e);
      return this.formatMessages(recent as RelevantMessage[]);
    }
  }

  private async getEmbedding(text: string): Promise<number[]> {
    const embeddings = await this.getEmbeddings();
    return embeddings.embedQuery(text);
  }

  /**
   * 格式化消息为文本上下文
   */
  private formatMessages(messages: RelevantMessage[]): string {
    return messages
      .map((m) => {
        const parts: string[] = [];

        if (m.role === 'user') {
          parts.push(`[用户] ${m.content}`);
        } else if (m.role === 'assistant') {
          if (m.thought) parts.push(`[思考] ${m.thought}`);
          if (m.toolCalls && m.toolCalls.length > 0) {
            const toolStr = m.toolCalls
              .map((tc) => `${tc.tool}(${truncate(tc.input, 100)}) → ${truncate(tc.output, 100)}`)
              .join('; ');
            parts.push(`[工具链] ${toolStr}`);
          }
          parts.push(`[助手] ${m.content}`);
        }

        return parts.join('\n');
      })
      .join('\n\n');
  }
}

function truncate(str: string | null | undefined, max: number): string {
  if (!str) return '';
  if (str.length <= max) return str;
  return str.slice(0, max) + '...';
}
