@echo off
echo ========================================
echo Gemini API 代理服务器启动脚本
echo ========================================
echo.
echo 正在检查 Python 版本...
py -3.12 --version
echo.
echo 正在启动服务器...
echo 请勿关闭此窗口！
echo.
py -3.12 api_server.py
pause
@chcp 65001 >nul
