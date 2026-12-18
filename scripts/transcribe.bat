@echo off
setlocal
node "%~dp0transcribe.mjs" %*
exit /b %ERRORLEVEL%
