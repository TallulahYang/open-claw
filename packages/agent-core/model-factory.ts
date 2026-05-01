import { ChatOllama } from '@langchain/ollama';
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import type { ModelConfig } from '@taly/database';

// ─── 模型注册表 ──────────────────────────────────────────
export interface ModelDefinition {
  id: string;          // 唯一标识，如 "qwen3.5:4b"
  provider: string;    // "ollama" | "openai" | ...
  tier: 'light' | 'standard' | 'heavy';
  defaultBaseUrl: string;
  defaultTemperature: number;
  /** 是否支持 reasoning_content（思考过程） */
  supportsReasoning: boolean;
  /** embedding 模型名（同 provider 下） */
  embeddingModel?: string;
}

const MODEL_REGISTRY: Record<string, ModelDefinition> = {
  'qwen3.5:4b': {
    id: 'qwen3.5:4b',
    provider: 'ollama',
    tier: 'light',
    defaultBaseUrl: 'http://127.0.0.1:11434',
    defaultTemperature: 0.6,
    supportsReasoning: true,
    embeddingModel: 'qwen3-vl:4b',
  },
  'qwen3.5': {
    id: 'qwen3.5',
    provider: 'ollama',
    tier: 'standard',
    defaultBaseUrl: 'http://127.0.0.1:11434',
    defaultTemperature: 0.6,
    supportsReasoning: true,
    embeddingModel: 'qwen3-vl:4b',
  },
  'deepseek-r1:7b': {
    id: 'deepseek-r1:7b',
    provider: 'ollama',
    tier: 'standard',
    defaultBaseUrl: 'http://127.0.0.1:11434',
    defaultTemperature: 0.6,
    supportsReasoning: true,
    embeddingModel: 'qwen3-vl:4b',
  },
  'llama3': {
    id: 'llama3',
    provider: 'ollama',
    tier: 'light',
    defaultBaseUrl: 'http://127.0.0.1:11434',
    defaultTemperature: 0.7,
    supportsReasoning: false,
    embeddingModel: 'qwen3-vl:4b',
  },
};

/**
 * 获取模型定义
 */
export function getModelDefinition(modelId: string): ModelDefinition {
  const def = MODEL_REGISTRY[modelId];
  if (!def) {
    throw new Error(`[model-factory] 未知模型: ${modelId}，可用: ${Object.keys(MODEL_REGISTRY).join(', ')}`);
  }
  return def;
}

/**
 * 列出所有可用模型
 */
export function listModels(): ModelDefinition[] {
  return Object.values(MODEL_REGISTRY);
}

// ─── 模型工厂 ────────────────────────────────────────────

/**
 * 根据配置创建 LLM 实例
 * 未来扩展 provider 只需在此加 switch 分支
 */
export function createLLM(config: ModelConfig): BaseChatModel {
  const def = getModelDefinition(config.model);

  const baseUrl = config.baseUrl || def.defaultBaseUrl;
  const temperature = config.temperature ?? def.defaultTemperature;

  switch (config.provider) {
    case 'ollama':
      return new ChatOllama({ baseUrl, model: config.model, temperature });

    // 预留：未来扩展
    // case 'openai':
    //   return new ChatOpenAI({ modelName: config.model, temperature });

    default:
      throw new Error(`[model-factory] 不支持的 provider: ${config.provider}`);
  }
}

/**
 * 从 ModelConfig 获取对应的 embedding 模型名
 */
export function getEmbeddingModel(config: ModelConfig): string {
  const def = getModelDefinition(config.model);
  return def.embeddingModel || config.model;
}
