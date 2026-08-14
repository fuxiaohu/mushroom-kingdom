#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
智聆口语评测（新版）中转服务（路径 A 验证用）
================================================
设计目标：
- 前端只负责「录音」和「展示评分」，不接触任何腾讯云密钥。
- 本服务用 SecretKey 生成签名、直连腾讯云 WebSocket 评测，把 Go 结构体格式的
  result 解析成 JSON 返回给前端。SecretKey 永远不下发到前端 / APP。

接口：
- GET  /health                      -> {"ok": true}
- POST /api/soe/assess
      body: {"audio": "<base64 pcm>", "ref_text": "apple", "score_coeff": 1.5}
      resp: {"code":0, "word":"apple", "reference":"apple", "accuracy":91.2,
             "score":-0.36, "completion":1.0, "fluency":0.97, "passed": true}

运行（需先装 websocket-client，已装在本项目 venv）：
  server/venv/Scripts/python.exe server/soe_server.py
"""
import json
import time
import base64
import hmac
import hashlib
import random
import uuid
import re

from urllib.parse import quote
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
import websocket  # websocket-client

# ===== 凭证（子账号 fuxiaohu01，已授权 soe:*；从环境变量读取，勿硬编码）=====
APPID = "1465960614"
SECRET_ID = os.environ.get("TENCENT_SECRET_ID", "")
SECRET_KEY = os.environ.get("TENCENT_SECRET_KEY", "")

PORT = 8787
SOE_WS_HOST = "soe.cloud.tencent.com"
ACC_THRESHOLD = 60.0  # 发音准确度 >= 60 分才算及格（用户要求）


# ---------------------------------------------------------------------------
# 1) 生成带签名的 WebSocket URL（签名逻辑已在 verify_soe.py 握手验证通过）
# ---------------------------------------------------------------------------
def build_ws_url(ref_text: str, score_coeff: float = 1.5) -> str:
    ts = int(time.time())
    params = {
        "secretid": SECRET_ID,
        "timestamp": ts,
        "expired": ts + 3600,
        "nonce": random.randint(10000, 99999999),
        "server_engine_type": "16k_en",   # 英文标准版
        "voice_id": str(uuid.uuid4()),
        "voice_format": 0,                # 0 = pcm
        "eval_mode": 0,                   # 0 = 单词模式
        "score_coeff": score_coeff,
        "ref_text": ref_text,
        "text_mode": 0,
        "rec_mode": 1,                     # 1 = 录音识别：一次性发送音频
    }
    keys = sorted(params.keys())
    # 签名原文：不含协议头，参数按字典序，值不编码
    base = SOE_WS_HOST + "/soe/api/" + APPID + "?" + "&".join(f"{k}={params[k]}" for k in keys)
    sig = base64.b64encode(
        hmac.new(SECRET_KEY.encode(), base.encode(), hashlib.sha1).digest()
    ).decode()
    # 实际请求：key 与 value 都要 urlencode，signature 更要编码（+/= 都要编）
    query = "&".join(f"{quote(str(k))}={quote(str(params[k]))}" for k in keys)
    return "wss://" + SOE_WS_HOST + "/soe/api/" + APPID + "?" + query + "&signature=" + quote(sig)


# ---------------------------------------------------------------------------
# 2) 解析腾讯云返回的 Go 结构体字符串
#    形如： {SuggestedScore:-0.36 PronAccuracy:-1 Words:[{Mbtm:760 ... Word:apple ...}] SentenceId:0 ...}
# ---------------------------------------------------------------------------
def parse_struct_string(s: str):
    s = s.strip()
    i = 0
    n = len(s)

    def ws():
        nonlocal i
        while i < n and s[i] in " \t\r\n":
            i += 1

    def parse_value():
        nonlocal i
        ws()
        if i >= n:
            return ""
        c = s[i]
        if c == "{":
            return parse_struct()
        if c == "[":
            return parse_array()
        # 读到空格 / 分隔符为止
        j = i
        while j < n and s[j] not in " \t\r\n}]":
            j += 1
        val = s[i:j]
        i = j
        if val == "":
            return ""
        # 尝试数值
        try:
            if "." in val or "e" in val.lower():
                return float(val)
            return int(val)
        except ValueError:
            return val

    def parse_struct():
        nonlocal i
        assert s[i] == "{"
        i += 1
        d: dict = {}
        while True:
            ws()
            if i < n and s[i] == "}":
                i += 1
                return d
            # key
            j = i
            while j < n and s[j] not in " :\t\r\n}":
                j += 1
            key = s[i:j]
            # 跳过空白，期待 ':'
            while j < n and s[j] == " ":
                j += 1
            if j < n and s[j] == ":":
                j += 1
            i = j
            d[key] = parse_value()

    def parse_array():
        nonlocal i
        assert s[i] == "["
        i += 1
        arr: list = []
        while True:
            ws()
            if i < n and s[i] == "]":
                i += 1
                return arr
            arr.append(parse_value())

    try:
        return parse_struct()
    except Exception:
        return {}


# ---------------------------------------------------------------------------
# 3) 调用评测：发送二进制音频 + 结束帧，收集最终结果
# ---------------------------------------------------------------------------
def assess(audio_bytes: bytes, ref_text: str, score_coeff: float = 1.5, timeout: int = 20) -> dict:
    url = build_ws_url(ref_text, score_coeff)
    print(f"[SOE] 评测请求: ref_text={ref_text}, audio_len={len(audio_bytes)}bytes, timeout={timeout}s")
    ws = websocket.create_connection(url, timeout=timeout)
    try:
        # 录音识别模式：一次性把整段 pcm 作为单个二进制帧发送
        ws.send(audio_bytes, opcode=websocket.ABNF.OPCODE_BINARY)
        # 通知后台音频发送完毕
        ws.send(json.dumps({"type": "end"}))

        last_result = None
        while True:
            msg = ws.recv()
            obj = json.loads(msg)
            code = obj.get("code", 0)
            if code != 0:
                print(f"[SOE] 腾讯云返回错误: code={code} message={obj.get('message', '')}")
                return {"code": code, "message": obj.get("message", "")}
            if obj.get("result"):
                last_result = obj["result"]
            if obj.get("final") == 1:
                break
        result = _build_result(last_result, ref_text)
        print(f"[SOE] 评测结果: word={result.get('word')!r} accuracy={result.get('accuracy')} passed={result.get('passed')}")
        return result
    finally:
        try:
            ws.close()
        except Exception:
            pass


import re


def _norm(s: str) -> str:
    return re.sub(r"[^a-z]", "", (s or "").lower())


def _get(d: dict, *names):
    """大小写不敏感地取字段（腾讯返回可能是 Word 也可能是 word）"""
    if not isinstance(d, dict):
        return None
    low = {k.lower(): v for k, v in d.items()}
    for n in names:
        if n.lower() in low:
            return low[n.lower()]
    return None


def _build_result(result, ref_text: str) -> dict:
    if not result:
        return {
            "code": 0, "word": "", "reference": ref_text,
            "accuracy": 0, "score": 0, "completion": 0, "fluency": 0, "passed": False,
        }
    # 部分模式 result 为 Go 结构体字符串；新版也可能直接返回 JSON 对象
    if isinstance(result, str):
        d = parse_struct_string(result)
    elif isinstance(result, dict):
        d = result
    else:
        d = {}
    words = _get(d, "Words")
    if not isinstance(words, list):
        words = []
    w = words[0] if words else {}
    word = _get(w, "Word") or ""
    ref = _get(w, "ReferenceWord") or ref_text
    acc = _get(w, "PronAccuracy")
    if acc is None or acc == -1:
        acc = _get(d, "PronAccuracy") or 0
    score = _get(d, "SuggestedScore") or 0
    completion = _get(d, "PronCompletion") or 0
    fluency = _get(d, "PronFluency") or 0

    # 判定：发音准确度达到阈值才算读对（口语评测的 Word 字段永远返回参考词本身，
    # 不能用它做"是否读对"的判定，必须用 PronAccuracy）
    acc_val = float(acc) if acc is not None else 0
    passed = acc_val >= ACC_THRESHOLD and _norm(ref_text) != ""
    return {
        "code": 0,
        "word": word,
        "reference": ref,
        "accuracy": round(float(acc), 1),
        "score": round(float(score), 2),
        "completion": round(float(completion), 3),
        "fluency": round(float(fluency), 3),
        "passed": bool(passed),
    }


# ---------------------------------------------------------------------------
# 4) HTTP 服务（含 CORS，便于 Vite 前端 localhost:5173 跨域调用）
# ---------------------------------------------------------------------------
class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def log_message(self, fmt, *args):  # 精简日志
        pass

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path.startswith("/health"):
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(('{"ok":true,"acc_threshold":%s}' % ACC_THRESHOLD).encode("utf-8"))
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        if not self.path.startswith("/api/soe/assess"):
            self.send_response(404)
            self.end_headers()
            return
        try:
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length) or b"{}")
            audio = base64.b64decode(body.get("audio", ""))
            ref_text = body.get("ref_text", "")
            score_coeff = float(body.get("score_coeff", 1.5))
            print(f"[HTTP] POST /api/soe/assess: ref_text={ref_text!r}, audio_b64_len={len(body.get('audio', ''))}, pcm_len={len(audio)}")
            if not audio or not ref_text:
                raise ValueError("audio 和 ref_text 不能为空")
            res = assess(audio, ref_text, score_coeff)
        except Exception as e:
            print(f"[HTTP] 错误: {e}")
            res = {"code": -1, "message": str(e)}
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.end_headers()
        self.wfile.write(json.dumps(res, ensure_ascii=False).encode("utf-8"))


if __name__ == "__main__":
    print(f"SOE 中转服务已启动: http://0.0.0.0:{PORT}")
    print("前端调用: POST /api/soe/assess  { audio: base64pcm, ref_text: 单词 }")
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
