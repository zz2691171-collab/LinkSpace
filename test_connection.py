# test_connection.py
"""
测试 Gemini API 连接性
使用 Google GenAI SDK v1.0+ (google-genai 包)
"""
import os
import sys
from google import genai

# 修复 Windows 控制台编码问题
if sys.platform == 'win32':
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

# ================= 配置区域 =================
# 1. 填入你的 API Key（也可以通过环境变量 GOOGLE_API_KEY 设置）
API_KEY = os.getenv("GOOGLE_API_KEY", "")

# 2. ⚠️ 代理设置 (如果在国内必须配置)
# 🔴 重要：请先运行 find_proxy.py 找到你的真实代理端口，然后修改下面的端口号！
# 常见端口：Clash (7890), Clash Verge (7897), v2rayN (10809), 其他 (1080, 8080)
PROXY_URL = os.getenv("HTTP_PROXY") or os.getenv("HTTPS_PROXY") or "http://127.0.0.1:10809"
if PROXY_URL:
    os.environ['HTTP_PROXY'] = PROXY_URL
    os.environ['HTTPS_PROXY'] = PROXY_URL
# ===========================================

def test_gemini():
    print("=" * 60)
    print("🧪 Gemini API 连接测试 (SDK v1.0+)")
    print("=" * 60)
    print(f"🔑 API Key: {API_KEY[:10]}...")
    print(f"🌐 代理: {PROXY_URL}")
    print(f"📦 SDK: google-genai v1.0+")
    
    # 初始化 Client (v1.0 SDK)
    print(f"\n⚙️  初始化 Gemini Client...")
    client = genai.Client(api_key=API_KEY)

    print("\n🚀 开始尝试连接 Google Gemini API...")
    try:
        # 使用用户验证过的模型和方法
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents="你好，请回复'连接成功'这四个字。"
        )
        
        print("\n" + "=" * 60)
        print("✅ 测试成功！API 返回结果：")
        print("=" * 60)
        print(response.text)
        print("=" * 60)
        print("\n✅ 连接正常，可以启动后端服务了！")
        return True
    except Exception as e:
        print("\n" + "=" * 60)
        print("❌ 连接失败！")
        print("=" * 60)
        print(f"错误类型: {type(e).__name__}")
        print(f"错误详情: {str(e)}")
        print("\n💡 排查建议：")
        print("1. 检查是否安装了正确的库: pip install google-genai>=1.0.0")
        print("2. 检查代理软件是否正在运行")
        print("3. 确认代理端口是否正确（常见端口：7890, 10809, 8080）")
        print("4. 检查 API Key 是否正确")
        print("5. 确认使用的是 google-genai (不是 google-generativeai)")
        print("=" * 60)
        return False

if __name__ == "__main__":
    success = test_gemini()
    if not success:
        print("\n⚠️  请先修复连接问题，再启动后端服务")
        input("\n按 Enter 退出...")
