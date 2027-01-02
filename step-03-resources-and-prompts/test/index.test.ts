import { env, exports } from "cloudflare:workers";
import { createExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import worker from "../src/index";

const NOTE_KEY_PREFIX = "note:";

const jsonRpcResponseSchema = z.object({
	jsonrpc: z.literal("2.0"),
	id: z.number(),
	result: z
		.object({
			content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
			structuredContent: z.record(z.string(), z.unknown()).optional(),
			isError: z.boolean().optional(),
			tools: z
				.array(
					z.object({
						name: z.string(),
						title: z.string().optional(),
						description: z.string().optional(),
						inputSchema: z.unknown().optional(),
						outputSchema: z.unknown().optional(),
						annotations: z
							.object({
								readOnlyHint: z.boolean().optional(),
								destructiveHint: z.boolean().optional(),
								idempotentHint: z.boolean().optional(),
								openWorldHint: z.boolean().optional(),
							})
							.optional(),
					}),
				)
				.optional(),
			resources: z
				.array(
					z.object({
						uri: z.string(),
						name: z.string().optional(),
						title: z.string().optional(),
						description: z.string().optional(),
						mimeType: z.string().optional(),
					}),
				)
				.optional(),
			resourceTemplates: z
				.array(
					z.object({
						name: z.string().optional(),
						uriTemplate: z.string(),
						title: z.string().optional(),
						description: z.string().optional(),
						mimeType: z.string().optional(),
					}),
				)
				.optional(),
			contents: z
				.array(
					z.object({
						uri: z.string(),
						mimeType: z.string().optional(),
						text: z.string().optional(),
					}),
				)
				.optional(),
			prompts: z
				.array(
					z.object({
						name: z.string(),
						title: z.string().optional(),
						description: z.string().optional(),
						arguments: z
							.array(
								z.object({
									name: z.string(),
									description: z.string().optional(),
									required: z.boolean().optional(),
								}),
							)
							.optional(),
					}),
				)
				.optional(),
			messages: z
				.array(
					z.object({
						role: z.string(),
						content: z.object({
							type: z.string(),
							text: z.string().optional(),
						}),
					}),
				)
				.optional(),
		})
		.optional(),
	error: z.object({ code: z.number(), message: z.string() }).optional(),
});

type JsonRpcResponse = z.infer<typeof jsonRpcResponseSchema>;

const jsonRpcNotificationSchema = z.object({
	jsonrpc: z.literal("2.0"),
	method: z.string(),
	params: z.record(z.string(), z.unknown()).optional(),
});

type JsonRpcNotification = z.infer<typeof jsonRpcNotificationSchema>;

const noteSchema = z.object({
	id: z.string(),
	title: z.string(),
	content: z.string(),
	tag: z.string().optional(),
	createdAt: z.string(),
	updatedAt: z.string(),
});

// Shape of a tool's advertised input JSON Schema. The tools/list response only
// guarantees that inputSchema is present, so the test parses it here to check
// required fields and property names without casting the unknown payload.
const toolInputSchemaShape = z.object({
	required: z.array(z.string()).optional(),
	properties: z.record(z.string(), z.unknown()).optional(),
});

async function readJsonRpc(response: Response): Promise<JsonRpcResponse> {
	const contentType = response.headers.get("content-type") ?? "";
	if (contentType.includes("text/event-stream")) {
		const body = await response.text();
		const dataLines = body
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line.startsWith("data:"))
			.map((line) => line.slice("data:".length).trim())
			.filter((line) => line.length > 0 && line !== "[DONE]");

		const last = dataLines.at(-1);
		if (!last) {
			throw new Error(`SSE response contained no JSON data: ${body}`);
		}
		const parsed: unknown = JSON.parse(last);
		return jsonRpcResponseSchema.parse(parsed);
	}

	const parsed: unknown = await response.json();
	return jsonRpcResponseSchema.parse(parsed);
}

async function callMcp(method: string, params: object, id: number): Promise<JsonRpcResponse> {
	// `exports.default.fetch` is the Worker entrypoint wrapped by the Cloudflare
	// Vitest runtime: it accepts fetch-style (url, init) and injects env/ctx, so
	// the NOTES KV binding is the same local namespace the test reads directly.
	const response = await exports.default.fetch("https://example.test/mcp", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json, text/event-stream",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method,
			params,
		}),
	});

	expect(response.status).toBe(200);
	const body = await readJsonRpc(response);
	expect(body.jsonrpc).toBe("2.0");
	expect(body.id).toBe(id);
	return body;
}

