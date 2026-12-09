---
title: "WebMCP: Let AI Agents Use Your Web App Without Screenshots"
date: 2026-12-09T20:30:00+05:45
description: "WebMCP lets your web app expose its features as tools that AI agents call right in the browser, instead of taking screenshots and guessing where to click."
tags: ["webmcp", "ai", "javascript"]
cover:
  image: "../../assets/images/blogicon/webmcp.png"
  alt: "WebMCP: a web app and an AI agent talking through tool calls"
---

## 1. The Existing Problem

- Current web apps are designed for humans, not for agents.
- When you point an agent at a web app today, it falls back to browser automation: take a screenshot, go through the DOM, scroll, write scripts, and **guess** where to click.
- It works, sometimes. But it is slow, flaky and burns a lot of tokens.
- There is no standard way for an agent to know what your app can actually do.
- Honestly, even you don't always know what features are available or where a setting lives.

![Without WebMCP the agent loops through screenshots and guesses; with WebMCP it asks the page for tools and calls one](../../assets/images/postsimage/webmcp/webmcp-problem.png)

---

## 2. What is WebMCP?

- **WebMCP** (Web Model Context Protocol) is a proposed web standard that lets a web page expose its features as **tools** that AI agents can call.
- It is being worked on in the [W3C Web Machine Learning Community Group](https://webmachinelearning.github.io/webmcp/), mainly pushed by folks from Google and Microsoft.
- If you know [MCP](https://modelcontextprotocol.io), it is the same idea (tools with a name, a description and an input schema), but the tools live **inside your web page**, not on a separate server.
- It is still a Community Group draft, not a final W3C standard. Things are still moving.

In one line:

> Instead of making the agent look at your page, your page tells the agent what it can do.

---

## 3. How Does It Solve It?

Instead of visually parsing the page, the agent gets a list of structured tools like `search_products`, `add_to_cart` or `change_theme`, and just calls them with JSON.

The best part is that the tools run in **the same tab** the user has open:

- The tool calls your existing JavaScript: handlers, queries, mutations, state.
- So the UI updates live. You see exactly what the agent did.
- It uses the user's existing logged-in session. No OAuth, no API keys, no extra backend.
- You and the agent can use the same page at the same time.

![The user clicks the UI while the AI agent calls tools registered with document.modelContext, both hitting the same JavaScript and backend](../../assets/images/postsimage/webmcp/webmcp-how-it-works.png)

You already have all the functions wired up for your buttons. WebMCP just lets an agent call them too.

---

## 4. How It Works

You register tools on `document.modelContext` with `registerTool()`.

Let's say we have a small store with a function that already powers the **Add to cart** button:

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

1. `name`: what the agent calls
2. `description`: tells the model **when** to use it (write it for the model, not for humans)
3. `inputSchema`: a JSON Schema for the input, same as MCP tools
4. `execute`: your function, whatever it returns goes back to the agent as JSON
5. `annotations`: optional hints about how risky the tool is

---

### Annotations (Hints)

Not every tool is equal. Searching products is harmless, but checking out spends real money.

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

- `readOnlyHint`: only reads data, the agent can call it freely.
- `consequentialHint`: books, pays, deletes. The agent should ask the user before calling it.
- `untrustedContentHint`: the result has user generated content (reviews, comments), so the model should be careful about prompt injection.

> ⚠️
>
> These are **hints**, not security. The agent decides what to do with them.
> Always validate on the server like you already do for normal requests.

---

### Unregistering Tools

There is no `unregisterTool()`. You pass an `AbortSignal` and abort it when the tool should go away.
This fits nicely with React's `useEffect` cleanup:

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

So tools can come and go with your pages. The cart page registers cart tools, the settings page registers settings tools.

> TypeScript doesn't know about `document.modelContext` yet, so you might need a small type declaration for it.

---

## 5. Benefits

### Co-browsing ("Clicks and Clankers")

You don't always want to hand everything to a headless chat. In visual apps like video editors, design tools or 3D builders, you still want to see the canvas, pan around and drag things yourself.

[Wes Bos](https://www.youtube.com/watch?v=jk3plMRGkzI) showed this with a 3D gym builder where every action was a WebMCP tool. He resized the room, dropped in a treadmill and added wall storage by **voice**, while panning the camera and inspecting the layout himself. He calls this **"Clicks and Clankers"**.

### Natural language and batching

- No more fighting with 20 filters on an e-commerce sidebar. Just say what you want.
- Repetitive stuff like "move all of these into that folder" becomes one sentence.

### Instant discovery

- Instead of hunting through deeply nested enterprise dashboards, ask the agent where a setting lives and let it toggle it.
- The tool list itself is a map of what your app can do.

### Runs headlessly with bots

- The same tools work for cloud browser bots, no screen needed.
- New form factors too. Meta is adding WebMCP support to its smart glasses, so you can control web apps by voice with no mouse or touchscreen.

### Fewer steps, fewer tokens

- One tool call instead of screenshot → think → click → screenshot again.
- Clear actions, clear inputs, clear results. Way less guessing.

---

## 6. Try It Yourself

1. Use Chrome and enable `chrome://flags/#enable-webmcp-testing` (it is also in an origin trial in Chrome and Edge).
2. Register a few tools against handlers you already have.
3. Open DevTools. There is a WebMCP panel where you can see the registered tools and run them by hand.
4. Or test them from the console:

```javascript
const tools = await document.modelContext.getTools();
console.log(tools.map((tool) => tool.name));

const addToCart = tools.find((tool) => tool.name === "add_to_cart");
const result = await document.modelContext.executeTool(addToCart, { productId: "42", quantity: 1 });
console.log(result); // JSON string
```

For other browsers there is a polyfill, [`@w3c/webmcp-polyfill`](https://www.npmjs.com/package/@w3c/webmcp-polyfill). It skips itself if the browser already has `document.modelContext`.

> ⚠️ The API moved from `navigator.modelContext` to `document.modelContext` this year, and `provideContext()` / `unregisterTool()` were removed. A lot of older tutorials still use the old API.

---

## 7. Traditional MCP vs WebMCP

WebMCP doesn't replace your MCP server or CLI. It complements them.

| | MCP | WebMCP |
| --- | --- | --- |
| **Where it runs** | A separate server | Inside the open browser tab |
| **Auth** | OAuth, tokens, scopes | The user's existing logged-in session |
| **UI** | Disconnected, refresh to see changes | Stays live and in sync |
| **Work needed** | Build and host a server | Reuse your existing frontend functions |
| **Best for** | Headless and backend work | The page the user has open |

![MCP goes agent to MCP server to API with OAuth and a stale browser tab; WebMCP goes agent to browser tab to API using the existing session with a live UI](../../assets/images/postsimage/webmcp/webmcp-vs-mcp.png)

---

## Where It Stands Today

- Chrome and Edge are in an origin trial. Safari is not there yet.
- Agent support matters more than browser support right now. According to Wes, ChatGPT Desktop and a few automation tools already support it, and even agents without native support can sometimes be told to call the tools by running JavaScript on the page.
- Shopify is rolling it out across checkouts, and Cloudflare has a toggle to turn existing MCP servers into WebMCP.
- Not everyone will adopt it. Airlines and big retailers like Amazon make money from upsells and checkout friction. They have little reason to turn their store into clean function calls.
- It also brings new business questions. DaVinci Resolve pulled MCP support from its free tier after people used agents to recreate paid features.

---

## Final Thoughts

- Agents are already using our web apps, through screenshots and guesswork.
- WebMCP gives them a proper door instead of making them climb through the window.
- If you have a web app, you already wrote most of the code. You just need to register it.

Start small. Pick two or three actions your users do the most, expose them as tools, and play with it in DevTools.

---

**Resources:**

- [WebMCP: How AI Agents Will Use Your Web App Without Screenshots](https://www.youtube.com/watch?v=jk3plMRGkzI): Wes Bos at JSNation US 2026 (a lot of this post is based on it)
- [WebMCP spec draft](https://webmachinelearning.github.io/webmcp/)
- [webmcp-openscad](https://github.com/jherr/webmcp-openscad): an OpenSCAD web renderer with WebMCP support by Jack Herrington
