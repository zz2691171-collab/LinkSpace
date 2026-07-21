# Gemini API 快速启动指南

## ⚠️ 重要：必须使用 Python 3.12

根据你的测试，**Python 3.9 无法正常使用**，必须使用 **Python 3.12**。

## 步骤 1: 确认 Python 版本

在 PowerShell 中运行：

```powershell
python --version
```

**如果显示 Python 3.12.x，继续下一步。**

**如果显示 Python 3.9.x 或其他版本，请：**

1. 安装 Python 3.12：从 https://www.python.org/downloads/ 下载
2. 安装时勾选 "Add Python to PATH"
3. 重新打开 PowerShell

## 步骤 2: 安装依赖

**方法 1：使用批处理文件（推荐）**

双击运行 `INSTALL_DEPS.bat`

**方法 2：手动安装**

在 PowerShell 中运行：

```powershell
python -m pip install flask flask-cors "google-genai>=1.0.0"
```

**验证安装：**

```powershell
python -m pip list | findstr -i "flask google-genai"
```

应该看到：
```
Flask                        3.x.x
flask-cors                   6.x.x
google-genai                 1.47.0
```

## 步骤 3: 启动后端服务

**方法 1：使用批处理文件（推荐）**

双击运行 `START_SERVER.bat`

**方法 2：手动启动**

在 PowerShell 中运行：

```powershell
python api_server.py
```

**成功标志：**

你应该看到：
```
✅ 后端服务初始化完成 | 代理: http://127.0.0.1:10809 | SDK: google-genai v1.0
🚀 服务正在启动，请勿关闭此窗口...
 * Running on http://0.0.0.0:5000
```

## 步骤 4: 启动前端

在**另一个** PowerShell 窗口中：

```powershell
npm run dev
```

## 步骤 5: 测试

1. 打开浏览器访问前端地址（通常是 http://localhost:5173）
2. 发送一条消息测试对话功能
3. 查看后端控制台，应该看到请求日志

## 故障排查

### 问题：ModuleNotFoundError: No module named 'flask'

**原因：** 使用了错误的 Python 版本

**解决：**
1. 确认使用的是 Python 3.12：`python --version`
2. 如果版本不对，安装 Python 3.12
3. 重新安装依赖：`python -m pip install flask flask-cors "google-genai>=1.0.0"`

### 问题：后端启动后立即退出

**原因：** 代码错误或依赖缺失

**解决：**
1. 查看错误信息
2. 确认所有依赖已安装
3. 确认使用的是 Python 3.12

### 问题：前端报 500 错误

**原因：** 后端服务未启动或出错

**解决：**
1. 检查后端服务是否正在运行
2. 查看后端控制台的错误信息
3. 确认代理端口 10809 正确

## 关键配置

- **Python 版本：** 3.12（必须）
- **代理端口：** 10809（已硬编码）
- **模型：** gemini-2.5-flash
- **SDK：** google-genai v1.0+

## 文件说明

- `api_server.py` - 后端服务主文件
- `INSTALL_DEPS.bat` - 一键安装依赖
- `START_SERVER.bat` - 一键启动服务
- `test_connection.py` - 连接测试脚本
- `find_proxy.py` - 代理端口检测脚本







