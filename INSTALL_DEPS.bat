@echo off
echo ========================================
echo 安装 Gemini API 依赖
echo ========================================
echo.
echo 正在检查 Python 版本...
py -3.12 --version
echo.
echo 正在安装依赖...
py -3.12 -m pip install flask flask-cors "google-genai>=1.0.0"
echo.
echo 安装完成！
echo.
pause

