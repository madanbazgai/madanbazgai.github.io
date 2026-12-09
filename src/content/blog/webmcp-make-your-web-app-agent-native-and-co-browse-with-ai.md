---
title: "WebMCP: Make Your Web App Agent-Native and Co-Browse With AI"
date: 2026-12-09T20:30:00+05:45
description: "WebMCP lets your web app give AI agents tools to call in the browser. No more screenshots and guessing where to click."
tags: ["webmcp", "ai", "javascript"]
cover:
  image: "../../assets/images/blogicon/webmcp.png"
  alt: "No screenshots. No guessing. You and an AI agent drive the same live UI in one browser tab"
---

![No screenshots. No guessing. You and an AI agent drive the same live UI in one browser tab](../../assets/images/blogicon/webmcp.png)

## 1. The Existing Problem

- Web apps are built for humans, not for agents.
- Today, agents use browser automation. They take screenshots, read the DOM, scroll, write scripts, and **guess** where to click.
- It works sometimes. But it is slow, breaks often and uses a lot of tokens.
- There is no standard way for an agent to know what your app can do.
- Even you don't always know where every feature or setting is.

![Without WebMCP the agent loops through screenshots and guesses; with WebMCP it asks the page for tools and calls one](../../assets/images/postsimage/webmcp/webmcp-problem.png)

---

## 2. What is WebMCP?

