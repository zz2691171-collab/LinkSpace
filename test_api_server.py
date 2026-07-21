"""
测试 Gemini API 服务器
验证 System Prompt 和消息格式转换是否正确
"""
import requests
import json

BASE_URL = "http://localhost:5000/api/gemini"

# 测试非流式请求
def test_non_stream():
    print("=" * 60)
    print("=== 测试非流式请求 ===")
    print("=" * 60)
    
    payload = {
        "model": "gemini-1.5-flash",
        "messages": [
            {"role": "system", "content": "你是一个专业的助手，请用中文回答。"},
            {"role": "user", "content": "你好，请简单介绍一下你自己"}
        ],
        "temperature": 0.7,
        "top_p": 0.9,
        "stream": False
    }
    
    try:
        print(f"📤 发送请求到: {BASE_URL}")
        print(f"📋 消息数量: {len(payload['messages'])}")
        
        response = requests.post(BASE_URL, json=payload, timeout=30)
        print(f"📥 状态码: {response.status_code}")
        
        if response.status_code == 200:
            data = response.json()
            print(f"✅ 响应成功")
            print(f"📝 回复内容: {data.get('choices', [{}])[0].get('message', {}).get('content', 'N/A')}")
        else:
            print(f"❌ 错误响应: {response.text}")
    except Exception as e:
        print(f"❌ 异常: {e}")

# 测试流式请求
def test_stream():
    print("\n" + "=" * 60)
    print("=== 测试流式请求 ===")
    print("=" * 60)
    
    payload = {
        "model": "gemini-1.5-flash",
        "messages": [
            {"role": "system", "content": "你是一个专业的助手，请用中文回答。"},
            {"role": "user", "content": "请用一句话介绍你自己"}
        ],
        "temperature": 0.7,
        "top_p": 0.9,
        "stream": True
    }
    
    try:
        print(f"📤 发送流式请求到: {BASE_URL}")
        print(f"📋 消息数量: {len(payload['messages'])}")
        
        response = requests.post(BASE_URL, json=payload, stream=True, timeout=30)
        print(f"📥 状态码: {response.status_code}")
        
        if response.status_code == 200:
            print("✅ 流式响应开始:")
            print("-" * 60)
            full_content = ""
            
            for line in response.iter_lines():
                if line:
                    line_str = line.decode('utf-8')
                    if line_str.startswith('data: '):
                        data_str = line_str[6:]
                        if data_str == '[DONE]':
                            print("\n" + "-" * 60)
                            print("✅ 流式响应完成")
                            print(f"📝 完整内容: {full_content}")
                            break
                        try:
                            data = json.loads(data_str)
                            if 'error' in data:
                                print(f"\n❌ 错误: {data['error']}")
                                break
                            if 'choices' in data and len(data['choices']) > 0:
                                content = data['choices'][0].get('delta', {}).get('content', '')
                                if content:
                                    print(content, end='', flush=True)
                                    full_content += content
                        except json.JSONDecodeError:
                            print(f"\n⚠️ JSON 解析失败: {data_str[:50]}")
        else:
            print(f"❌ 错误响应: {response.text}")
    except Exception as e:
        print(f"❌ 异常: {e}")

# 测试多轮对话
def test_multi_turn():
    print("\n" + "=" * 60)
    print("=== 测试多轮对话 ===")
    print("=" * 60)
    
    payload = {
        "model": "gemini-1.5-flash",
        "messages": [
            {"role": "system", "content": "你是一个专业的助手，请用中文回答。"},
            {"role": "user", "content": "我的名字是张三"},
            {"role": "assistant", "content": "你好，张三！很高兴认识你。"},
            {"role": "user", "content": "你还记得我的名字吗？"}
        ],
        "temperature": 0.7,
        "top_p": 0.9,
        "stream": False
    }
    
    try:
        print(f"📤 发送多轮对话请求")
        print(f"📋 消息数量: {len(payload['messages'])}")
        
        response = requests.post(BASE_URL, json=payload, timeout=30)
        print(f"📥 状态码: {response.status_code}")
        
        if response.status_code == 200:
            data = response.json()
            print(f"✅ 响应成功")
            print(f"📝 回复内容: {data.get('choices', [{}])[0].get('message', {}).get('content', 'N/A')}")
        else:
            print(f"❌ 错误响应: {response.text}")
    except Exception as e:
        print(f"❌ 异常: {e}")

if __name__ == '__main__':
    print("\n🧪 Gemini API 服务器测试")
    print("确保后端服务已启动 (python api_server.py)")
    print("按 Enter 继续...")
    input()
    
    test_non_stream()
    test_stream()
    test_multi_turn()
    
    print("\n" + "=" * 60)
    print("✅ 所有测试完成")
    print("=" * 60)
