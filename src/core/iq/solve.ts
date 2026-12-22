// Re-solves a stored puzzle from its picture alone. Used by the bank build and its tests, not the app.

import type { BankItem } from './types.ts';
import { solveGrid, solveOdd, type Cell, type GridSpec } from './gen/matrix.ts';
import { solveSeries } from './gen/series.ts';
import { solveBalance, type BalanceSpec } from './gen/balance.ts';
import { solveRotation, type RotationOption, type RotationSpec } from './gen/rotation.ts';
import { solveFold, type FoldSpec } from './gen/fold.ts';
import { solveOverlay, type OverlaySpec } from './gen/overlay.ts';
import { solveSteps, type Frame, type StepsSpec } from './gen/steps.ts';
import { solveNumberGrid, type NumberGridSpec } from './gen/numberGrid.ts';
import { solveCubeNet, type CubeView, type NetFace } from './gen/cubeNet.ts';

export function solveItem(item: BankItem): number[] {
  switch (item.type) {
    case 'grid':
      return solveGrid(item.spec as GridSpec, item.options as Cell[]);
    case 'odd':
      return solveOdd((item.spec as { figures: Cell[] }).figures);
    case 'series':
      return solveSeries((item.spec as { terms: (number | string)[] }).terms, item.options as (number | string)[]);
    case 'balance':
      return solveBalance(item.spec as BalanceSpec, item.options as number[]);
    case 'rotation':
      return solveRotation(item.spec as RotationSpec, item.options as RotationOption[]);
    case 'cubeNet':
      return solveCubeNet((item.spec as { net: NetFace[] }).net, item.options as CubeView[]);
    case 'overlay':
      return solveOverlay(item.spec as OverlaySpec, item.options as number[]);
    case 'fold':
      return solveFold(item.spec as FoldSpec, item.options as number[]);
    case 'steps':
      return solveSteps(item.spec as StepsSpec, item.options as Frame[]);
    case 'numberGrid':
      return solveNumberGrid(item.spec as NumberGridSpec, item.options as number[]);
    default:
      throw new Error(`${item.type} puzzles have no solver`);
  }
}
