import argparse
import json
import math
import os
import sys

import numpy as np

try:
    import pyodbc
except Exception as e:
    print(json.dumps({"error": f"pyodbc import failed: {e}"}))
    sys.exit(1)


def get_db_connection():
    # Keep consistent with other scripts in this repo
    conn_str = (
        r"DRIVER={SQL Server};"
        r"SERVER=.\SQLEXPRESS;"
        r"DATABASE=fotograf_db;"
        r"Trusted_Connection=yes;"
    )
    return pyodbc.connect(conn_str)


def detect_vector_dim(cursor):
    cursor.execute("SELECT TOP 1 ImageVector FROM Products WHERE ImageVector IS NOT NULL")
    row = cursor.fetchone()
    if not row or not row[0]:
        return None
    try:
        v = json.loads(row[0])
        if isinstance(v, list):
            return len(v)
    except Exception:
        return None
    return None


def cosine_sim(a: np.ndarray, b: np.ndarray) -> float:
    # a and b are 1D float32
    denom = (np.linalg.norm(a) * np.linalg.norm(b))
    if denom == 0:
        return -1.0
    return float(np.dot(a, b) / denom)


def compute_query_vector_resnet50(image_path: str) -> np.ndarray:
    try:
        from tensorflow.keras.applications.resnet50 import ResNet50, preprocess_input
        from tensorflow.keras.preprocessing import image as keras_image
        from rembg import remove
        from PIL import Image
        import io
    except Exception as e:
        raise RuntimeError(f"ResNet50 deps missing: {e}")

    model = ResNet50(weights="imagenet", include_top=False, pooling="avg")

    # Background removal (best effort)
    with open(image_path, "rb") as f:
        raw = f.read()
    try:
        raw = remove(raw)
        img_pil = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception:
        img_pil = Image.open(image_path).convert("RGB")

    img_pil = img_pil.resize((224, 224))
    img_array = keras_image.img_to_array(img_pil)
    img_array = np.expand_dims(img_array, axis=0)
    img_array = preprocess_input(img_array)

    features = model.predict(img_array, verbose=0)
    vec = features[0].astype(np.float32)
    return vec


def compute_query_vector_clip(image_path: str) -> np.ndarray:
    try:
        from sentence_transformers import SentenceTransformer
        from PIL import Image
        from rembg import remove
        import io
    except Exception as e:
        raise RuntimeError(f"CLIP deps missing: {e}")

    model = SentenceTransformer("clip-ViT-B-32")

    with open(image_path, "rb") as f:
        raw = f.read()
    try:
        raw = remove(raw)
        img = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception:
        img = Image.open(image_path).convert("RGB")

    vec = model.encode(img)
    return np.array(vec, dtype=np.float32)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--image", required=True)
    parser.add_argument("--topk", type=int, default=5)
    args = parser.parse_args()

    image_path = args.image
    topk = max(1, min(20, int(args.topk)))

    if not os.path.exists(image_path):
        print(json.dumps({"error": f"image not found: {image_path}"}))
        sys.exit(1)

    conn = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        dim = detect_vector_dim(cursor)
        if not dim:
            print(json.dumps({"error": "No ImageVector found in Products (dim detect failed)."}))
            sys.exit(1)

        # Choose model based on dim
        if dim <= 600:
            model_used = "clip"
            qvec = compute_query_vector_clip(image_path)
        else:
            model_used = "resnet50"
            qvec = compute_query_vector_resnet50(image_path)

        if qvec.shape[0] != dim:
            print(json.dumps({
                "error": f"Query vector dim {int(qvec.shape[0])} != DB dim {int(dim)}. Your DB ImageVector likely generated with a different model.",
                "db_dim": int(dim),
                "query_dim": int(qvec.shape[0]),
                "model_used": model_used
            }))
            sys.exit(1)

        # Stream rows and keep topk
        cursor.execute("SELECT ProductID, ImageVector FROM Products WHERE ImageVector IS NOT NULL AND ISNULL(IsActive, 1) = 1")

        best = []  # list of (score, productId)

        for row in cursor:
            pid = int(row.ProductID)
            try:
                vec_list = json.loads(row.ImageVector)
                v = np.array(vec_list, dtype=np.float32)
                if v.shape[0] != dim:
                    continue
                score = cosine_sim(qvec, v)
            except Exception:
                continue

            if len(best) < topk:
                best.append((score, pid))
                best.sort(key=lambda x: x[0], reverse=True)
            else:
                if score > best[-1][0]:
                    best[-1] = (score, pid)
                    best.sort(key=lambda x: x[0], reverse=True)

        results = [{"productId": pid, "score": float(score)} for score, pid in best]
        print(json.dumps({"model": model_used, "dim": int(dim), "results": results}))

    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)
    finally:
        try:
            if conn:
                conn.close()
        except Exception:
            pass


if __name__ == "__main__":
    main()

