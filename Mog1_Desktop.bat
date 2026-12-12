@echo off
cd /d "%~dp0"
set OLLAMA_ORIGINS=*
start "" /b pythonw mog1_desktop.py
if errorlevel 1 (
    python mog1_desktop.py
)
