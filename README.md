# job-tracker-mcp

An MCP server that connects an AI assistant (Claude Code, Claude Desktop, Cursor, or any MCP client) to a job-search pipeline, so the whole search can be managed in plain language.

It is part of my personal AI job-search agent: the agent finds jobs, scores the fit against my profile, tailors a one-page CV per job and tracks every application. This server exposes that tracker to the model as tools.

## Tools

| Tool | What it does |
|---|---|
| `search_jobs` | Find jobs by status, minimum fit score and/or keyword, best score first |
| `get_job` | Full details of one job: why it fits, gaps, link, notes |
| `update_status` | Move a job to a new status (e.g. `ready` → `applied`) and add a note |
| `pipeline_summary` | Jobs per status and the top-scored jobs ready to apply |

Every tool input is validated with a zod schema, so the model can't write bad data, and an unknown id returns a clear error the model can recover from.

## Example

> **You:** How is my job search going?
> **Claude** *(calls `pipeline_summary`)*: 5 jobs tracked: 2 ready, 1 applied, 1 found, 1 skipped. Next up: Acme Cloud, Full Stack Engineer (score 88).
>
> **You:** Mark Bluebird AI as applied, I sent it through their site.
> **Claude** *(calls `update_status`)*: Done, moved from ready to applied, with your note.

## Run it

Requires Node 22.6+ (runs the TypeScript directly).

```bash
npm install
npm test            # starts the server over stdio, lists the tools and calls each one
```

Add it to Claude Code:

```bash
claude mcp add job-tracker -e JOB_TRACKER_PATH=/path/to/tracker.json -- node /path/to/server.ts
```

Without `JOB_TRACKER_PATH` it uses `sample-tracker.json` (made-up companies).

## Stack

TypeScript · [Model Context Protocol SDK](https://github.com/modelcontextprotocol/typescript-sdk) · zod · stdio transport

Built with Claude Code by Sara Adler.
