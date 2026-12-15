import test from 'node:test';
import assert from 'node:assert/strict';
import { configureRuntimeEnv, getRuntimeEnv, isEdge } from './runtime.js';

test('Edge runtime configuration uses an in-memory environment without mutating process.env', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalEdgeFlag = process.env.EDGE_FUNCTION;
  const edgeEnv = { APP_ORIGIN: 'https://portal.example.test', NODE_ENV: 'production', EDGE_FUNCTION: '1' };

  configureRuntimeEnv(edgeEnv);

  assert.equal(getRuntimeEnv(), edgeEnv);
  assert.equal(isEdge(), true);
  assert.equal(process.env.NODE_ENV, originalNodeEnv);
  assert.equal(process.env.EDGE_FUNCTION, originalEdgeFlag);
});
