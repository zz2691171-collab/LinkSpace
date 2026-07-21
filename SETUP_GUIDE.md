# Gemini API 设置指南

## 🚀 快速开始（3 步）

### 第一步：找到你的代理端口

**在 Windows PowerShell 中运行：**

```powershell
py find_proxy.py
```

这个脚本会自动扫描常见代理端口（7890, 7897, 10809, 1080, 8080 等），并测试哪个可以连接 Google。

**如果找到可用端口，你会看到：**
```
🎉 找到可用的代理端口！
👉 代理地址: http://127.0.0.1:10809
```

**请记下这个端口号！**

### 第二步：修改配置文件

根据第一步找到的端口，修改以下两个文件：

#### 1. 修改 `api_server.py`

找到第 22 行：
```python
PROXY_URL = os.getenv("HTTP_PROXY") or os.getenv("HTTPS_PROXY") or "http://127.0.0.1:7890"
```

将 `7890` 改为你找到的端口，例如：
```python
PROXY_URL = os.getenv("HTTP_PROXY") or os.getenv("HTTPS_PROXY") or "http://127.0.0.1:10809"
```

#### 2. 修改 `test_connection.py`

找到第 14 行：
```python
PROXY_URL = os.getenv("HTTP_PROXY") or os.getenv("HTTPS_PROXY") or "http://127.0.0.1:7890"
```

同样将 `7890` 改为你找到的端口。

### 第三步：测试连接

**在 Windows PowerShell 中运行：**

```powershell
py test_connection.py
```

**如果看到 "✅ 测试成功"，说明配置正确！**

然后可以启动后端服务：
```powershell
py api_server.py
```

## 📋 详细步骤

### 1. 安装依赖

```powershell
pip install -r requirements.txt
```

### 2. 检查安装的库

**在 Windows PowerShell 中：**
```powershell
pip list | findstr google
```

应该看到：
```
google-genai         1.x.x
```

**不应该**看到：
```
google-generativeai  # 这是旧版，需要卸载
```

如果看到旧版，先卸载：
```powershell
pip uninstall google-generativeai
pip install google-genai>=1.0.0
```

### 3. 配置代理端口

#### 方法 1：修改代码（推荐）

按照上面的"第二步"修改 `api_server.py` 和 `test_connection.py`。

#### 方法 2：使用环境变量

在 PowerShell 中设置：
```powershell
$env:HTTP_PROXY="http://127.0.0.1:10809"
$env:HTTPS_PROXY="http://127.0.0.1:10809"
```

### 4. 测试连接

```powershell
py test_connection.py
```

### 5. 启动后端服务

```powershell
py api_server.py
```

### 6. 启动前端

在另一个终端窗口：
```powershell
npm run dev
```

## ❓ 常见问题

### Q: find_proxy.py 找不到可用端口？

**检查：**
1. 你的代理软件（Clash/v2rayN/UU等）是否正在运行？
2. 代理软件是否开启了"允许局域网连接"？
3. 查看代理软件的设置，找到"HTTP 代理端口"或"混合端口"

### Q: test_connection.py 报错 "连接失败"？

**检查：**
1. 代理端口是否正确（运行 `find_proxy.py` 确认）
2. API Key 是否正确
3. 是否安装了正确的库：`pip list | findstr google`

### Q: 如何查看代理软件的端口？

**Clash:**
- 打开 Clash 主界面
- 查看 "Port" 或 "HTTP Port" 设置

**v2rayN:**
- 右键系统托盘图标
- 查看 "参数设置" → "本地监听端口"

**Clash Verge:**
- 打开设置
- 查看 "端口" 设置

### Q: 使用 `py` 还是 `python` 命令？

在 Windows 上，如果 `python` 命令不可用，使用 `py` 命令。

检查方法：
```powershell
py --version
```

如果显示版本号，说明可以使用 `py` 命令。

## 📝 检查清单

- [ ] 运行 `py find_proxy.py` 找到代理端口
- [ ] 修改 `api_server.py` 中的 `PROXY_URL`
- [ ] 修改 `test_connection.py` 中的 `PROXY_URL`
- [ ] 运行 `py test_connection.py` 测试成功
- [ ] 安装正确的库：`pip list | findstr google` 显示 `google-genai`
- [ ] 启动后端：`py api_server.py`
- [ ] 启动前端：`npm run dev`

## 🎯 成功标志

当你看到以下输出时，说明配置成功：

**test_connection.py:**
```
✅ 测试成功！API 返回结果：
连接成功
```

**api_server.py:**
```
🌟 Gemini v1 Proxy 服务器
🌐 代理: http://127.0.0.1:10809
🚀 服务地址: http://localhost:5000
```

**前端：**
- 可以正常发送消息
- AI 可以正常回复
- 没有 500 错误







