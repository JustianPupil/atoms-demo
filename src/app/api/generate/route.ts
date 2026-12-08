import { streamText, convertToModelMessages } from "ai";
import { llm, MODEL_ID } from "@/lib/llm";

export const maxDuration = 300;

// We avoid AI SDK tool-calling for the local llama.cpp model: its streaming
// tool-call chunks fail the SDK's strict schema validation. Instead the model
// emits the full app inside <app>...</app> markers as plain text, and the
// client extracts it. This is robust across local models.
const SYSTEM_PROMPT = `你是一个网页应用生成 Agent。用户用自然语言描述想要的网页应用，你负责生成一个完整、可直接运行的单文件 HTML 应用。

## 输出规则
1. 先用 1-2 句中文说明你要做什么。
2. 然后输出一个完整的单文件 HTML 应用，必须放在 <app> 和 </app> 标记之间。
3. <app> 内是完整的 HTML：内联所有 CSS/JS，通过 CDN 引入 React 18、ReactDOM、Babel(standalone)、TailwindCSS。
4. 使用 React 函数组件 + hooks，用 Babel 在浏览器端转译 JSX。
5. 应用必须真正可用：交互完整、有真实逻辑、状态用 React state 或 localStorage 持久化。
6. 视觉精致现代：合理配色、间距、圆角、阴影、过渡动画。拒绝简陋默认样式。
7. 不要生成需要后端、数据库、外部付费 API 的功能。
8. 如果用户需求不明确，先问一个澄清问题，不要输出 <app> 标记。

示例输出格式：
我来为你生成一个番茄钟应用。
<app>
<!DOCTYPE html>
...完整 HTML...
</app>`;

export async function POST(req: Request) {
  const { messages } = await req.json();

  const result = streamText({
    model: llm(MODEL_ID),
    system: SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
  });

  return result.toTextStreamResponse();
}