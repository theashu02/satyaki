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

export function filterImageTemplates(
  cards: readonly ImageInspirationCard[],
  category: ImageTemplateCategory | null | undefined,
): ImageInspirationCard[] {
  if (!category) return [...cards];
  if (category === "featured") return cards.filter((card) => card.featured);
  return cards.filter((card) => card.category === category);
}
