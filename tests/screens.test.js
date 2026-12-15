import { test, expect } from 'vitest';
import { starMarkerPositions } from '../src/ui/screens.js';

test('star markers sit at goal / g3, with g3 at 90% of the bar', () => {
  expect(starMarkerPositions([25, 50, 100])).toEqual([0.225, 0.45, 0.9]);
});