- **WebMCP** (Web Model Context Protocol) is a proposed web standard.
- It lets a web page share its features as **tools** that AI agents can call.
- The [W3C Web Machine Learning Community Group](https://webmachinelearning.github.io/webmcp/) is working on it. Most of the push comes from Google and Microsoft.
- If you know [MCP](https://modelcontextprotocol.io), it is the same idea. Each tool has a name, a description and an input schema.
- The difference: the tools live **inside your web page**, not on a separate server.
- It is still a draft, not a final standard. Things can change.

In one line:

> Your page tells the agent what it can do, so the agent doesn't have to look.

---

## 3. How Does It Solve It?

The agent doesn't read the page anymore. It gets a list of tools like `search_products`, `add_to_cart` or `change_theme`. Then it calls them with JSON.

The tools run in **the same tab** you have open:

- A tool calls your existing JavaScript: handlers, queries, mutations, state.
- So the UI updates live. You see what the agent did.
- It uses your existing login session. No OAuth, no API keys, no extra backend.
- You and the agent can use the page at the same time.

![The user clicks the UI while the AI agent calls tools registered with document.modelContext, both hitting the same JavaScript and backend](../../assets/images/postsimage/webmcp/webmcp-how-it-works.png)

Your buttons already call these functions. WebMCP lets an agent call them too.

---

## 4. How It Works

You register tools on `document.modelContext` with `registerTool()`.

Say we have a small store. This function already runs when you click **Add to cart**:

```javascript
// existing app code, already used by the button
async function addToCart(productId, quantity) {
  await api.post("/cart", { productId, quantity });
  cartStore.refresh(); // UI updates
  return cartStore.count;
}
```

Now expose it as a tool:

```javascript
await document.modelContext.registerTool({
  name: "add_to_cart",
  title: "Add to cart",
  description: "Add a product to the user's cart. Use search_products first to get the product id.",
  inputSchema: {
    type: "object",
    properties: {
      productId: { type: "string", description: "Product id from search_products" },
      quantity: { type: "number", minimum: 1, default: 1 },
    },
    required: ["productId"],
  },
  execute: async ({ productId, quantity = 1 }) => {
    const cartCount = await addToCart(productId, quantity);
    return { ok: true, cartCount };
  },
});
```

That's it. That's the whole idea.

Every tool has:

1. `name`: what the agent calls.
2. `description`: tells the model **when** to use it. Write it for the model, not for humans.
3. `inputSchema`: a JSON Schema for the input, same as MCP tools.
4. `execute`: your function. What it returns goes back to the agent as JSON.
5. `annotations`: optional hints about how risky the tool is.

---

### Annotations (Hints)

Some tools are safe, some are not. Searching products is harmless. Checking out spends real money.

```javascript
await document.modelContext.registerTool({
  name: "search_products",
  description: "Search the product catalog by keyword.",
  inputSchema: {
    type: "object",
    properties: { query: { type: "string" } },
    required: ["query"],
  },
  annotations: { readOnlyHint: true },
  execute: async ({ query }) => searchProducts(query),
});

await document.modelContext.registerTool({
  name: "checkout",
  description: "Place the order for everything in the cart.",
  inputSchema: { type: "object", properties: {} },
  annotations: { consequentialHint: true },
  execute: async () => placeOrder(),
});
```

![readOnlyHint means the agent can call it freely, consequentialHint means ask the user first, untrustedContentHint means watch for prompt injection](../../assets/images/postsimage/webmcp/webmcp-tool-hints.png)

- `readOnlyHint`: only reads data. The agent can call it freely.
- `consequentialHint`: books, pays or deletes. The agent should ask you first.
- `untrustedContentHint`: the result has user content, like reviews or comments. The model should watch for prompt injection.

> ⚠️
>
> These are **hints**, not security. The agent decides what to do with them.
> Always validate on the server, like you do for normal requests.

---

### Removing Tools

There is no `unregisterTool()`. Pass an `AbortSignal`, and abort it to remove the tool.
This works well with React's `useEffect` cleanup:

```tsx
import { useEffect } from "react";

export function useAddToCartTool(addToCart: (id: string, qty: number) => Promise<number>) {
  useEffect(() => {
    if (!document.modelContext) return; // browser doesn't support WebMCP

    const controller = new AbortController();

    document.modelContext.registerTool(
      {
        name: "add_to_cart",
        description: "Add a product to the user's cart.",
        inputSchema: {
          type: "object",
          properties: {
            productId: { type: "string" },
            quantity: { type: "number", minimum: 1 },
          },
          required: ["productId"],
        },
        execute: async ({ productId, quantity = 1 }) => ({
          cartCount: await addToCart(productId, quantity),
        }),
      },
      { signal: controller.signal },
    );

    return () => controller.abort(); // tool is removed when the component unmounts
  }, [addToCart]);
}
```

Tools can come and go with your pages. The cart page adds cart tools. The settings page adds settings tools.

> TypeScript doesn't know `document.modelContext` yet. You may need a small type declaration for it.

---

## 5. Benefits

### Co-browsing

You don't always want a headless chat. In visual apps like video editors, design tools or 3D builders, you want to see the canvas. You want to pan and drag things yourself.

With WebMCP, you and the agent share the same live page. In a design tool, you can say "align these cards and make the buttons blue". The agent does it while you keep zooming and dragging things yourself. You can even do it by **voice**.

### Natural language and bulk actions

- No more fighting with 20 filters on a shopping site. Just say what you want.
- Boring, repeated work like "move all of these into that folder" becomes one sentence.

### Instant discovery

- Don't dig through deep enterprise dashboards. Ask the agent where a setting is, and let it change it.
- The tool list is a map of what your app can do.

### Runs without a screen

- Cloud browser bots can use the same tools. No screen needed.
- New devices too. Meta is adding WebMCP to its smart glasses. You can control web apps by voice, with no mouse or touchscreen.

### Fewer steps, fewer tokens

- One tool call, instead of screenshot → think → click → screenshot again.
- Clear actions, clear inputs, clear results. Much less guessing.

---

## 6. Try It Yourself

1. In Chrome, turn on `chrome://flags/#enable-webmcp-testing`. Chrome and Edge also have it in an origin trial.
2. Register a few tools using handlers you already have.
3. Open DevTools. The WebMCP panel shows your tools and lets you run them by hand.
4. Or test them from the console:

```javascript
const tools = await document.modelContext.getTools();
console.log(tools.map((tool) => tool.name));

const addToCart = tools.find((tool) => tool.name === "add_to_cart");
const result = await document.modelContext.executeTool(addToCart, { productId: "42", quantity: 1 });
console.log(result); // JSON string
```

For other browsers, use the [`@w3c/webmcp-polyfill`](https://www.npmjs.com/package/@w3c/webmcp-polyfill). It does nothing if the browser already has `document.modelContext`.

> ⚠️ This year the API moved from `navigator.modelContext` to `document.modelContext`. `provideContext()` and `unregisterTool()` were removed. Many older tutorials still use the old API.

---

## 7. Traditional MCP vs WebMCP

WebMCP doesn't replace your MCP server or CLI. They work together.

| | MCP | WebMCP |
| --- | --- | --- |
| **Where it runs** | A separate server | Inside the open browser tab |
| **Auth** | OAuth, tokens, scopes | Your existing login session |
| **UI** | Not connected, refresh to see changes | Stays live and in sync |
| **Work needed** | Build and host a server | Reuse your frontend functions |
| **Best for** | Headless and backend work | The page you have open |

![MCP goes agent to MCP server to API with OAuth and a stale browser tab; WebMCP goes agent to browser tab to API using the existing session with a live UI](../../assets/images/postsimage/webmcp/webmcp-vs-mcp.png)

---

## Where It Stands Today

- Chrome and Edge have it in an origin trial. Safari doesn't support it yet.
- Right now, agent support matters more than browser support.
- ChatGPT Desktop and a few automation tools already support it. Other agents can sometimes call the tools by running JavaScript on the page.
- Shopify is adding it to checkouts. Cloudflare has a toggle that turns MCP servers into WebMCP.
- Not everyone will use it. Airlines and big stores like Amazon make money from extra offers and slow checkouts. Clean function calls don't help them.
- It also raises business questions. DaVinci Resolve removed MCP from its free version. People had used agents to rebuild paid features.

---

## Final Thoughts

- Agents already use our web apps, with screenshots and guessing.
- WebMCP gives them a proper door, instead of making them climb through the window.
- If you have a web app, most of the code is already written. You just need to register it.

Start small. Pick two or three things your users do most. Expose them as tools, and try them in DevTools.

---

**Resources:**

- [WebMCP: How AI Agents Will Use Your Web App Without Screenshots](https://www.youtube.com/watch?v=jk3plMRGkzI): Wes Bos at JSNation US 2026. A lot of this post is based on it.
- [WebMCP spec draft](https://webmachinelearning.github.io/webmcp/)
- [webmcp-openscad](https://github.com/jherr/webmcp-openscad): an OpenSCAD web renderer with WebMCP support, by Jack Herrington
