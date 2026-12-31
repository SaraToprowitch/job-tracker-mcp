// job-tracker-mcp: exposes a job-search pipeline (tracker.json) to any MCP client as four tools.
// Run: node server.ts   (Node 22.6+ strips the TypeScript types natively)
// Data file: JOB_TRACKER_PATH env var, default ./sample-tracker.json next to this file.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const STATUSES = ['found', 'ready', 'referral', 'applied', 'interview', 'offer', 'rejected', 'skipped'] as const;
type Status = (typeof STATUSES)[number];

interface Job {
  id: string;
  company: string;
  title: string;
  location?: string;
  url?: string;
  score?: number;
  why?: string;
  gaps?: string;
  status: Status;
  appliedAt?: string;
  notes?: string[];
  updatedAt?: string;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const TRACKER = process.env.JOB_TRACKER_PATH ?? path.join(here, 'sample-tracker.json');

async function loadJobs(): Promise<{ raw: unknown; jobs: Job[] }> {
  const raw = JSON.parse(await readFile(TRACKER, 'utf8'));
  const jobs: Job[] = Array.isArray(raw) ? raw : raw.jobs ?? raw.items ?? [];
  return { raw, jobs };
}

// Rewrites the whole file: the tracker is small and this keeps the on-disk shape unchanged.
async function saveJobs(raw: unknown): Promise<void> {
  await writeFile(TRACKER, JSON.stringify(raw, null, 2));
}

const brief = (j: Job) => ({ id: j.id, company: j.company, title: j.title, location: j.location, score: j.score, status: j.status });
const text = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] });
const fail = (message: string) => ({ content: [{ type: 'text' as const, text: message }], isError: true });

const server = new McpServer({ name: 'job-tracker', version: '1.0.0' });

server.registerTool(
  'search_jobs',
  {
    title: 'Search jobs',
    description: 'Find jobs in the pipeline by status, minimum fit score (0-100) and/or a keyword matched against company, title and location. Returns a short list sorted by score, best first.',
    inputSchema: {
      status: z.enum(STATUSES).optional().describe('Only jobs with this status'),
      minScore: z.number().min(0).max(100).optional().describe('Only jobs scored at least this high'),
      query: z.string().min(1).optional().describe('Keyword, e.g. "React" or "Tel Aviv"'),
      limit: z.number().int().min(1).max(50).default(20),
    },
  },
  async ({ status, minScore, query, limit }) => {
    const { jobs } = await loadJobs();
    const q = query?.toLowerCase();
    const hits = jobs
      .filter((j) => !status || j.status === status)
      .filter((j) => minScore === undefined || (j.score ?? 0) >= minScore)
      .filter((j) => !q || [j.company, j.title, j.location].some((f) => f?.toLowerCase().includes(q)))
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    return text({ total: hits.length, jobs: hits.slice(0, limit).map(brief) });
  },
);

server.registerTool(
  'get_job',
  {
    title: 'Get job details',
    description: 'Full details of one job: why it fits, the gaps, link, status history notes.',
    inputSchema: { id: z.string().min(1).describe('Job id from search_jobs') },
  },
  async ({ id }) => {
    const { jobs } = await loadJobs();
    const job = jobs.find((j) => j.id === id);
    return job ? text(job) : fail(`No job with id "${id}". Use search_jobs to find the id.`);
  },
);

server.registerTool(
  'update_status',
  {
    title: 'Update job status',
    description: 'Move a job to a new status (for example ready -> applied) and optionally add a note. Setting "applied" also records today\'s date.',
    inputSchema: {
      id: z.string().min(1),
      status: z.enum(STATUSES),
      note: z.string().max(500).optional().describe('Short note, e.g. "applied via company site"'),
    },
  },
  async ({ id, status, note }) => {
    const { raw, jobs } = await loadJobs();
    const job = jobs.find((j) => j.id === id);
    if (!job) return fail(`No job with id "${id}". Use search_jobs to find the id.`);
    const from = job.status;
    job.status = status;
    job.updatedAt = new Date().toISOString();
    if (status === 'applied') job.appliedAt = job.updatedAt.slice(0, 10);
    if (note) job.notes = [...(job.notes ?? []), `${job.updatedAt.slice(0, 10)}: ${note}`];
    await saveJobs(raw);
    return text({ updated: brief(job), from });
  },
);

server.registerTool(
  'pipeline_summary',
  {
    title: 'Pipeline summary',
    description: 'How the job search is going: number of jobs per status, and the top-scored jobs that are ready to apply.',
    inputSchema: {},
  },
  async () => {
    const { jobs } = await loadJobs();
    const byStatus = Object.fromEntries(STATUSES.map((s) => [s, jobs.filter((j) => j.status === s).length]).filter(([, n]) => n));
    const nextUp = jobs.filter((j) => j.status === 'ready').sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 5).map(brief);
    return text({ total: jobs.length, byStatus, nextUp });
  },
);

await server.connect(new StdioServerTransport());
