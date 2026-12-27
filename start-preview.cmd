@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 需要先安装 Node.js 才能启动本地预览。也可以直接部署到 HTTPS 静态托管后访问。
  pause
  exit /b 1
)
start "" cmd /c "timeout /t 1 /nobreak >nul & start http://localhost:5173/"
node serve.mjs
