@echo off
cd /d "%~dp0"
start "" http://localhost:8000/Open_World_Drive.html
python -m http.server 8000
pause
