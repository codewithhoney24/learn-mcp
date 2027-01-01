import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

type ToolStructuredContent =
	| { greeting: string; name: string }
	| { ok: true; timezone: string; formattedTime: string; isoTime: string }
	| { ok: false; error: "invalid_timezone"; timezone: string };

type ToolTextResult = {
	content: Array<{ type: "text"; text: string }>;
	structuredContent: ToolStructuredContent;
	isError?: boolean;
};

const greetInputSchema = z.object({
	name: z
		.string()
		.trim()
		.min(1, "Name is required.")
		.max(100, "Name must be 100 characters or fewer.")
		.describe("The person's name to greet."),
});

const getTimeInputSchema = z.object({
	timezone: z
		.string()
		.trim()
		.min(1, "Timezone cannot be empty.")
		.describe(
			"Optional IANA timezone, such as 'UTC', 'America/New_York', or 'Asia/Karachi'. Defaults to UTC.",
		)
		.optional(),
});

function textResult(text: string, structuredContent: ToolStructuredContent): ToolTextResult {
	return {
		content: [{ type: "text", text }],
		structuredContent,
	};
}

function formatCurrentTime(timeZone: string): string {
	const now = new Date();
	const formatter = new Intl.DateTimeFormat("en-US", {
		timeZone,
		weekday: "long",
		year: "numeric",
		month: "long",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
		second: "2-digit",
		timeZoneName: "short",
		hour12: false,
	});
	return formatter.format(now);
}

function isValidTimeZone(timeZone: string): boolean {
	try {
		new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
		return true;
	} catch (error) {
		if (error instanceof RangeError) {
			return false;
		}
		throw error;
	}
}

function createServer(): McpServer {
	const server = new McpServer({
		name: "learn-mcp-step-01",
		version: "1.0.0",
	});

	server.registerTool(
		"greet",
		{
			title: "Greet",
			description:
				"Use this when the user wants a friendly greeting addressed to a specific person. It returns a short greeting that includes the provided name.",
			inputSchema: greetInputSchema,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ name }) => {
			const greeting = `Hello, ${name}! Welcome to Stockroom's MCP server.`;
			return textResult(greeting, { greeting, name });
		},
	);

	server.registerTool(
		"get_time",
		{
			title: "Get Time",
			description:
				"Use this when the user asks for the current time, optionally in a specific IANA timezone. It returns the current time in the requested timezone (or UTC when no timezone is provided).",
			inputSchema: getTimeInputSchema,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: false,
				openWorldHint: false,
			},
		},
		async ({ timezone }) => {
			const requestedTimezone = timezone?.trim() || "UTC";

			if (!isValidTimeZone(requestedTimezone)) {
				const message =
					`Invalid timezone "${requestedTimezone}". ` +
					"Use an IANA timezone name such as 'UTC', 'America/New_York', or 'Asia/Karachi'.";
				const errorResult: ToolTextResult = {
					content: [{ type: "text", text: message }],
					structuredContent: {
						ok: false,
						error: "invalid_timezone",
						timezone: requestedTimezone,
					},
					isError: true,
				};
				return errorResult;
			}

			const formattedTime = formatCurrentTime(requestedTimezone);
			const isoTime = new Date().toISOString();
			const message = `Current time in ${requestedTimezone}: ${formattedTime}`;
			return textResult(message, {
				ok: true,
				timezone: requestedTimezone,
				formattedTime,
				isoTime,
			});
		},
	);

	return server;
}

// The handler is created once at module scope. The factory runs per request,
// so each request gets a fresh McpServer with no shared request state.
const handler = createMcpHandler(createServer);

export default {
	fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler;
