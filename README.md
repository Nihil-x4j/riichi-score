# Riichi Score MVP

日麻拍照算点 MVP：前端负责图片上传、牌面确认、手牌编辑和实时计分；后端使用 YOLO11n 在 CPU 上识别麻将牌。

当前仓库整理目标是前后端可部署版本。训练数据、训练脚本和实验产物仍保留在本机 `ml/` 目录中，但默认通过 `.gitignore` 排除，不作为 GitHub 发布内容。

## 功能

- 上传或拍摄手牌图片，调用本地后端识别牌面。
- 识别结果自动填入手牌编辑区，并显示上传图缩略图便于人工核对。
- 支持手牌排序、删除、补牌、胡牌标记、副露标记和指示牌录入。
- 实时预览日麻役种、番符、点数和总收入。
- 计算按钮弹出更完整的计分明细。
- 后端默认 CPU 推理，适合 4 核左右的轻量云服务器部署。

## 快速启动

推荐使用已有的 `riichi-vision` 环境：

```powershell
D:\Anaconda3\envs\riichi-vision\python.exe -m uvicorn backend.server:app --host 127.0.0.1 --port 8000
```

然后打开：

```text
http://127.0.0.1:8000
```

也可以使用脚本：

```powershell
.\backend\start.ps1
```

Linux：

```bash
bash backend/start.sh
```

## 后端依赖

Linux CPU 部署建议先安装 CPU 版 PyTorch，再安装后端依赖：

```bash
python -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r backend/requirements.txt
```

## 模型

默认模型路径：

```text
backend/models/best.pt
```

可以用环境变量覆盖：

```bash
MAHJONG_MODEL_PATH=/path/to/best.pt MAHJONG_DEVICE=cpu bash backend/start.sh
```

模型类别名已经和前端牌码对齐：

- 万子：`1m` 到 `9m`，赤五为 `0m`
- 筒子：`1p` 到 `9p`，赤五为 `0p`
- 索子：`1s` 到 `9s`，赤五为 `0s`
- 字牌：`1z` 到 `7z`

## 项目结构

```text
.
├── index.html
├── app.js
├── styles.css
├── backend/
│   ├── server.py
│   ├── recognition.py
│   ├── requirements.txt
│   ├── start.ps1
│   ├── start.sh
│   └── models/
│       └── best.pt
├── docs/
│   ├── api.md
│   ├── deployment.md
│   ├── frontend-usage.md
│   ├── project-structure.md
│   ├── mahjong-datasets.md
│   └── vision-backend-plan.md
└── ml/
    └── local training workspace, ignored by git
```

更多说明见 `docs/`。

## API

- `GET /api/health`
- `POST /api/recognize`

详见 [docs/api.md](docs/api.md)。

## 注意

这是 MVP 版本。图片识别结果需要人工核对，尤其是拍摄角度、光照、遮挡、非标准摆放较明显的图片。计分逻辑覆盖常见日麻规则，后续仍可以继续扩展地区规则和更完整的役满细分。
