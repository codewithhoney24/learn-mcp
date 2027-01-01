import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

interface JsonRpcResponse {
	jsonrpc: "2.0";
	id: number;
	result?: {
		content?: { type: string; text?: string }[];
		structuredContent?: Record<string, unknown>;
		isError?: boolean;
		tools?: { name: string }[];
	};
	error?: { code: number; message: string };
}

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
		return JSON.parse(last) as JsonRpcResponse;
	}

	return (await response.json()) as JsonRpcResponse;
}

async function callMcp(
	method: string,
	params: Record<string, unknown>,
	id: number,
): Promise<JsonRpcResponse> {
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

describe("step-01 MCP server", () => {
	it("lists both tools", async () => {
		const response = await callMcp("tools/list", {}, 1);
		const toolNames = (response.result?.tools ?? []).map((tool) => tool.name).sort();
		expect(toolNames).toEqual(["get_time", "greet"]);
	});

	it("returns a greeting with the provided name", async () => {
		const response = await callMcp(
			"tools/call",
			{ name: "greet", arguments: { name: "Amina" } },
			2,
		);

		expect(response.error).toBeUndefined();
		const text = response.result?.content?.[0]?.text ?? "";
		expect(text).toContain("Amina");
		expect(response.result?.structuredContent?.name).toBe("Amina");
	});

	it("keeps concurrent greet calls isolated", async () => {
		const names = Array.from({ length: 20 }, (_, index) => `person-${index + 1}`);

		const responses = await Promise.all(
			names.map((name, index) =>
				callMcp("tools/call", { name: "greet", arguments: { name } }, index + 100),
			),
		);

		responses.forEach((response, index) => {
			expect(response.error).toBeUndefined();
			const text = response.result?.content?.[0]?.text ?? "";
			const expectedName = names[index];
			const expectedGreeting = `Hello, ${expectedName}! Welcome to Stockroom's MCP server.`;

			expect(response.result?.structuredContent?.name).toBe(expectedName);
			expect(response.result?.structuredContent?.greeting).toBe(expectedGreeting);
			expect(text).toBe(expectedGreeting);
		});
	});

	it("returns the current time for a valid timezone", async () => {
		const response = await callMcp(
			"tools/call",
			{ name: "get_time", arguments: { timezone: "UTC" } },
			3,
		);

		expect(response.error).toBeUndefined();
		expect(response.result?.isError).not.toBe(true);
		expect(response.result?.structuredContent?.ok).toBe(true);
		expect(response.result?.structuredContent?.timezone).toBe("UTC");
		expect(typeof response.result?.structuredContent?.formattedTime).toBe("string");
	});

	it("returns a clear error for an invalid timezone", async () => {
		const response = await callMcp(
			"tools/call",
			{ name: "get_time", arguments: { timezone: "Mars/Phobos" } },
			4,
		);

		expect(response.error).toBeUndefined();
		expect(response.result?.isError).toBe(true);
		const text = response.result?.content?.[0]?.text ?? "";
		expect(text).toContain("Invalid timezone");
		expect(text).toContain("Mars/Phobos");
	});
});