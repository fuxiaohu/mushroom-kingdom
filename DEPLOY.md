# 蘑菇王国 · 后端上云部署指引

目标：把后端部署到 **7×24 小时在线** 的主机（Railway 或 Render），拿到**固定域名**，再把地址烘焙进 APK，实现「电脑关机、手机也能用」。

已准备好的文件：
- `Dockerfile` —— 只打包 `backend/`，`node index.js` 启动，监听 `$PORT`，数据走 `/data` 卷
- `.dockerignore` —— 避免把 node_modules / 数据 / 大目录打进镜像
- `railway.json` —— Railway 构建与启动配置
- `render.yaml` —— Render 蓝图（Web Service + 持久磁盘）

> 关键改动：`backend/db.js` 已支持 `DATA_DIR` / `UPLOAD_DIR` 环境变量，未设置时回退到仓库内目录（本地开发不受影响）。

---

## 〇、部署前必看（两个会让你踩坑的点）

1. **必须挂持久卷，否则数据会丢。**
   云平台容器每次重启/重新部署，文件系统都会被重置。账号、聊天、相册都存在 `backend/data` 和 `backend/uploads`。
   解决办法：把平台提供的「卷 / 磁盘」挂到容器的 `/data`（Dockerfile 已把 `DATA_DIR`/`UPLOAD_DIR` 指向 `/data`）。不挂卷 = 一重启全没。

2. **必须设置一个固定的 `JWT_SECRET`。**
   登录 token 用 `JWT_SECRET` 签名。如果每次部署都换密钥，已登录的用户会被全部踢下线。
   解决办法：在平台环境变量里**手动填一个固定字符串**（如一段随机乱码），不要依赖「自动生成」。

---

## 一、Railway（推荐，约 $5/月 Hobby，永远在线 + 支持卷）

> Railway 已取消免费额度，但 Hobby 计划（$5/月，含 $5 额度）最稳：容器常驻、可挂卷。

1. 注册并登录 https://railway.app （可用 GitHub 账号）。
2. 新建 Project → **Deploy from GitHub repo** → 选本仓库（先把代码 `git push` 到 GitHub）。
3. 项目里 Add Service → 选你的仓库。Railway 检测到 `railway.json` + `Dockerfile` 会自动用 Docker 构建。
4. 进入该 Service → **Variables** 添加：
   - `JWT_SECRET` = 一段你自己定的随机字符串（例如 `openssl rand -hex 32` 的结果）
   - `PORT` = `8788`（其实 Railway 会自动注入，写上更稳）
5. **挂持久卷**：Service → **Volumes** → Create Volume，Mount Path 填 `/data`，大小 1 GB。
6. 部署完成后，Railway 会分配一个域名，形如 `mushroom-kingdom.up.railway.app`（在 Settings → Domains 可看到，也能绑定自定义域名）。
7. 验证：浏览器打开 `https://你的域名/api/time`，应返回 JSON（含 `now` 时间戳）。

---

## 二、Render（有免费档，但有限制）

> Render 免费 Web Service 会**闲置 15 分钟后休眠**（冷启动约几十秒），且**磁盘默认临时**（重启丢失），持久磁盘是付费项（约 $0.25/GB·月）。
> 想要「关机也能随时用」建议至少开通持久磁盘；能接受偶尔冷启动则免费档也能跑。

1. 注册并登录 https://render.com （GitHub 登录）。
2. New → **Blueprint** → 连接 GitHub 仓库（仓库根目录有 `render.yaml`，Render 会自动读取）。
   - 或手动 New → Web Service → 选仓库，Runtime 选 **Docker**。
3. 在 Environment 里设置环境变量：
   - `JWT_SECRET` = 你自己定的随机字符串（**取消勾选 "Generate on deploy"**，用固定值）
   - `PORT` = `8788`
4. **挂持久磁盘**：服务创建后 → **Disks** → Create Disk，Mount Path 填 `/data`，Size 1 GB。
   （`render.yaml` 里已声明 `disks`，蓝图部署会一并创建。）
5. 部署完成后得到地址 `https://mushroom-kingdom.onrender.com`。
6. 验证：浏览器打开 `https://你的地址/api/time`。

---

## 三、拿到固定域名后，烘焙进 APK（最终一步）

拿到域名（如 `xxx.up.railway.app` 或 `xxx.onrender.com`）后：

1. 改本地配置：
   ```
   # mushroom-kingdom/.env.app
   VITE_API_BASE=https://你的域名
   ```
2. 重新打包 APK（已验证可用的命令序列）：
   ```bash
   cd mushroom-kingdom
   export JAVA_HOME="F:/android-build/jdk/jdk-17.0.20+8"
   export ANDROID_SDK_ROOT="F:/android-build/sdk"
   export ANDROID_HOME="F:/android-build/sdk"
   export GRADLE_USER_HOME="F:/android-build/gradle-home"

   # 1) 构建网页资源（注意：本环境有 safe-delete 拦截，先手动清 dist-app）
   rm -rf dist-app
   npm run build:app

   # 2) 同步进 Android（cap sync 在本机被拦截，手动复制）
   rm -rf android/app/src/main/assets/public/assets
   cp -r dist-app/assets android/app/src/main/assets/public/assets
   cp dist-app/index.html dist-app/sw.js dist-app/manifest.webmanifest \
      dist-app/favicon.svg dist-app/icon.svg android/app/src/main/assets/public/

   # 3) 编译 APK
   cd android
   ./gradlew assembleDebug --no-daemon
   ```
   APK 输出：`android/app/build/outputs/apk/debug/app-debug.apk`
3. 安装后**默认直连公网后端**，无需再手填服务器地址；原「设置→服务器地址」仍可在连不上时手动改。

---

## 四、注意事项

- **云端的 `/apk` 下载不可用**：容器里不含 `android/` 构建产物，手机浏览器打开 `域名/apk` 会 404。APK 请通过别的途径分发（直接发文件 / 网盘）。
- **安全**：这是演示后端（验证码直接返回、CORS 全开、数据存本地文件）。上线请至少：设强 `JWT_SECRET`、收紧 CORS 白名单、不要放真实敏感信息。
- **数据备份**：卷挂上后，数据在卷里。可定期用平台「卷快照」或在代码里加导出接口做备份。
