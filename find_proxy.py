"""
自动检测本地代理端口
扫描常见代理端口，找到可用的代理服务
"""
import socket
import requests
import os
import sys

# 修复 Windows 控制台编码问题
if sys.platform == 'win32':
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

# 常见代理端口列表
COMMON_PORTS = [7890, 7897, 10809, 1080, 8080, 8888, 33210, 50645]

def check_port(port):
    """检测本地端口是否开启"""
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.settimeout(1)
    result = sock.connect_ex(('127.0.0.1', port))
    sock.close()
    return result == 0

def test_google_connect(port):
    """通过该端口尝试访问 Google"""
    proxy_url = f"http://127.0.0.1:{port}"
    print(f"🕵️  发现开放端口: {port}，正在测试连接 Google...")
    try:
        proxies = {"http": proxy_url, "https": proxy_url}
        resp = requests.get("https://www.google.com", proxies=proxies, timeout=5)
        if resp.status_code == 200:
            print(f"✅ 成功！真正的代理端口是: {port}")
            return True
    except Exception as e:
        print(f"❌ 端口 {port} 开放但无法连接 Google (可能是局域网端口或非代理端口)")
    return False

def main():
    print("=" * 60)
    print("🔍 正在扫描本地常见代理端口...")
    print("=" * 60)
    found_working_proxy = False
    
    for port in COMMON_PORTS:
        print(f"🔎 检查端口 {port}...", end=" ")
        if check_port(port):
            print("✅ 端口开放")
            if test_google_connect(port):
                print("\n" + "=" * 60)
                print(f"🎉 找到可用的代理端口！")
                print("=" * 60)
                print(f"👉 代理地址: http://127.0.0.1:{port}")
                print("\n📝 请执行以下操作：")
                print(f"   1. 打开 api_server.py")
                print(f"   2. 找到 PROXY_URL = \"http://127.0.0.1:7890\"")
                print(f"   3. 修改为: PROXY_URL = \"http://127.0.0.1:{port}\"")
                print(f"   4. 同样修改 test_connection.py 中的 PROXY_URL")
                print("=" * 60 + "\n")
                found_working_proxy = True
                break
        else:
            print("❌ 端口未开放")
    
    if not found_working_proxy:
        print("\n" + "=" * 60)
        print("❌ 未找到可用的代理端口！")
        print("=" * 60)
        print("请检查：")
        print("1. 你的魔法软件（Clash/v2rayN/UU等）是否开启？")
        print("2. 软件设置里是否开启了'允许局域网'或查看'HTTP代理端口'是多少？")
        print("3. 防火墙是否阻止了连接？")
        print("=" * 60)

if __name__ == "__main__":
    main()
    try:
        input("\n按 Enter 退出...")
    except EOFError:
        pass  # 非交互模式下忽略

