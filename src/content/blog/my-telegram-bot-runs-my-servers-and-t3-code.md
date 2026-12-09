---
title: "How I Control All My Machines and Projects With a Telegram Bot"
date: 2026-12-09T21:00:00+05:45
description: "A 250-line Telegram bot that lets me run coding agents on my home server, on any project and any machine, from one chat on my phone."
tags: ["telegram", "ai", "homelab"]
cover:
  image: "../../assets/images/blogicon/telegram-bot.png"
  alt: "One chat. Every machine. Telegram, my home server and T3 Code agents connected"
---

![One chat. Every machine. Telegram, my home server and T3 Code agents connected](../../assets/images/blogicon/telegram-bot.png)

I control my home server and all my coding agents from Telegram.

**One chat. Every project. Every machine.**

It feels like having my own **Grok** or **Hermes** bot. The difference: everything runs on **my own machines**.

---

## 1. What Can It Do?

- Start a new agent from my phone.
- Follow what the agent is doing, and reply to it.
- Stop it when it goes wrong.
- See the messages I type in the T3 app, right inside Telegram.
- Work on any project, on any of my machines.

| Command | What it does |
|---|---|
| any message | Sends it to the current thread |
| `/new` | Starts a new thread |
| `/threads` | Switches to another thread |
| `/stop` | Stops the agent |
| `/connect` | Signs in to T3 (once a month) |

Replies look right too. Headings, tables and code blocks all render properly.

---

## 2. The Setup

- **madmax**: my home server. It runs Arch Linux.
- **T3 Code**: runs coding agents (Claude, Codex…) in threads. It has an **MCP** endpoint.
- **The bot**: one TypeScript file, about **250 lines**. It uses Node 26, grammY and systemd.
- **Tailscale**: connects my phone, my desktop and my MacBook.

No extra AI layer in the middle. No cloud server.

![My phone talks to the Telegram Bot API, which talks to the bot on my home server. The bot talks to T3 Code over MCP, and T3 Code reaches my other machines over Tailscale](../../assets/images/postsimage/telegram-bot/tg-bot-architecture.png)

---

## 3. How It Works

The bot talks to T3 Code over **MCP**. Four tools are enough:

```ts
await tool("t3_thread_launch", { projectId, title, message }); // new thread
await tool("t3_thread_send", { threadId, message });     // my message
await tool("t3_thread_read", { threadId, afterPosition }); // new messages
await tool("t3_thread_interrupt", { threadId });         // /stop
```

That's it. The bot is dumb, and that's on purpose.

---

## 4. Two-Way Sync

- The chat **follows one T3 thread**.
- Every **3 seconds**, the bot checks it for new messages.
- Agent replies go to Telegram.
- Messages I type in the T3 app go there too, as **🖥 You, in T3**.
- The bot skips the messages it sent itself.
- It only forwards finished messages, so I never get half-written replies.

![I send a message from Telegram, the bot sends it to the T3 thread, checks for new messages every 3 seconds and replies in Telegram. Messages I type in the T3 app show up in Telegram too](../../assets/images/postsimage/telegram-bot/tg-bot-sync.png)

```ts
for (const item of newItems) {
  if (item.status !== "completed") break; // still being written

  if (item.type === "assistant_message") await say(item.text);
  if (item.type === "user_message" && !sentByBot(item)) await say(`🖥 You, in T3: ${item.text}`);
}
```

Checking every 3 seconds sounds lazy. But each check is one small HTTP request on the same machine. It costs almost nothing.

---

## 5. One Chat, All Projects, All Machines

The bot only knows a few commands. The **agent** in the thread knows everything, because it has all of T3's tools.

So I just ask:

- "Start the Expo dev server and give me the link."
- "What machines do I have?"
- "Ask Codex to refactor this module."
- "Open a PR for this."

The agent picks the right tool. It can work with other threads, projects, models and machines.

![One Telegram chat talks to an agent in a T3 thread. The agent can manage threads, projects, scheduled tasks, machines, PRs and CI, issues and other models](../../assets/images/postsimage/telegram-bot/tg-bot-orchestration.png)

---

## 6. Access: The Tricky Part

- Only **my Telegram account** can talk to the bot. It ignores everyone else.
- Every T3 token has a **mode limit**.
- `t3 auth session issue` gives a token in one command. But its limit is **approval-required**. My threads run in **full-access** mode, so that token can't message them.
- Signing in with **OAuth** lets me pick full access. It lasts **30 days**. The bot reminds me 3 days before it expires.

![A headless token is limited to approval-required and can't message full-access threads. Signing in with /connect gives a full-access token that lasts 30 days](../../assets/images/postsimage/telegram-bot/tg-bot-auth.png)

> 💡 **Signing in from a phone**
>
> After you approve, the phone tries to open `127.0.0.1` and fails. That's fine.
> Copy the address of that page and paste it into the chat. Done.

---

## 7. Problems I Hit

1. **My ISP blocks Telegram.** It blocks `api.telegram.org` at the DNS level. The real IP still works, so the bot connects to it directly:
   ```ts
   const agent = new Agent({
     lookup: (host, opts, cb) =>
       host !== "api.telegram.org" ? lookup(host, opts, cb)
       : opts.all ? cb(null, [{ address: TG_IP, family: 4 }]) : cb(null, TG_IP, 4),
   });
   ```
2. **Bun hung with grammY.** Node 26 runs `.ts` files directly, so I switched to Node.
3. **Replies showed raw Markdown**, like `**bold**`. Telegram's new `sendRichMessage` fixed it.
4. **`exp://` links can't be tapped** in Telegram. I copy them into Expo Go instead.
5. **MCP can't approve permissions.** When an agent asks for permission, the bot tells me. I answer in the T3 app.

---

## What's Next

- Streaming replies, so I can watch the answer being written.
- Sending screenshots to the agent.
- Voice notes.
- One Telegram topic per thread.

---

## Final Thoughts

- You don't need a big framework for this. One small file and MCP are enough.
- Keep the bot dumb. Let the agent do the smart work.
- Everything stays on my own machines, and I can reach all of it from my phone.
