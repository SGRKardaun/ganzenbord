@echo off
chcp 65001 >nul
setlocal
title Ganzenbord online zetten
cd /d "%~dp0"

rem Git vertrouwt de D:-schijf anders niet (die slaat geen eigenaar op).
set "MAP=%CD:\=/%"
set "GIT=git -c safe.directory=%MAP%"

echo.
echo  ==========================================
echo     Ganzenbord online zetten
echo  ==========================================
echo.

rem Zorg dat het juiste GitHub-account actief is.
gh auth switch --hostname github.com --user SGRKardaun >nul 2>&1

echo  Plaatjes koppelen...
node tools\plaatjes-koppelen.js
echo.

if not exist node_modules\esbuild (
  echo  Bouwgereedschap installeren, alleen de eerste keer...
  call npm install --no-audit --no-fund
  echo.
)
echo  Spel bouwen, ook voor oudere tv-browsers...
node tools\bouw.js
if errorlevel 1 (
  echo  Bouwen mislukt, er is niets geupload.
  goto einde
)
echo.

%GIT% add -A
%GIT% diff --cached --quiet
if %errorlevel%==0 (
  echo  Geen nieuwe wijzigingen om op te slaan.
  goto uploaden
)

echo  Gewijzigde bestanden:
%GIT% status --short
echo.
set "BERICHT="
set /p "BERICHT= Wat heb je veranderd? (Enter = 'Update'): "
if "%BERICHT%"=="" set "BERICHT=Update %date% %time:~0,5%"
%GIT% commit -q -m "%BERICHT%"
if errorlevel 1 (
  echo  Opslaan mislukt.
  goto einde
)

:uploaden
echo.
echo  Uploaden naar GitHub...
rem Gebruik de inlog van de GitHub CLI, dan verschijnt er geen account-kiezer.
%GIT% -c credential.helper= -c "credential.helper=!gh auth git-credential" push -q origin main
if errorlevel 1 (
  echo.
  echo  Uploaden mislukt. Ben je ingelogd? Probeer:  gh auth login
  goto einde
)
echo  Geupload!
echo.
echo  GitHub Pages bouwt de site opnieuw (duurt meestal 30-60 seconden)...

set /a POGING=0
:wachten
set /a POGING+=1
for /f "delims=" %%s in ('gh api repos/SGRKardaun/ganzenbord/pages/builds/latest --jq .status 2^>nul') do set "STATUS=%%s"
if "%STATUS%"=="built" goto klaar
if "%STATUS%"=="errored" (
  echo  Er ging iets mis bij het bouwen van de site. Kijk op github.com/SGRKardaun/ganzenbord/actions
  goto einde
)
if %POGING% GEQ 40 (
  echo  Het bouwen duurt langer dan normaal; de site komt vanzelf online.
  goto einde
)
timeout /t 5 /nobreak >nul
goto wachten

:klaar
echo.
echo  Klaar! De nieuwe versie staat online:
echo     https://sgrkardaun.github.io/ganzenbord/
echo.
echo  Tip: ververs het bord op de tv (F5) om de nieuwe versie te laden.

:einde
echo.
pause
