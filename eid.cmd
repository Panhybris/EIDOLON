@echo off
node "%~dp0tools\eid.js" %*
exit /b %errorlevel%
