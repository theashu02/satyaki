import { WEBGL2_CONTEXT_ATTRS } from "./constants";

const SOFTWARE_RENDERER_PATTERN =
  /swiftshader|llvmpipe|softpipe|software|mesa offscreen|basic render driver|\bwarp\b|lavapipe/i;
const GENERIC_ANGLE_PATTERN = /^(webkit webgl|mozilla|angle|webgl)/iu;
const GENERIC_UNMASKED_PATTERN =
  /^(?:webkit webgl|mozilla|angle|webgl(?:\s+\d+(?:\.\d+)*)?|generic)$/iu;
const D3D_PATTERN =
  /\bdirect3d(?:\s*(?:9(?:ex)?|11(?:on12)?|12))?\b|\bd3d(?:9(?:ex)?|11(?:on12)?|12)\b/iu;

const hardwareWebGL2Cache = new WeakMap<Document, boolean>();

export function isHardwareWebGL2Available(doc: Document): boolean {
  const cached = hardwareWebGL2Cache.get(doc);
  if (cached !== undefined) return cached;

  let supported = false;
  try {
    const probe = doc.createElement("canvas");
    probe.width = 1;
    probe.height = 1;
    const gl = probe.getContext("webgl2", WEBGL2_CONTEXT_ATTRS);
    if (gl && !gl.isContextLost()) {
      const rendererStr = String(gl.getParameter(gl.RENDERER) ?? "").trim();
      const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
      const unmaskedStr = debugInfo
        ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? "").trim()
        : "";

      const isSoftware =
        SOFTWARE_RENDERER_PATTERN.test(rendererStr) ||
        SOFTWARE_RENDERER_PATTERN.test(unmaskedStr);
      const isGenericFallback =
        (unmaskedStr.length === 0 ||
          GENERIC_UNMASKED_PATTERN.test(unmaskedStr)) &&
        (rendererStr.length === 0 || GENERIC_ANGLE_PATTERN.test(rendererStr));
      const hasParallelCompile =
        gl.getExtension("KHR_parallel_shader_compile") !== null;
      const isLegacyD3D =
        !hasParallelCompile &&
        (D3D_PATTERN.test(rendererStr) || D3D_PATTERN.test(unmaskedStr));

      supported = !isSoftware && !isGenericFallback && !isLegacyD3D;
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    supported = false;
  }

  hardwareWebGL2Cache.set(doc, supported);
  return supported;
}

export function tryCreateHardwareWebGL2(
  canvas: HTMLCanvasElement,
  doc: Document,
): WebGL2RenderingContext | null {
  if (!isHardwareWebGL2Available(doc)) return null;
  try {
    const gl = canvas.getContext("webgl2", WEBGL2_CONTEXT_ATTRS);
    return gl && !gl.isContextLost() ? gl : null;
  } catch {
    return null;
  }
}
