import type { Collection } from "mongodb";
import {
  filterImageTemplates,
  type ImageInspirationCard,
  type ImageTemplateCategory,
} from "@satyaki/types/image-templates";
import { resolveDatabaseBackendFromEnv } from "../shared/env.js";
import { acquireSharedMongoClient } from "../shared/mongo.js";

const IMAGE_TEMPLATE_SEED_CARDS: readonly ImageInspirationCard[] = [
  {
    id: "king-poster",
    handle: "@neoncinema",
    title: "Neon cinema poster",
    creator: "World of Cinema",
    category: "design",
    featured: true,
    imageSrc: "/images/templates/king-poster.jpg",
    promptPrefix: "Restyle",
    promptSuffix: "with",
    prompt:
      "Cinematic neon-lit skyscraper billboard movie poster at night, dramatic amber rim lighting, rain-slicked street crowds holding warm glowing lights below, crisp editorial composition",
    restylePrompt:
      "Transform the subject into a dramatic theatrical neon-lit cinema billboard poster with fiery amber rim lighting and moody city bokeh",
    backdropClass: "from-[#1b1218] via-[#2f1512] to-[#0f1320]",
    accentGradient:
      "radial-gradient(circle at 52% 40%, rgba(255, 118, 56, 0.55), transparent 62%)",
    badgeBg: "bg-amber-500/90 text-slate-950",
    meshPalette: {
      base: "#33150C",
      primary: "#FF8B6C",
      surface: "#3A1E17",
      cluster: "#696692",
      xdc: "#FFEDE9",
    },
  },
  {
    id: "inversion-grid",
    handle: "@inversiongrid",
    title: "Inversion grid",
    creator: "Monolith Lab",
    category: "restyle",
    featured: true,
    imageSrc: "/images/templates/inversion-grid.jpg",
    promptPrefix: "Restyle",
    promptSuffix: "with",
    prompt:
      "Avant-garde monochrome 2x2 photographic inversion grid with halftone grain, sharp architectural calibration crosshairs, high-contrast silver gelatin look",
    restylePrompt:
      "Restyle this photo into a high-contrast 2x2 inverted monochrome negative grid with crisp graphic calibration ticks and halftone texture",
    backdropClass: "from-[#181c24] via-[#262b36] to-[#111318]",
    accentGradient:
      "radial-gradient(circle at 50% 50%, rgba(226, 232, 240, 0.34), transparent 65%)",
    badgeBg: "bg-zinc-200 text-zinc-900",
    meshPalette: {
      base: "#171A1F",
      primary: "#94A3B8",
      surface: "#2D333D",
      cluster: "#64748B",
      xdc: "#E2E8F0",
    },
  },
  {
    id: "prism-bloom",
    handle: "@radiantbloom",
    title: "Radiant bloom",
    creator: "Studio Prism",
    category: "creators",
    featured: true,
    imageSrc: "/images/templates/prism-bloom.jpg",
    promptPrefix: "Restyle",
    promptSuffix: "with",
    prompt:
      "Silhouette portrait framed by chromatic prismatic rays over iridescent tranquil water, soft film bloom, rich teal and coral horizon",
    restylePrompt:
      "Restyle the subject into a dreamy backlit silhouette surrounded by prismatic sunburst rays over iridescent calm water",
    backdropClass: "from-[#0e1a2b] via-[#1c2f47] to-[#2e1e2b]",
    accentGradient:
      "radial-gradient(circle at 55% 42%, rgba(251, 146, 60, 0.5), rgba(56, 189, 248, 0.25) 48%, transparent 72%)",
    badgeBg: "bg-sky-400/90 text-slate-950",
    meshPalette: {
      base: "#121E2C",
      primary: "#FB923C",
      surface: "#1E3A5F",
      cluster: "#38BDF8",
      xdc: "#FDE68A",
    },
  },
  {
    id: "direct-flash",
    handle: "@directflash",
    title: "Direct flash portrait",
    creator: "Editorial 35mm",
    category: "restyle",
    featured: true,
    imageSrc: "/images/templates/direct-flash.jpg",
    promptPrefix: "Restyle",
    promptSuffix: "with",
    prompt:
      "Candid 35mm direct-flash night street photography portrait, crisp specular highlights, deep background falloff, authentic editorial film grain",
    restylePrompt:
      "Restyle the uploaded photo with crisp 35mm direct on-camera flash lighting, deep night background falloff, and natural film grain",
    backdropClass: "from-[#17121c] via-[#251f2d] to-[#0e1217]",
    accentGradient:
      "radial-gradient(circle at 46% 36%, rgba(244, 114, 182, 0.42), transparent 64%)",
    badgeBg: "bg-rose-400/90 text-slate-950",
    meshPalette: {
      base: "#24121E",
      primary: "#F472B6",
      surface: "#3B1F3A",
      cluster: "#A855F7",
      xdc: "#FCE7F3",
    },
  },
  {
    id: "swiss-editorial",
    handle: "@swisseditorial",
    title: "Swiss editorial",
    creator: "Type Foundry",
    category: "design",
    featured: true,
    imageSrc: "/images/templates/swiss-editorial.jpg",
    promptPrefix: "Design",
    promptSuffix: "in",
    prompt:
      "Minimalist Swiss modernist exhibition poster featuring bold geometric cobalt shapes, clean grid hierarchy, textured archival off-white paper",
    restylePrompt:
      "Reimagine this image inside a clean Swiss modernist graphic poster layout with cobalt geometry and tactile paper grain",
    backdropClass: "from-[#122038] via-[#1b3664] to-[#0e1726]",
    accentGradient:
      "radial-gradient(circle at 38% 35%, rgba(96, 165, 250, 0.55), transparent 62%)",
    badgeBg: "bg-blue-400/90 text-slate-950",
    meshPalette: {
      base: "#101E3A",
      primary: "#60A5FA",
      surface: "#1D3A72",
      cluster: "#818CF8",
      xdc: "#DBEAFE",
    },
  },
  {
    id: "ceramic-still",
    handle: "@stoneware",
    title: "Minimalist stoneware",
    creator: "Atelier Clay",
    category: "visualize",
    imageSrc: "/images/templates/ceramic-still.jpg",
    promptPrefix: "Visualize",
    promptSuffix: "with",
    prompt:
      "Minimalist hand-thrown stoneware vase casting warm morning window shadows across pale oak linen, serene gallery lighting",
    restylePrompt:
      "Place the subject into a serene sunlit minimalist studio still life on pale oak with soft architectural morning shadows",
    backdropClass: "from-[#221d18] via-[#362c22] to-[#171411]",
    accentGradient:
      "radial-gradient(circle at 60% 35%, rgba(251, 191, 36, 0.4), transparent 66%)",
    badgeBg: "bg-amber-300/90 text-slate-950",
    meshPalette: {
      base: "#241C14",
      primary: "#F59E0B",
      surface: "#443425",
      cluster: "#D97706",
      xdc: "#FEF3C7",
    },
  },
  {
    id: "glass-atrium",
    handle: "@botanicalatrium",
    title: "Botanical atrium",
    creator: "Spatial Craft",
    category: "visualize",
    imageSrc: "/images/templates/glass-atrium.jpg",
    promptPrefix: "Visualize",
    promptSuffix: "inside",
    prompt:
      "Photorealistic architectural visualization of a curved glass botanical atrium bathed in golden hour sunlight, misty ferns and travertine steps",
    restylePrompt:
      "Visualize this subject inside a sunlit curved-glass botanical atrium surrounded by lush greenery and travertine stone",
    backdropClass: "from-[#11241f] via-[#1b3b32] to-[#0f1a18]",
    accentGradient:
      "radial-gradient(circle at 50% 38%, rgba(52, 211, 153, 0.42), transparent 64%)",
    badgeBg: "bg-emerald-400/90 text-slate-950",
    meshPalette: {
      base: "#0F261F",
      primary: "#34D399",
      surface: "#184136",
      cluster: "#2DD4BF",
      xdc: "#D1FAE5",
    },
  },
  {
    id: "isometric-ramen",
    handle: "@isometricdiorama",
    title: "Isometric diorama",
    creator: "Tiny Worlds",
    category: "creators",
    imageSrc: "/images/templates/isometric-ramen.jpg",
    promptPrefix: "Build",
    promptSuffix: "as",
    prompt:
      "Detailed isometric miniature diorama of a cozy lantern-lit ramen shop on a rainy evening, warm steam rising onto wet cobblestones",
    restylePrompt:
      "Reconstruct this scene as a charming tactile miniature isometric diorama illuminated by warm glowing lanterns",
    backdropClass: "from-[#181729] via-[#272348] to-[#11121e]",
    accentGradient:
      "radial-gradient(circle at 50% 42%, rgba(167, 139, 250, 0.45), transparent 64%)",
    badgeBg: "bg-violet-400/90 text-slate-950",
    meshPalette: {
      base: "#1B1733",
      primary: "#A78BFA",
      surface: "#32275A",
      cluster: "#F472B6",
      xdc: "#EDE9FE",
    },
  },
];

