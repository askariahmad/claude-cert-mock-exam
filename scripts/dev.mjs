import { spawn } from 'node:child_process';

const children = [
  {
    name: 'SQLite backend',
    process: spawn(process.execPath, ['server/index.mjs'], { stdio: 'inherit' }),
  },
  {
    name: 'Vite frontend',
    process: spawn(process.execPath, ['node_modules/vite/bin/vite.js', ...process.argv.slice(2)], {
      stdio: 'inherit',
    }),
  },
];

let stopping = false;

function stop(exitCode) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) {
    if (child.process.exitCode === null) child.process.kill('SIGTERM');
  }
}

for (const child of children) {
  child.process.on('error', (error) => {
    console.error(`${child.name} could not start:`, error);
    stop(1);
  });
  child.process.on('exit', (code, signal) => {
    if (!stopping) {
      console.error(`${child.name} exited (${signal || code}).`);
      stop(code ?? 1);
    }
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => stop(0));
}
