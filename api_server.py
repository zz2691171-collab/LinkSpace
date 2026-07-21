# ==========================================
# 🚨🚨🚨 SSL 修复 - 必须是文件第一行代码！🚨🚨🚨
# ==========================================
import os
import ssl

# 1. 环境变量（必须最先设置）
os.environ['CURL_CA_BUNDLE'] = ''
os.environ['REQUESTS_CA_BUNDLE'] = ''
os.environ['PYTHONHTTPSVERIFY'] = '0'

# 2. 强制修改全局 SSL 上下文
try:
    ssl._create_default_https_context = ssl._create_unverified_context
except AttributeError:
    pass

# 3. 代理配置
PROXY_URL = 'http://127.0.0.1:10809'
os.environ['HTTP_PROXY'] = PROXY_URL
os.environ['HTTPS_PROXY'] = PROXY_URL
os.environ['NO_PROXY'] = 'localhost,127.0.0.1'

# 4. 现在导入 httpx 并 Patch
import httpx

_orig_client_init = httpx.Client.__init__
def _patched_client_init(self, *args, **kwargs):
    kwargs['verify'] = False
    kwargs.setdefault('timeout', 120.0)
    _orig_client_init(self, *args, **kwargs)
httpx.Client.__init__ = _patched_client_init

_orig_async_init = httpx.AsyncClient.__init__
def _patched_async_init(self, *args, **kwargs):
    kwargs['verify'] = False
    kwargs.setdefault('timeout', 120.0)
    _orig_async_init(self, *args, **kwargs)
httpx.AsyncClient.__init__ = _patched_async_init

print("🔓 SSL 验证已全局禁用")

# ==========================================
# 以下是常规导入
# ==========================================
"""
Gemini API 代理服务器
使用 Google GenAI SDK v1.0+ (google-genai 包)
"""
import json
import traceback
import re
import tempfile
import shutil
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from flask import Flask, request, Response, stream_with_context, jsonify
from flask_cors import CORS
import yt_dlp
from serpapi import GoogleSearch

# 禁用 SSL 警告
import urllib3
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

# ==========================================
# SerpApi 配置（全网智能搜索）
# ==========================================
SERPAPI_KEY = os.getenv("SERPAPI_KEY", "")

# ==========================================
# API Key
# ==========================================
# 从环境变量读取 Google API Key（请设置 GOOGLE_API_KEY）
API_KEY = os.getenv("GOOGLE_API_KEY", "")

# 导入 SDK v1.0 (必须在所有 Patch 之后)
from google import genai
from google.genai import types
from google.genai.errors import ServerError, APIError
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type

app = Flask(__name__)
CORS(app)

# 初始化客户端 (SDK v1.0) - 参考你的成功代码
client = genai.Client(api_key=API_KEY)
print(f"✅ 后端服务初始化完成 | 代理: {PROXY_URL} | SDK: google-genai v1.0")

# 重试装饰器：处理 429/503 等临时错误
@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=10),
    retry=retry_if_exception_type((ServerError, APIError)),
    reraise=True
)
def _call_gemini_api(model_name, contents, config, stream=False):
    """调用 Gemini API 的辅助函数（带重试）"""
    if stream:
        return client.models.generate_content_stream(
            model=model_name,
            contents=contents,
            config=config
        )
    else:
        return client.models.generate_content(
            model=model_name,
            contents=contents,
            config=config
        )

