import net from 'net';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function checkBind(port, host) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    host ? srv.listen(port, host) : srv.listen(port);
  });
}

async function isPortFree(port) {
  const defOk = await checkBind(port, null);
  if (!defOk) return false;
  const v4Ok = await checkBind(port, '127.0.0.1');
  if (!v4Ok) return false;
  const v6Ok = await checkBind(port, '::1');
  return v6Ok;
}

async function pickPort(preferred) {
  let port = preferred;
  while (!(await isPortFree(port))) {
    port++;
  }
  return port;
}

async function main() {
  const backendPort = Number(process.env.PORT) || (await pickPort(5000));
  const frontendPort = await pickPort(5173);

  if (backendPort !== 5000) {
    console.log(`[CivicCare] Port 5000 is busy; starting backend on port ${backendPort}`);
  }
  if (frontendPort !== 5173) {
    console.log(`[CivicCare] Port 5173 is busy; starting frontend on http://localhost:${frontendPort}`);
  }

  const backendDir = path.join(__dirname, 'backend');
  const frontendDir = path.join(__dirname, 'frontend');
  const viteBin = path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js');

  const backendEnv = {
    ...process.env,
    PORT: String(backendPort),
    FRONTEND_URL: `http://localhost:${frontendPort}`,
  };

  const frontendEnv = {
    ...process.env,
    VITE_BACKEND_PROXY_TARGET: `http://localhost:${backendPort}`,
  };

  const be = spawn(process.execPath, ['--watch', '--watch-path=src', 'src/server.js'], {
    cwd: backendDir,
    env: backendEnv,
    stdio: 'inherit',
  });

  const fe = spawn(process.execPath, [viteBin, '--port', String(frontendPort), '--strictPort'], {
    cwd: frontendDir,
    env: frontendEnv,
    stdio: 'inherit',
  });

  const shutdown = () => {
    try { be.kill('SIGTERM'); } catch {}
    try { fe.kill('SIGTERM'); } catch {}
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  be.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[CivicCare] Backend exited with code ${code}`);
    }
  });
  fe.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[CivicCare] Frontend exited with code ${code}`);
    }
  });
}

main().catch((err) => {
  console.error('Failed to launch CivicCare:', err);
  process.exit(1);
});
