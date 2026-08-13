# 蘑菇王国 · 后端镜像
# 只打包 backend/（纯 Node + Express，无需构建步骤，node index.js 即可启动）
FROM node:20-alpine

WORKDIR /app

# 先装依赖，利用镜像层缓存（仅运行时依赖）
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# 复制后端源码
COPY backend/ ./

# 持久化目录：数据 + 相册上传。云平台挂载卷到 /data，
# 由 db.js 通过环境变量 DATA_DIR / UPLOAD_DIR 读取。
ENV DATA_DIR=/data/data
ENV UPLOAD_DIR=/data/uploads
VOLUME ["/data"]

# Railway / Render 都会注入 $PORT；本地未注入时默认 8788
ENV PORT=8788
EXPOSE 8788

CMD ["node", "index.js"]
