# Backend

FastAPI 后端负责两件事：

- 托管当前静态前端页面。
- 接收图片并使用 YOLO11n 模型识别麻将牌。

默认设计目标是 4 核 CPU Linux 云服务器，因此推理设备默认是 `cpu`，并且建议单 worker 运行，避免重复加载模型。

## 本地启动

```powershell
.\backend\start.ps1
```

或：

```powershell
D:\Anaconda3\envs\riichi-vision\python.exe -m uvicorn backend.server:app --host 127.0.0.1 --port 8000
```

打开 `http://127.0.0.1:8000`。

## Linux 启动

```bash
bash backend/start.sh
```

默认监听：

```text
0.0.0.0:8000
```

可以通过环境变量调整：

```bash
HOST=127.0.0.1 PORT=8080 WORKERS=1 bash backend/start.sh
```

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `MAHJONG_MODEL_PATH` | `backend/models/best.pt` | YOLO 权重路径 |
| `MAHJONG_DEVICE` | `cpu` | 推理设备，小服务器建议保持 CPU |
| `MAHJONG_IMAGE_SIZE` | `640` | YOLO 推理尺寸 |
| `MAHJONG_CONFIDENCE` | `0.25` | 检测置信度阈值 |
| `HOST` | Linux `0.0.0.0` / Windows `127.0.0.1` | 启动脚本监听地址 |
| `PORT` | `8000` | 端口 |
| `WORKERS` | `1` | worker 数，小 CPU 服务器建议为 1 |

## 依赖安装

CPU 部署建议：

```bash
python -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r backend/requirements.txt
```

## 主要文件

- `server.py`：FastAPI 路由、静态文件托管、上传校验。
- `config.py`：项目根目录、默认模型路径和推理参数。
- `recognition.py`：模型加载、EXIF 矫正、YOLO 推理、结果排序。
- `models/best.pt`：当前发布模型。