const TEMPLATE_PREFIX_RE = /^\/?images\/templates\//;
const LEADING_SLASHES_RE = /^\/+/;

export interface ImageTemplateStore {
  list(category?: ImageTemplateCategory | null): Promise<ImageInspirationCard[]>;
  hasAsset(filename: string): Promise<boolean>;
  close?(): Promise<void> | void;
}

interface ImageTemplateDocument extends ImageInspirationCard {
  _id: string;
  sortOrder: number;
}

function toCard(doc: ImageTemplateDocument): ImageInspirationCard {
  return {
    id: doc.id,
    handle: doc.handle,
    title: doc.title,
    creator: doc.creator,
    category: doc.category,
    ...(doc.featured ? { featured: true } : {}),
    imageSrc: doc.imageSrc,
    promptPrefix: doc.promptPrefix,
    ...(doc.promptSuffix !== undefined
      ? { promptSuffix: doc.promptSuffix }
      : {}),
    prompt: doc.prompt,
    restylePrompt: doc.restylePrompt,
    backdropClass: doc.backdropClass,
    accentGradient: doc.accentGradient,
    badgeBg: doc.badgeBg,
    meshPalette: doc.meshPalette,
  };
}

function getTemplateFilename(imageSrc: string): string {
  return imageSrc
    .replace(TEMPLATE_PREFIX_RE, "")
    .replace(LEADING_SLASHES_RE, "");
}

