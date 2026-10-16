@echo off
cd /d "%~dp0"
echo DEAD:SEOUL
echo.
echo Open http://127.0.0.1:8080 in your browser.
echo Keep this window open while playing. Press Ctrl+C to stop.
echo.
python -m http.server 8080 --bind 127.0.0.1
pause
