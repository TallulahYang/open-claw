/// <reference types="node" />
import chalk from 'chalk';
import { Command } from 'commander';
import { runAgentWithHistory, HistoryManager, listModels, getModelDefinition } from '@taly/agent-core';
import type { ModelConfig, ModelTier } from '@taly/agent-core';
import ora from 'ora';

const program = new Command();

program.name('open-agent').description('本地 AI 编程助手').version('0.1.0');

// models 子命令：列出可用模型
program
  .command('models')
  .description('列出可用模型')
  .action(() => {
    const models = listModels();
    console.log(chalk.cyan('可用模型:\n'));
    for (const m of models) {
      const tierLabels: Record<ModelTier, string> = { light: '轻量', standard: '标准', heavy: '重量' };
      const tierLabel = tierLabels[m.tier];
      const reasoning = m.supportsReasoning ? '✅ 思考链' : '❌ 无思考链';
      console.log(`  ${chalk.green(m.id.padEnd(18))} ${chalk.gray(`[${tierLabel}]`)}  ${reasoning}`);
    }
  });

// ask 子命令
program
  .command('ask')
  .argument('<question>', '你想问 AI 的问题')
  .option('-m, --model <model>', '使用的模型', 'qwen3.5:4b')
  .option('-s, --session <id>', '指定 session ID（续聊）')
  .option('--no-history', '不记录对话历史')
  .action(async (question, options) => {
    // 1. 构建 ModelConfig
    const modelId = options.model;
    let modelConfig: ModelConfig;

    try {
      const def = getModelDefinition(modelId);
      modelConfig = {
        provider: def.provider,
        model: modelId,
        tier: def.tier,
        baseUrl: def.defaultBaseUrl,
        temperature: def.defaultTemperature,
      };
    } catch {
      console.error(chalk.red(`❌ 未知模型: ${modelId}`));
      console.log(chalk.gray('运行 open-agent models 查看可用模型'));
      return;
    }

    const tierLabels: Record<ModelTier, string> = { light: '轻量', standard: '标准', heavy: '重量' };
    const tierLabel = tierLabels[modelConfig.tier];
    console.log(chalk.gray(`🧠 模型: ${modelId} [${tierLabel}]\n`));

    // 2. 初始化 HistoryManager
    let history: HistoryManager | null = null;
    const useHistory = !options.noHistory;

    if (useHistory) {
      try {
        if (options.session) {
          history = HistoryManager.fromSession(options.session, modelConfig);
        } else {
          history = await HistoryManager.create(modelConfig);
        }
        console.log(chalk.gray(`📋 Session: ${history.session}\n`));
      } catch (e: any) {
        console.warn(chalk.yellow('⚠ 数据库不可用，本次对话不记录历史\n'));
      }
    }

    // 3. SIGINT 处理
    let aborted = false;
    const onSigInt = () => {
      aborted = true;
      spinner.stop();
      console.log(chalk.yellow('\n\n⚠ 已中断'));
      process.exit(0);
    };
    process.once('SIGINT', onSigInt);

    // 4. 启动 Agent
    const spinner = ora(chalk.blue('🤖 Agent 思考中...')).start();
    let firstText = true;
    let thoughtLen = 0;

    try {
      const sessionId = history ? history.session : 'noop';
      const activeHistory = history ?? HistoryManager.fromSession(sessionId, modelConfig);
      const eventStream = runAgentWithHistory(question, activeHistory, { model: modelConfig });

      for await (const event of eventStream) {
        if (aborted) break;

        switch (event.type) {
          case 'thinking':
            thoughtLen += (event.content?.length ?? 0);
            spinner.text = chalk.magenta(`💭 思考中... (${thoughtLen} 字)`);
            break;

          case 'tool_start':
            spinner.stop();
            console.log(chalk.cyan(`🔧 调用工具: ${event.toolName}`));
            if (event.toolInput) {
              console.log(chalk.gray(`   输入: ${truncate(event.toolInput, 200)}`));
            }
            spinner.start(chalk.blue('⏳ 工具执行中...'));
            break;

          case 'tool_end':
            spinner.stop();
            console.log(chalk.cyan(`   结果: ${truncate(event.content, 300)}`));
            spinner.start(chalk.blue('🤖 Agent 继续思考...'));
            break;

          case 'text':
            if (firstText) {
              spinner.stop();
              if (thoughtLen > 0) {
                console.log(chalk.magenta(`💭 思考了 ${thoughtLen} 字`));
                console.log();
              }
              process.stdout.write(chalk.green('AI: '));
              firstText = false;
            }
            process.stdout.write(event.content);
            break;

          case 'done':
            spinner.stop();
            break;
        }
      }

      if (!aborted) {
        console.log(chalk.green('\n\n✅ 回答完毕！'));
      }
    } catch (error) {
      spinner.stop();
      console.error(chalk.red('\n❌ 执行出错:'), error);
    } finally {
      process.removeListener('SIGINT', onSigInt);
    }
  });

function truncate(str: string | undefined | null, max: number): string {
  if (!str) return '';
  if (str.length <= max) return str;
  return str.slice(0, max) + '...';
}

program.parse();
