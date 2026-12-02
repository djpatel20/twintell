import { spawn } from 'node:child_process';
import readline from 'node:readline';

const services = [
  { name: 'backend', color: '\x1b[36m', dir: 'backend' },
  { name: 'frontend', color: '\x1b[35m', dir: 'frontend' },
];

const RESET = '\x1b[0m';
const children = [];
let shuttingDown = false;

function pipeWithPrefix(stream, prefix) {
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  rl.on('line', (line) => {
    console.log(`${prefix} ${line}`);
  });
}

function killChild(child) {
  if (!child || child.exitCode !== null || !child.pid) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
    });
  } else {
    child.kill('SIGTERM');
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    killChild(child);
  }
  setTimeout(() => process.exit(exitCode), 200);
}

for (const svc of services) {
  const prefix = `${svc.color}[${svc.name}]${RESET}`;
  const child = spawn(`npm run dev --prefix ${svc.dir}`, {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
    env: { ...process.env, FORCE_COLOR: '1' },
  });

  children.push(child);
  pipeWithPrefix(child.stdout, prefix);
  pipeWithPrefix(child.stderr, prefix);

  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`${prefix} exited with code ${code ?? 0}`);
      shutdown(code ?? 1);
    }
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
