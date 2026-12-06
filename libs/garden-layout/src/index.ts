export { domainError, LAYOUT_ERRORS } from './lib/domain-error';
export { rotateBed90, localToPlan, bedPlanSize } from './lib/rotate';
export { planToLocal } from './lib/plan-coords';
export { plantingFootprintRadius } from './lib/footprint';
export { hitTestPlan, classifyGesture, isClickNotDrag } from './lib/hit-test';
export { applyPlantingDrop, plantingDropOutcome } from './lib/drop';
export { layoutPlantingLabels, shortenPlantingMarkName } from './lib/planting-labels';
export { drawableBeds } from './lib/drawable-beds';
export {
  hasLayoutChanges,
  layoutChanges,
  layoutPutBody,
  restoreLayout,
  type LayoutChanges,
} from './lib/layout-changes';
export { overviewPlantingLabels } from './lib/overview-labels';
export { originFromCenter, originFromGrabOffset } from './lib/origin';
export {
  INCHES_PER_FOOT,
  inchesToFeet,
  inchesToFeetInput,
  feetToInches,
  convertLength,
  formatFeet,
  formatLength,
  formatPlanSize,
  formatSpacing,
  formatTemperature,
  formatTemperatureRange,
  feetFromTreeSpacing,
  inchesFromInput,
  lengthInput,
  lengthStep,
  lengthUnit,
  treeSpacingInput,
  formatWeight,
  gramsFromInput,
  weightUnit,
} from './lib/display-units';
export { catalogDropOutcome } from './lib/catalog-drop';
export { assertCompleteGeometry, isOrientation } from './lib/geometry';
export {
  pairRequiredSpacing,
  fitClearance,
  fitsInBed,
  placementFits,
  centerDistance,
  remainingGridCount,
} from './lib/spacing';
export {
  HALF_FOOT_INCHES,
  snapHalfFoot,
  frameAround,
  rectsFit,
  clampSizeToPlot,
  clampOriginToPlot,
  rectAtPlotEdge,
  formatPlanFrame,
  fitView,
  planOutlineFrame,
  visibleArea,
  zoomAbout,
  MIN_PLAN_SCALE,
  MAX_PLAN_SCALE,
  type PlanView,
} from './lib/plan-frame';
export type { PlanFrame, PlanRect } from './lib/plan-frame';
export { evaluateLayout } from './lib/evaluate-layout';
export { placementNotes, spacingInchesFor, sunDisagrees } from './lib/placement-notes';
export { phAdvice, soilTestNotes, testForBed } from './lib/soil-advice';
export {
  rootstockChoice,
  rootstockOptions,
  plantTreeInBed,
  rootstockSupportNote,
  sizeTreeBed,
  treeSpacingInches,
  type RootstockChoice,
  type RootstockOptionGroup,
} from './lib/tree-bed';
