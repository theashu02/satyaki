import type {
  McpConnectorCatalogItem,
  McpProviderId,
} from "@satyaki/types";

export type PluginSectionId = "popular" | "workspace" | "developer";

export interface PluginSkillPreview {
  id: string;
  name: string;
  description: string;
  providerId: McpProviderId;
}

export interface PluginCatalogEnrichment {
  publisher: string;
  tagline: string;
  categoryLabel: string;
  version: string;
  overview: readonly string[];
  starterPrompts: readonly string[];
  skills: readonly Omit<PluginSkillPreview, "providerId">[];
  websiteUrl?: string;
}

export interface PluginSectionMeta {
  id: PluginSectionId;
  title: string;
  providerIds: readonly McpProviderId[];
}

export const PLUGIN_DIRECTORY_SECTIONS: readonly PluginSectionMeta[] = [
  {
    id: "popular",
    title: "Popular",
    providerIds: [
      "notion",
      "slack",
      "github",
      "linear",
      "figma",
      "firecrawl",
    ],
  },
  {
    id: "workspace",
    title: "Productivity & Collaboration",
    providerIds: ["notion", "slack", "linear", "figma", "ashby"],
  },
  {
    id: "developer",
    title: "Developer & Data",
    providerIds: ["github", "vercel", "database", "firecrawl", "himalayas", "custom"],
  },
];

