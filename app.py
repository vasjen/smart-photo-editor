import io
import cv2
import numpy as np
from flask import Flask, request, render_template, send_file, jsonify
from flask_cors import CORS
from PIL import Image
from rembg import remove

app = Flask(__name__)
CORS(app)

face_cascade = cv2.CascadeClassifier(
    cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/process", methods=["POST"])
def process_image():
    if "image" not in request.files:
        return jsonify({"error": "No image provided"}), 400

    file = request.files["image"]
    operation = request.form.get("operation", "")

    file_bytes = np.frombuffer(file.read(), np.uint8)
    img = cv2.imdecode(file_bytes, cv2.IMREAD_COLOR)

    if img is None:
        return jsonify({"error": "Invalid image"}), 400

    if operation == "detect_faces":
        result = detect_faces(img)
        return _encode_jpeg(result)

    elif operation == "remove_bg":
        file.seek(0)
        result_bytes = remove(file.read())
        return send_file(
            io.BytesIO(result_bytes),
            mimetype="image/png",
            download_name="result.png",
        )

    elif operation == "find_edges":
        result = find_edges(img)
        return _encode_jpeg(result)

    else:
        return jsonify({"error": f"Unknown operation: {operation}"}), 400


def detect_faces(img):
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    faces = face_cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(30, 30))
    for (x, y, w, h) in faces:
        cv2.rectangle(img, (x, y), (x + w, y + h), (0, 255, 0), 2)
        label = "Face"
        font = cv2.FONT_HERSHEY_SIMPLEX
        cv2.putText(img, label, (x, y - 10), font, 0.7, (0, 255, 0), 2)
    return img


def find_edges(img):
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 50, 150)
    edges_colored = cv2.cvtColor(edges, cv2.COLOR_GRAY2BGR)
    edges_colored[edges > 0] = [0, 255, 200]
    result = cv2.addWeighted(img, 0.7, edges_colored, 0.5, 0)
    return result


def _encode_jpeg(img):
    _, buffer = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 95])
    return send_file(
        io.BytesIO(buffer.tobytes()),
        mimetype="image/jpeg",
        download_name="result.jpg",
    )


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5001)
