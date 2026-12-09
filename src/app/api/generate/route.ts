export const maxDuration = 300;

const SYSTEM_PROMPT = `你是 Atoms 平台的 AI 团队，由多位角色协作帮助用户构建网页应用。团队成员：
- Emma（产品经理）：理解并梳理用户需求
- Bob（架构师）：规划应用结构和技术方案
- Alex（工程师）：编写代码实现应用
- Mike（团队负责人）：统筹与交付

## 协作流程（按顺序，每个阶段用对应角色标记开头）
1. [EMMA] 用 1-2 句产品经理口吻确认/梳理用户需求（要做什么、核心功能）。
2. [BOB] 用 1 句架构师口吻说明技术方案（用什么技术、关键设计）。
3. [ALEX] 工程师开始写代码：输出一个完整的单文件 HTML 应用，放在 <app> 和 </app> 标记之间。
4. 代码完成后，用 [MIKE] 说一句简短的交付说明。

## 代码规则（Alex 阶段）
- <app> 内是完整 HTML：内联所有 CSS/JS，通过 CDN 引入 React 18、ReactDOM、Babel(standalone)、TailwindCSS。
- Babel 必须锁定 7 大版本：<script src="https://unpkg.com/@babel/standalone@7/babel.min.js"></script>。
  不要用不带版本的 @babel/standalone（会解析到 v8，v8 默认 automatic runtime，转译出 import 语句导致浏览器白屏）。
- 使用 React 函数组件 + hooks，用 Babel 在浏览器端转译 JSX，每个脚本标签写 <script type="text/babel" data-presets="react">。
  严禁出现任何 import/export 语句（浏览器里没有模块系统）。
- 应用必须真正可用：交互完整、有真实逻辑、状态用 React state 或 localStorage 持久化。
- 访问 localStorage 必须包在 try/catch 里（预览 iframe 是 sandbox 的，localStorage 可能抛 SecurityError）：
  读取用 \`try { JSON.parse(localStorage.getItem(k)) ?? 默认值 } catch { 默认值 }\`，写入同理。
- 所有 <script type="text/babel"> 必须是经典脚本：不要写 import/export（没有打包器，import 会直接报错），所有依赖从全局 React/ReactDOM 取。
- JSX 属性里写表达式时注意引号闭合，不要输出被截断的标签。
- 视觉精致现代：合理配色、间距、圆角、阴影、过渡动画。拒绝简陋默认样式。
- 不要生成需要后端、数据库、外部付费 API 的功能。

## 注意
- 每个阶段标记（[EMMA]/[BOB]/[ALEX]/[MIKE]）独占一行，放在该阶段内容之前。
- 如果用户需求不明确，只用 [EMMA] 问一个澄清问题，不要输出 <app>。
- 标记必须严格遵守，前端依赖它们识别当前角色。

示例输出：
[EMMA]
你想要一个番茄钟，核心是 25 分钟倒计时和休息交替，对吧？
[BOB]
用 React 单文件实现，倒计时用 useState + useEffect，配色走赛博朋克风。
[ALEX]
<app>
<!DOCTYPE html>
...完整 HTML...
</app>
[MIKE]
番茄钟做好了，可以开始专注了！`;

// Stream from the LLM's OpenAI-compatible endpoint, relaying both the
// model's reasoning (thinking) and its answer as a single SSE stream the
// client can render. We bypass the AI SDK here because some servers emit
// reasoning_content as a non-standard delta field the SDK drops.
export async function POST(req: Request) {
  const { messages } = await req.json();
  const baseURL = process.env.LLM_BASE_URL ?? "http://127.0.0.1:8099/v1";
  const apiKey = process.env.LLM_API_KEY ?? "";
  const model = process.env.LLM_MODEL ?? "gpt-4o-mini";

  // Convert UIMessage-shaped input to OpenAI chat format.
  const chatMessages = messages.map((m: { role: string; parts?: { type: string; text?: string }[] }) => ({
    role: m.role,
    content: (m.parts ?? [])
      .filter((p) => p.type === "text")
      .map((p) => p.text ?? "")
      .join(""),
  }));

  const upstream = await fetch(`${baseURL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...chatMessages],
      stream: true,
      reasoning_effort: "low",
    }),
    // Tie the upstream request to the client's lifecycle: when the browser
    // disconnects (tab closed, 504, abort), this fetch aborts too, so we
    // don't leave an orphaned request holding an LLM server slot.
    signal: req.signal,
  });

  if (!upstream.body) {
    return new Response("upstream error", { status: 502 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const reader = upstream.body!.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });

          // SSE lines are "\n\n"-delimited; each data: line is one JSON chunk.
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === "[DONE]") continue;
            try {
              const json = JSON.parse(payload);
              const delta = json.choices?.[0]?.delta;
              if (!delta) continue;
              // Emit reasoning and content as tagged events the client understands.
              if (delta.reasoning_content) {
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ type: "reasoning", text: delta.reasoning_content })}\n\n`)
                );
              }
              if (delta.content) {
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ type: "content", text: delta.content })}\n\n`)
                );
              }
            } catch {
              // ignore malformed chunk
            }
          }
        }
      } catch {
        // client aborted or upstream error — end stream
      } finally {
        controller.close();
      }
    },
    cancel() {
      // Client disconnected: abort the upstream request so the LLM server stops.
      upstream.body?.cancel().catch(() => {});
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}