/**
 * Reasoning 适配器：处理不同模型的思考过程输出差异
 *
 * - Qwen3.5: additional_kwargs.reasoning_content (流式)
 * - DeepSeek-R1: reasoning_content 在 response_metadata 中
 * - Llama3: 无 reasoning，需从 content 中提取 <think/> 标签
 * - 通用: 降级为不捕获思考过程
 */

export interface ReasoningResult {
  /** 思考内容（增量） */
  thought: string;
  /** 正式回复内容（增量） */
  content: string;
}

/**
 * 从 LangChain stream chunk 中提取 reasoning + content
 */
export function extractReasoning(chunk: any, modelId: string): ReasoningResult {
  const result: ReasoningResult = { thought: '', content: '' };

  // 1. 捕获正式文本
  if (chunk?.content) {
    result.content = String(chunk.content);
  }

  // 2. 按模型特性提取思考过程
  const additionalKwargs = chunk?.additional_kwargs ?? {};
  const responseMetadata = chunk?.response_metadata ?? {};

  // Qwen3.5 / QwQ 系列：reasoning_content 在 additional_kwargs
  if (modelId.startsWith('qwen') || modelId.startsWith('qwq')) {
    const reasoning = additionalKwargs.reasoning_content || responseMetadata.reasoning_content;
    if (reasoning) {
      result.thought = String(reasoning);
      return result;
    }
  }

  // DeepSeek-R1 系列：reasoning_content 在 response_metadata
  if (modelId.startsWith('deepseek-r1')) {
    const reasoning = additionalKwargs.reasoning_content || responseMetadata.reasoning_content;
    if (reasoning) {
      result.thought = String(reasoning);
      return result;
    }
  }

  // Llama3 / 无 reasoning 的模型：尝试从 content 中提取 <think/> 标签
  if (result.content.includes('<think')) {
    const thinkMatch = result.content.match(/<think[^>]*>([\s\S]*?)(<\/think>|$)/);
    if (thinkMatch) {
      result.thought = thinkMatch[1].trim();
      // 去掉 <think/> 标签后的内容才是正式回复
      const afterThink = result.content.replace(/<think[\s\S]*?(<\/think>|$)/, '').trim();
      result.content = afterThink;
    }
  }

  return result;
}

/**
 * 判断模型是否支持原生 reasoning
 */
export function supportsNativeReasoning(modelId: string): boolean {
  return modelId.startsWith('qwen') || modelId.startsWith('deepseek-r1') || modelId.startsWith('qwq');
}
