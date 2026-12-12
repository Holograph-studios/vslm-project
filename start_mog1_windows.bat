@echo off
cd /d "%~dp0"
set OLLAMA_ORIGINS=*
echo Starting Mog1 AI + Ollama Web Server...
python launch_web.py
if errorlevel 1 (
    echo.
    echo [Mog1] Failed to start launch_web.py. Make sure Python is installed and in PATH.
    pause
)