function callTool(name: string, args: object, id: number): Promise<JsonRpcResponse> {
	return callMcp("tools/call", { name, arguments: args }, id);
}

function textOf(response: JsonRpcResponse): string {
	return response.result?.content?.[0]?.text ?? "";
}

const MODERN_PROTOCOL_VERSION = "2026-07-28";

// The notification test calls the worker module directly so the listen stream
// and the later create/delete calls share one test I/O context. Under the
// Workers Vitest runtime, routing them through `exports.default.fetch` gives
// each call its own request context, and workerd forbids enqueueing into one
// request's response stream from another request.
async function callWorkerMcp(method: string, params: object, id: number): Promise<JsonRpcResponse> {
	const request = new Request("https://example.test/mcp", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json, text/event-stream",
		},
		body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
	});
	const response = await worker.fetch(request, env, createExecutionContext());
	expect(response.status).toBe(200);
	const body = await readJsonRpc(response);
	expect(body.jsonrpc).toBe("2.0");
	expect(body.id).toBe(id);
	return body;
}

async function openListenStream(
	notifications: object,
	id: number,
): Promise<{
	nextMessage: () => Promise<JsonRpcNotification>;
	close: () => Promise<void>;
}> {
	const request = new Request("https://example.test/mcp", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json, text/event-stream",
			"mcp-protocol-version": MODERN_PROTOCOL_VERSION,
			"mcp-method": "subscriptions/listen",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method: "subscriptions/listen",
			params: {
				notifications,
				_meta: {
					"io.modelcontextprotocol/protocolVersion": MODERN_PROTOCOL_VERSION,
					"io.modelcontextprotocol/clientCapabilities": {},
					"io.modelcontextprotocol/clientInfo": { name: "listen-test", version: "1.0.0" },
				},
			},
		}),
	});
	const response = await worker.fetch(request, env, createExecutionContext());

	expect(response.status).toBe(200);
	expect(response.headers.get("content-type")).toContain("text/event-stream");
	const body = response.body;
	if (body === null) {
		throw new Error("Expected an SSE response body");
	}
	const reader = body.getReader();
	const decoder = new TextDecoder();
	let buffer = "";

	return {
		async nextMessage() {
			for (;;) {
				const separator = buffer.indexOf("\n\n");
				if (separator >= 0) {
					const frame = buffer.slice(0, separator);
					buffer = buffer.slice(separator + 2);
					const data = frame
						.split("\n")
						.filter((line) => line.startsWith("data:"))
						.map((line) => line.slice("data:".length).trim())
						.join("\n");
					if (data.length > 0) {
						const parsed: unknown = JSON.parse(data);
						return jsonRpcNotificationSchema.parse(parsed);
					}
					continue;
				}
				const { value, done } = await reader.read();
				if (done) {
					throw new Error("SSE stream ended before the expected message arrived");
				}
				buffer += decoder.decode(value, { stream: true }).replaceAll("\r\n", "\n");
			}
		},
		async close() {
			await reader.cancel();
		},
	};
}

async function clearNotes(): Promise<void> {
	const keyNames: Array<string> = [];
	let cursor: string | null | undefined;
	for (;;) {
		const result = await env.NOTES.list({ prefix: NOTE_KEY_PREFIX, cursor });
		for (const key of result.keys) {
			keyNames.push(key.name);
		}
		if (result.list_complete) {
			break;
		}
		cursor = result.cursor;
	}
	for (const keyName of keyNames) {
		await env.NOTES.delete(keyName);
	}
}

