# 手写 TC3-HMAC-SHA256 签名，调 cam.GetUserAppId 查询真实 AppID
import hashlib, hmac, json, time, os
from urllib import request

SECRET_ID = os.environ.get("TENCENT_SECRET_ID", "")
SECRET_KEY = os.environ.get("TENCENT_SECRET_KEY", "")

service = "cam"
host = "cam.tencentcloudapi.com"
region = "ap-guangzhou"
action = "GetUserAppId"
version = "2019-01-16"
payload = "{}"

def _sign(key, msg):
    return hmac.new(key, msg.encode(), hashlib.sha256).digest()

t = int(time.time())
date = time.strftime("%Y-%m-%d", time.gmtime(t))
ct = "application/json; charset=utf-8"
canonical_headers = f"content-type:{ct}\nhost:{host}\nx-tc-action:{action.lower()}\n"
signed_headers = "content-type;host;x-tc-action"
hashed_payload = hashlib.sha256(payload.encode()).hexdigest()
canonical_request = f"POST\n/\n\n{canonical_headers}\n{signed_headers}\n{hashed_payload}"
credential_scope = f"{date}/{service}/tc3_request"
hashed_canonical = hashlib.sha256(canonical_request.encode()).hexdigest()
string_to_sign = f"TC3-HMAC-SHA256\n{t}\n{credential_scope}\n{hashed_canonical}"
secret_date = _sign(("TC3" + SECRET_KEY).encode(), date)
secret_service = _sign(secret_date, service)
secret_signing = _sign(secret_service, "tc3_request")
signature = hmac.new(secret_signing, string_to_sign.encode(), hashlib.sha256).hexdigest()
authorization = (f"TC3-HMAC-SHA256 Credential={SECRET_ID}/{credential_scope}, "
                 f"SignedHeaders={signed_headers}, Signature={signature}")

req = request.Request("https://" + host, data=payload.encode(), method="POST")
for k, v in {
    "Content-Type": ct, "Host": host, "X-TC-Action": action, "X-TC-Version": version,
    "X-TC-Timestamp": str(t), "X-TC-Region": region, "Authorization": authorization,
}.items():
    req.add_header(k, v)

try:
    resp = request.urlopen(req, timeout=15)
    print(resp.read().decode())
except Exception as e:
    body = getattr(e, "read", lambda: b"")()
    print("ERROR:", repr(e), body.decode() if body else "")
