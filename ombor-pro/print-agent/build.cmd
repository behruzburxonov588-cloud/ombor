@echo off
rem Ombor Pro chop etish dasturini yig'ish (Windows ichidagi kompilyator bilan)
setlocal
set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%CSC%" set CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe
if not exist "%~dp0..\public\dastur" mkdir "%~dp0..\public\dastur"
"%CSC%" /nologo /codepage:65001 /target:winexe /optimize+ /platform:anycpu /out:"%~dp0..\public\dastur\OmborProPrint.exe" /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll "%~dp0OmborPrint.cs" "%~dp0Usb.cs"
exit /b %errorlevel%
