@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js가 필요합니다. Node.js 설치 후 다시 실행하세요.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo 먼저 npm install 과 npm run build 를 실행하세요.
  pause
  exit /b 1
)
echo IRON ^& INK - 1930
echo 브라우저에서 http://127.0.0.1:1930 을 여세요.
echo 이 창을 닫으면 게임 서버가 종료됩니다.
node scripts\serve.mjs --open
pause
