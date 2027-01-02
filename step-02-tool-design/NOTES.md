https://learn-mcp-step-02.onlinework42101.workers.dev/mcp

## Reflection

Workers KV is used instead of in-memory storage because Cloudflare may run many copies of the Worker, so in-memory data vanishes between requests and copies.
Clear tool names, descriptions and input/output schemas matter because the model chooses and calls tools only from them, so weak descriptions cause wrong calls.
Annotations and recoverable errors help MCP clients because hints tell hosts when to confirm, and structured errors tell the model how to proceed.

## Screenshots / Testing Evidence

### Claude Desktop Testing

![Claude-A1.PNG](Claude-A1.PNG) — Claude-A1.PNG
![Claude-A2.PNG](Claude-A2.PNG) — Claude-A2.PNG
![Claude-A3.PNG](Claude-A3.PNG) — Claude-A3.PNG
![Claude-A4.PNG](Claude-A4.PNG) — Claude-A4.PNG

### ChatGPT Testing

![Chat-gpt-A1.PNG](Chat-gpt-A1.PNG) — Chat-gpt-A1.PNG
![Chat-gpt-A2.PNG](Chat-gpt-A2.PNG) — Chat-gpt-A2.PNG
![Chat-gpt-A3.PNG](Chat-gpt-A3.PNG) — Chat-gpt-A3.PNG
![Chat-gpt-A4.PNG](Chat-gpt-A4.PNG) — Chat-gpt-A4.PNG
![Chat-gpt-A5.PNG](Chat-gpt-A5.PNG) — Chat-gpt-A5.PNG
![Chat-gpt-A6.PNG](Chat-gpt-A6.PNG) — Chat-gpt-A6.PNG
