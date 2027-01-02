# Bad design vs good design

The step builds one well-designed version of the notes tools in `src/index.ts`
(`get_note`, `list_notes`, `create_note`, `delete_note`) and deliberately
compares it with a badly designed version of one tool in `src/bad-design.ts`.
The bad file is not registered in the production server.

## The bad version (`get_note`, in `src/bad-design.ts`)

- **Vague name:** `"get"` says nothing about what the tool does or that it gets
  one saved note by ID.
- **Missing description:** the model gets no guidance about when to use the
  tool, what it returns, or which other tools exist.
- **Loose schema:** the input schema is an empty `z.object({})`, so no `id`
  is required, there are no length limits, and no field descriptions.

## Why the good version gets called correctly more often

- **A clear name** (`get_note`) tells the model that this tool gets one note
  by its ID, so the model reaches for it with the ID from `list_notes`.
- **A specific description** says when to use it (you already have a note ID
  and need that single note's full text) and what it does not do (it does not
  list or delete notes).
- **A strict schema** requires `id`, limits it to 128 characters, and returns
  a field-level message when it is missing or empty, so invalid calls fail
  early and clearly instead of being sent to the server.
- The good version also returns structured content beside a short text
  summary and sets annotations, so hosts can make safe permission choices.

A vague name, a missing description and a loose schema leave the model
guessing which tool to call and what arguments to send, so wrong or
unnecessary calls happen more often.