export const PLUGIN_CATALOG_META: Record<McpProviderId, PluginCatalogEnrichment> = {
  notion: {
    publisher: "Notion Labs",
    tagline: "Search pages, databases, and docs",
    categoryLabel: "Productivity",
    version: "1.4.0",
    overview: [
      "Connect Satyaki to your Notion workspace so you can search pages, query structured databases, and draft new docs right from a conversation.",
      "Supports both OAuth 2.1 cloud access and local integration token setup, making it easy to read project specs, synthesize meeting notes, and organize knowledge.",
    ],
    starterPrompts: [
      "Find my most recent product spec and summarize open action items",
      "Query our sprint database and list blockers assigned this week",
      "Draft a structured RFC page outline based on our recent decisions",
    ],
    skills: [
      {
        id: "notion-search-pages",
        name: "search-pages",
        description:
          "Search across workspace pages and nested databases by keyword or topic.",
      },
      {
        id: "notion-query-database",
        name: "query-database",
        description:
          "Filter and inspect structured Notion database rows, statuses, and owners.",
      },
      {
        id: "notion-draft-doc",
        name: "draft-document",
        description:
          "Create concise meeting summaries, specs, and checklists inside your workspace.",
      },
    ],
    websiteUrl: "https://www.notion.so/",
  },
  slack: {
    publisher: "Slack",
    tagline: "Read channels, threads, and canvases",
    categoryLabel: "Communication",
    version: "1.2.1",
    overview: [
      "Bring your Slack workspace context directly into chat. Search channels, catch up on long threads, and locate shared files or canvases without switching tabs.",
      "Supports OAuth 2.1 user scopes or an existing Slack MCP token with fine-grained channel visibility.",
    ],
    starterPrompts: [
      "Summarize the key decisions from #engineering over the past 24 hours",
      "Find any unresolved questions mentioning the upcoming launch",
      "Pull context from the latest incident thread and draft a follow-up update",
    ],
    skills: [
      {
        id: "slack-search-messages",
        name: "search-messages",
        description:
          "Search public and authorized private channels, threads, and shared files.",
      },
      {
        id: "slack-channel-digest",
        name: "channel-digest",
        description:
          "Condense busy channel discussions into highlights, owners, and next steps.",
      },
      {
        id: "slack-canvas-lookup",
        name: "read-canvases",
        description:
          "Reference team runbooks and project notes captured inside Slack canvases.",
      },
    ],
    websiteUrl: "https://slack.com/",
  },
  figma: {
    publisher: "Figma",
    tagline: "Inspect frames, tokens, and Dev Mode",
    categoryLabel: "Design",
    version: "1.3.0",
    overview: [
      "Connect Satyaki to Figma remote MCP or your local Desktop Dev Mode server to inspect frames, design variables, typography scales, and Code Connect mappings.",
      "Useful for turning design specs directly into responsive components and verifying spacing or token consistency during reviews.",
    ],
    starterPrompts: [
      "Inspect the selected frame and list its spacing and color tokens",
      "Compare component variants in this file against our Tailwind theme",
      "Summarize layout structure and responsive constraints for handoff",
    ],
    skills: [
      {
        id: "figma-design-context",
        name: "inspect-design-context",
        description:
          "Read hierarchy, auto-layout metrics, and component props from Figma frames.",
      },
      {
        id: "figma-tokens",
        name: "extract-tokens",
        description:
          "Pull semantic color, spacing, and typography variables for code generation.",
      },
      {
        id: "figma-code-connect",
        name: "map-code-connect",
        description:
          "Cross-reference Figma components with your repository UI primitives.",
      },
    ],
    websiteUrl: "https://www.figma.com/",
  },
  linear: {
    publisher: "Linear",
    tagline: "Query issues, cycles, and projects",
    categoryLabel: "Engineering",
    version: "1.5.0",
    overview: [
      "Track engineering work directly from chat by querying Linear issues, cycles, projects, roadmaps, and review comments.",
      "Authenticate using OAuth 2.1 or a personal API key to turn discussions into prioritized triage summaries and sprint updates.",
    ],
    starterPrompts: [
      "List high-priority issues currently blocked in the active cycle",
      "Summarize progress across our Q4 roadmap projects",
      "Draft release notes grouped by feature area from completed tickets",
    ],
    skills: [
      {
        id: "linear-issue-search",
        name: "search-issues",
        description:
          "Query tickets by team, label, assignee, cycle, or priority status.",
      },
      {
        id: "linear-cycle-summary",
        name: "summarize-cycle",
        description:
          "Roll up completed, in-progress, and carried-over work for standups.",
      },
      {
        id: "linear-project-status",
        name: "project-status",
        description:
          "Review milestone updates and comment threads across engineering initiatives.",
      },
    ],
    websiteUrl: "https://linear.app/",
  },
  github: {
    publisher: "GitHub",
    tagline: "Search repos, pull requests, and code",
    categoryLabel: "Engineering",
    version: "2.0.0",
    overview: [
      "Connect GitHub remote MCP to search repositories, review pull requests, inspect issues, and cross-reference source code from inside Satyaki.",
      "Use a fine-grained Personal Access Token or OAuth 2.1 to keep repository access scoped strictly to the projects you choose.",
    ],
    starterPrompts: [
      "Summarize open pull requests waiting on review across my repo",
      "Check recent CI failures and inspect the related issue context",
      "Search the codebase for where authentication middleware is configured",
    ],
    skills: [
      {
        id: "github-code-search",
        name: "search-code",
        description:
          "Locate symbols, configuration files, and references across repositories.",
      },
      {
        id: "github-pr-review",
        name: "review-pull-requests",
        description:
          "Inspect PR diffs, discussions, and status checks for fast triage.",
      },
      {
        id: "github-issue-triage",
        name: "triage-issues",
        description:
          "Group bug reports and feature requests with linked commit history.",
      },
    ],
    websiteUrl: "https://github.com/",
  },
  database: {
    publisher: "Model Context Protocol",
    tagline: "Query PostgreSQL, MongoDB, or SQL",
    categoryLabel: "Data",
    version: "1.1.0",
    overview: [
      "Attach official read-only stdio MCP servers for PostgreSQL, MongoDB, and SQL databases so you can explore schemas, validate queries, and diagnose data issues safely.",
      "Supports multiple named instances simultaneously so you can compare staging and analytics schemas side by side.",
    ],
    starterPrompts: [
      "Describe the schema relationships between users and orders tables",
      "Write a safe read-only query to inspect weekly signup trends",
      "Check for missing indexes on our largest collection queries",
    ],
    skills: [
      {
        id: "db-inspect-schema",
        name: "inspect-schema",
        description:
          "List tables, collections, columns, and relations in connected databases.",
      },
      {
        id: "db-read-query",
        name: "run-read-query",
        description:
          "Execute safe read-only SQL or aggregation queries with structured results.",
      },
    ],
    websiteUrl: "https://modelcontextprotocol.io/",
  },
  firecrawl: {
    publisher: "Firecrawl",
    tagline: "Search, scrape, and extract web data",
    categoryLabel: "Data",
    version: "2.0.1",
    overview: [
      "Use Firecrawl MCP to search the live web, scrape documentation pages, crawl multi-page sites, and extract structured JSON cleanly into chat.",
      "Start instantly with the hosted keyless endpoint or upgrade with OAuth 2.1, an API key, or a local stdio server.",
    ],
    starterPrompts: [
      "Scrape the latest release notes page and highlight breaking changes",
      "Search official docs for streaming HTTP authentication patterns",
      "Extract a comparison table of pricing tiers from these URLs",
    ],
    skills: [
      {
        id: "firecrawl-search",
        name: "web-search-extract",
        description:
          "Search the web and pull clean markdown excerpts ready for synthesis.",
      },
      {
        id: "firecrawl-scrape",
        name: "scrape-page",
        description:
          "Convert complex documentation or web pages into structured markdown.",
      },
      {
        id: "firecrawl-crawl",
        name: "map-and-crawl",
        description:
          "Discover site routes and gather multi-page reference content quickly.",
      },
    ],
    websiteUrl: "https://www.firecrawl.dev/",
  },
  himalayas: {
    publisher: "Himalayas",
    tagline: "Remote jobs, companies, and salaries",
    categoryLabel: "Data",
    version: "1.0.2",
    overview: [
      "Search remote job openings, research distributed companies, compare salary benchmarks, and inspect market statistics via Himalayas MCP.",
      "Connect anonymously for public listings or sign in with OAuth 2.1 to access saved roles and profile workflows.",
    ],
    starterPrompts: [
      "Find senior TypeScript remote roles with transparent salary bands",
      "Compare compensation benchmarks for staff frontend engineers",
      "Summarize hiring companies offering async-first engineering culture",
    ],
    skills: [
      {
        id: "himalayas-job-search",
        name: "search-remote-jobs",
        description:
          "Filter open remote roles by title, stack, seniority, and timezone.",
      },
      {
        id: "himalayas-salary",
        name: "salary-benchmarks",
        description:
          "Look up role compensation bands and remote work market trends.",
      },
    ],
    websiteUrl: "https://himalayas.app/",
  },
  ashby: {
    publisher: "Ashby",
    tagline: "Candidates, interviews, and pipelines",
    categoryLabel: "Productivity",
    version: "1.0.0",
    overview: [
      "Connect Satyaki to Ashby MCP via individual OAuth 2.1 to search candidates and records, review upcoming interviews and submitted feedback, inspect job pipelines, and update candidate notes or application stages.",
      "Every user signs in individually and inherits their existing Ashby permissions. An Ashby Organization Admin must enable MCP Server under Admin > Organization Setup > Opt-In Features before connecting.",
    ],
    starterPrompts: [
      "Show my upcoming interviews and pending recruiting tasks",
      "Summarize the job pipeline and candidate feedback for our open engineering role",
      "Search candidates by name and review their current interview stage",
    ],
    skills: [
      {
        id: "ashby-search-records",
        name: "search-records",
        description:
          "Search and filter Ashby candidates, jobs, and recruiting records by name or field criteria.",
      },
      {
        id: "ashby-interviews-feedback",
        name: "interviews-and-feedback",
        description:
          "Inspect upcoming interviews, interview plans, details, and submitted scorecards.",
      },
      {
        id: "ashby-pipeline-updates",
        name: "pipeline-and-updates",
        description:
          "Review job pipelines and pending tasks, add candidate notes, or move application stages.",
      },
    ],
    websiteUrl: "https://www.ashbyhq.com/",
  },
  vercel: {
    publisher: "Vercel",
    tagline: "Projects, deployments, logs, and docs",
    categoryLabel: "Engineering",
    version: "1.0.0",
    overview: [
      "Connect Satyaki to Vercel's official remote MCP server (`https://mcp.vercel.com`) via OAuth 2.1 to search Vercel documentation, list teams and projects, inspect deployments, analyze runtime logs and grouped errors, and query Web Analytics.",
      "Supports Client ID Metadata Documents (CIMD) when deployed behind HTTPS (`API_PUBLIC_URL` or `MCP_OAUTH_CLIENT_METADATA_URL`) as well as preconfigured OAuth app credentials. Access is scoped to the Vercel teams and permissions you approve.",
    ],
    starterPrompts: [
      "List my Vercel teams and projects",
      "Check the latest deployment status and runtime errors for my project",
      "Search Vercel docs for Next.js caching and ISR configuration",
    ],
    skills: [
      {
        id: "vercel-projects-deployments",
        name: "projects-and-deployments",
        description:
          "List teams and projects, inspect project configuration, check deployments, and fetch protected deployment URLs.",
      },
      {
        id: "vercel-runtime-observability",
        name: "runtime-logs-and-errors",
        description:
          "Read filtered runtime logs and investigate grouped runtime errors and affected routes.",
      },
      {
        id: "vercel-docs-analytics",
        name: "docs-and-analytics",
        description:
          "Search Vercel documentation and query Web Analytics visitors, page views, and custom events.",
      },
    ],
    websiteUrl: "https://vercel.com/",
  },
  custom: {
    publisher: "Custom",
    tagline: "Connect any HTTP or stdio MCP server",
    categoryLabel: "Custom",
    version: "1.0.0",
    overview: [
      "Register any Streamable HTTP / SSE MCP endpoint or allowlisted local stdio executable (`npx`, `uvx`, `node`, `bun`) to extend Satyaki with your own internal tools.",
      "Add multiple custom MCP servers with bearer tokens, custom HTTP headers, OAuth 2.1 credentials, or scoped environment variables.",
    ],
    starterPrompts: [
      "List the available tools exposed by my custom MCP server",
      "Test connectivity and inspect the response schema for this endpoint",
    ],
    skills: [
      {
        id: "custom-http-mcp",
        name: "connect-http-mcp",
        description:
          "Integrate remote or local Streamable HTTP MCP endpoints with headers or auth.",
      },
      {
        id: "custom-stdio-mcp",
        name: "connect-stdio-mcp",
        description:
          "Launch allowlisted local MCP server packages via npx, uvx, node, or bun.",
      },
    ],
  },
};