@app.route('/api/gemini', methods=['POST'])
def chat_endpoint():
    """处理 Gemini API 请求"""
    try:
        data = request.json
        
        messages = data.get('messages', [])
        stream = data.get('stream', False)
        temperature = data.get('temperature', 0.7)
        top_p = data.get('top_p', 0.9)
        
        # ✅ 优先使用前端传入的 model 参数，如果未提供则默认使用 gemini-2.5-flash
        target_model = data.get('model') or "gemini-2.5-flash"
        
        print(f"\n📨 收到请求: {len(messages)} 条消息 | 流式: {stream} | 模型: {target_model}")
        
        # --- 1. 数据转换逻辑 (OpenAI -> Gemini) ---
        system_instruction = None
        gemini_contents = []
        
        for msg in messages:
            role = msg.get('role')
            content = msg.get('content', '')
            
            if not content:
                continue
                
            if role == 'system':
                # 提取 System Prompt（如果有多个，合并）
                if system_instruction:
                    system_instruction += "\n" + content
                else:
                    system_instruction = content
            elif role == 'user':
                gemini_contents.append(
                    types.Content(
                        role="user",
                        parts=[types.Part.from_text(text=content)]
                    )
                )
            elif role == 'assistant':
                gemini_contents.append(
                    types.Content(
                        role="model",
                        parts=[types.Part.from_text(text=content)]
                    )
                )
        
        print(f"📋 System Instruction: {system_instruction[:50] if system_instruction else 'None'}...")
        print(f"💬 Contents count: {len(gemini_contents)}")
        
        # --- 2. 构建配置 ---
        # 关键点：System Prompt 必须放在 config 里，不能放在 contents 里
        config = types.GenerateContentConfig(
            system_instruction=system_instruction if system_instruction else None,
            temperature=temperature,
            top_p=top_p,
        )
        
        # --- 3. 执行流式调用 ---
        if stream:
            def generate():
                try:
                    print(f"🔄 开始流式生成...")
                    import sys
                    # 使用带重试的 API 调用
                    response_stream = _call_gemini_api(
                        model_name=target_model,
                        contents=gemini_contents,
                        config=config,
                        stream=True
                    )
                    
                    chunk_count = 0
                    for chunk in response_stream:
                        if chunk.text:
                            chunk_count += 1
                            # 包装成前端认识的 SSE 格式
                            sse_data = {
                                "choices": [{
                                    "delta": {"content": chunk.text}
                                }]
                            }
                            sse_line = f"data: {json.dumps(sse_data, ensure_ascii=False)}\n\n"
                            yield sse_line
                            # 强制 flush 输出缓冲区，确保实时传输
                            sys.stdout.flush()
                            # 额外确保 Python 的缓冲区也被 flush
                            sys.stderr.flush()
                    
                    print(f"✅ 流式生成完成，共 {chunk_count} 个 chunk")
                    yield "data: [DONE]\n\n"
                    sys.stdout.flush()
                    sys.stderr.flush()
                except Exception as e:
                    print(f"❌ 流生成过程出错: {e}")
                    traceback.print_exc()
                    yield f"data: {json.dumps({'error': str(e)}, ensure_ascii=False)}\n\n"
            
            return Response(
                stream_with_context(generate()),
                mimetype='text/event-stream',
                headers={
                    'Cache-Control': 'no-cache, no-store, must-revalidate',
                    'Pragma': 'no-cache',
                    'Expires': '0',
                    'Connection': 'keep-alive',
                    'X-Accel-Buffering': 'no',  # 禁用 Nginx 缓冲
                    'X-Content-Type-Options': 'nosniff',
                }
            )
        
        # --- 4. 普通调用 (兜底) ---
        else:
            print(f"🔄 开始非流式生成...")
            response = _call_gemini_api(
                model_name=target_model,
                contents=gemini_contents,
                config=config,
                stream=False
            )
            # ===== DEBUG 探针 =====
            print(f"DEBUG_GEMINI_RAW_OUTPUT: [{response.text[:500] if response.text else 'NULL'}...]")
            print(f"DEBUG_GEMINI_OUTPUT_LENGTH: {len(response.text) if response.text else 0}")
            print(f"✅ 非流式生成完成，长度: {len(response.text)}")
            
            final_response = {
                "choices": [{
                    "message": {
                        "role": "assistant",
                        "content": response.text
                    }
                }]
            }
            print(f"DEBUG_API_FINAL_RESPONSE: {json.dumps(final_response, ensure_ascii=False)[:500]}...")
            return jsonify(final_response)
    
    except Exception as e:
        print(f"\n❌ 接口入口报错: {e}")
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/health', methods=['GET'])
def health_check():
    """健康检查端点"""
    return jsonify({
        "status": "ok",
        "proxy": PROXY_URL,
        "sdk": "google-genai v1.0+",
        "model": "gemini-2.5-flash (默认)",
        "python_version": "3.12"
    })

# ============================================================
# Bilibili 字幕提取 - 瀑布式降级策略 (100% 稳定版)
# ============================================================

