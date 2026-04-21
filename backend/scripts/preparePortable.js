const fs = require('fs');
const path = require('path');

const backendRoot = path.join(__dirname, '..');
const projectRoot = path.join(backendRoot, '..');
const distRoot = path.join(projectRoot, 'dist');
const frontendBuildSource = path.join(projectRoot, 'build');
const frontendBuildTarget = path.join(distRoot, 'build');
const dbSource = path.join(backendRoot, 'db');
const dbTarget = path.join(distRoot, 'db');
const envExampleSource = path.join(backendRoot, '.env.example');
const envExampleTarget = path.join(distRoot, '.env.example');
const launcherPath = path.join(distRoot, 'Run LOST-FYLES.bat');
const readmePath = path.join(distRoot, 'README.txt');

const ensureDirectory = (directoryPath) => {
  fs.mkdirSync(directoryPath, { recursive: true });
};

const copyDirectory = (sourcePath, targetPath) => {
  fs.rmSync(targetPath, { recursive: true, force: true });
  fs.cpSync(sourcePath, targetPath, { recursive: true });
};

if (!fs.existsSync(frontendBuildSource)) {
  throw new Error('Frontend build folder was not found. Run "npm run build" in the project root first.');
}

ensureDirectory(distRoot);
copyDirectory(frontendBuildSource, frontendBuildTarget);
copyDirectory(dbSource, dbTarget);
ensureDirectory(path.join(distRoot, 'data'));
fs.copyFileSync(envExampleSource, envExampleTarget);

fs.writeFileSync(
  launcherPath,
  [
    '@echo off',
    'cd /d "%~dp0"',
    'start "" "%~dp0LOST-FYLES.exe"',
    'timeout /t 2 /nobreak >nul',
    'start "" "http://localhost:4000"',
    ''
  ].join('\r\n')
);

fs.writeFileSync(
  readmePath,
  [
    'LOST-FYLES portable build',
    '',
    '1. Double-click "Run LOST-FYLES.bat" or start LOST-FYLES.exe directly.',
    '2. The app runs at http://localhost:4000',
    '3. Orders fall back to local file storage if PostgreSQL is not configured.',
    '4. You can copy .env.example to .env next to the exe if you want custom settings.',
    ''
  ].join('\r\n')
);
