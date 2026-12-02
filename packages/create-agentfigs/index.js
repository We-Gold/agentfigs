#!/usr/bin/env node

import { init } from 'agentfigs/init';

try {
  await init(process.argv.slice(2));
} catch (error) {
  console.error(`create-agentfigs: ${error.message}`);
  process.exit(1);
}