def clean_srt_subtitle(content: str) -> str:
    """清洗 SRT 字幕，去除时间轴和序号"""
    # 去除时间轴（00:00:15,000 --> 00:00:18,000）
    content = re.sub(r'\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}', '', content)
    # 去除纯数字行（序号）
    content = re.sub(r'^\d+\s*$', '', content, flags=re.MULTILINE)
    # 去除 HTML 标签
    content = re.sub(r'<[^>]+>', '', content)
    # 合并为连贯文本
    lines = [line.strip() for line in content.split('\n') if line.strip()]
    return ' '.join(lines)


def clean_vtt_subtitle(content: str) -> str:
    """清洗 VTT 字幕"""
    content = re.sub(r'^WEBVTT.*?$', '', content, flags=re.MULTILINE)
    content = re.sub(r'^NOTE.*?$', '', content, flags=re.MULTILINE)
    content = re.sub(r'\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}.*$', '', content, flags=re.MULTILINE)
    content = re.sub(r'^\d+\s*$', '', content, flags=re.MULTILINE)
    content = re.sub(r'<[^>]+>', '', content)
    content = re.sub(r'\{[^}]+\}', '', content)
    lines = [line.strip() for line in content.split('\n') if line.strip()]
    return ' '.join(lines)


def clean_ass_subtitle(content: str) -> str:
    """清洗 ASS 字幕"""
    content = re.sub(r'\[Script Info\].*?\[Events\]', '', content, flags=re.DOTALL)
    content = re.sub(r'Dialogue:.*?,.*?,.*?,.*?,.*?,.*?,.*?,.*?,', '', content)
    content = re.sub(r'\{[^}]+\}', '', content)
    content = re.sub(r'<[^>]+>', '', content)
    lines = [l.strip() for l in content.split('\n') if l.strip()]
    return ' '.join(lines)


def clean_danmaku_xml(content: str) -> str:
    """
    清洗 XML 弹幕，转换为人类可读的评论流
    
    - 提取 <d> 标签内容
    - 去重（连续重复弹幕只保留一条）
    - 过滤无意义弹幕（纯数字、纯符号、过短）
    - 返回精选弹幕文本
    """
    # 提取所有 <d> 标签内容
    danmaku_pattern = r'<d[^>]*>([^<]+)</d>'
    matches = re.findall(danmaku_pattern, content)
    
    if not matches:
        return ""
    
    # 清洗和过滤
    cleaned = []
    prev_text = ""
    
    for text in matches:
        text = text.strip()
        
        # 过滤条件
        if len(text) < 2:  # 太短
            continue
        if text.isdigit():  # 纯数字
            continue
        if re.match(r'^[^\w\u4e00-\u9fff]+$', text):  # 纯符号
            continue
        if text == prev_text:  # 连续重复
            continue
        
        cleaned.append(text)
        prev_text = text
    
    # 去除全局重复（刷屏弹幕）
    from collections import Counter
    counter = Counter(cleaned)
    # 保留出现次数 <= 3 的弹幕，或者取前500条
    unique_danmaku = []
    seen = set()
    for text in cleaned:
        if text not in seen:
            unique_danmaku.append(text)
            seen.add(text)
        if len(unique_danmaku) >= 500:
            break
    
    return ' | '.join(unique_danmaku)


def read_file_safe(filepath: str) -> str:
    """安全读取文件，尝试多种编码"""
    encodings = ['utf-8', 'utf-8-sig', 'gbk', 'gb2312', 'latin-1']
    for enc in encodings:
        try:
            with open(filepath, 'r', encoding=enc) as f:
                return f.read()
        except (UnicodeDecodeError, UnicodeError):
            continue
    # 最后兜底
    with open(filepath, 'r', encoding='utf-8', errors='ignore') as f:
        return f.read()


