# Gemini API 迁移说明

## ⚠️ 重要：使用 Google GenAI SDK v1.0+

**本项目使用 `google-genai` (v1.0+) 库，不是 `google-generativeai` (v0.x)！**

这两个库完全不兼容，API 调用方式完全不同。

### 依赖库

```bash
pip install google-genai>=1.0.0  # ✅ 正确
# pip install google-generativeai  # ❌ 错误，不要使用
```

## 快速开始

### 步骤 1: 安装依赖

```bash
pip install -r requirements.txt
```

**重要**：确保安装的是 `google-genai`，检查方法：
```bash
pip list | grep google
```

应该看到：
```
google-genai         1.x.x
```

**不应该**看到：
```
google-generativeai  # 这是旧版，需要卸载
```

### 步骤 2: 配置代理（中国大陆必须）

1. **查看你的代理软件端口**：
   - Clash: 通常为 `7890`
   - V2Ray: 通常为 `10809`
   - 其他: 查看代理软件的"HTTP 端口"或"混合端口"设置

2. **修改配置文件**：
   - 打开 `api_server.py`
   - 找到 `PROXY_URL = "http://127.0.0.1:7890"`
   - 将 `7890` 改为你的实际代理端口

### 步骤 3: 测试连接

**在启动后端服务之前，先运行连接测试**：

```bash
python test_connection.py
```

如果测试成功，你会看到：
```
✅ 测试成功！API 返回结果：
连接成功
```

### 步骤 4: 启动后端服务

测试通过后，启动后端：

```bash
python api_server.py
```

### 步骤 5: 启动前端

在另一个终端窗口：
```bash
npm run dev
```

## 技术要点

### SDK 版本差异

| 特性 | google-generativeai (v0.x) | google-genai (v1.0+) |
|------|---------------------------|----------------------|
| 导入方式 | `import google.generativeai as genai` | `from google import genai` |
| 初始化 | `genai.configure(api_key=...)` | `genai.Client(api_key=...)` |
| 消息格式 | 字典格式 | `types.Content` 和 `types.Part` |
| 流式调用 | `model.generate_content_stream(...)` | `client.models.generate_content_stream(...)` |
| 模型支持 | gemini-1.5-flash | gemini-2.5-flash |

### 消息格式转换

**前端发送**（OpenAI 格式）：
```json
[
  {"role": "system", "content": "你是一个助手"},
  {"role": "user", "content": "你好"},
  {"role": "assistant", "content": "你好！"}
]
```

**后端转换**（Gemini v1 格式）：
```python
# System Prompt → config.system_instruction
# User/Assistant → types.Content 对象
contents = [
    types.Content(
        role="user",
        parts=[types.Part.from_text(text="你好")]
    ),
    types.Content(
        role="model",
        parts=[types.Part.from_text(text="你好！")]
    )
]
```

### System Prompt 处理

Gemini v1 SDK 支持在 `GenerateContentConfig` 中传递 `system_instruction`：

```python
config = types.GenerateContentConfig(
    system_instruction="你是一个专业的助手",
    temperature=0.7,
    top_p=0.9
)
```

### 代理配置

后端会自动设置代理环境变量：
```python
os.environ['HTTP_PROXY'] = PROXY_URL
os.environ['HTTPS_PROXY'] = PROXY_URL
```

### REST 协议

虽然 v1 SDK 默认使用 REST，但为了确保稳定性，代码中会显式设置代理环境变量。

## 错误排查

### 500 Internal Server Error

1. **检查 SDK 版本**：
   ```bash
   pip list | grep google
   ```
   确保是 `google-genai` 而不是 `google-generativeai`

2. **先运行连接测试**：
   ```bash
   python test_connection.py
   ```

3. **查看后端控制台**：
   - 后端会打印详细的错误信息和堆栈跟踪
   - 检查是否有 `AttributeError` 或 `ModuleNotFoundError`

4. **检查代理配置**：
   - 确认代理软件正在运行
   - 确认端口号正确
   - 尝试在浏览器访问 `https://generativeai.google.com` 确认代理生效

### 常见错误

**错误：`ModuleNotFoundError: No module named 'google.genai'`**
- 原因：安装了错误的库
- 解决：
  ```bash
  pip uninstall google-generativeai
  pip install google-genai>=1.0.0
  ```

**错误：`AttributeError: 'Client' object has no attribute 'models'`**
- 原因：SDK 版本不对或导入方式错误
- 解决：确保使用 `from google import genai` 和 `genai.Client`

**错误：`Connection refused` 或 `WinError 10061`**
- 原因：无法连接到 Google 服务器
- 解决：
  1. 检查代理是否运行
  2. 修改 `PROXY_URL` 为正确的端口
  3. 运行 `test_connection.py` 验证

**错误：`Invalid model name: gemini-2.5-flash`**
- 原因：使用了旧版 SDK
- 解决：升级到 `google-genai>=1.0.0`

## 环境变量配置（可选）

你可以通过环境变量配置，而不是修改代码：

```bash
# Windows
set GOOGLE_API_KEY=your_api_key
set HTTP_PROXY=http://127.0.0.1:7890
set HTTPS_PROXY=http://127.0.0.1:7890

# Linux/Mac
export GOOGLE_API_KEY=your_api_key
export HTTP_PROXY=http://127.0.0.1:7890
export HTTPS_PROXY=http://127.0.0.1:7890
```

## 健康检查

后端提供了健康检查端点：

```bash
curl http://localhost:5000/health
```

返回：
```json
{
  "status": "ok",
  "proxy": "http://127.0.0.1:7890",
  "sdk": "google-genai v1.0+",
  "model": "gemini-2.5-flash"
}
```

## 注意事项

- **必须使用正确的 SDK**：`google-genai` (v1.0+)，不是 `google-generativeai`
- **必须配置代理**：在中国大陆，不配置代理无法连接 Google API
- **先测试再启动**：建议先运行 `test_connection.py` 确认连接正常
- **查看日志**：后端会打印详细的请求和错误信息，便于排查问题
- **模型版本**：使用 `gemini-2.5-flash`（需要 v1.0+ SDK 支持）