export interface LocalCustomPlugin {
  id: string;
  name: string;
  description: string;
  categoryLabel: string;
  endpointLabel: string;
  createdAt: number;
}

export function getPluginMeta(
  item: McpConnectorCatalogItem,
): PluginCatalogEnrichment {
  return (
    PLUGIN_CATALOG_META[item.providerId] ?? {
      publisher: "Workspace",
      tagline: item.description,
      categoryLabel: item.category,
      version: "1.0.0",
      overview: [item.description],
      starterPrompts: [],
      skills: [],
      websiteUrl: item.docsUrl,
    }
  );
}

export function buildSkillsIndex(
  catalog: readonly McpConnectorCatalogItem[],
): PluginSkillPreview[] {
  const skills: PluginSkillPreview[] = [];
  for (const item of catalog) {
    const meta = getPluginMeta(item);
    for (const skill of meta.skills) {
      skills.push({
        ...skill,
        providerId: item.providerId,
      });
    }
  }
  return skills;
}

export function getSectionItems(
  sectionId: PluginSectionId,
  catalog: readonly McpConnectorCatalogItem[],
  catalogById?: ReadonlyMap<McpProviderId, McpConnectorCatalogItem>,
): McpConnectorCatalogItem[] {
  const section = PLUGIN_DIRECTORY_SECTIONS.find((s) => s.id === sectionId);
  if (!section) return [];
  const byId =
    catalogById ?? new Map(catalog.map((item) => [item.providerId, item]));
  const items: McpConnectorCatalogItem[] = [];
  for (const id of section.providerIds) {
    const found = byId.get(id);
    if (found) items.push(found);
  }
  return items;
}
