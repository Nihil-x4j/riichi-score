# API

后端默认地址：

```text
http://127.0.0.1:8000
```

## GET /api/health

检查服务和模型路径。

响应示例：

```json
{
  "ok": true,
  "device": "cpu",
  "modelPath": "D:\\Codes\\riichi-score-mvp\\backend\\models\\best.pt",
  "modelExists": true
}
```

字段说明：

| 字段 | 说明 |
| --- | --- |
| `ok` | 服务是否正常返回 |
| `device` | 当前推理设备 |
| `modelPath` | 实际加载的模型路径 |
| `modelExists` | 模型文件是否存在 |

## POST /api/recognize

上传图片并识别麻将牌。

请求类型：

```text
multipart/form-data
```

参数：

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `file` | file | 必填 | 图片文件 |
| `conf` | number | `0.25` | YOLO 检测置信度阈值 |
| `imgsz` | number | `640` | 推理图片尺寸 |
| `max_tiles` | number | `14` | 写入 `hand` 的最大牌数 |

curl 示例：

```bash
curl -X POST http://127.0.0.1:8000/api/recognize \
  -F "file=@example.jpg"
```

响应示例：

```json
{
  "ok": true,
  "hand": ["2m", "3m", "4m"],
  "detections": [
    {
      "tile": "2m",
      "confidence": 0.9821,
      "bbox": [12.3, 45.6, 78.9, 120.1],
      "center": { "x": 45.6, "y": 82.8 }
    }
  ],
  "image": {
    "width": 1280,
    "height": 720
  },
  "model": {
    "path": ".../backend/models/best.pt",
    "device": "cpu",
    "confidence": 0.25,
    "imageSize": 640
  }
}
```

说明：

- `hand` 按检测框中心点从左到右排序，前端直接用它填入手牌区。
- `detections` 保留全部检测结果，便于后续可视化或调试。
- 类别名已经使用项目牌码，不需要前端二次映射。
