export const FREE_ROUTER_MODEL_ID = "openrouter/free";

export const DEFAULT_CHAT_MODEL = FREE_ROUTER_MODEL_ID;

export const DEFAULT_IMAGE_REFINER_MODEL = DEFAULT_CHAT_MODEL;

export function getImageRefinerModelId(): string {
  return (
    process.env.OPENROUTER_IMAGE_REFINER_MODEL?.trim() ||
    DEFAULT_IMAGE_REFINER_MODEL
  );
}
