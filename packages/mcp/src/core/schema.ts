import type { JSONSchema7 } from "ai";

function simplifyUnionBranch(node: Record<string, unknown>, depth: number): JSONSchema7 | null {
  const union = Array.isArray(node.anyOf)
    ? node.anyOf
    : Array.isArray(node.oneOf)
      ? node.oneOf
      : null;
  if (!union) return null;

  const firstNonNull = union.find(
    (branch) =>
      branch &&
      typeof branch === "object" &&
      (branch as { type?: unknown }).type !== "null",
  );
  return firstNonNull ? simplifyJsonSchemaNode(firstNonNull, depth + 1) : null;
}

export function simplifyJsonSchemaNode(node: unknown, depth = 0): JSONSchema7 {
  if (!node || typeof node !== "object" || Array.isArray(node)) {
    return { type: "string" };
  }
  if (depth > 5) {
    return { type: "object" };
  }

  const raw = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  if (typeof raw.description === "string" && raw.description.trim()) {
    out.description = raw.description.trim().slice(0, 200);
  }
  if (Array.isArray(raw.enum) && raw.enum.length > 0 && raw.enum.length <= 24) {
    out.enum = raw.enum;
  }

  const rawType = Array.isArray(raw.type)
    ? raw.type.find((t) => typeof t === "string" && t !== "null")
    : raw.type;

  if (rawType === "object" || raw.properties) {
    out.type = "object";
    const props: Record<string, JSONSchema7> = {};
    if (raw.properties && typeof raw.properties === "object" && !Array.isArray(raw.properties)) {
      for (const [key, val] of Object.entries(raw.properties as Record<string, unknown>)) {
        props[key] = simplifyJsonSchemaNode(val, depth + 1);
      }
    }
    out.properties = props;
    if (Array.isArray(raw.required)) {
      const req = raw.required.filter(
        (entry): entry is string => typeof entry === "string" && entry in props,
      );
      if (req.length > 0) out.required = req;
    }
    return out as JSONSchema7;
  }

  if (rawType === "array") {
    out.type = "array";
    out.items = raw.items
      ? simplifyJsonSchemaNode(raw.items, depth + 1)
      : { type: "string" };
    return out as JSONSchema7;
  }

  if (
    rawType === "string" ||
    rawType === "number" ||
    rawType === "integer" ||
    rawType === "boolean"
  ) {
    out.type = rawType;
    return out as JSONSchema7;
  }

  const simplifiedUnion = simplifyUnionBranch(raw, depth);
  if (simplifiedUnion) return simplifiedUnion;

  out.type = "string";
  return out as JSONSchema7;
}

export function normalizeMcpInputSchema(
  rawSchema?: Record<string, unknown>,
): JSONSchema7 {
  const simplified = simplifyJsonSchemaNode(
    rawSchema ?? { type: "object", properties: {} },
    0,
  );
  return {
    ...simplified,
    type: "object",
    properties: simplified.properties ?? {},
  };
}
