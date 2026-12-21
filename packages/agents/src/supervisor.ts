/**
 * المنسق المركزي (Supervisor): يفهم الأمر العربي، يوزّع المهام على الوكلاء،
 * يجمع الإجابات مع مصادرها، ويحمي حد التكلفة اليومي.
 *
 * لا يستدعي أي نموذج مدفوع في هذه المرحلة (المحلل محلي بقواعد ثابتة، تكلفته صفر).
 */

import { routeCommand } from './router';
import { runAgent } from './agents';
import {
  finishAgentRun,
  recordUsage,
  startAgentRun,
  sumTodayCostUsd,
} from './tools';
import {
  AGENT_LABELS,
  BRAIN_MODEL,
  SUPERVISOR_LABEL,
  type AgentKey,
  type AgentOutput,
  type BrainContext,
  type BrainResult,
  type SourceRef,
} from './types';

export class BudgetExceededError extends Error {
  constructor(public readonly spentUsd: number, public readonly limitUsd: number) {
    super('DAILY_BUDGET_EXCEEDED');
    this.name = 'BudgetExceededError';
  }
}

export const DEFAULT_DAILY_BUDGET_USD = 5;

const HELP_TEXT = [
  'أنا العقل المركزي في Madar Intelligence. أفهم أوامرك بالعربية وأوجهها للوكلاء المتخصصين.',
  '',
  'أمثلة على ما يمكنك طلبه:',
  '• «اعرض المدارس في صنعاء» — وكيل الاكتشاف والبحث',
  '• «تحقق من البيانات المكررة» — وكيل التحقق',
  '• «حلل مدرسة النور» — وكيل التحليل (ملف + درجة ملاءمة)',
  '• «حلل المنافسين» — وكيل المنافسين (أسعار منشورة)',
  '• «اكتشف احتياجات مدرسة النور» — وكيل اكتشاف الاحتياجات (فرص بيع)',
  '• «اكتب رسالة لمدرسة النور» — وكيل المبيعات (مسودة + طلب موافقة، بدون إرسال)',
  '• «متابعة» — وكيل المتابعة (خط المبيعات والمتابعات)',
  '• «أعطني تقريرًا عن وضع البيانات» — وكيل ذكاء الأعمال',
  '',
  'ملاحظة: المحرك الحالي محلل عربي محلي بقواعد ثابتة، بدون نموذج ذكاء اصطناعي مدفوع. لا يُرسل أي شيء خارجي دون موافقتك.',
].join('\n');

function composeIntro(): string {
  return `${SUPERVISOR_LABEL}:`;
}

/** يشغّل العقل المركزي على أمر واحد ويعيد الإجابة الكاملة. */
export async function runBrain(
  ctx: BrainContext,
  text: string,
  options: { dailyBudgetUsd?: number; now?: Date } = {},
): Promise<BrainResult> {
  const now = options.now ?? new Date();
  const dayStart = new Date(now);
  dayStart.setUTCHours(0, 0, 0, 0);
  const limit = options.dailyBudgetUsd ?? DEFAULT_DAILY_BUDGET_USD;

  const spent = await sumTodayCostUsd(ctx, dayStart);
  if (spent >= limit) throw new BudgetExceededError(spent, limit);

  const route = routeCommand(text);

  if (route.intent === 'help' || route.agents.length === 0) {
    return {
      answer: HELP_TEXT,
      intent: 'help',
      agents: [],
      sources: [],
      model: BRAIN_MODEL,
      costUsd: 0,
    };
  }

  const outputs: AgentOutput[] = [];
  const agentSummaries: BrainResult['agents'] = [];
  const runIds: string[] = [];

  for (const key of route.agents) {
    const runId = await startAgentRun(ctx, key, BRAIN_MODEL);
    runIds.push(runId);
    try {
      const output = await runAgent(key, ctx, route.slots);
      outputs.push(output);
      await finishAgentRun(ctx, runId, 'succeeded');
      agentSummaries.push({ key, label: AGENT_LABELS[key], summary: output.summary, runId });
    } catch (error) {
      await finishAgentRun(ctx, runId, 'failed');
      console.error('agent_failed', key, error);
      outputs.push({
        agent: key,
        summary: 'تعذر إكمال عمل هذا الوكيل. سُجّلت المحاولة كفاشلة.',
        bullets: [],
        sources: [],
      });
      agentSummaries.push({ key, label: AGENT_LABELS[key], summary: 'فشل التشغيل', runId });
    }
  }

  // سجل تكلفة صفري للمحرك المحلي (شفافية التكلفة).
  for (const runId of runIds) {
    await recordUsage(ctx, {
      provider: 'local-router',
      model: BRAIN_MODEL,
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
      refType: 'agent_run',
      refId: runId,
    });
  }

  // دمج المصادر وإزالة التكرار.
  const sourceMap = new Map<string, SourceRef>();
  for (const out of outputs) {
    for (const s of out.sources) {
      const key = `${s.label}::${s.detail}`;
      if (!sourceMap.has(key)) sourceMap.set(key, s);
    }
  }
  const sources = Array.from(sourceMap.values());

  const lines: string[] = [];
  lines.push(composeIntro());
  for (const out of outputs) {
    lines.push('');
    lines.push(`■ ${AGENT_LABELS[out.agent as AgentKey] ?? out.agent}`);
    lines.push(out.summary);
    if (out.bullets.length > 0) {
      for (const b of out.bullets) lines.push(`• ${b}`);
    }
  }
  if (sources.length > 0) {
    lines.push('');
    lines.push('المصادر:');
    for (const s of sources) lines.push(`- ${s.label}: ${s.detail}`);
  }
  lines.push('');
  lines.push(`المحرك: محلل محلي (${BRAIN_MODEL}) — تكلفة هذه العملية: 0.00$`);

  return {
    answer: lines.join('\n'),
    intent: route.intent,
    agents: agentSummaries,
    sources,
    model: BRAIN_MODEL,
    costUsd: 0,
  };
}
