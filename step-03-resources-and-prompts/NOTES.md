# Step 03 notes: Resources and Prompts: The Other Two MCP Primitives

Live `/mcp` endpoint: https://learn-mcp-step-03.onlinework42101.workers.dev/mcp

## Why MCP prompts are rarely used today, and how skills differ

MCP prompts are message templates that the **user or host app** chooses, usually from a slash menu or a prompt picker. The server only supplies the messages when the client calls `prompts/get`; it does not decide when they are used. That makes them useful for an explicit, repeatable request such as `summarize_notes`, but it also limits them. A client has to surface prompts in its UI, people have to remember that the prompt exists and pick it each time, and support varies between clients, so many servers ship only tools. Prompts are still in the MCP spec and not deprecated, but MCP's maintainers say they have mostly fallen out of use for reusable procedures.

A skill served over MCP (step 10) changes both who chooses it and when it loads:

- **Who picks it:** A prompt is picked by the user (or surfaced by the host) from a menu. A skill is advertised to the model through its short name and description, and the **model loads it when it decides the task needs it**, while the client still applies its own trust policy and may ask the user to approve the skill (and approve it again when its content changes). The user does not have to find and run a prompt.
- **When it loads:** A prompt is fetched only when someone explicitly invokes it, and its messages go straight into that turn. A skill uses **progressive disclosure**: only lightweight metadata is visible up front, and the full instructions and files are read on demand (`skills/get` and `resources/read`) when relevant. That keeps context small until the know-how is needed.
- **Why it works better across clients:** The skill is discovered and selected by the model, so it does not depend on a client having a prompt menu that people remember to use, and it can include files and references rather than one fixed message. Skills are versioned next to the tools they describe on the server, update without users installing anything, and because the server knows the signed-in caller's company it can serve private per-company skills. Prompts are plain text templates that every client must choose to expose in its own way. Skills over MCP is still a beta extension and client support is uneven, but it fits how modern clients let the model load reusable know-how.

In this step, `summarize_notes` stays a prompt because Stockroom wants one ready-made, user-picked way to ask for a summary. The procedure it teaches is small and harmless to leave as a prompt; a larger, reusable procedure would belong in a skill in step 10.

## Tool, resource or prompt? Review of the whole server

- **`list_notes` — tool.** The model needs to be able to discover what notes exist, along with their IDs and tags, whenever a user asks a question about them. A resource list is chosen and displayed by the host app, and some clients show tools only, so the model cannot depend on `resources/list` being available to it. Keeping `list_notes` as a read-only tool lets the model plan its next call (`get_note`, `create_note` or `delete_note`) and return structured results. **Keep it as a tool.**
- **`get_note` — tool.** The model calls this by ID when it needs one note's title, full text, tag and dates. That overlaps with reading `note://{id}`, but the resource is the host or user attaching the note's text to the conversation, while `get_note` is the model fetching a specific note on demand, including metadata that `resources/read` deliberately leaves out. **Keep it as a tool.**
- **`create_note` — tool.** Saving a note changes server data, checks input with a schema, and returns a structured result. Tools are the primitive for actions with side effects that the model chooses when the user asks to save or record something. A resource is read-only and a prompt only supplies a message template, so neither fits. **Keep it as a tool.**
- **`delete_note` — tool.** Deleting is a destructive action the model should take only on an explicit request, with a clear description and `destructiveHint: true`. It is still a tool because it performs a write. **Keep it as a tool**; later hardening (step 16) should add an elicitation confirmation for destructive actions.
- **`note://{id}` resource template, `resources/list`, `resources/templates/list` and `resources/read` — resources.** A note is read-only data at a stable URI. The host app or user decides which notes to list or attach to the chat, and the server returns only the note's original text as `text/plain`. That is exactly what resources are for: context the user adds on purpose, without the model deciding to fetch it. **Keep it as a resource.**
- **List-changed notification on create and delete — resource support, not a separate primitive.** It is a protocol notification that supports the resource feature, telling clients with an open `subscriptions/listen` stream that their cached resource list is stale. **Keep it tied to note creation and deletion.**
- **`summarize_notes` — prompt.** It is a ready-made request, with an optional tag argument, that a manager chooses from a prompt menu to start a summary. The server returns instructions telling the model to use `list_notes`, `note://{id}` resources and `get_note`; it does not call a model or change data itself. That matches the user-controlled prompt primitive and Stockroom's ask for one explicit, repeatable action. **Keep it as a prompt for this step.**

### What should move?

Nothing needs to move right now. The overlap between tools and resources is intentional: reps and managers can reach the same notes as attached resources or through model-called tools, and clients that do not show resources or prompts still work through tools.

Two possible future changes, neither needed for this step:

- If managers do not use the prompt menu, the `summarize_notes` procedure could move to a **skill** in step 10, where the model can load the procedure when a summary is requested in ordinary words. It should not become a tool unless the server is also given a way to produce the summary itself, which would add a model call on the server.
- Do not move `list_notes` into resources only. The model controls tools, not the host's resource list, so a host that never shows resources would leave the model unable to find note IDs.

## Verified client testing and ChatGPT limitation

ChatGPT custom MCP servers expose **tools** in the connector UI. **Resources and Prompts are not currently exposed** there, so the notes resources and the `summarize_notes` prompt were not tested in ChatGPT. The Step 03 resources and prompts were successfully verified using the **MCP Inspector**. **Claude Desktop** was connected and its tools were tested.

## Screenshots

The five PNG screenshots are in the root of `step-03-resources-and-prompts/` (not inside `src/`):

- `step-03-resources-and-prompts/Chat-gpt-step-03-screen-shot-1.PNG` — ChatGPT screenshot 1
- `step-03-resources-and-prompts/Chatgpt-step-03-screen-shot-2.PNG` — ChatGPT screenshot 2
- `step-03-resources-and-prompts/Chatgpt-step-03-screen-shot-3.PNG` — ChatGPT screenshot 3
- `step-03-resources-and-prompts/Claude-STEP-03-SCREEN-SHOT.PNG` — Claude screenshot 1
- `step-03-resources-and-prompts/Claude-step-03-screenshot--01.PNG` — Claude screenshot 2

## Reflection

- **What I learned about the three MCP primitives:** The model chooses tools, the host or user chooses resources, and the user chooses prompts, so each feature belongs to the primitive that matches who controls it.
- **What I learned about attaching resources and using prompts:** Attaching a note uses its read-only `note://{id}` resource, while `summarize_notes` is a user-picked prompt whose messages tell the model to gather the notes through the notes tools and resources.
- **What I learned from testing with MCP Inspector and different clients:** MCP Inspector confirmed the deployed resources and prompt, while different clients expose different features: Claude Desktop connected and its tools were tested, and ChatGPT's custom MCP connector exposes tools but not resources or prompts.