def scan_and_parse_files(temp_dir: str) -> dict:
    """
    扫描临时目录，按优先级解析文件
    
    优先级 A: SRT/VTT 字幕
    优先级 B: XML 弹幕（转换为可读文本）
    
    Returns:
        {'type': 'subtitle'|'danmaku'|None, 'content': str, 'files': list}
    """
    try:
        all_files = os.listdir(temp_dir)
    except Exception:
        return {'type': None, 'content': '', 'files': []}
    
    print(f"📁 扫描目录: {all_files}")
    
    # 分类文件
    srt_files = [f for f in all_files if f.lower().endswith('.srt')]
    vtt_files = [f for f in all_files if f.lower().endswith('.vtt')]
    ass_files = [f for f in all_files if f.lower().endswith('.ass')]
    xml_files = [f for f in all_files if f.lower().endswith('.xml')]
    
    # ===== 优先级 A: SRT 字幕 =====
    if srt_files:
        # 优先中文
        target = None
        for f in srt_files:
            if any(kw in f.lower() for kw in ['zh', 'cn', 'chinese', 'chs']):
                target = f
                break
        if not target:
            target = srt_files[0]
        
        print(f"✅ 优先级A: 找到 SRT 字幕 {target}")
        content = read_file_safe(os.path.join(temp_dir, target))
        cleaned = clean_srt_subtitle(content)
        if cleaned and len(cleaned) > 10:
            return {'type': 'subtitle', 'content': cleaned, 'files': all_files}
    
    # ===== 优先级 A: VTT 字幕 =====
    if vtt_files:
        target = None
        for f in vtt_files:
            if any(kw in f.lower() for kw in ['zh', 'cn', 'chinese', 'chs']):
                target = f
                break
        if not target:
            target = vtt_files[0]
        
        print(f"✅ 优先级A: 找到 VTT 字幕 {target}")
        content = read_file_safe(os.path.join(temp_dir, target))
        cleaned = clean_vtt_subtitle(content)
        if cleaned and len(cleaned) > 10:
            return {'type': 'subtitle', 'content': cleaned, 'files': all_files}
    
    # ===== 优先级 A: ASS 字幕 =====
    if ass_files:
        target = ass_files[0]
        print(f"✅ 优先级A: 找到 ASS 字幕 {target}")
        content = read_file_safe(os.path.join(temp_dir, target))
        cleaned = clean_ass_subtitle(content)
        if cleaned and len(cleaned) > 10:
            return {'type': 'subtitle', 'content': cleaned, 'files': all_files}
    
    # ===== 优先级 B: XML 弹幕（降级方案）=====
    if xml_files:
        print(f"⚠️ 优先级B: 未找到字幕，尝试解析弹幕 {xml_files[0]}")
        content = read_file_safe(os.path.join(temp_dir, xml_files[0]))
        cleaned = clean_danmaku_xml(content)
        if cleaned and len(cleaned) > 10:
            return {'type': 'danmaku', 'content': cleaned, 'files': all_files}
    
    return {'type': None, 'content': '', 'files': all_files}


def download_with_ytdlp(video_url: str, temp_dir: str, use_cookies: bool = False) -> dict:
    """
    使用 yt-dlp 下载视频信息和字幕
    
    Returns:
        {'success': bool, 'info': dict, 'error': str}
    """
    ydl_opts = {
        'writesubtitles': True,
        'writeautomaticsubs': True,
        'subtitleslangs': ['zh', 'zh-CN', 'zh-Hans', 'en', 'all'],
        'subtitlesformat': 'srt',
        'skip_download': True,
        'outtmpl': os.path.join(temp_dir, '%(id)s.%(ext)s'),
        'quiet': True,
        'no_warnings': True,
    }
    
    if use_cookies:
        ydl_opts['cookiesfrombrowser'] = ('chrome',)
    
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(video_url, download=True)
            return {'success': True, 'info': info, 'error': None}
    except Exception as e:
        return {'success': False, 'info': None, 'error': str(e)}


def get_video_metadata_only(video_url: str) -> dict:
    """
    仅获取视频元数据（不下载任何文件）
    这是终极保底方案，不需要 Cookie
    
    Returns:
        {'title': str, 'description': str}
    """
    ydl_opts = {
        'skip_download': True,
        'quiet': True,
        'no_warnings': True,
        'extract_flat': False,
    }
    
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(video_url, download=False)
            return {
                'title': info.get('title', 'Bilibili 视频'),
                'description': info.get('description', '') or info.get('title', '')
            }
    except Exception as e:
        print(f"⚠️ 元数据获取也失败: {e}")
        return {'title': 'Bilibili 视频', 'description': ''}


