import { describe, expect, it } from "vitest";
import type { components } from "../api/schema";
import type { AlertRule, Asset, Incident } from "../types";

type GenAsset = components["schemas"]["AssetOut"];
type GenIncident = components["schemas"]["IncidentOut"];
type GenRule = components["schemas"]["AlertRuleOut"];

// Structural compatibility gate: hand-written types and the OpenAPI-generated
// client must stay mutually assignable, otherwise `npm run gen:api` drift breaks
// the frontend at compile time.
const handAsset = undefined as unknown as Asset;
const handIncident = undefined as unknown as Incident;
const handRule = undefined as unknown as AlertRule;
const genAsset = undefined as unknown as GenAsset;
const genIncident = undefined as unknown as GenIncident;
const genRule = undefined as unknown as GenRule;

const toGenAsset: GenAsset = handAsset;
const toGenIncident: GenIncident = handIncident;
const toGenRule: GenRule = handRule;
const toHandAsset: Asset = genAsset;
const toHandIncident: Incident = genIncident;
const toHandRule: AlertRule = genRule;

describe("api type compatibility", () => {
  it("generated and hand-written types are mutually assignable", () => {
    expect([toGenAsset, toGenIncident, toGenRule, toHandAsset, toHandIncident, toHandRule]).toHaveLength(6);
  });
});
