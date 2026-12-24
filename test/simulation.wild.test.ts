import { describe } from 'vitest';
import { checkInvariants } from './invariants.ts';

describe('whole matches of mostly random play', () => checkInvariants(0.8));