@app.route('/api/ingest/bilibili', methods=['POST'])
def ingest_bilibili():
    """
    Bilibili 视频内容提取端点 - 瀑布式降级策略 (100% 稳定版)
    
    接收: { "url": "https://www.bilibili.com/video/..." }
    返回: { "title": "...", "content": "..." }
    
    降级策略:
    - 优先级 A: SRT/VTT 字幕（最精准）
    - 优先级 B: XML 弹幕（转换为评论流）
    - 优先级 C: 视频元数据（标题+简介）
    
    保证: 100% 返回可用数据，绝不返回 500 错误或原始 XML
    """
    # 参数校验
    try:
        data = request.json or {}
    except Exception:
        data = {}
    
    video_url = data.get('url', '').strip()
    if not video_url or 'bilibili.com' not in video_url:
        return jsonify({"error": "无效的 Bilibili URL"}), 400
    
    print(f"\n{'='*60}")
    print(f"📺 Bilibili 内容提取（瀑布式降级）: {video_url}")
    print(f"{'='*60}")
    
    # 创建临时目录
    temp_dir = tempfile.mkdtemp(prefix='bilibili_')
    video_title = "Bilibili 视频"
    video_description = ""
    
    try:
        # ===== 阶段1: 尝试下载（无 Cookie）=====
        print("\n🔄 阶段1: 无 Cookie 模式下载...")
        result = download_with_ytdlp(video_url, temp_dir, use_cookies=False)
        
        if result['success'] and result['info']:
            video_title = result['info'].get('title', video_title)
            video_description = result['info'].get('description', '')
            print(f"📹 标题: {video_title}")
        else:
            error_msg = (result.get('error') or '').lower()
            print(f"⚠️ 阶段1失败: {error_msg[:100]}")
            
            # 检查是否需要登录
            if any(kw in error_msg for kw in ['sign in', 'login', 'cookie', '登录']):
                # ===== 阶段1.5: 尝试带 Cookie =====
                print("\n🔄 阶段1.5: 尝试 Cookie 模式...")
                
                # 清空临时目录
                for f in os.listdir(temp_dir):
                    try:
                        os.remove(os.path.join(temp_dir, f))
                    except:
                        pass
                
                try:
                    result2 = download_with_ytdlp(video_url, temp_dir, use_cookies=True)
                    if result2['success'] and result2['info']:
                        video_title = result2['info'].get('title', video_title)
                        video_description = result2['info'].get('description', '')
                        print(f"📹 标题: {video_title}")
                        result = result2  # 使用新结果
                except Exception as e:
                    print(f"⚠️ Cookie 模式失败（可能 Database locked）: {e}")
                    # 不崩溃，继续降级
        
        # ===== 阶段2: 扫描并解析文件 =====
        print("\n🔄 阶段2: 扫描下载的文件...")
        parsed = scan_and_parse_files(temp_dir)
        
        # ===== 优先级 A: 返回字幕 =====
        if parsed['type'] == 'subtitle' and parsed['content']:
            print(f"✅ 成功: 返回字幕内容 ({len(parsed['content'])} 字符)")
            return jsonify({
                "title": video_title,
                "content": f"【视频字幕】\n\n{parsed['content']}"
            })
        
        # ===== 优先级 B: 返回弹幕 =====
        if parsed['type'] == 'danmaku' and parsed['content']:
            print(f"✅ 降级B: 返回弹幕内容 ({len(parsed['content'])} 字符)")
            return jsonify({
                "title": video_title,
                "content": f"【注意：该视频无CC字幕，以下为精选弹幕评论】\n\n{parsed['content']}"
            })
        
        # ===== 优先级 C: 返回元数据（终极保底）=====
        print("\n🔄 阶段3: 终极保底 - 获取元数据...")
        
        # 如果之前没获取到元数据，再尝试一次
        if not video_description:
            meta = get_video_metadata_only(video_url)
            video_title = meta['title'] or video_title
            video_description = meta['description']
        
        if video_description:
            print(f"✅ 降级C: 返回视频简介 ({len(video_description)} 字符)")
            return jsonify({
                "title": video_title,
                "content": f"【视频简介】\n\n{video_description}"
            })
        
        # ===== 最终兜底：只返回标题 =====
        print(f"⚠️ 最终兜底: 仅返回标题")
        return jsonify({
            "title": video_title,
            "content": f"【视频信息】\n\n视频标题：{video_title}\n\n该视频没有可提取的字幕、弹幕或简介内容。"
        })
    
    except Exception as e:
        # ===== 异常兜底（绝不返回500）=====
        print(f"❌ 发生异常: {e}")
        traceback.print_exc()
        
        # 尝试最后获取标题
        try:
            meta = get_video_metadata_only(video_url)
            return jsonify({
                "title": meta['title'],
                "content": f"【提取受限】\n\n视频标题：{meta['title']}\n\n由于技术限制，无法提取该视频的详细内容。请尝试直接观看视频。"
            })
        except:
            return jsonify({
                "title": "Bilibili 视频",
                "content": "【提取受限】\n\n由于技术限制，无法提取该视频内容。请尝试直接观看视频。"
            })
    
    finally:
        # ===== 强制清理临时目录 =====
        try:
            shutil.rmtree(temp_dir)
            print(f"🧹 已清理: {temp_dir}")
        except Exception as e:
            print(f"⚠️ 清理失败: {e}")


