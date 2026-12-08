import { LevelData } from '../types';
import { WORLD1_LEVELS } from './world1';
import { WORLD2_LEVELS } from './world2';
import { WORLD3_LEVELS } from './world3';
import { WORLD4_LEVELS } from './world4';
import { WORLD5_LEVELS } from './world5';

export { EPITAPHS, ACHIEVEMENTS } from './epitaphs';
export {
  CHAR_TILE_MAP,
  TILE_CHAR_MAP,
  parseTileGrid,
  tilesToGrid,
  cloneLevelRuntime,
  serializeLevel,
  deserializeLevel,
} from './levels';
export { WORLD1_LEVELS } from './world1';
export { WORLD2_LEVELS } from './world2';
export { WORLD3_LEVELS } from './world3';
export { WORLD4_LEVELS } from './world4';
export { WORLD5_LEVELS } from './world5';

export const LEVELS: LevelData[] = [
  ...WORLD1_LEVELS,
  ...WORLD2_LEVELS,
  ...WORLD3_LEVELS,
  ...WORLD4_LEVELS,
  ...WORLD5_LEVELS,
];

export function getLevelById(id: string): LevelData | undefined {
  return LEVELS.find((lvl) => lvl.id === id);
}