function buildCategoryFilter(
  category?: ImageTemplateCategory | null,
): Record<string, unknown> {
  if (!category) return {};
  if (category === "featured") return { featured: true };
  return { category };
}

export class MongoImageTemplateStore implements ImageTemplateStore {
  private readonly mongo: ReturnType<typeof acquireSharedMongoClient>;
  private collectionPromise: Promise<Collection<ImageTemplateDocument>> | null =
    null;

  constructor(
    uri: string,
    private readonly dbName: string,
  ) {
    this.mongo = acquireSharedMongoClient(uri);
  }

  private collection(): Promise<Collection<ImageTemplateDocument>> {
    if (!this.collectionPromise) {
      this.collectionPromise = (async () => {
        const db = await this.mongo.getDb(this.dbName);
        const col = db.collection<ImageTemplateDocument>("image_templates");
        await Promise.all([
          col.createIndex({ id: 1 }, { unique: true }),
          col.createIndex({ category: 1, sortOrder: 1 }),
          col.createIndex({ featured: 1, sortOrder: 1 }),
        ]);

        const existingCount = await col.estimatedDocumentCount();
        if (existingCount === 0) {
          await col.bulkWrite(
            IMAGE_TEMPLATE_SEED_CARDS.map((card, index) => ({
              updateOne: {
                filter: { _id: card.id },
                update: {
                  $setOnInsert: {
                    ...card,
                    _id: card.id,
                    sortOrder: index,
                  },
                },
                upsert: true,
              },
            })),
          );
        }
        return col;
      })().catch((error) => {
        this.collectionPromise = null;
        throw error;
      });
    }
    return this.collectionPromise;
  }

  async list(
    category?: ImageTemplateCategory | null,
  ): Promise<ImageInspirationCard[]> {
    const col = await this.collection();
    const docs = await col
      .find(buildCategoryFilter(category))
      .sort({ sortOrder: 1 })
      .toArray();
    return docs.map(toCard);
  }

  async hasAsset(filename: string): Promise<boolean> {
    const docs = await this.list();
    return docs.some((card) => getTemplateFilename(card.imageSrc) === filename);
  }

  async close(): Promise<void> {
    this.collectionPromise = null;
    await this.mongo.release();
  }
}

export class MemoryImageTemplateStore implements ImageTemplateStore {
  private readonly items: ImageInspirationCard[];

  constructor(initial: readonly ImageInspirationCard[] = IMAGE_TEMPLATE_SEED_CARDS) {
    this.items = [...initial];
  }

  async list(
    category?: ImageTemplateCategory | null,
  ): Promise<ImageInspirationCard[]> {
    return filterImageTemplates(this.items, category);
  }

  async hasAsset(filename: string): Promise<boolean> {
    return this.items.some(
      (card) => getTemplateFilename(card.imageSrc) === filename,
    );
  }
}

export function createImageTemplateStoreFromEnv(): ImageTemplateStore {
  const backend = resolveDatabaseBackendFromEnv();
  if (backend.kind !== "mongo") {
    throw new Error(
      "Image template storage requires MONGODB_URI to be configured.",
    );
  }
  return new MongoImageTemplateStore(backend.uri, backend.dbName);
}
