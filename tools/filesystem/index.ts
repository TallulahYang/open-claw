/// <reference types="node" />
import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { writeFileSync, readFileSync, readdirSync, mkdirSync } from 'fs';
import { dirname } from 'path';

const writeFileTool = new DynamicStructuredTool({
  name: 'write_file',
  description: '将内容写入指定文件路径。如果目录不存在会自动创建。',
  schema: z.object({
    filepath: z.string().describe('文件路径'),
    content: z.string().describe('要写入的文件内容'),
  }),
  func: async ({ filepath, content }) => {
    try {
      mkdirSync(dirname(filepath), { recursive: true });
      writeFileSync(filepath, content, 'utf-8');
      return `文件已成功写入: ${filepath}`;
    } catch (e: any) {
      return `写入文件失败: ${e.message}`;
    }
  },
});

const readFileTool = new DynamicStructuredTool({
  name: 'read_file',
  description: '读取指定文件路径的内容。',
  schema: z.object({
    filepath: z.string().describe('文件路径'),
  }),
  func: async ({ filepath }) => {
    try {
      const content = readFileSync(filepath, 'utf-8');
      return content;
    } catch (e: any) {
      return `读取文件失败: ${e.message}`;
    }
  },
});

const listFilesTool = new DynamicStructuredTool({
  name: 'list_files',
  description: '列出指定目录下的文件和文件夹。',
  schema: z.object({
    dirpath: z.string().describe('目录路径').default('.'),
  }),
  func: async ({ dirpath }) => {
    try {
      const items = readdirSync(dirpath);
      return items.join('\n');
    } catch (e: any) {
      return `列出文件失败: ${e.message}`;
    }
  },
});

export const tools = [writeFileTool, readFileTool, listFilesTool];
