import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

const fixture = fileURLToPath(new URL("./useMcpConnectorsController.fixture.ts", import.meta.url));

// Isolate module mocks so the real query/store exports remain intact for other suites.
for (const scenario of [
  "catalog pending with cached connectors",
  "connectors pending with cached catalog",
  "catalog failure renders retry instead of not found",
  "cached catalog survives a background failure",
  "overlapping OAuth creation and reauthorization",
  "OAuth failure releases the flow",
  "cancelled OAuth does not enable the connector",
]) {
  test(scenario, () => {
    const result = Bun.spawnSync([process.execPath, "run", fixture, scenario], {
      stdout: "pipe",
      stderr: "pipe",
      timeout: 10_000,
    });
    expect({ exitCode: result.exitCode, stderr: result.stderr.toString() }).toEqual({
      exitCode: 0,
      stderr: "",
    });
    expect(result.stdout.toString().trim()).toBe("Scenario passed");
  });
}
