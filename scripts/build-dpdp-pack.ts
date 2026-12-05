/**
 * Build the native QUANTRISKSCALE Open FAIR pack for the seven Schedule-anchored
 * DPDP Act, 2023 scenarios from the compact source payload.
 *
 * Usage: npx tsx scripts/build-dpdp-pack.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseScenarioPayload,
  DPDP_ACT_2023
} from '../src/services/scenarioImportService';
import type { FairScenario } from '../src/types/fair';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.join(root, 'public', 'scenarios', 'dpdp');
const sourceFile = path.join(outputDir, 'dpdp-act-2023.compact.json');
const packFile = path.join(outputDir, 'dpdp-act-2023.pack.json');
const manifestFile = path.join(outputDir, 'manifest.json');

const sourceText = fs.readFileSync(sourceFile, 'utf8');
const parsed = parseScenarioPayload(sourceText);

const ceilings: Record<string, number> = {
  'DPDP-01': 2_500_000_000,
  'DPDP-02': 2_500_000_000,
  'DPDP-03': 2_000_000_000,
  'DPDP-04': 2_000_000_000,
  'DPDP-05': 1_500_000_000,
  'DPDP-06': 2_500_000_000,
  'DPDP-07': 500_000_000
};

const pack = {
  schema_version: 'quantriskscale.openfair.v3',
  framework: 'Open FAIR (O-RT / O-RA)',
  regulatory_anchor: DPDP_ACT_2023,
  currency: 'INR',
  currency_symbol: '₹',
  unit_scale: 1,
  generated_at: '2026-11-23T00:00:00.000Z',
  risk_tolerance_basis:
    'Statutory ceiling × 0.5% / 2% / 5% / 10% / 25% (very low → high); target percentile 95.',
  schedule_ceilings: Object.fromEntries(
    Object.entries(ceilings).map(([id, value]) => [id, { inr: value, crore: value / 1e7 }])
  ),
  assumptions: parsed.warnings,
  scenarios: parsed.scenarios
};

fs.writeFileSync(packFile, `${JSON.stringify(pack, null, 2)}\n`, 'utf8');

const manifest = {
  pack: path.basename(packFile),
  regulatory_anchor: DPDP_ACT_2023,
  currency: 'INR',
  unit_scale: 1,
  scenario_count: parsed.scenarios.length,
  scenarios: parsed.scenarios.map((scenario: FairScenario) => ({
    id: scenario.id,
    name: scenario.name,
    category: scenario.category,
    file: `${scenario.id}.json`,
    ceiling_inr: scenario.regulatory?.ceiling_inr,
    proposed_control_cost_inr: scenario.proposedControlCost
  }))
};

fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

for (const scenario of parsed.scenarios) {
  const file = path.join(outputDir, `${scenario.id}.json`);
  fs.writeFileSync(file, `${JSON.stringify(scenario, null, 2)}\n`, 'utf8');
}

console.log(
  `Wrote ${parsed.scenarios.length} native scenarios to ${path.relative(root, outputDir)}`
);
parsed.scenarios.forEach(scenario => {
  console.log(
    `  ${scenario.id} · ${scenario.name} · controls ₹${(
      (scenario.proposedControlCost || 0) / 1e7
    ).toFixed(2)} Cr`
  );
});
if (parsed.warnings.length > 0) {
  console.log('Warnings:');
  parsed.warnings.forEach(warning => console.log(`  - ${warning}`));
}
