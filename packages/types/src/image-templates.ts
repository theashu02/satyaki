export type ImageTemplateCategory =
  | "featured"
  | "restyle"
  | "design"
  | "visualize"
  | "creators";

export interface ImageTemplateCategoryTab {
  id: ImageTemplateCategory;
  label: string;
}

export interface ImageMeshPalette {
  base: string;
  primary: string;
  surface: string;
  cluster: string;
  xdc: string;
}

export interface ImageInspirationCard {
  id: string;
  handle: string;
  title: string;
  creator: string;
  category: Exclude<ImageTemplateCategory, "featured">;
  featured?: boolean;
  imageSrc: string;
  promptPrefix: string;
  promptSuffix?: string;
  prompt: string;
  restylePrompt: string;
  backdropClass: string;
  accentGradient: string;
  badgeBg: string;
  meshPalette: ImageMeshPalette;
}

export interface ImageTemplatesResponse {
  categories: ImageTemplateCategoryTab[];
  defaultPalette: ImageMeshPalette;
  items: ImageInspirationCard[];
  total: number;
}

export const IMAGE_TEMPLATE_CATEGORIES: readonly ImageTemplateCategoryTab[] = [
  { id: "featured", label: "Featured" },
  { id: "restyle", label: "Restyle" },
  { id: "design", label: "Design" },
  { id: "visualize", label: "Visualize" },
  { id: "creators", label: "By creators" },
];

/** Default atmospheric palette (indigo / periwinkle / violet). */
export const DEFAULT_IMAGE_MESH_PALETTE: ImageMeshPalette = {
  base: "#101D36",
  primary: "#80AAFF",
  surface: "#9093FF",
  cluster: "#C68CFF",
  xdc: "#E4E8F8",
};

export const IMAGE_INSPIRATION_CARDS: readonly ImageInspirationCard[] = [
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

export function filterImageTemplates(
  cards: readonly ImageInspirationCard[],
  category: ImageTemplateCategory | null | undefined,
): ImageInspirationCard[] {
  if (!category) {
    return [...cards];
  }
  if (category === "featured") {
    return cards.filter((card) => card.featured);
  }
  return cards.filter((card) => card.category === category);
}

export function getTemplatesForCategory(
  category: ImageTemplateCategory | null,
): readonly ImageInspirationCard[] {
  return filterImageTemplates(IMAGE_INSPIRATION_CARDS, category);
}

export function buildImageTemplatesSeedResponse(
  category?: ImageTemplateCategory | null,
): ImageTemplatesResponse {
  const items = filterImageTemplates(IMAGE_INSPIRATION_CARDS, category);
  return {
    categories: [...IMAGE_TEMPLATE_CATEGORIES],
    defaultPalette: DEFAULT_IMAGE_MESH_PALETTE,
    items,
    total: items.length,
  };
}