# ==========================================
# 全网智能搜索接口
# ==========================================

def search_web(query: str, num_results: int = 5) -> list:
    """执行 Google 网页搜索"""
    try:
        params = {
            "engine": "google",
            "q": query,
            "api_key": SERPAPI_KEY,
            "num": num_results,
            "hl": "zh-CN",
            "gl": "cn"
        }
        search = GoogleSearch(params)
        results = search.get_dict()
        
        organic_results = results.get("organic_results", [])
        return [
            {
                "title": r.get("title", ""),
                "link": r.get("link", ""),
                "snippet": r.get("snippet", ""),
                "source": "web",
                "thumbnail": r.get("thumbnail")
            }
            for r in organic_results[:num_results]
        ]
    except Exception as e:
        print(f"❌ Web 搜索失败: {e}")
        return []


def search_bilibili(query: str, num_results: int = 3) -> list:
    """通过 Google 搜索 Bilibili 视频（比站内搜更稳定）"""
    try:
        # 使用 site:bilibili.com 限定搜索范围
        bilibili_query = f"{query} site:bilibili.com"
        
        params = {
            "engine": "google",
            "q": bilibili_query,
            "api_key": SERPAPI_KEY,
            "num": num_results * 2,  # 多取一些，因为可能有非视频结果
            "hl": "zh-CN",
            "gl": "cn"
        }
        search = GoogleSearch(params)
        results = search.get_dict()
        
        organic_results = results.get("organic_results", [])
        
        # 过滤出真正的视频链接
        video_results = []
        for r in organic_results:
            link = r.get("link", "")
            # 只保留视频页面链接
            if "/video/BV" in link or "/video/av" in link:
                video_results.append({
                    "title": r.get("title", "").replace(" - 哔哩哔哩", "").strip(),
                    "link": link,
                    "snippet": r.get("snippet", ""),
                    "source": "bilibili",
                    "thumbnail": r.get("thumbnail")
                })
                if len(video_results) >= num_results:
                    break
        
        return video_results
    except Exception as e:
        print(f"❌ Bilibili 搜索失败: {e}")
        return []


@app.route('/api/search', methods=['POST'])
def search_endpoint():
    """
    全网智能搜索接口
    
    参数:
        query: 搜索关键词
        type: "web" | "video" | "mixed" (默认 mixed)
    
    返回:
        { "results": [ { title, link, snippet, source, thumbnail } ] }
    """
    # 检查 API Key
    if not SERPAPI_KEY:
        return jsonify({
            "error": "请在 api_server.py 中配置 SERPAPI_KEY"
        }), 500
    
    try:
        data = request.json or {}
        query = data.get("query", "").strip()
        search_type = data.get("type", "mixed")
        
        if not query:
            return jsonify({"error": "缺少搜索关键词"}), 400
        
        print(f"\n🔍 搜索请求: '{query}' (类型: {search_type})")
        
        results = []
        seen_urls = set()  # 用于去重
        
        if search_type == "web":
            # 仅搜索网页
            results = search_web(query, num_results=5)
            
        elif search_type == "video":
            # 仅搜索 Bilibili 视频
            results = search_bilibili(query, num_results=5)
            
        else:  # mixed（默认）
            # 并行执行两种搜索
            with ThreadPoolExecutor(max_workers=2) as executor:
                web_future = executor.submit(search_web, query, 3)
                video_future = executor.submit(search_bilibili, query, 2)
                
                web_results = web_future.result()
                video_results = video_future.result()
            
            # 聚合结果（Web 在前，Video 在后，去重）
            for r in web_results:
                if r["link"] not in seen_urls:
                    seen_urls.add(r["link"])
                    results.append(r)
            
            for r in video_results:
                if r["link"] not in seen_urls:
                    seen_urls.add(r["link"])
                    results.append(r)
        
        print(f"✅ 搜索完成: 返回 {len(results)} 条结果")
        
        return jsonify({
            "results": results
        })
        
    except Exception as e:
        print(f"❌ 搜索异常: {e}")
        traceback.print_exc()
        return jsonify({
            "error": f"搜索失败: {str(e)}"
        }), 500


