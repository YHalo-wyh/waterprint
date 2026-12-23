import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Load before AuthModule reads JWT_SECRET, including when run from the workspace root.
const envFile = resolve(__dirname, '../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