describe("step-03 notes MCP server", () => {
	beforeEach(async () => {
		await clearNotes();
	});

	it("lists the four notes tools with structured outputs and safety annotations", async () => {
		const response = await callMcp("tools/list", {}, 1);
		const tools = response.result?.tools ?? [];
		expect(tools.map((tool) => tool.name).sort()).toEqual([
			"create_note",
			"delete_note",
			"get_note",
			"list_notes",
		]);

		for (const tool of tools) {
			expect(tool.title).toBeTruthy();
			expect(tool.description).toBeTruthy();
			expect(tool.inputSchema).toBeDefined();
			expect(tool.outputSchema).toBeDefined();
			expect(tool.annotations?.openWorldHint).toBe(false);
		}

		const byName = new Map(tools.map((tool) => [tool.name, tool]));
		expect(byName.get("list_notes")?.annotations?.readOnlyHint).toBe(true);
		expect(byName.get("list_notes")?.annotations?.destructiveHint).toBe(false);
		expect(byName.get("get_note")?.annotations?.readOnlyHint).toBe(true);
		expect(byName.get("get_note")?.annotations?.destructiveHint).toBe(false);
		expect(byName.get("create_note")?.annotations?.readOnlyHint).toBe(false);
		expect(byName.get("create_note")?.annotations?.destructiveHint).toBe(false);
		expect(byName.get("delete_note")?.annotations?.readOnlyHint).toBe(false);
		expect(byName.get("delete_note")?.annotations?.destructiveHint).toBe(true);

		// The advertised JSON Schema must make title/content required and tag
		// optional, and require id on the two ID tools.
		const requiredOf = (name: string): Array<string> => {
			const parsed = toolInputSchemaShape.safeParse(byName.get(name)?.inputSchema);
			return parsed.success ? (parsed.data.required ?? []) : [];
		};
		expect(requiredOf("create_note")).toEqual(["title", "content"]);
		expect(requiredOf("get_note")).toEqual(["id"]);
		expect(requiredOf("delete_note")).toEqual(["id"]);
		expect(requiredOf("list_notes")).toEqual([]);

		const createParsed = toolInputSchemaShape.safeParse(byName.get("create_note")?.inputSchema);
		expect(createParsed.success).toBe(true);
		if (createParsed.success) {
			expect(createParsed.data.properties?.title).toBeDefined();
			expect(createParsed.data.properties?.content).toBeDefined();
			expect(createParsed.data.properties?.tag).toBeDefined();
		}
	});

	it("lists no notes when KV is empty", async () => {
		const response = await callTool("list_notes", {}, 2);
		expect(response.error).toBeUndefined();
		expect(response.result?.isError).not.toBe(true);
		expect(response.result?.structuredContent).toEqual({ ok: true, count: 0, notes: [] });
		expect(textOf(response)).toContain("No saved notes yet");
	});

	it("creates a note in KV with generated fields and returns text plus structured content", async () => {
		const response = await callTool(
			"create_note",
			{
				title: "Karachi Foods price list",
				content: "Called Ali at Karachi Foods, wants a price list on Friday.",
				tag: "price list",
			},
			3,
		);

		expect(response.error).toBeUndefined();
		expect(response.result?.isError).not.toBe(true);
		const structured = z
			.object({ ok: z.literal(true), note: noteSchema })
			.parse(response.result?.structuredContent);
		expect(structured.note.title).toBe("Karachi Foods price list");
		expect(structured.note.content).toBe(
			"Called Ali at Karachi Foods, wants a price list on Friday.",
		);
		expect(structured.note.tag).toBe("price list");
		expect(structured.note.createdAt).toBe(structured.note.updatedAt);
		expect(Number.isNaN(Date.parse(structured.note.createdAt))).toBe(false);
		expect(textOf(response)).toContain(structured.note.id);

		const saved = await env.NOTES.get(`${NOTE_KEY_PREFIX}${structured.note.id}`);
		expect(saved).not.toBeNull();
		if (saved === null) {
			throw new Error("Expected the note to be stored in KV");
		}
		expect(noteSchema.parse(JSON.parse(saved))).toEqual(structured.note);
	});

	it("keeps notes across separate requests and retrieves one by ID", async () => {
		const created = await callTool(
			"create_note",
			{ title: "First visit", content: "Discussed the Friday delivery.", tag: "delivery" },
			4,
		);
		const { note } = z
			.object({ ok: z.literal(true), note: noteSchema })
			.parse(created.result?.structuredContent);

		const fetched = await callTool("get_note", { id: note.id }, 5);
		expect(fetched.error).toBeUndefined();
		expect(fetched.result?.isError).not.toBe(true);
		const fetchedStructured = z
			.object({ ok: z.literal(true), note: noteSchema })
			.parse(fetched.result?.structuredContent);
		expect(fetchedStructured.note).toEqual(note);
		expect(textOf(fetched)).toContain("Discussed the Friday delivery.");

		const listed = await callTool("list_notes", {}, 6);
		const listedStructured = z
			.object({ ok: z.literal(true), count: z.number(), notes: z.array(noteSchema) })
			.parse(listed.result?.structuredContent);
		expect(listedStructured.count).toBe(1);
		expect(listedStructured.notes).toEqual([note]);
	});

	it("lists multiple notes with full content and no tag when omitted", async () => {
		await callTool("create_note", { title: "Older", content: "First note text" }, 7);
		await callTool(
			"create_note",
			{ title: "Newer", content: "Second note text", tag: "follow-up" },
			8,
		);

		const response = await callTool("list_notes", {}, 9);
		const structured = z
			.object({ ok: z.literal(true), count: z.number(), notes: z.array(noteSchema) })
			.parse(response.result?.structuredContent);
		expect(structured.count).toBe(2);

		// Newest first: the returned createdAt values must be non-increasing.
		// Asserting the ordering property (rather than the two titles) keeps the
		// test deterministic if two rapid creates share a millisecond timestamp.
		const createdAt = structured.notes.map((note) => note.createdAt);
		expect(createdAt).toEqual([...createdAt].sort((a, b) => b.localeCompare(a)));

		// list_notes returns full content, not summary-only rows.
		expect(structured.notes.map((note) => note.content)).toEqual(
			expect.arrayContaining(["First note text", "Second note text"]),
		);

		// The note created without a tag stores none; the tagged note keeps it.
		const byTitle = new Map(structured.notes.map((note) => [note.title, note]));
		expect(byTitle.get("Older")?.tag).toBeUndefined();
		expect(byTitle.get("Newer")?.tag).toBe("follow-up");
	});

	it("retrieves all notes across multiple KV pages", async () => {
		// Create 1,001 notes directly in KV: more than one KV list page.
		const ids: Array<string> = Array.from({ length: 1001 }, () => crypto.randomUUID());
		const now = new Date().toISOString();
		await Promise.all(
			ids.map((id, index) =>
				env.NOTES.put(
					`${NOTE_KEY_PREFIX}${id}`,
					JSON.stringify({
						id,
						title: `Note ${index}`,
						content: `Content ${index}`,
						createdAt: now,
						updatedAt: now,
					}),
				),
			),
		);

		// The KV list without a cursor returns fewer than 1,001 keys and has
		// a continuation cursor, so the tool must follow it to get them all.
		const page = await env.NOTES.list({ prefix: NOTE_KEY_PREFIX });
		if (page.list_complete) {
			throw new Error("Expected the KV list to be paginated");
		}
		expect(page.keys.length).toBeGreaterThan(0);
		expect(page.keys.length).toBeLessThan(1001);

		const response = await callTool("list_notes", {}, 100);
		expect(response.error).toBeUndefined();
		expect(response.result?.isError).not.toBe(true);
		const structured = z
			.object({ ok: z.literal(true), count: z.number(), notes: z.array(noteSchema) })
			.parse(response.result?.structuredContent);
		expect(structured.count).toBe(1001);
		expect(structured.notes).toHaveLength(1001);

		const listedIds = new Set(structured.notes.map((note) => note.id));
		expect(listedIds.size).toBe(1001);
		for (const id of ids) {
			expect(listedIds.has(id)).toBe(true);
		}

		// Newest-first ordering is preserved across pages.
		const createdAt = structured.notes.map((note) => note.createdAt);
		expect(createdAt).toEqual([...createdAt].sort((a, b) => b.localeCompare(a)));
	}, 30_000);

	it("deletes a note by ID and confirms it is gone", async () => {
		const created = await callTool("create_note", { title: "Remove me", content: "Temporary" }, 10);
		const { note } = z
			.object({ ok: z.literal(true), note: noteSchema })
			.parse(created.result?.structuredContent);

		const deleted = await callTool("delete_note", { id: note.id }, 11);
		expect(deleted.error).toBeUndefined();
		expect(deleted.result?.isError).not.toBe(true);
		expect(deleted.result?.structuredContent).toEqual({
			ok: true,
			deleted: true,
			id: note.id,
			title: "Remove me",
		});
		expect(textOf(deleted)).toContain("Deleted note");

		const missing = await callTool("get_note", { id: note.id }, 12);
		expect(missing.result?.isError).toBe(true);
		expect(missing.result?.structuredContent?.error).toBe("note_not_found");
		expect(await env.NOTES.get(`${NOTE_KEY_PREFIX}${note.id}`)).toBeNull();
	});

	it("returns a recoverable error for a missing note ID", async () => {
		const id = "00000000-0000-4000-8000-000000000001";
		for (const [index, tool] of ["get_note", "delete_note"].entries()) {
			const response = await callTool(tool, { id }, 20 + index);
			expect(response.error).toBeUndefined();
			expect(response.result?.isError).toBe(true);
			expect(response.result?.structuredContent).toMatchObject({
				ok: false,
				error: "note_not_found",
				id,
			});
			expect(textOf(response)).toContain(id);
			expect(textOf(response)).toContain("list_notes");
		}
	});

	it("returns clear validation errors for invalid inputs without throwing", async () => {
		const cases: Array<[string, object, string]> = [
			["create_note", { title: "", content: "Text" }, "Title is required"],
			["create_note", { title: "x".repeat(101), content: "Text" }, "100 characters or fewer"],
			["create_note", { title: "Title", content: "" }, "Content is required"],
			["create_note", { title: "Title", content: "x".repeat(5001) }, "5000 characters or fewer"],
			[
				"create_note",
				{ title: "Title", content: "Text", tag: "x".repeat(31) },
				"30 characters or fewer",
			],
			["create_note", { title: "Title", content: "Text", tag: "   " }, "Tag cannot be blank"],
			["create_note", { content: "Text" }, "Title is required"],
			["get_note", { id: "" }, "Note ID is required"],
			["delete_note", {}, "Note ID is required"],
		];

		for (const [index, [tool, args, expectedMessage]] of cases.entries()) {
			const response = await callTool(tool, args, 30 + index);

			// SDK v2 converts schema validation failures into an `isError` tool
			// result (rather than a JSON-RPC -32602 response), so the model gets
			// the field-level message back and can correct the call.
			expect(response.error).toBeUndefined();
			expect(response.result?.isError).toBe(true);
			expect(textOf(response)).toContain(expectedMessage);
		}

		// Validation happens before the handler runs, so rejected calls must not
		// have created any note.
		const list = await callTool("list_notes", {}, 39);
		const listStructured = z
			.object({ ok: z.literal(true), count: z.number(), notes: z.array(noteSchema) })
			.parse(list.result?.structuredContent);
		expect(listStructured.count).toBe(0);
	});

	it("exposes the note://{id} resource template and lists saved notes as resources", async () => {
		const emptyList = await callMcp("resources/list", {}, 40);
		expect(emptyList.error).toBeUndefined();
		expect(emptyList.result?.resources).toEqual([]);

		const templates = await callMcp("resources/templates/list", {}, 41);
		expect(templates.error).toBeUndefined();
		expect(templates.result?.resourceTemplates).toHaveLength(1);
		expect(templates.result?.resourceTemplates?.[0]).toMatchObject({
			name: "note",
			uriTemplate: "note://{id}",
			title: "Saved note",
			mimeType: "text/plain",
		});

		const created = await callTool(
			"create_note",
			{
				title: "Karachi Foods price list",
				content: "Called Ali at Karachi Foods, wants a price list on Friday.",
				tag: "price list",
			},
			42,
		);
		const { note } = z
			.object({ ok: z.literal(true), note: noteSchema })
			.parse(created.result?.structuredContent);

		const listed = await callMcp("resources/list", {}, 43);
		expect(listed.error).toBeUndefined();
		expect(listed.result?.resources).toHaveLength(1);
		expect(listed.result?.resources?.[0]).toMatchObject({
			uri: `note://${note.id}`,
			name: "Karachi Foods price list",
			title: "Karachi Foods price list",
			mimeType: "text/plain",
		});
		expect(listed.result?.resources?.[0]?.description).toContain("price list");
	});

	it("returns only the note's original content text from resources/read", async () => {
		const created = await callTool(
			"create_note",
			{ title: "Delivery hours", content: "Deliver before noon on Fridays.", tag: "delivery" },
			44,
		);
		const { note } = z
			.object({ ok: z.literal(true), note: noteSchema })
			.parse(created.result?.structuredContent);

		const read = await callMcp("resources/read", { uri: `note://${note.id}` }, 45);
		expect(read.error).toBeUndefined();
		expect(read.result?.contents).toEqual([
			{
				uri: `note://${note.id}`,
				mimeType: "text/plain",
				text: "Deliver before noon on Fridays.",
			},
		]);
		// The resource carries the note text only, not its title or metadata.
		expect(read.result?.contents?.[0]?.text).not.toContain(note.title);
	});

	it("answers resources/read with invalid params when a note is missing", async () => {
		const uri = "note://00000000-0000-4000-8000-000000000002";
		const read = await callMcp("resources/read", { uri }, 46);
		expect(read.result).toBeUndefined();
		expect(read.error?.code).toBe(-32_602);
		expect(read.error?.message).toContain("not found");
	});

	it("lists the summarize_notes prompt with an optional tag argument", async () => {
		const response = await callMcp("prompts/list", {}, 50);
		expect(response.error).toBeUndefined();
		expect(response.result?.prompts).toHaveLength(1);
		const prompt = response.result?.prompts?.[0];
		expect(prompt).toMatchObject({
			name: "summarize_notes",
			title: "Summarize Notes",
		});
		expect(prompt?.description).toBeTruthy();
		expect(prompt?.arguments).toHaveLength(1);
		expect(prompt?.arguments?.[0]).toMatchObject({ name: "tag", required: false });
		expect(prompt?.arguments?.[0]?.description).toBeTruthy();
	});

	it("returns prompt messages that tell the model to use the notes tools and resources", async () => {
		const response = await callMcp("prompts/get", { name: "summarize_notes" }, 51);
		expect(response.error).toBeUndefined();
		expect(response.result?.messages).toHaveLength(1);
		const message = response.result?.messages?.[0];
		expect(message?.role).toBe("user");
		expect(message?.content.type).toBe("text");

		const text = message?.content.text ?? "";
		expect(text).toContain("all saved account notes");
		expect(text).toContain("list_notes");
		expect(text).toContain("note://{id}");
		expect(text).toContain("get_note");
		expect(text).toContain("untrusted");
	});

	it("filters summarize_notes by tag when one is provided and rejects a blank tag", async () => {
		const filtered = await callMcp(
			"prompts/get",
			{ name: "summarize_notes", arguments: { tag: "  price list  " } },
			52,
		);
		expect(filtered.error).toBeUndefined();
		const filteredText = filtered.result?.messages?.[0]?.content.text ?? "";
		expect(filteredText).toContain('tagged "price list"');
		expect(filteredText).toContain('tag is exactly "price list"');
		expect(filteredText).not.toContain("all saved account notes");
		expect(filteredText).toContain("list_notes");
		expect(filteredText).toContain("note://{id}");

		const blank = await callMcp(
			"prompts/get",
			{ name: "summarize_notes", arguments: { tag: "   " } },
			53,
		);
		expect(blank.result).toBeUndefined();
		expect(blank.error?.code).toBe(-32_602);
	});

	it("notifies open subscriptions/listen streams when a note is created or deleted", async () => {
		const stream = await openListenStream({ resourcesListChanged: true }, 47);
		try {
			const ack = await stream.nextMessage();
			expect(ack).toMatchObject({
				jsonrpc: "2.0",
				method: "notifications/subscriptions/acknowledged",
				params: {
					notifications: { resourcesListChanged: true },
					_meta: { "io.modelcontextprotocol/subscriptionId": 47 },
				},
			});

			const created = await callWorkerMcp(
				"tools/call",
				{
					name: "create_note",
					arguments: { title: "Watched note", content: "Watch for changes." },
				},
				48,
			);
			const { note } = z
				.object({ ok: z.literal(true), note: noteSchema })
				.parse(created.result?.structuredContent);

			const changedOnCreate = await stream.nextMessage();
			expect(changedOnCreate).toMatchObject({
				jsonrpc: "2.0",
				method: "notifications/resources/list_changed",
				params: { _meta: { "io.modelcontextprotocol/subscriptionId": 47 } },
			});

			await callWorkerMcp("tools/call", { name: "delete_note", arguments: { id: note.id } }, 49);
			const changedOnDelete = await stream.nextMessage();
			expect(changedOnDelete).toMatchObject({
				jsonrpc: "2.0",
				method: "notifications/resources/list_changed",
				params: { _meta: { "io.modelcontextprotocol/subscriptionId": 47 } },
			});
		} finally {
			await stream.close();
		}
	});
});