# ==========================================
# 内容清洗与增强接口 (解决内容过短问题)
# ==========================================

@app.route('/api/clean-content', methods=['POST'])
def clean_content_endpoint():
    """
    使用 Gemini 清洗和增强网页内容
    
    接收: { "content": "原始内容", "title": "标题", "url": "来源URL" }
    返回: { "content": "清洗后的内容" }
    """
    try:
        data = request.json or {}
        raw_content = data.get('content', '').strip()
        title = data.get('title', '未知标题')
        url = data.get('url', '')
        
        if not raw_content:
            return jsonify({"error": "缺少内容"}), 400
        
        print(f"\n🧹 内容清洗请求: {title[:30]}... (原始长度: {len(raw_content)})")
        
        # 构建强化 Prompt
        system_prompt = """你是一位专业的内容整理专家。你的任务是将原始网页内容整理成结构清晰、易于阅读的文章。

## 输出要求
1. **格式**: 使用 Markdown 格式，包含标题、段落、列表等
2. **长度**: 输出必须至少 300 字，如果原始内容较少，请基于已有信息进行逻辑推演和扩展
3. **结构**: 
   - 开头用 ## 标题
   - 正文分段落叙述
   - 重点用 **粗体** 标记
   - 如有列表信息，使用 - 列表格式

## 关键规则
- 严禁只返回一句话或几个字！
- 如果原始内容是弹幕、评论碎片，请将其整合为连贯的总结
- 保持客观，不要添加虚假信息
- 如果内容实在太少，请明确说明"原始内容有限"，但仍要输出至少 200 字的整理结果"""

        user_prompt = f"""请整理以下网页内容：

**标题**: {title}
**来源**: {url}

**原始内容**:
{raw_content[:8000]}

请输出整理后的 Markdown 格式文章（至少 300 字）："""

        # 调用 Gemini
        config = types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=0.3,
            top_p=0.9,
        )
        
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=[types.Content(
                role="user",
                parts=[types.Part.from_text(text=user_prompt)]
            )],
            config=config
        )
        
        # ===== DEBUG 探针 =====
        print(f"DEBUG_CLEAN_GEMINI_RAW: [{response.text[:300] if response.text else 'NULL'}...]")
        print(f"DEBUG_CLEAN_GEMINI_LENGTH: {len(response.text) if response.text else 0}")
        
        cleaned_content = response.text.strip() if response.text else ""
        
        # 内容长度校验
        if len(cleaned_content) < 100:
            print(f"⚠️ AI 返回内容过短 ({len(cleaned_content)} 字)，使用原始内容")
            cleaned_content = f"## {title}\n\n{raw_content[:2000]}\n\n---\n*原始内容，AI 整理失败*"
        
        print(f"✅ 内容清洗完成: {len(cleaned_content)} 字")
        
        return jsonify({
            "content": cleaned_content
        })
        
    except Exception as e:
        print(f"❌ 内容清洗异常: {e}")
        traceback.print_exc()
        # 返回原始内容作为兜底
        return jsonify({
            "content": f"## {data.get('title', '内容')}\n\n{data.get('content', '')[:2000]}\n\n---\n*内容处理异常，显示原始内容*"
        })


if __name__ == '__main__':
    print("=" * 60)
    print("🚀 Gemini API 代理服务器")
    print("=" * 60)
    print(f"🌐 代理: {PROXY_URL}")
    print(f"📦 SDK: google-genai v1.0+")
    print(f"🤖 模型: gemini-2.5-flash (默认，支持前端指定)")
    print(f"🐍 Python: 3.12")
    print(f"🌍 服务地址: http://localhost:5000")
    print("=" * 60)
    print("🚀 服务正在启动，请勿关闭此窗口...")
    app.run(host='0.0.0.0', port=5000, debug=True)
