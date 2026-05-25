# Project Structure

当前仓库按“发布可用的前后端 MVP”和“本地训练工作区”分离。

## 发布部分

```text
.
├── index.html
├── app.js
├── styles.css
├── backend/
│   ├── __init__.py
│   ├── config.py
│   ├── server.py
│   ├── recognition.py
│   ├── requirements.txt
│   ├── start.ps1
│   ├── start.sh
│   └── models/
│       └── best.pt
├── docs/
└── README.md
```

这些文件构成 GitHub 发布版本。

## 本地训练工作区

```text
ml/
├── configs/
├── data/
├── models/
├── runs/
└── scripts/
```

训练工作区暂时保留在本机，不物理删除，但默认不上传 GitHub。

原因：

- 原始数据集和处理后数据体积较大。
- 训练 run、TensorBoard 文件和中间权重不适合进入应用发布仓库。
- 后续可以单独拆成训练分支或独立仓库。

## 运行日志

```text
logs/
```

运行日志只用于本地调试，不上传 GitHub。

## 模型文件

发布模型放在：

```text
backend/models/best.pt
```

训练过程中产生的模型仍保留在：

```text
ml/runs/...
```

后端默认读取 `backend/models/best.pt`，也支持通过 `MAHJONG_MODEL_PATH` 覆盖。
