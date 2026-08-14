# 智聆口语评测（新版）握手验证：确认密钥有效 + 服务已开通
import json, time, base64, hmac, hashlib, random, uuid
from urllib.parse import quote
import os
import websocket  # websocket-client

APPID = "1465960614"
SECRET_ID = os.environ.get("TENCENT_SECRET_ID", "")
SECRET_KEY = os.environ.get("TENCENT_SECRET_KEY", "")

def build_url(ref_text="hello"):
    ts = int(time.time())
    params = {
        "secretid": SECRET_ID,
        "timestamp": ts,
        "expired": ts + 3600,
        "nonce": random.randint(10000, 99999999),
        "server_engine_type": "16k_en",   # 英文
        "voice_id": str(uuid.uuid4()),
        "voice_format": 0,                # pcm
        "eval_mode": 0,                   # 单词模式
        "score_coeff": 1.5,
        "ref_text": ref_text,
        "text_mode": 0,
        "rec_mode": 1,                    # 录音识别模式：一次性发送
    }
    keys = sorted(params.keys())
    base = "soe.cloud.tencent.com/soe/api/" + APPID + "?" + "&".join(f"{k}={params[k]}" for k in keys)
    sig = base64.b64encode(hmac.new(SECRET_KEY.encode(), base.encode(), hashlib.sha1).digest()).decode()
    query = "&".join(f"{quote(str(k))}={quote(str(params[k]))}" for k in keys)
    return "wss://soe.cloud.tencent.com/soe/api/" + APPID + "?" + query + "&signature=" + quote(sig)

if __name__ == "__main__":
    url = build_url()
    print("connecting to soe ...")
    try:
        ws = websocket.create_connection(url, timeout=15)
        print("HANDSHAKE RESP:", ws.recv())
        ws.close()
        print("OK: 握手成功（code=0 表示密钥有效且服务已开通）")
    except Exception as e:
        print("ERROR:", repr(e))
