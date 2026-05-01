export { prisma, default as prismaDefault } from './client.ts';

export interface ToolCallRecord {
  tool: string;
  input: string;
  output: string;
}

export interface ModelConfig {
  provider: string;   // "ollama" | "openai" | ...
  model: string;      // "qwen3.5:4b" | "deepseek-r1" | ...
  tier: ModelTier;    // 模型等级
  baseUrl?: string;
  temperature?: number;
}

export type ModelTier = 'light' | 'standard' | 'heavy';

export interface SaveMessageParams {
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  thought?: string;
  toolCalls?: ToolCallRecord[];
  embedding?: number[];
}

export interface RelevantMessage {
  id: string;
  role: string;
  content: string;
  thought: string | null;
  toolCalls: ToolCallRecord[] | null;
  createdAt: Date;
  similarity: number;
}

/**
 * 保存消息到数据库
 */
export async function saveMessage(params: SaveMessageParams) {
  const { prisma } = await import('./client.ts');
  const data: any = {
    sessionId: params.sessionId,
    role: params.role,
    content: params.content,
  };

  if (params.thought) data.thought = params.thought;
  if (params.toolCalls && params.toolCalls.length > 0) data.toolCalls = params.toolCalls;
  if (params.embedding) {
    const vectorStr = `[${params.embedding.join(',')}]`;
    data.embedding = `Unsupported(${vectorStr})`;
  }

  return prisma.message.create({ data });
}

/**
 * 获取某 session 最近的 N 条消息
 */
export async function getRecentMessages(sessionId: string, limit = 10) {
  const { prisma } = await import('./client.ts');
  return prisma.message.findMany({
    where: { sessionId },
    orderBy: { createdAt: 'asc' },
    take: limit,
  });
}

/**
 * 向量检索
 */
export async function searchRelevantMessages(
  sessionId: string,
  queryEmbedding: number[],
  limit = 5,
  threshold = 0.5,
): Promise<RelevantMessage[]> {
  const { prisma } = await import('./client.ts');
  const vectorStr = `[${queryEmbedding.join(',')}]`;

  const results = await prisma.$queryRaw`
    SELECT id, role, content, thought, "toolCalls", "createdAt",
           1 - (embedding <=> ${vectorStr}::vector) as similarity
    FROM "Message"
    WHERE "sessionId" = ${sessionId}
      AND embedding IS NOT NULL
      AND 1 - (embedding <=> ${vectorStr}::vector) > ${threshold}
    ORDER BY embedding <=> ${vectorStr}::vector
    LIMIT ${limit}
  `;

  return results as RelevantMessage[];
}

/**
 * 创建新 session（含模型配置）
 */
export async function createSession(title?: string, modelConfig?: ModelConfig) {
  const { prisma } = await import('./client.ts');
  return prisma.session.create({
    data: {
      title: title || `Session ${new Date().toLocaleString('zh-CN')}`,
      modelConfig: modelConfig ?? undefined,
    },
  });
}

/**
 * 获取 session 信息（含模型配置）
 */
export async function getSession(sessionId: string) {
  const { prisma } = await import('./client.ts');
  return prisma.session.findUnique({ where: { id: sessionId } });
}
