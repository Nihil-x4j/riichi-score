# Deployment

本文档面向纯 CPU Linux 云服务器部署，目标配置约为 4 核 CPU。

## 1. 准备代码

上传发布所需文件：

```text
index.html
app.js
styles.css
backend/
docs/
README.md
```

确认模型存在：

```text
backend/models/best.pt
```

训练目录 `ml/` 不需要上传。

## 2. 创建 Python 环境

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
```

安装 CPU 版 PyTorch：

```bash
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
```

安装后端依赖：

```bash
pip install -r backend/requirements.txt
```

## 3. 启动服务

```bash
MAHJONG_DEVICE=cpu WORKERS=1 bash backend/start.sh
```

默认监听：

```text
0.0.0.0:8000
```

访问：

```text
http://服务器IP:8000
```

## 4. systemd 示例

可以创建 `/etc/systemd/system/riichi-score.service`：

```ini
[Unit]
Description=Riichi Score MVP
After=network.target

[Service]
WorkingDirectory=/opt/riichi-score-mvp
Environment=MAHJONG_DEVICE=cpu
Environment=MAHJONG_MODEL_PATH=backend/models/best.pt
Environment=WORKERS=1
ExecStart=/opt/riichi-score-mvp/.venv/bin/uvicorn backend.server:app --host 0.0.0.0 --port 8000 --workers 1
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

启用：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now riichi-score
sudo systemctl status riichi-score
```

## 5. 反向代理

如果需要域名和 HTTPS，可以用 Nginx 反代到本地 8000 端口。

```nginx
server {
    listen 80;
    server_name example.com;

    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

## 6. 性能建议

- 小 CPU 服务器保持 `WORKERS=1`，避免每个 worker 都加载一份模型。
- 如识别较慢，可以降低 `MAHJONG_IMAGE_SIZE`，例如 `512`。
- 如果图片上传较大，前端后续可以先压缩再上传。
