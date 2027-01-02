import { z } from "zod";

// A deliberately bad version of the `get_note` tool, for the comparison in
// `bad-design-comparison.md`. This file is not imported by the production
// server (`src/index.ts` registers only the good tools).

export const badGetNoteTool = {
	// Vague name: it does not say that this tool gets one saved note by ID.
	name: "get",
	// Missing description: the model gets no guidance about when to use it.
	description: "",
	// Loose schema: no required `id` field, no length limits, no descriptions.
	inputSchema: z.object({}),
};
