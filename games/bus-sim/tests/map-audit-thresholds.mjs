/**
 * Shared corridor-audit threshold contract.
 *
 * `map-audit-gate.test.ts` asserts it against the committed report (PR gate) and
 * `map-audit-nightly-summary.mjs` renders it for the nightly run (fresh report), so
 * both paths always compare the same measured fields against the same approved limits.
 */

/** @param {Record<string, any>} document @param {Record<string, number>} values */
export function evaluateThresholds(document, values) {
  const isolated = document.groups.flatMap(group =>
    group.isolated.isolated.filter(item => item.kind === 'asphalt'));
  const actual = {
    coverageMin: document.totals.coverage,
    visibleCoverageMin: document.totals.visibleCoverage,
    phantomAreaMaxM2: document.totals.phantomAreaM2,
    syntheticFootprintMaxM2: document.groups.reduce((total, group) => total + group.phantom.syntheticFootprintM2, 0),
    widthDeviationCountMax: document.totals.widthDeviations,
    sectionGapMax: document.totals.sectionGaps,
    sectionStepMax: document.totals.sectionSteps,
    isolatedSidewalkMax: document.groups.reduce((total, group) =>
      total + group.isolated.isolated.filter(item => item.kind === 'sidewalk').length, 0),
    isolatedAsphaltMax: isolated.length,
    buildingAboveGroundMaxM2: document.groups.reduce((total, group) => total + group.buildings.aboveGroundAreaM2, 0),
    buildingUndergroundMaxM2: document.groups.reduce((total, group) => total + group.buildings.undergroundAreaM2, 0),
    routeBuildingUndergroundMaxM2: document.groups.reduce((total, group) => total + group.buildings.routeUndergroundAreaM2, 0),
    junctionFewerThanThreeMax: document.totals.junctionsFewerThanThree,
  };
  return Object.entries(values).map(([key, limit]) => {
    const value = actual[key];
    const min = key.endsWith('Min');
    const missing = value === undefined;
    return { key, limit, actual: value, min, missing, broken: missing || (min ? value < limit : value > limit) };
  });
}
